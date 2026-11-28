import { describe, expect, it } from "vitest";
import { AirlineIndex, parseFlightNumber, type Airline } from "../src/airlines";

const FIXTURES: Airline[] = [
  { iata: "AC", icao: "ACA", name: "Air Canada", country: "Canada" },
  { iata: "JL", icao: "JAL", name: "Japan Airlines", country: "Japan" },
  { iata: "UA", icao: "UAL", name: "United Airlines", country: "United States" },
  { icao: "FOX", name: "Owl Carrier", country: "Nowhere" }, // ICAO-only airline
];

const index = new AirlineIndex(FIXTURES);

describe("parseFlightNumber", () => {
  it("splits IATA-prefixed numbers", () => {
    expect(parseFlightNumber("AC65")).toEqual({ airline: "AC", number: "65" });
    expect(parseFlightNumber("AC 65")).toEqual({ airline: "AC", number: "65" });
    expect(parseFlightNumber("ac-065")).toEqual({ airline: "AC", number: "065" });
  });
  it("prefers IATA over ICAO prefixes", () => {
    expect(parseFlightNumber("ACA65")).toEqual({ airline: "ACA", number: "65" });
  });
  it("handles bare numbers and single-letter prefixes", () => {
    expect(parseFlightNumber("65")).toEqual({ airline: null, number: "65" });
    expect(parseFlightNumber("B65")).toEqual({ airline: "B6", number: "5" });
  });
  it("rejects junk", () => {
    expect(parseFlightNumber("AC")).toEqual(null);
    expect(parseFlightNumber("")).toEqual(null);
    expect(parseFlightNumber("flight twelve")).toEqual(null);
  });
});

describe("AirlineIndex", () => {
  it("resolves by IATA and ICAO", () => {
    expect(index.get("AC")?.name).toBe("Air Canada");
    expect(index.get("ACA")?.name).toBe("Air Canada");
    expect(index.get("JL")?.name).toBe("Japan Airlines");
    expect(index.get("ZZ")).toBeUndefined();
  });

  it("searches by code prefix and name", () => {
    expect(index.search("AC")[0]?.name).toBe("Air Canada");
    expect(index.search("United")[0]?.name).toBe("United Airlines");
    expect(index.search("Jap")[0]?.name).toBe("Japan Airlines");
  });

  it("builds ICAO callsigns with leading zeros stripped", () => {
    expect(index.callsignFor("AC", "065")).toBe("ACA65");
    expect(index.callsignFor("AC", "65")).toBe("ACA65");
    expect(index.callsignFor("ACA", "65")).toBe("ACA65");
  });

  it("returns null for unknown airlines or malformed numbers", () => {
    expect(index.callsignFor("ZZ", "65")).toBeNull();
    expect(index.callsignFor("AC", "abc")).toBeNull();
  });

  it("supports ICAO-only airlines", () => {
    expect(index.get("FOX")?.name).toBe("Owl Carrier");
    expect(index.callsignFor("FOX", "12")).toBe("FOX12");
  });
});
