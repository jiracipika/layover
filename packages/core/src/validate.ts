import type { FlightLeg, Trip, TripIssue, TripSummary } from "./types";
import { AirportIndex, sharedAirportIndex } from "./airports";
import { computeLayovers, legArrUtc, legDepUtc } from "./layover";
import { minutesBetween } from "./time";

const LOCAL_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/;

/** Validates a trip's legs and their chain. Ordered by leg position. */
export function validateTrip(trip: Trip, index: AirportIndex = sharedAirportIndex()): TripIssue[] {
  const issues: TripIssue[] = [];
  const legs = trip.legs;
  const seen = new Set<string>();

  legs.forEach((leg, i) => {
    const label = `Flight ${i + 1}${leg.airline && leg.flightNumber ? ` (${leg.airline}${leg.flightNumber})` : ""}`;

    if (!index.get(leg.originIata)) {
      issues.push({ kind: "missing-fields", legId: leg.id, message: `${label}: unknown origin airport "${leg.originIata}".` });
    }
    if (!index.get(leg.destIata)) {
      issues.push({ kind: "missing-fields", legId: leg.id, message: `${label}: unknown destination airport "${leg.destIata}".` });
    }
    if (!leg.depLocal || !LOCAL_RE.test(leg.depLocal)) {
      issues.push({ kind: "missing-fields", legId: leg.id, message: `${label}: departure date/time is missing or invalid.` });
    }
    if (!leg.arrLocal || !LOCAL_RE.test(leg.arrLocal)) {
      issues.push({ kind: "missing-fields", legId: leg.id, message: `${label}: arrival date/time is missing or invalid.` });
    }

    if (LOCAL_RE.test(leg.depLocal) && LOCAL_RE.test(leg.arrLocal) && index.get(leg.originIata) && index.get(leg.destIata)) {
      try {
        const dep = legDepUtc(leg, index);
        const arr = legArrUtc(leg, index);
        if (minutesBetween(dep, arr) < 0) {
          issues.push({
            kind: "arrival-before-departure",
            legId: leg.id,
            message: `${label}: arrival is before departure - check the dates or timezones.`,
          });
        }
      } catch {
        issues.push({ kind: "bad-datetime", legId: leg.id, message: `${label}: could not parse the dates.` });
      }
    }

    const key = `${leg.originIata}|${leg.destIata}|${leg.depLocal}`;
    if (seen.has(key)) {
      issues.push({ kind: "duplicate", legId: leg.id, message: `${label}: looks like a duplicate of another leg.` });
    }
    seen.add(key);
  });

  for (let i = 0; i < legs.length - 1; i++) {
    if (legs[i].destIata !== legs[i + 1].originIata) {
      issues.push({
        kind: "discontinuity",
        legId: legs[i + 1].id,
        message: `Chain break: flight ${i + 1} lands at ${legs[i].destIata} but flight ${i + 2} departs from ${legs[i + 1].originIata}. Add a ground leg or reorder.`,
      });
    }
  }

  return issues;
}

/** Aggregate numbers for the trip header. */
export function tripSummary(trip: Trip, index: AirportIndex = sharedAirportIndex()): TripSummary {
  const legs = trip.legs;
  const route = [legs[0]?.originIata, ...legs.map((l) => l.destIata)].filter(Boolean) as string[];

  let totalFlightMinutes = 0;
  for (const leg of legs) {
    try {
      totalFlightMinutes += minutesBetween(legDepUtc(leg, index), legArrUtc(leg, index));
    } catch {
      // unparseable legs are reported by validateTrip
    }
  }

  let totalLayoverMinutes = 0;
  let warningCount = 0;
  for (const l of computeLayovers(legs, index)) {
    if (l.minutes > 0) totalLayoverMinutes += l.minutes;
    warningCount += l.warnings.length;
  }

  const costByCurrency: Record<string, number> = {};
  for (const leg of legs) {
    if (typeof leg.price === "number" && Number.isFinite(leg.price)) {
      const cur = (leg.currency || "USD").toUpperCase();
      costByCurrency[cur] = (costByCurrency[cur] ?? 0) + leg.price;
    }
  }

  const issueCount = validateTrip(trip, index).length;

  return {
    legCount: legs.length,
    route,
    totalFlightMinutes,
    totalLayoverMinutes,
    costByCurrency,
    warningCount,
    issueCount,
  };
}

export function newLeg(partial: Partial<FlightLeg> & Pick<FlightLeg, "originIata" | "destIata" | "depLocal" | "arrLocal">): FlightLeg {
  return {
    id: cryptoRandomId(),
    source: "manual",
    ...partial,
  };
}

export function cryptoRandomId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `l-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
}
