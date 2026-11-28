import { describe, expect, it } from "vitest";
import { tripToIcs } from "../src/ics";
import type { Trip } from "../src/types";
import { fixtureIndex, mkLeg } from "./fixtures";

const index = fixtureIndex();

function mkTrip(legs: ReturnType<typeof mkLeg>[]): Trip {
  return {
    id: "trip-1",
    title: "Korea + Japan",
    legs: legs as Trip["legs"],
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  };
}

describe("tripToIcs", () => {
  it("emits a valid VCALENDAR with one VEVENT per leg", () => {
    const t = mkTrip([
      mkLeg({ originIata: "YYZ", destIata: "ICN", depLocal: "2026-03-04T12:45", arrLocal: "2026-03-05T17:05", airline: "AC", flightNumber: "65", bookingRef: "ABC123" }),
      mkLeg({ originIata: "ICN", destIata: "KIX", depLocal: "2026-03-07T09:25", arrLocal: "2026-03-07T11:10", airline: "JL", flightNumber: "16" }),
    ]);
    const ics = tripToIcs(t, index);

    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    // YYZ 12:45 EST = 17:45Z Mar 4; ICN 17:05 KST = 08:05Z Mar 5
    expect(ics).toContain("DTSTART:20260304T174500Z");
    expect(ics).toContain("DTEND:20260305T080500Z");
    expect(ics).toContain("SUMMARY:AC65: YYZ -> ICN");
    expect(ics).toContain("Booking ref: ABC123");
    expect(ics).toContain("UID:trip-1-");
  });

  it("skips legs with unparseable datetimes instead of emitting garbage", () => {
    const t = mkTrip([
      mkLeg({ originIata: "YYZ", destIata: "ICN", depLocal: "2026-03-04T12:45", arrLocal: "2026-03-05T17:05" }),
      mkLeg({ originIata: "ICN", destIata: "KIX", depLocal: "bad", arrLocal: "bad" }),
    ]);
    const ics = tripToIcs(t, index);
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1);
  });
});
