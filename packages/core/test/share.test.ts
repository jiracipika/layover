import { describe, expect, it } from "vitest";
import {
  decodeTripShare,
  decodeTripShareAsync,
  encodeTripShare,
  tripFromShareHash,
  tripFromShareHashAsync,
  tripShareUrl,
  tripShareUrlAsync,
} from "../src/share";
import type { Trip } from "../src/types";
import { fixtureIndex, mkLeg } from "./fixtures";
import { legDayShift, nightsPerStop } from "../src/itinerary";

const index = fixtureIndex();

function mkTrip(legs: ReturnType<typeof mkLeg>[], extra: Partial<Trip> = {}): Trip {
  return {
    id: "trip-1",
    title: "Korea + Japan",
    legs,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
    ...extra,
  };
}

describe("share links", () => {
  it("round-trips through the deflated form and is markedly shorter", async () => {
    const t = mkTrip(
      [
        mkLeg({ originIata: "YYZ", destIata: "ICN", depLocal: "2026-03-04T12:45", arrLocal: "2026-03-05T17:05", airline: "AC", flightNumber: "65", seat: "34K", price: 1250, currency: "CAD" }),
        mkLeg({ originIata: "ICN", destIata: "KIX", depLocal: "2026-03-07T09:25", arrLocal: "2026-03-07T11:10", airline: "JL", flightNumber: "16" }),
        mkLeg({ originIata: "KIX", destIata: "HND", depLocal: "2026-03-10T10:00", arrLocal: "2026-03-10T11:15", airline: "NH", flightNumber: "38" }),
      ],
      { title: "Korea + Japan" },
    );
    const url = await tripShareUrlAsync("https://layover.example", t);
    expect(url).toMatch(/^https:\/\/layover\.example\/share#t2\.[A-Za-z0-9_-]+$/);
    expect(url!.length).toBeLessThan(tripShareUrl("https://layover.example", t).length * 0.6);
    expect(await tripFromShareHashAsync(new URL(url!).hash)).toEqual(t);
    // the async decoder still reads the plain form
    expect(await tripFromShareHashAsync(`#${encodeTripShare(t)}`)).toEqual(t);
  });

  it("rejects broken deflated payloads", async () => {
    expect(await decodeTripShareAsync("t2.not*base64")).toBeNull();
    expect(await decodeTripShareAsync("t2.aGVsbG8")).toBeNull(); // not deflate data
    expect(await decodeTripShareAsync("t9.eyJpZCI6IjEifQ")).toBeNull(); // unknown version
    expect(await decodeTripShareAsync("t1.aGVsbG8")).toBeNull(); // plain form, not JSON
  });
  const trip = mkTrip([
    mkLeg({ originIata: "YYZ", destIata: "ICN", depLocal: "2026-03-04T12:45", arrLocal: "2026-03-05T17:05", airline: "AC", flightNumber: "65", seat: "34K", price: 1250, currency: "CAD" }),
  ]);

  it("round-trips a trip through the URL fragment", () => {
    const url = tripShareUrl("https://layover.example", trip);
    expect(url.startsWith("https://layover.example/share#t1.")).toBe(true);
    expect(url).toMatch(/^[A-Za-z0-9:/._#-]+$/); // nothing that needs percent-encoding
    const back = tripFromShareHash(new URL(url).hash);
    expect(back).toEqual(trip);
  });

  it("round-trips non-ASCII titles and notes", () => {
    const t = mkTrip([mkLeg({ originIata: "YYZ", destIata: "ICN", depLocal: "2026-03-04T12:45", arrLocal: "2026-03-05T17:05", notes: "Aeroplan + \uacc4\uc0c8 \u7a7a\u6e2f" })], { title: "S\u00e9oul \u2013 \u014csaka \u2713" });
    expect(tripFromShareHash(`#${encodeTripShare(t)}`)).toEqual(t);
  });

  it("rejects malformed, mis-tagged and non-JSON payloads", () => {
    expect(decodeTripShare("")).toBeNull();
    expect(decodeTripShare("t2.eyJpZCI6IjEifQ")).toBeNull(); // unknown version
    expect(decodeTripShare("t1.not base64!")).toBeNull();
    expect(tripFromShareHash("")).toBeNull();
    expect(tripFromShareHash("#t1.////")).toBeNull();
    expect(tripFromShareHash("#t1.aGVsbG8")).toBeNull(); // JSON but not an object
  });

  it("rejects a leg with bad airports or dates instead of repairing it", () => {
    const b64 = (o: unknown) => `t1.${Buffer.from(JSON.stringify(o)).toString("base64url")}`;
    expect(decodeTripShare(b64({ id: "x", legs: [{ id: "a", originIata: "YY", destIata: "ICN", depLocal: "2026-03-04T12:45", arrLocal: "2026-03-05T17:05" }] }))).toBeNull();
    expect(decodeTripShare(b64({ id: "x", legs: [{ id: "a", originIata: "YYZ", destIata: "ICN", depLocal: "tomorrow", arrLocal: "2026-03-05T17:05" }] }))).toBeNull();
    expect(decodeTripShare(b64({ id: "x", legs: ["nope"] }))).toBeNull();
    expect(decodeTripShare(b64({ legs: [] }))).toBeNull(); // no id
  });

  it("normalises untrusted field types", () => {
    const decoded = decodeTripShare(
      `t1.${Buffer.from(
        JSON.stringify({
          id: "x",
          title: 123,
          legs: [
            {
              id: "a",
              originIata: "yyz",
              destIata: "ICN",
              depLocal: "2026-03-04T12:45",
              arrLocal: "2026-03-05T17:05",
              price: "lots",
              currency: "cad!",
              airline: "ac",
              notes: "<script>alert(1)</script>",
            },
          ],
        }),
      ).toString("base64url")}`,
    );
    expect(decoded?.title).toBe("Shared trip");
    expect(decoded?.legs[0]).toEqual({
      id: "a",
      originIata: "YYZ",
      destIata: "ICN",
      depLocal: "2026-03-04T12:45",
      arrLocal: "2026-03-05T17:05",
      source: "import",
      airline: "AC",
      currency: "CAD",
      notes: "<script>alert(1)</script>", // kept as text; React escapes it on render
    });
  });
});

describe("legDayShift", () => {
  it("counts local calendar days crossed", () => {
    expect(legDayShift(mkLeg({ originIata: "YYZ", destIata: "ICN", depLocal: "2026-03-04T12:45", arrLocal: "2026-03-05T17:05" }))).toBe(1);
    expect(legDayShift(mkLeg({ originIata: "YYZ", destIata: "ICN", depLocal: "2026-03-04T12:45", arrLocal: "2026-03-03T23:30" }))).toBe(-1);
    expect(legDayShift(mkLeg({ originIata: "HND", destIata: "YYZ", depLocal: "2026-03-12T17:30", arrLocal: "2026-03-12T15:45" }))).toBe(0);
    expect(legDayShift(mkLeg({ originIata: "HND", destIata: "YYZ", depLocal: "bad", arrLocal: "2026-03-12T15:45" }))).toBeNull();
  });
});

describe("nightsPerStop", () => {
  it("counts local midnights per city and merges same-city airports", () => {
    const [a, b, c, d] = [
      mkLeg({ originIata: "YYZ", destIata: "ICN", depLocal: "2026-03-04T12:45", arrLocal: "2026-03-05T17:05" }),
      mkLeg({ originIata: "GMP", destIata: "KIX", depLocal: "2026-03-08T09:25", arrLocal: "2026-03-08T11:10" }), // Seoul via Gimpo
      mkLeg({ originIata: "KIX", destIata: "HND", depLocal: "2026-03-10T10:00", arrLocal: "2026-03-10T11:15" }),
      mkLeg({ originIata: "HND", destIata: "YYZ", depLocal: "2026-03-12T17:30", arrLocal: "2026-03-12T15:45" }),
    ];
    expect(nightsPerStop(mkTrip([a, b, c, d]), index)).toEqual([
      { iata: "ICN", city: "Seoul", country: "South Korea", nights: 3, arriveLegId: a.id, departLegId: b.id },
      { iata: "KIX", city: "Osaka", country: "Japan", nights: 2, arriveLegId: b.id, departLegId: c.id },
      { iata: "HND", city: "Tokyo", country: "Japan", nights: 2, arriveLegId: c.id, departLegId: d.id },
    ]);
  });

  it("merges a same-city airport change into one stay", () => {
    // Three nights in Seoul split across Incheon and Gimpo: land ICN, hop GMP->ICN, leave ICN
    const [a, b, c] = [
      mkLeg({ originIata: "YYZ", destIata: "ICN", depLocal: "2026-03-04T12:45", arrLocal: "2026-03-05T17:05" }),
      mkLeg({ originIata: "GMP", destIata: "ICN", depLocal: "2026-03-07T09:25", arrLocal: "2026-03-07T10:10" }),
      mkLeg({ originIata: "ICN", destIata: "KIX", depLocal: "2026-03-08T09:25", arrLocal: "2026-03-08T11:10" }),
    ];
    expect(nightsPerStop(mkTrip([a, b, c]), index)).toEqual([
      { iata: "ICN", city: "Seoul", country: "South Korea", nights: 3, arriveLegId: a.id, departLegId: c.id },
    ]);
  });

  it("returns nothing for a single flight or a broken chain", () => {
    expect(nightsPerStop(mkTrip([mkLeg({ originIata: "YYZ", destIata: "ICN", depLocal: "2026-03-04T12:45", arrLocal: "2026-03-05T17:05" })]), index)).toEqual([]);
    // Land in Seoul, next flight leaves New York: not a hotel night, a missing leg
    expect(
      nightsPerStop(
        mkTrip([
          mkLeg({ originIata: "YYZ", destIata: "ICN", depLocal: "2026-03-04T12:45", arrLocal: "2026-03-05T17:05" }),
          mkLeg({ originIata: "JFK", destIata: "LAX", depLocal: "2026-03-06T09:00", arrLocal: "2026-03-06T12:00" }),
        ]),
        index,
      ),
    ).toEqual([]);
  });

  it("clamps an impossible connection to zero nights", () => {
    const trip = mkTrip([
      mkLeg({ originIata: "YYZ", destIata: "ICN", depLocal: "2026-03-04T12:45", arrLocal: "2026-03-05T17:05" }),
      mkLeg({ originIata: "ICN", destIata: "KIX", depLocal: "2026-03-04T09:25", arrLocal: "2026-03-04T11:10" }),
    ]);
    expect(nightsPerStop(trip, index).map((s) => s.nights)).toEqual([0]);
  });
});
