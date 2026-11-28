import { describe, expect, it } from "vitest";
import { computeLayover, computeLayovers } from "../src/layover";
import { fixtureIndex, mkLeg } from "./fixtures";

const index = fixtureIndex();

describe("computeLayover", () => {
  it("comfortable same-airport connection: no warnings except stopover semantics", () => {
    const a = mkLeg({ originIata: "YYZ", destIata: "ICN", depLocal: "2026-03-04T12:45", arrLocal: "2026-03-05T17:05" });
    const b = mkLeg({ originIata: "ICN", destIata: "KIX", depLocal: "2026-03-05T19:30", arrLocal: "2026-03-05T21:15" });
    const l = computeLayover(a, b, index)!;
    expect(l.minutes).toBe(145); // 17:05 KST -> 19:30 KST
    expect(l.city).toBe("Seoul");
    expect(l.overnight).toBe(false);
    expect(l.warnings).toHaveLength(0);
    expect(l.tzShiftHours).toBe(0);
  });

  it("flags a stopover when the gap exceeds 24h", () => {
    const a = mkLeg({ originIata: "YYZ", destIata: "ICN", depLocal: "2026-03-04T12:45", arrLocal: "2026-03-05T17:05" });
    const b = mkLeg({ originIata: "ICN", destIata: "KIX", depLocal: "2026-03-07T09:25", arrLocal: "2026-03-07T11:10" });
    const l = computeLayover(a, b, index)!;
    expect(l.minutes).toBe(2420);
    expect(l.overnight).toBe(true);
    expect(l.warnings.map((w) => w.kind)).toContain("stopover");
  });

  it("flags a tight domestic connection below the 45 min heuristic", () => {
    const a = mkLeg({ originIata: "JFK", destIata: "LAX", depLocal: "2026-03-04T08:00", arrLocal: "2026-03-04T11:00" });
    const b = mkLeg({ originIata: "LAX", destIata: "JFK", depLocal: "2026-03-04T11:30", arrLocal: "2026-03-04T19:45" });
    const l = computeLayover(a, b, index)!;
    expect(l.minutes).toBe(30);
    expect(l.warnings.map((w) => w.kind)).toContain("tight");
  });

  it("does not flag a 3h domestic connection", () => {
    const a = mkLeg({ originIata: "JFK", destIata: "LAX", depLocal: "2026-03-04T08:00", arrLocal: "2026-03-04T11:00" });
    const b = mkLeg({ originIata: "LAX", destIata: "HND", depLocal: "2026-03-04T14:00", arrLocal: "2026-03-05T17:30" });
    const l = computeLayover(a, b, index)!;
    expect(l.minutes).toBe(180);
    expect(l.warnings.map((w) => w.kind)).not.toContain("tight");
  });

  it("detects a same-city self-transfer (NRT arrival, HND departure)", () => {
    const a = mkLeg({ originIata: "JFK", destIata: "NRT", depLocal: "2026-03-04T09:00", arrLocal: "2026-03-05T12:30" });
    const b = mkLeg({ originIata: "HND", destIata: "KIX", depLocal: "2026-03-05T16:00", arrLocal: "2026-03-05T17:25" });
    const l = computeLayover(a, b, index)!;
    expect(l.minutes).toBe(210);
    expect(l.warnings.map((w) => w.kind)).toContain("city-transfer");
  });

  it("detects a broken chain between distant airports", () => {
    const a = mkLeg({ originIata: "JFK", destIata: "NRT", depLocal: "2026-03-04T09:00", arrLocal: "2026-03-05T12:30" });
    const b = mkLeg({ originIata: "KIX", destIata: "HND", depLocal: "2026-03-05T18:00", arrLocal: "2026-03-05T19:15" });
    const l = computeLayover(a, b, index)!;
    // NRT -> KIX is ~ 530 km
    expect(l.warnings.map((w) => w.kind)).toContain("gap");
  });

  it("flags an impossible connection when departure precedes arrival", () => {
    const a = mkLeg({ originIata: "YYZ", destIata: "ICN", depLocal: "2026-03-04T12:45", arrLocal: "2026-03-05T17:05" });
    const b = mkLeg({ originIata: "ICN", destIata: "KIX", depLocal: "2026-03-05T10:00", arrLocal: "2026-03-05T11:45" });
    const l = computeLayover(a, b, index)!;
    expect(l.minutes).toBeLessThan(0);
    expect(l.warnings.map((w) => w.kind)).toContain("impossible");
  });

  it("computes clock shift between arrival and departure timezones", () => {
    const a = mkLeg({ originIata: "LAX", destIata: "JFK", depLocal: "2026-03-04T08:00", arrLocal: "2026-03-04T16:30" });
    const b = mkLeg({ originIata: "JFK", destIata: "LAX", depLocal: "2026-03-04T19:00", arrLocal: "2026-03-04T21:45" });
    const l = computeLayover(a, b, index)!;
    // arrival local UTC-5 (EDT starts Mar 8), departure local UTC-5 -> shift 0? No:
    // both EDT in March 4? EDT starts Mar 8 2026, so both are EST (UTC-5). Shift = 0.
    expect(l.tzShiftHours).toBe(0);
    expect(l.minutes).toBe(150);
  });

  it("returns null when an airport is unknown to the index", () => {
    const a = mkLeg({ originIata: "YYZ", destIata: "XXX", depLocal: "2026-03-04T12:45", arrLocal: "2026-03-05T17:05" });
    const b = mkLeg({ originIata: "XXX", destIata: "KIX", depLocal: "2026-03-05T19:30", arrLocal: "2026-03-05T21:15" });
    expect(computeLayover(a, b, index)).toBeNull();
  });

  it("computeLayovers walks every consecutive pair", () => {
    const l1 = mkLeg({ originIata: "YYZ", destIata: "ICN", depLocal: "2026-03-04T12:45", arrLocal: "2026-03-05T17:05" });
    const l2 = mkLeg({ originIata: "ICN", destIata: "KIX", depLocal: "2026-03-05T19:30", arrLocal: "2026-03-05T21:15" });
    const l3 = mkLeg({ originIata: "KIX", destIata: "HND", depLocal: "2026-03-06T10:00", arrLocal: "2026-03-06T11:15" });
    const ls = computeLayovers([l1, l2, l3], index);
    expect(ls).toHaveLength(2);
  });
});
