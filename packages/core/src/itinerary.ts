import type { FlightLeg, Trip } from "./types";
import { localDateKey } from "./time";
import { legArrUtc, legDepUtc } from "./layover";
import { haversineKm, type AirportIndex } from "./airports";

const DAY_MS = 86_400_000;

function dayNumber(dateKey: string): number {
  const m = dateKey.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return Number.NaN;
  return Math.round(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / DAY_MS);
}

/**
 * Calendar days the arrival date is after the departure date, both read as
 * local wall-clock. YYZ 12:45 -> ICN 17:05 next day is +1; the return leg that
 * lands "before" it took off in local time is 0, not negative.
 */
export function legDayShift(leg: FlightLeg): number | null {
  const dep = dayNumber(leg.depLocal.slice(0, 10));
  const arr = dayNumber(leg.arrLocal.slice(0, 10));
  if (Number.isNaN(dep) || Number.isNaN(arr)) return null;
  return arr - dep;
}

export interface StopNights {
  iata: string;
  city: string;
  country: string;
  /** Nights slept here between arriving on arriveLegId and leaving on departLegId. */
  nights: number;
  arriveLegId: string;
  departLegId: string;
}

/**
 * Nights spent in each stop, counted as local midnights between landing and
 * the next take-off. Consecutive legs through the same city (ICN in, GMP out)
 * merge into one stay. Skipped when the next flight leaves from somewhere
 * else - that gap is already a chain-break warning, not a hotel night.
 */
export function nightsPerStop(trip: Trip, index: AirportIndex): StopNights[] {
  const out: StopNights[] = [];
  const legs = trip.legs;
  for (let i = 0; i < legs.length - 1; i++) {
    const here = legs[i]!;
    const next = legs[i + 1]!;
    const arrive = index.get(here.destIata);
    const departFrom = index.get(next.originIata);
    if (!arrive || !departFrom || haversineKm(arrive, departFrom) > 100) continue;
    let arr: Date;
    let dep: Date;
    try {
      arr = legArrUtc(here, index);
      dep = legDepUtc(next, index);
    } catch {
      continue;
    }
    const nights = dayNumber(localDateKey(dep, departFrom.tz)) - dayNumber(localDateKey(arr, arrive.tz));
    const prev = out[out.length - 1];
    if (prev && prev.city === arrive.city && prev.departLegId === here.id) {
      prev.nights += Math.max(nights, 0);
      prev.departLegId = next.id;
    } else {
      out.push({
        iata: here.destIata,
        city: arrive.city,
        country: arrive.country,
        nights: Math.max(nights, 0),
        arriveLegId: here.id,
        departLegId: next.id,
      });
    }
  }
  return out;
}
