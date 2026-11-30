import type { Trip } from "./types";
import type { AirportIndex } from "./airports";
import { legArrUtc, legDepUtc } from "./layover";
import { formatDuration, icsUtc } from "./time";

function escapeIcs(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
}

/** RFC 5545 says lines should fold at 75 octets. */
function fold(line: string): string {
  if (line.length <= 74) return line;
  const parts: string[] = [line.slice(0, 74)];
  let rest = line.slice(74);
  while (rest.length > 0) {
    parts.push(` ${rest.slice(0, 73)}`);
    rest = rest.slice(73);
  }
  return parts.join("\r\n");
}

/** Serialize one trip as an iCalendar string; each leg becomes a VEVENT. */
export function tripToIcs(trip: Trip, index: AirportIndex): string {
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Layover//Trip Planner//EN",
    "CALSCALE:GREGORIAN",
  ];

  for (const leg of trip.legs) {
    let dep: Date;
    let arr: Date;
    try {
      dep = legDepUtc(leg, index);
      arr = legArrUtc(leg, index);
    } catch {
      continue; // unparseable legs are surfaced by validateTrip, skipped here
    }
    const origin = index.get(leg.originIata);
    const dest = index.get(leg.destIata);
    const flight = `${leg.airline ?? ""}${leg.flightNumber ?? ""}`.trim();
    const summary = flight
      ? `${flight}: ${leg.originIata} -> ${leg.destIata}`
      : `${leg.originIata} -> ${leg.destIata}`;
    const duration = formatDuration(Math.round((arr.getTime() - dep.getTime()) / 60000));
    const descLines = [
      flight ? `Flight ${flight}` : null,
      origin && dest ? `${origin.name} -> ${dest.name}` : null,
      `Duration: ${duration}`,
      leg.bookingRef ? `Booking ref: ${leg.bookingRef}` : null,
      leg.terminal ? `Terminal: ${leg.terminal}` : null,
      leg.seat ? `Seat: ${leg.seat}` : null,
      `Trip: ${trip.title}`,
    ].filter(Boolean) as string[];

    lines.push(
      "BEGIN:VEVENT",
      `UID:${trip.id}-${leg.id}@layover`,
      `DTSTAMP:${icsUtc(new Date())}`,
      `DTSTART:${icsUtc(dep)}`,
      `DTEND:${icsUtc(arr)}`,
      fold(`SUMMARY:${escapeIcs(summary)}`),
      fold(`LOCATION:${escapeIcs(origin ? `${origin.name} (${leg.originIata})` : leg.originIata)}`),
      fold(`DESCRIPTION:${escapeIcs(descLines.join("\n"))}`),
      // Check-in nudge three hours before departure.
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      fold(`DESCRIPTION:${escapeIcs(flight ? `${flight} departs in 3 hours - time to check in.` : "Your flight departs in 3 hours - time to check in.")}`),
      "TRIGGER:-PT3H",
      "END:VALARM",
      "END:VEVENT",
    );
  }

  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}
