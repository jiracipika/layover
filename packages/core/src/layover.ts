import type { Airport, FlightLeg, Layover, LayoverWarning } from "./types";
import { formatDuration, localDateKey, minutesBetween, tzOffsetMs, zonedTimeToUtc } from "./time";
import { haversineKm, type AirportIndex } from "./airports";

export function legDepUtc(leg: FlightLeg, index: AirportIndex): Date {
  const a = index.get(leg.originIata);
  if (!a) throw new Error(`unknown airport: ${leg.originIata}`);
  return zonedTimeToUtc(leg.depLocal, a.tz);
}

export function legArrUtc(leg: FlightLeg, index: AirportIndex): Date {
  const a = index.get(leg.destIata);
  if (!a) throw new Error(`unknown airport: ${leg.destIata}`);
  return zonedTimeToUtc(leg.arrLocal, a.tz);
}

export function legDurationMinutes(leg: FlightLeg, index: AirportIndex): number {
  return minutesBetween(legDepUtc(leg, index), legArrUtc(leg, index));
}

/** Minimum connection heuristic: 45 min domestic-to-domestic, 90 min otherwise. */
export function minimumConnectionMinutes(destA: Airport, originB: Airport): number {
  return destA.country === originB.country ? 45 : 90;
}

export function computeLayover(a: FlightLeg, b: FlightLeg, index: AirportIndex): Layover | null {
  const destA = index.get(a.destIata);
  const originB = index.get(b.originIata);
  if (!destA || !originB) return null;

  let minutes: number;
  let arrUtc: Date;
  let depUtc: Date;
  try {
    arrUtc = legArrUtc(a, index);
    depUtc = legDepUtc(b, index);
  } catch {
    return null;
  }
  minutes = minutesBetween(arrUtc, depUtc);

  const warnings: LayoverWarning[] = [];

  if (minutes < 0) {
    warnings.push({
      kind: "impossible",
      message: `Departure is ${formatDuration(minutes)} before arrival - this connection is impossible as written.`,
    });
  } else {
    const mct = minimumConnectionMinutes(destA, originB);
    if (minutes < mct) {
      warnings.push({
        kind: "tight",
        message: `Tight connection: ${formatDuration(minutes)} available. Rule of thumb for ${
          destA.country === originB.country ? "domestic" : "international"
        } connections is at least ${mct} min.`,
      });
    }
    if (minutes >= 360 && minutes < 1440) {
      warnings.push({
        kind: "long",
        message: `Long layover (${formatDuration(minutes)}) - enough time to leave the airport and explore ${destA.city}.`,
      });
    }
    if (minutes >= 1440) {
      warnings.push({
        kind: "stopover",
        message: `This is a stopover (${formatDuration(minutes)}) - plan a hotel and note visa requirements.`,
      });
    }
  }

  if (localDateKey(arrUtc, destA.tz) !== localDateKey(depUtc, originB.tz)) {
    warnings.push({
      kind: "overnight",
      message: "Overnight layover - the departure is on a later calendar day than your arrival.",
    });
  }

  const sameAirport = a.destIata === b.originIata;
  if (!sameAirport) {
    const km = haversineKm(destA, originB);
    if (km <= 100) {
      warnings.push({
        kind: "city-transfer",
        message: `Self-transfer: you arrive at ${destA.name} (${a.destIata}) but depart from ${originB.name} (${b.originIata}), ${km} km apart. Allow extra transfer time - separate tickets have no protection.`,
      });
    } else {
      warnings.push({
        kind: "gap",
        message: `Chain broken: you land at ${destA.city} (${a.destIata}) but your next flight leaves from ${originB.city} (${b.originIata}), ${km} km away. Add a ground leg or fix the order.`,
      });
    }
  }

  const shift =
    (tzOffsetMs(depUtc, originB.tz) - tzOffsetMs(arrUtc, destA.tz)) / 3600000;

  return {
    fromLegId: a.id,
    toLegId: b.id,
    minutes,
    overnight: warnings.some((w) => w.kind === "overnight"),
    city: destA.city,
    tzShiftHours: Math.round(shift * 10) / 10,
    warnings,
  };
}

/** Layovers for every consecutive pair. Pairs with unknown airports are skipped. */
export function computeLayovers(legs: FlightLeg[], index: AirportIndex): Layover[] {
  const out: Layover[] = [];
  for (let i = 0; i < legs.length - 1; i++) {
    const l = computeLayover(legs[i], legs[i + 1], index);
    if (l) out.push(l);
  }
  return out;
}
