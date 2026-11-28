import type { Airport, FlightLeg } from "./types";
import type { AirportIndex } from "./airports";
import { cryptoRandomId } from "./validate";

/**
 * Normalization of raw fields extracted from screenshots (vision model output)
 * into draft legs with per-field confidence. The model never gets trusted
 * silently: every field is exact (airport code shown in the screenshot),
 * resolved (derived, e.g. city -> IATA), ambiguous (needs user confirmation)
 * or missing.
 */

export type FieldConfidence = "exact" | "resolved" | "ambiguous" | "missing";

export interface ParsedFlightDraft {
  airline?: string | null;
  flight_number?: string | null;
  origin_code?: string | null;
  origin_city?: string | null;
  destination_code?: string | null;
  destination_city?: string | null;
  departure_date?: string | null;
  departure_time?: string | null;
  arrival_date?: string | null;
  arrival_time?: string | null;
  terminal?: string | null;
  gate?: string | null;
  booking_ref?: string | null;
  price?: string | null;
  currency?: string | null;
}

export interface NormalizedLeg {
  /** "YYYY-MM-DD" or null */
  date: string | null;
  /** "HH:MM" 24-hour or null */
  time: string | null;
  /** Arrival date/time in destination-local wall clock, when visible in the source */
  arrDate: string | null;
  arrTime: string | null;
  originCode: string | null;
  destCode: string | null;
  airline: string | null;
  flightNumber: string | null;
  terminal: string | null;
  gate: string | null;
  bookingRef: string | null;
  price: number | null;
  currency: string | null;
  /** Airport candidates when a city matched more than one airport */
  originCandidates: Airport[];
  destCandidates: Airport[];
  confidence: {
    origin: FieldConfidence;
    dest: FieldConfidence;
    when: FieldConfidence;
    whenArr: FieldConfidence;
    identity: FieldConfidence;
  };
}

const MONTHS: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3,
  apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7,
  aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10,
  nov: 11, november: 11, dec: 12, december: 12,
};

/** Best-effort date parsing: ISO, "Mar 4, 2026", "4 Mar 2026", "03/04/2026" (assumes M/D), "Mar 4". */
export function parseDate(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const s = raw.trim();
  if (!s) return null;

  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) return s;

  // "Mar 4, 2026" / "March 4 2026" / "Mar 4" (year inferred from today)
  const mdy = s.match(/^([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?$/);
  if (mdy) {
    const mo = MONTHS[mdy[1].toLowerCase()];
    if (!mo) return null;
    const year = mdy[3] ? Number(mdy[3]) : inferYear(mo, Number(mdy[2]));
    return `${year}-${pad(mo)}-${pad(Number(mdy[2]))}`;
  }

  // "4 Mar 2026" / "04 March 2026"
  const dmy = s.match(/^(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})\.?(?:,?\s+(\d{4}))?$/);
  if (dmy) {
    const mo = MONTHS[dmy[2].toLowerCase()];
    if (!mo) return null;
    const year = dmy[3] ? Number(dmy[3]) : inferYear(mo, Number(dmy[1]));
    return `${year}-${pad(mo)}-${pad(Number(dmy[1]))}`;
  }

  // Numeric: assume M/D/YYYY (US-style bookings); swap only if first part > 12.
  const num = s.match(/^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{4}|\d{2}))?$/);
  if (num) {
    let mo = Number(num[1]);
    let day = Number(num[2]);
    if (mo > 12 && day <= 12) [mo, day] = [day, mo];
    if (mo > 12 || day > 31) return null;
    const year = num[3] ? normalizeYear(Number(num[3])) : inferYear(mo, day);
    return `${year}-${pad(mo)}-${pad(day)}`;
  }

  return null;
}

function inferYear(month: number, day: number): number {
  const now = new Date();
  const y = now.getFullYear();
  // Bookings are usually current or next year: pick the next occurrence of this date.
  const thisYear = new Date(y, month - 1, day);
  return thisYear >= new Date(y, now.getMonth(), now.getDate() - 1) ? y : y + 1;
}

function normalizeYear(y: number): number {
  if (y >= 100) return y;
  return 2000 + y;
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/** "12:35", "12:35 PM", "9:05pm", "1235" -> "12:35"; null if unparseable. */
export function parseTime(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const s = raw.trim().toLowerCase().replace(/\s+/g, " ");
  const m = s.match(/^(\d{1,2})[:.h]?(\d{2})?\s*(am|pm|a\.m\.|p\.m\.)?$/);
  if (!m) return null;
  let h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  const ap = m[3] === undefined ? null : m[3].startsWith("p") ? "pm" : "am";
  if (h > 24 || min > 59) return null;
  if (ap === "pm" && h < 12) h += 12;
  if (ap === "am" && h === 12) h = 0;
  if (h === 24) h = 0;
  return `${pad(h)}:${pad(min)}`;
}

export function parsePrice(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[^0-9.,]/g, "");
  if (!cleaned) return null;
  let s = cleaned;
  if (s.match(/,\d{2}$/) && s.includes(".")) s = s.replace(/\./g, "").replace(",", ".");
  else s = s.replace(/,/g, "");
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function cleanCode(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const s = raw.trim().toUpperCase();
  const m = s.match(/\(([A-Z]{3})\)/) ?? s.match(/^([A-Z]{3})$/);
  return m ? m[1] : null;
}

function cleanAirline(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const s = raw.trim();
  const m = s.toUpperCase().match(/^([A-Z]{2}|[A-Z]\d)\b/);
  return m ? m[1] : null;
}

function cleanFlightNo(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const s = raw.trim();
  // Strip airline prefix if present: "AC 065" -> "065", "AC065" -> "065"
  const m = s.match(/^(?:[A-Z]{2}|[A-Z]\d)\s*-?\s*(\d{1,4}[A-Z]?)$/i);
  return m ? m[1] : s.replace(/[^0-9]/g, "") || null;
}

export function normalizeDraft(draft: ParsedFlightDraft, index: AirportIndex): NormalizedLeg {
  const originCode = cleanCode(draft.origin_code);
  const destCode = cleanCode(draft.destination_code);

  let originConf: FieldConfidence = originCode ? "exact" : "missing";
  let originCandidates: Airport[] = [];
  if (!originCode && draft.origin_city) {
    const matches = index.byCity(draft.origin_city);
    if (matches.length === 1) {
      originConf = "resolved";
      originCandidates = [matches[0]];
    } else if (matches.length > 1) {
      originConf = "ambiguous";
      originCandidates = matches;
    }
  }

  let destConf: FieldConfidence = destCode ? "exact" : "missing";
  let destCandidates: Airport[] = [];
  if (!destCode && draft.destination_city) {
    const matches = index.byCity(draft.destination_city);
    if (matches.length === 1) {
      destConf = "resolved";
      destCandidates = [matches[0]];
    } else if (matches.length > 1) {
      destConf = "ambiguous";
      destCandidates = matches;
    }
  }

  const date = parseDate(draft.departure_date);
  const time = parseTime(draft.departure_time);
  const whenConf: FieldConfidence = date && time ? "exact" : date || time ? "ambiguous" : "missing";

  const arrDate = parseDate(draft.arrival_date);
  const arrTime = parseTime(draft.arrival_time);
  const whenArrConf: FieldConfidence =
    arrDate && arrTime ? "exact" : arrDate || arrTime ? "ambiguous" : "missing";

  const airline = cleanAirline(draft.airline);
  const flightNumber = cleanFlightNo(draft.flight_number);
  const identityConf: FieldConfidence =
    airline && flightNumber ? "exact" : airline || flightNumber ? "resolved" : "missing";

  return {
    date,
    time,
    arrDate,
    arrTime,
    originCode,
    destCode,
    airline,
    flightNumber,
    terminal: draft.terminal?.trim() || null,
    gate: draft.gate?.trim() || null,
    bookingRef: draft.booking_ref?.trim() || null,
    price: parsePrice(draft.price),
    currency: draft.currency?.trim().toUpperCase() || null,
    originCandidates,
    destCandidates,
    confidence: {
      origin: originConf,
      dest: destConf,
      when: whenConf,
      whenArr: whenArrConf,
      identity: identityConf,
    },
  };
}

/** Turn a confirmed normalized leg + user-edited fields into a FlightLeg. */
export function normalizedToLeg(n: NormalizedLeg, edits: Partial<FlightLeg> = {}): FlightLeg | null {
  const originIata = edits.originIata ?? n.originCode ?? n.originCandidates[0]?.iata;
  const destIata = edits.destIata ?? n.destCode ?? n.destCandidates[0]?.iata;
  const date = edits.depLocal?.slice(0, 10) ?? n.date;
  const time = edits.depLocal?.slice(11, 16) ?? n.time;
  if (!originIata || !destIata || !date || !time) return null;
  const arrLocal =
    edits.arrLocal ?? (n.arrDate && n.arrTime ? `${n.arrDate}T${n.arrTime}` : "");
  return {
    id: cryptoRandomId(),
    originIata,
    destIata,
    depLocal: `${date}T${time}`,
    arrLocal,
    airline: edits.airline ?? n.airline ?? undefined,
    flightNumber: edits.flightNumber ?? n.flightNumber ?? undefined,
    terminal: edits.terminal ?? n.terminal ?? undefined,
    gate: edits.gate ?? n.gate ?? undefined,
    bookingRef: edits.bookingRef ?? n.bookingRef ?? undefined,
    price: edits.price ?? n.price ?? undefined,
    currency: edits.currency ?? n.currency ?? undefined,
    source: "screenshot",
  };
}
