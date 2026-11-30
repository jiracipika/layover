import type { FlightLeg, LegSource, Trip } from "./types";
import { base64UrlDecode, base64UrlEncode, utf8Decode, utf8Encode } from "./bytes";

/**
 * Share links carry the whole trip in the URL fragment, so no server ever
 * stores it. Decoding treats the input as untrusted: anything that is not a
 * well-shaped trip is rejected rather than repaired.
 */

/** Payload versions, so a new encoding can be introduced without breaking old links. */
const TAG = "t1";
const TAG_DEFLATED = "t2";
const MAX_LEGS = 100;
/** A real trip inflates to a few KB; anything larger is not a trip. */
const MAX_INFLATED_CHARS = 1_000_000;

const IATA_RE = /^[A-Z]{3}$/;
const LOCAL_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/;
const SOURCES: LegSource[] = ["manual", "screenshot", "import"];

function clip(s: unknown, max: number): string | undefined {
  return typeof s === "string" && s.length > 0 ? s.slice(0, max) : undefined;
}

export function encodeTripShare(trip: Trip): string {
  return `${TAG}.${base64UrlEncode(utf8Encode(JSON.stringify(trip)))}`;
}

/** Same trip, deflated first: well under half the length, which keeps the QR code scannable. */
export async function encodeTripShareDeflated(trip: Trip): Promise<string | null> {
  if (typeof CompressionStream === "undefined") return null;
  const deflated = new Blob([utf8Encode(JSON.stringify(trip)).buffer as ArrayBuffer]).stream().pipeThrough(
    new CompressionStream("deflate-raw"),
  );
  const bytes = new Uint8Array(await new Response(deflated).arrayBuffer());
  return `${TAG_DEFLATED}.${base64UrlEncode(bytes)}`;
}

/** Decodes a payload of either version. */
export async function decodeTripShareAsync(payload: string): Promise<Trip | null> {
  const dot = payload.indexOf(".");
  const tag = dot === -1 ? "" : payload.slice(0, dot);
  if (tag === TAG) return decodeTripShare(payload);
  if (tag !== TAG_DEFLATED || typeof DecompressionStream === "undefined") return null;
  const bytes = base64UrlDecode(payload.slice(dot + 1));
  if (!bytes) return null;
  try {
    const inflated = new Blob([bytes.buffer as ArrayBuffer]).stream().pipeThrough(
      new DecompressionStream("deflate-raw"),
    );
    const text = await new Response(inflated).text();
    if (text.length > MAX_INFLATED_CHARS) return null;
    return normalizeTrip(JSON.parse(text));
  } catch {
    return null;
  }
}

export function decodeTripShare(payload: string): Trip | null {
  const dot = payload.indexOf(".");
  if (dot === -1 || payload.slice(0, dot) !== TAG) return null;
  const bytes = base64UrlDecode(payload.slice(dot + 1));
  if (!bytes) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(utf8Decode(bytes));
  } catch {
    return null;
  }
  return normalizeTrip(raw);
}

function normalizeTrip(raw: unknown): Trip | null {
  if (!raw || typeof raw !== "object") return null;
  const t = raw as Record<string, unknown>;

  const id = clip(t.id, 200);
  if (!id) return null;
  const rawLegs = Array.isArray(t.legs) ? t.legs.slice(0, MAX_LEGS) : [];
  const legs: FlightLeg[] = [];
  for (const l of rawLegs) {
    if (!l || typeof l !== "object") return null;
    const r = l as Record<string, unknown>;
    const originIata = typeof r.originIata === "string" ? r.originIata.toUpperCase() : "";
    const destIata = typeof r.destIata === "string" ? r.destIata.toUpperCase() : "";
    const legId = clip(r.id, 200);
    if (!legId || !IATA_RE.test(originIata) || !IATA_RE.test(destIata)) return null;
    if (typeof r.depLocal !== "string" || !LOCAL_RE.test(r.depLocal)) return null;
    if (typeof r.arrLocal !== "string" || !LOCAL_RE.test(r.arrLocal)) return null;
    const source = SOURCES.includes(r.source as LegSource) ? (r.source as LegSource) : "import";
    const currency = typeof r.currency === "string" ? r.currency.toUpperCase().slice(0, 3) : undefined;
    const price = typeof r.price === "number" && Number.isFinite(r.price) && r.price >= 0 ? r.price : undefined;
    const optional = {
      airline: clip(r.airline, 3)?.toUpperCase(),
      flightNumber: clip(r.flightNumber, 6),
      terminal: clip(r.terminal, 8),
      gate: clip(r.gate, 8),
      bookingRef: clip(r.bookingRef, 32),
      seat: clip(r.seat, 8),
      currency: currency && /^[A-Z]{3}$/.test(currency) ? currency : undefined,
      price,
      notes: clip(r.notes, 2000),
    };
    legs.push({
      id: legId,
      originIata,
      destIata,
      depLocal: r.depLocal,
      arrLocal: r.arrLocal,
      source,
      ...Object.fromEntries(Object.entries(optional).filter(([, v]) => v !== undefined)),
    });
  }

  const now = new Date().toISOString();
  const created = clip(t.createdAt, 40) ?? now;
  return {
    id,
    title: clip(t.title, 200) ?? "Shared trip",
    travelers: Array.isArray(t.travelers) ? t.travelers.filter((x): x is string => typeof x === "string").slice(0, 20) : undefined,
    legs,
    createdAt: created,
    updatedAt: clip(t.updatedAt, 40) ?? created,
  };
}

/** Full share URL for a trip, rooted at the given origin ("https://layover.example"). */
export function tripShareUrl(origin: string, trip: Trip): string {
  return `${origin}/share#${encodeTripShare(trip)}`;
}

/** Read a trip out of a URL fragment such as "#t1.eyJpZCI6...". */
export function tripFromShareHash(hash: string): Trip | null {
  const body = hash.replace(/^#\/?/, "").trim();
  return body ? decodeTripShare(body) : null;
}

/** Deflated share URL: the one to hand out. Null only where the browser cannot compress. */
export async function tripShareUrlAsync(origin: string, trip: Trip): Promise<string | null> {
  const payload = await encodeTripShareDeflated(trip);
  return payload ? `${origin}/share#${payload}` : null;
}

/** Read a trip out of a URL fragment of either version. */
export async function tripFromShareHashAsync(hash: string): Promise<Trip | null> {
  const body = hash.replace(/^#\/?/, "").trim();
  return body ? decodeTripShareAsync(body) : null;
}
