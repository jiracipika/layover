import { NextResponse } from "next/server";
import { z } from "zod";
import {
  parseFlightNumber,
  sharedAirlineIndex,
  sharedAirportIndex,
} from "@layover/core";

/**
 * Flight-number route lookup, backed by the free, keyless adsbdb callsign API.
 *
 * Safety notes:
 * - The upstream origin is a hardcoded constant (never env- or user-derived).
 * - The only user input that reaches the URL is the callsign, which is built
 *   from a parsed flight number and must match ^[A-Z0-9]{2,8}$ before use.
 * - Responses are cached (routes are static-ish) and per-IP rate limited.
 */

export const runtime = "nodejs";

const ADSBDB_ORIGIN = "https://api.adsbdb.com";
const CALLSIGN_RE = /^[A-Z0-9]{2,8}$/;
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

const AIRPORT_SCHEMA = z.object({
  iata_code: z.string().nullable().optional(),
  municipality: z.string().nullable().optional(),
  name: z.string().nullable().optional(),
  country_name: z.string().nullable().optional(),
});

const ADSBDB_SCHEMA = z.object({
  response: z.union([
    z.object({
      flightroute: z.object({
        callsign_iata: z.string().optional(),
        airline: z
          .object({
            name: z.string().optional(),
            iata: z.string().nullable().optional(),
            icao: z.string().optional(),
          })
          .optional(),
        origin: AIRPORT_SCHEMA,
        destination: AIRPORT_SCHEMA,
      }),
    }),
    z.string(),
  ]),
});

interface RouteAirport {
  iata: string | null;
  name: string;
  city: string;
  country: string;
  tz: string | null;
}

export interface LookupOk {
  ok: true;
  callsign: string;
  callsignIata: string | null;
  airline: { iata: string | null; icao: string; name: string };
  origin: RouteAirport;
  destination: RouteAirport;
}

const cache = new Map<string, { at: number; data: LookupOk }>();

function cacheGet(callsign: string): LookupOk | null {
  const e = cache.get(callsign);
  if (!e) return null;
  if (Date.now() - e.at > CACHE_TTL_MS) {
    cache.delete(callsign);
    return null;
  }
  return e.data;
}

function cacheSet(callsign: string, data: LookupOk) {
  if (cache.size > 1000) cache.clear();
  cache.set(callsign, { at: Date.now(), data });
}

const hits = new Map<string, number[]>();

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const window = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  window.push(now);
  hits.set(ip, window);
  if (hits.size > 10_000) hits.clear();
  return window.length > 30;
}

function toRouteAirport(
  a: z.infer<typeof AIRPORT_SCHEMA>,
): RouteAirport {
  const iata = a.iata_code ?? null;
  const ours = iata ? sharedAirportIndex().get(iata) : undefined;
  return {
    iata,
    name: a.name ?? ours?.name ?? "",
    city: a.municipality ?? ours?.city ?? "",
    country: a.country_name ?? ours?.country ?? "",
    tz: ours?.tz ?? null,
  };
}

export async function GET(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (rateLimited(ip)) {
    return NextResponse.json({ ok: false, error: "Too many lookups - slow down a moment." }, { status: 429 });
  }

  const raw = new URL(req.url).searchParams.get("flight") ?? "";
  const parsed = parseFlightNumber(raw);
  if (!parsed?.airline || !parsed.number) {
    return NextResponse.json(
      { ok: false, error: "Enter a flight number with its airline code, e.g. AC65." },
      { status: 400 },
    );
  }

  const airlines = sharedAirlineIndex();
  const airline = airlines.get(parsed.airline);
  if (!airline?.icao) {
    return NextResponse.json(
      { ok: false, error: `Unknown airline code "${parsed.airline}".` },
      { status: 404 },
    );
  }
  const callsign = airlines.callsignFor(parsed.airline, parsed.number);
  if (!callsign || !CALLSIGN_RE.test(callsign)) {
    return NextResponse.json(
      { ok: false, error: "Could not build a valid callsign from that flight number." },
      { status: 400 },
    );
  }

  const cached = cacheGet(callsign);
  if (cached) return NextResponse.json(cached);

  let res: Response;
  const target = new URL(`${ADSBDB_ORIGIN}/v0/callsign/${callsign}`);
  // Enforced whitelist on the fully-constructed URL: constant origin, fixed path
  // shape, alphanumeric callsign only. Redirects are refused so the request
  // cannot be steered away from the whitelisted target.
  if (
    target.origin !== ADSBDB_ORIGIN ||
    !/^\/v0\/callsign\/[A-Z0-9]{2,8}$/.test(target.pathname)
  ) {
    return NextResponse.json({ ok: false, error: "Invalid lookup target." }, { status: 500 });
  }
  try {
    res = await fetch(target, {
      headers: { accept: "application/json" },
      redirect: "error",
      signal: AbortSignal.timeout(8_000),
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: `Route lookup failed: ${err instanceof Error ? err.message : "network error"}` },
      { status: 502 },
    );
  }

  if (!res.ok) {
    return NextResponse.json(
      { ok: false, error: `Route service responded with HTTP ${res.status}.` },
      { status: 502 },
    );
  }

  const checked = ADSBDB_SCHEMA.safeParse(await res.json().catch(() => null));
  if (!checked.success) {
    return NextResponse.json({ ok: false, error: "Route service returned an unexpected shape." }, { status: 502 });
  }
  if (typeof checked.data.response === "string" || !checked.data.response.flightroute) {
    return NextResponse.json(
      { ok: false, error: `No route data for ${callsign} (${airline.name}). Enter the airports manually.` },
      { status: 404 },
    );
  }

  const fr = checked.data.response.flightroute;
  const data: LookupOk = {
    ok: true,
    callsign,
    callsignIata: fr.callsign_iata ?? null,
    airline: {
      iata: airline.iata ?? fr.airline?.iata ?? null,
      icao: airline.icao,
      name: airline.name || fr.airline?.name || "",
    },
    origin: toRouteAirport(fr.origin),
    destination: toRouteAirport(fr.destination),
  };
  cacheSet(callsign, data);
  return NextResponse.json(data);
}
