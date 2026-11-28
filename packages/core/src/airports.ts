import type { Airport } from "./types";
import airportsJson from "./data/airports.json";

const DATA = airportsJson as unknown as Airport[];

export function haversineKm(a: Airport, b: Airport): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLon = ((b.lon - a.lon) * Math.PI) / 180;
  const la = (a.lat * Math.PI) / 180;
  const lb = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(la) * Math.cos(lb) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}

export class AirportIndex {
  readonly all: Airport[];
  private byIata: Map<string, Airport>;

  constructor(airports: Airport[] = DATA) {
    this.all = airports;
    this.byIata = new Map(airports.map((a) => [a.iata, a]));
  }

  get(iata: string | undefined | null): Airport | undefined {
    if (!iata) return undefined;
    return this.byIata.get(iata.toUpperCase());
  }

  /** Autocomplete search on code / city / name. Exact code match first. */
  search(query: string, limit = 8): Airport[] {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    const exact = this.byIata.get(q.toUpperCase());
    const scored: Array<{ a: Airport; s: number }> = [];
    for (const a of this.all) {
      if (exact === a) continue;
      const code = a.iata.toLowerCase();
      const city = a.city.toLowerCase();
      const name = a.name.toLowerCase();
      let s = -1;
      if (code === q) s = 0;
      else if (code.startsWith(q)) s = 1;
      else if (city.startsWith(q)) s = 2;
      else if (city.includes(q)) s = 3;
      else if (name.toLowerCase().includes(q)) s = 5;
      if (s >= 0) scored.push({ a, s });
    }
    scored.sort((x, y) => x.s - y.s);
    const out = scored.slice(0, exact ? limit - 1 : limit).map((x) => x.a);
    if (exact) out.unshift(exact);
    return out;
  }

  /** All airports in a given city name (case-insensitive). */
  byCity(city: string): Airport[] {
    const c = city.trim().toLowerCase();
    if (!c) return [];
    return this.all.filter((a) => a.city.toLowerCase() === c);
  }
}

/** Shared index over the bundled dataset (built lazily so tree-shaking/tests stay light). */
let shared: AirportIndex | undefined;
export function sharedAirportIndex(): AirportIndex {
  if (!shared) shared = new AirportIndex();
  return shared;
}

export const BUNDLED_AIRPORT_COUNT = DATA.length;
