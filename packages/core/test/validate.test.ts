import { describe, expect, it } from "vitest";
import { tripSummary, validateTrip } from "../src/validate";
import type { Trip } from "../src/types";
import { fixtureIndex, mkLeg } from "./fixtures";

const index = fixtureIndex();

function mkTrip(legs: ReturnType<typeof mkLeg>[]): Trip {
  return {
    id: "trip-1",
    title: "Test trip",
    legs: legs as Trip["legs"],
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  };
}

describe("validateTrip", () => {
  it("clean chain produces no issues", () => {
    const t = mkTrip([
      mkLeg({ originIata: "YYZ", destIata: "ICN", depLocal: "2026-03-04T12:45", arrLocal: "2026-03-05T17:05" }),
      mkLeg({ originIata: "ICN", destIata: "KIX", depLocal: "2026-03-07T09:25", arrLocal: "2026-03-07T11:10" }),
    ]);
    expect(validateTrip(t, index)).toHaveLength(0);
  });

  it("flags a chain break when destinations do not line up", () => {
    const t = mkTrip([
      mkLeg({ originIata: "YYZ", destIata: "ICN", depLocal: "2026-03-04T12:45", arrLocal: "2026-03-05T17:05" }),
      mkLeg({ originIata: "KIX", destIata: "HND", depLocal: "2026-03-07T09:25", arrLocal: "2026-03-07T11:10" }),
    ]);
    const issues = validateTrip(t, index);
    expect(issues.map((i) => i.kind)).toContain("discontinuity");
  });

  it("flags arrival before departure", () => {
    const t = mkTrip([
      mkLeg({ originIata: "YYZ", destIata: "ICN", depLocal: "2026-03-05T17:05", arrLocal: "2026-03-04T12:45" }),
    ]);
    expect(validateTrip(t, index).map((i) => i.kind)).toContain("arrival-before-departure");
  });

  it("flags duplicate legs", () => {
    const leg = mkLeg({ originIata: "YYZ", destIata: "ICN", depLocal: "2026-03-04T12:45", arrLocal: "2026-03-05T17:05" });
    const t = mkTrip([leg, { ...leg, id: "leg-copy" }]);
    expect(validateTrip(t, index).map((i) => i.kind)).toContain("duplicate");
  });

  it("flags missing or malformed datetimes", () => {
    const t = mkTrip([
      mkLeg({ originIata: "YYZ", destIata: "ICN", depLocal: "2026-03-04T12:45", arrLocal: "17:05" }),
    ]);
    expect(validateTrip(t, index).map((i) => i.kind)).toContain("missing-fields");
  });

  it("flags unknown airport codes", () => {
    const t = mkTrip([
      mkLeg({ originIata: "ZZZ", destIata: "ICN", depLocal: "2026-03-04T12:45", arrLocal: "2026-03-05T17:05" }),
    ]);
    expect(validateTrip(t, index).map((i) => i.kind)).toContain("missing-fields");
  });
});

describe("tripSummary", () => {
  it("sums flight time, layover time, and groups costs by currency", () => {
    const t = mkTrip([
      mkLeg({
        originIata: "YYZ", destIata: "ICN", depLocal: "2026-03-04T12:45", arrLocal: "2026-03-05T17:05",
        price: 1250, currency: "CAD",
      }),
      mkLeg({
        originIata: "ICN", destIata: "KIX", depLocal: "2026-03-07T09:25", arrLocal: "2026-03-07T11:10",
        price: 142000, currency: "KRW",
      }),
    ]);
    const s = tripSummary(t, index);
    expect(s.legCount).toBe(2);
    expect(s.route).toEqual(["YYZ", "ICN", "KIX"]);
    // YYZ 12:45 EST -> ICN 17:05 KST next day = 14h20 = 860 min
    expect(s.totalFlightMinutes).toBe(860 + 105);
    // 17:05 Mar 5 -> 09:25 Mar 7 = 2420 min
    expect(s.totalLayoverMinutes).toBe(2420);
    expect(s.costByCurrency).toEqual({ CAD: 1250, KRW: 142000 });
    expect(s.issueCount).toBe(0);
  });
});
