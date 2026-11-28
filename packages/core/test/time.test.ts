import { describe, expect, it } from "vitest";
import { formatDuration, icsUtc, localDateKey, tzOffsetMs, zonedTimeToUtc } from "../src/time";

describe("zonedTimeToUtc", () => {
  it("converts winter wall time in Toronto (EST, UTC-5)", () => {
    const d = zonedTimeToUtc("2026-03-04T12:45", "America/Toronto");
    expect(d.toISOString()).toBe("2026-03-04T17:45:00.000Z");
  });

  it("converts summer wall time in Toronto (EDT, UTC-4, DST in effect)", () => {
    const d = zonedTimeToUtc("2026-07-15T12:45", "America/Toronto");
    expect(d.toISOString()).toBe("2026-07-15T16:45:00.000Z");
  });

  it("converts Seoul wall time (UTC+9)", () => {
    const d = zonedTimeToUtc("2026-03-05T17:05", "Asia/Seoul");
    expect(d.toISOString()).toBe("2026-03-05T08:05:00.000Z");
  });

  it("handles a tz with no DST", () => {
    const d = zonedTimeToUtc("2026-03-07T09:25", "Asia/Tokyo");
    expect(d.toISOString()).toBe("2026-03-07T00:25:00.000Z");
  });

  it("throws on garbage input", () => {
    expect(() => zonedTimeToUtc("not-a-date", "Asia/Tokyo")).toThrow();
  });
});

describe("tzOffsetMs", () => {
  it("returns -5h for Toronto in March before DST", () => {
    expect(tzOffsetMs(new Date("2026-03-04T17:45:00Z"), "America/Toronto")).toBe(-5 * 3600_000);
  });
  it("returns +9h for Seoul", () => {
    expect(tzOffsetMs(new Date("2026-03-05T08:05:00Z"), "Asia/Seoul")).toBe(9 * 3600_000);
  });
});

describe("localDateKey", () => {
  it("maps a UTC instant to the local calendar day", () => {
    // 2026-03-04T23:30Z is 18:30 on Mar 4 in Toronto
    expect(localDateKey(new Date("2026-03-04T23:30:00Z"), "America/Toronto")).toBe("2026-03-04");
    // 2026-03-04T23:30Z is 08:30 on Mar 5 in Tokyo
    expect(localDateKey(new Date("2026-03-04T23:30:00Z"), "Asia/Tokyo")).toBe("2026-03-05");
  });
});

describe("formatDuration", () => {
  it("formats minutes", () => {
    expect(formatDuration(860)).toBe("14h 20m");
    expect(formatDuration(45)).toBe("45m");
    expect(formatDuration(0)).toBe("0m");
    expect(formatDuration(-30)).toBe("-30m");
  });
});

describe("icsUtc", () => {
  it("formats a UTC basic string", () => {
    expect(icsUtc(new Date("2026-03-04T17:45:00Z"))).toBe("20260304T174500Z");
  });
});
