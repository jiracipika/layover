import { describe, expect, it } from "vitest";
import { normalizeDraft, normalizedToLeg, parseDate, parsePrice, parseTime } from "../src/parse";
import { fixtureIndex } from "./fixtures";

const index = fixtureIndex();

describe("parseDate", () => {
  it("passes ISO dates through", () => {
    expect(parseDate("2026-03-04")).toBe("2026-03-04");
  });
  it("parses 'Mar 4, 2026'", () => {
    expect(parseDate("Mar 4, 2026")).toBe("2026-03-04");
  });
  it("parses '4 Mar 2026'", () => {
    expect(parseDate("4 Mar 2026")).toBe("2026-03-04");
  });
  it("infers a year for yearless dates (future-oriented)", () => {
    expect(parseDate("Mar 4")).toMatch(/^\d{4}-03-04$/);
  });
  it("parses M/D/YYYY and swaps when first part exceeds 12", () => {
    expect(parseDate("3/4/2026")).toBe("2026-03-04");
    expect(parseDate("25/12/2026")).toBe("2026-12-25");
  });
  it("returns null for garbage", () => {
    expect(parseDate("whenever")).toBeNull();
    expect(parseDate(null)).toBeNull();
  });
});

describe("parseTime", () => {
  it("parses 24h times", () => {
    expect(parseTime("09:25")).toBe("09:25");
    expect(parseTime("12:35")).toBe("12:35");
  });
  it("parses AM/PM", () => {
    expect(parseTime("2:05 PM")).toBe("14:05");
    expect(parseTime("12:05 am")).toBe("00:05");
    expect(parseTime("12:30 pm")).toBe("12:30");
  });
  it("parses compact digits", () => {
    expect(parseTime("1235")).toBe("12:35");
  });
  it("rejects junk", () => {
    expect(parseTime("morning")).toBeNull();
    expect(parseTime("25:99")).toBeNull();
  });
});

describe("parsePrice", () => {
  it("handles currency-prefixed amounts", () => {
    expect(parsePrice("CAD 1,234.56")).toBe(1234.56);
    expect(parsePrice("$98")).toBe(98);
    expect(parsePrice("31,000")).toBe(31000);
  });
  it("handles EU-style decimals", () => {
    expect(parsePrice("1.234,56")).toBe(1234.56);
  });
});

describe("normalizeDraft", () => {
  it("exact code match wins", () => {
    const n = normalizeDraft({ origin_code: "yyz", destination_code: "ICN", departure_date: "2026-03-04", departure_time: "12:45 PM" }, index);
    expect(n.originCode).toBe("YYZ");
    expect(n.destCode).toBe("ICN");
    expect(n.confidence.origin).toBe("exact");
    expect(n.confidence.when).toBe("exact");
    expect(n.time).toBe("12:45");
  });

  it("parses arrival date/time into arrDate/arrTime", () => {
    const n = normalizeDraft(
      { origin_code: "YYZ", destination_code: "ICN", departure_date: "2026-03-04", departure_time: "12:45", arrival_date: "Mar 5, 2026", arrival_time: "5:05 PM" },
      index,
    );
    expect(n.arrDate).toBe("2026-03-05");
    expect(n.arrTime).toBe("17:05");
    expect(n.confidence.whenArr).toBe("exact");
  });

  it("unique city resolves to its airport", () => {
    const n = normalizeDraft({ origin_city: "Toronto", destination_city: "Osaka" }, index);
    // Toronto -> YYZ (unique); Osaka -> KIX + ITM (ambiguous)
    expect(n.confidence.origin).toBe("resolved");
    expect(n.originCandidates[0]?.iata).toBe("YYZ");
    expect(n.confidence.dest).toBe("ambiguous");
    expect(n.destCandidates.map((a) => a.iata)).toEqual(["KIX", "ITM"]);
  });

  it("airline/flight number are cleaned", () => {
    const n = normalizeDraft({ airline: "Air Canada", flight_number: "AC 065" }, index);
    // "Air Canada" does not start with a 2-char code -> null airline; flight number prefix stripped
    expect(n.flightNumber).toBe("065");
    // flight number alone still counts as "resolved" identity
    expect(n.confidence.identity).toBe("resolved");
  });

  it("two-letter airline prefix extracts", () => {
    const n = normalizeDraft({ airline: "AC", flight_number: "065" }, index);
    expect(n.airline).toBe("AC");
    expect(n.confidence.identity).toBe("exact");
  });
});

describe("normalizedToLeg", () => {
  it("returns null when required fields are missing", () => {
    const n = normalizeDraft({ airline: "AC" }, index);
    expect(normalizedToLeg(n)).toBeNull();
  });

  it("builds a leg from resolved fields", () => {
    const n = normalizeDraft({ origin_code: "YYZ", destination_code: "ICN", departure_date: "2026-03-04", departure_time: "12:45" }, index);
    const leg = normalizedToLeg(n, { arrLocal: "2026-03-05T17:05" })!;
    expect(leg.originIata).toBe("YYZ");
    expect(leg.depLocal).toBe("2026-03-04T12:45");
    expect(leg.arrLocal).toBe("2026-03-05T17:05");
    expect(leg.source).toBe("screenshot");
  });
});
