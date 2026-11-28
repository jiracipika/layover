import airlinesJson from "./data/airlines.json";

/** Airline with both codes where known. */
export interface Airline {
  iata?: string;
  icao?: string;
  name: string;
  country: string;
}

const DATA = airlinesJson as unknown as Airline[];

/**
 * Parse a raw flight number like "AC65", "AC 65", "ac-065", "ACA65" or a bare "65".
 * Two-letter IATA prefixes are preferred over three-letter ICAO; leading zeros stay
 * in the number (normalization to callsign form happens in AirlineIndex.callsignFor).
 */
export function parseFlightNumber(raw: string | null | undefined): {
  airline: string | null;
  number: string | null;
} | null {
  if (!raw) return null;
  const s = raw.trim().toUpperCase().replace(/\s+/g, " ");
  if (!s) return null;
  const m = s.match(/^([A-Z]{2}|[A-Z]{3}|[A-Z]\d)?\s*-?\s*(\d{1,4}[A-Z]?)$/);
  if (!m || (!m[1] && !m[2])) return null;
  return { airline: m[1] ?? null, number: m[2] ?? null };
}

export class AirlineIndex {
  readonly all: Airline[];
  private byIata: Map<string, Airline>;
  private byIcao: Map<string, Airline>;

  constructor(airlines: Airline[] = DATA) {
    this.all = airlines;
    this.byIata = new Map();
    this.byIcao = new Map();
    for (const a of airlines) {
      if (a.iata && !this.byIata.has(a.iata)) this.byIata.set(a.iata, a);
      if (a.icao && !this.byIcao.has(a.icao)) this.byIcao.set(a.icao, a);
    }
  }

  /** Resolve by IATA or ICAO code. */
  get(token: string | undefined | null): Airline | undefined {
    if (!token) return undefined;
    const t = token.toUpperCase();
    return this.byIata.get(t) ?? this.byIcao.get(t);
  }

  search(query: string, limit = 7): Airline[] {
    const q = query.trim().toUpperCase();
    if (q.length < 2) return [];
    const exact = this.get(q);
    const scored: Array<{ a: Airline; s: number }> = [];
    const nameQ = q.toLowerCase();
    for (const a of this.all) {
      if (exact === a) continue;
      let s = -1;
      if (a.iata === q) s = 0;
      else if (a.icao === q) s = 0;
      else if (a.iata?.startsWith(q)) s = 1;
      else if (a.name.toLowerCase().startsWith(nameQ)) s = 2;
      else if (a.name.toLowerCase().includes(nameQ)) s = 4;
      if (s >= 0) scored.push({ a, s });
    }
    scored.sort((x, y) => x.s - y.s);
    const out = scored.slice(0, exact ? limit - 1 : limit).map((x) => x.a);
    if (exact) out.unshift(exact);
    return out;
  }

  /**
   * ICAO callsign for a flight: "AC" + "065" -> "ACA65" (adsbdb keys routes by
   * callsign). Returns null when the airline is unknown or has no ICAO code.
   */
  callsignFor(airlineToken: string, flightNumber: string): string | null {
    const airline = this.get(airlineToken);
    if (!airline?.icao) return null;
    const parsed = parseFlightNumber(flightNumber);
    const num = parsed?.number ?? flightNumber.trim().toUpperCase();
    if (!/^\d{1,4}[A-Z]?$/.test(num)) return null;
    const stripped = num.replace(/^0+/, "") || "0";
    return `${airline.icao}${stripped}`;
  }
}

let shared: AirlineIndex | undefined;
export function sharedAirlineIndex(): AirlineIndex {
  if (!shared) shared = new AirlineIndex();
  return shared;
}

export const BUNDLED_AIRLINE_COUNT = DATA.length;
