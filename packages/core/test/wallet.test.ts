import { describe, expect, it } from "vitest";
import { buildBoardingPass, packPass, passManifest, passSerialNumber } from "../src/wallet";
import { sha1, utf8Decode, utf8Encode } from "../src/bytes";
import type { Trip } from "../src/types";
import { fixtureIndex, mkLeg } from "./fixtures";

const index = fixtureIndex();
const opts = { passTypeIdentifier: "pass.com.example.layover", teamIdentifier: "ABCDE12345", organizationName: "Layover" };

function mkTrip(legs: ReturnType<typeof mkLeg>[]): Trip {
  return { id: "trip/1", title: "Korea + Japan", legs, createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z" };
}

const leg = mkLeg({
  originIata: "YYZ",
  destIata: "ICN",
  depLocal: "2026-03-04T12:45",
  arrLocal: "2026-03-05T17:05",
  airline: "AC",
  flightNumber: "65",
  seat: "34K",
  bookingRef: "L8XK2M",
  terminal: "1",
});

describe("buildBoardingPass", () => {
  const built = buildBoardingPass(mkTrip([leg]), leg, index, opts);
  const pass = JSON.parse(built!.passJson);

  it("has every key Apple requires at the top level", () => {
    expect(pass.formatVersion).toBe(1);
    expect(pass.passTypeIdentifier).toBe("pass.com.example.layover");
    expect(pass.teamIdentifier).toBe("ABCDE12345");
    expect(pass.organizationName).toBe("Layover");
    expect(typeof pass.description).toBe("string");
    expect(pass.relevantDate).toBe("2026-03-04T17:45:00.000Z"); // 12:45 EST
    expect(Object.keys(pass).filter((k: string) => ["boardingPass", "coupon", "eventTicket", "storeCard", "generic"].includes(k))).toHaveLength(1);
  });

  it("lays the flight out like a boarding pass", () => {
    const bp = pass.boardingPass;
    expect(bp.transitType).toBe("air");
    expect(bp.headerFields).toEqual([{ key: "seat", label: "Seat", value: "34K" }]);
    expect(bp.primaryFields[0]).toEqual({ key: "origin", label: "YYZ Toronto", value: "12:45 PM" });
    expect(bp.primaryFields[1]).toMatchObject({ label: "ICN Seoul", value: "5:05 PM (+1d)", textAlignment: "PKTextAlignmentRight" });
    expect(bp.secondaryFields).toEqual([
      { key: "flight", label: "Flight", value: "AC65" },
      { key: "duration", label: "In air", value: "14h 20m" },
      { key: "trip", label: "Trip", value: "Korea + Japan" },
    ]);
    expect(bp.auxiliaryFields).toEqual([
      { key: "terminal", label: "Terminal", value: "1" },
      { key: "ref", label: "Booking ref", value: "L8XK2M" },
    ]);
    expect(bp.backFields.map((f: { key: string }) => f.key)).toEqual(["departs", "arrives", "duration", "trip", "route", "notice"]);
    // Apple's limits for a boarding pass
    expect(bp.headerFields.length).toBeLessThanOrEqual(3);
    expect(bp.primaryFields.length).toBeLessThanOrEqual(2);
    expect(bp.secondaryFields.length).toBeLessThanOrEqual(4);
    expect(bp.auxiliaryFields.length).toBeLessThanOrEqual(5);
    // every field has a non-empty value and a unique key within its row
    for (const row of ["headerFields", "primaryFields", "secondaryFields", "auxiliaryFields", "backFields"]) {
      const keys = bp[row].map((f: { key: string }) => f.key);
      expect(new Set(keys).size).toBe(keys.length);
      for (const f of bp[row]) expect(f.value.length).toBeGreaterThan(0);
    }
  });

  it("uses the day-shift header when there is no seat, and omits empty fields", () => {
    const bare = mkLeg({ originIata: "HND", destIata: "YYZ", depLocal: "2026-03-12T17:30", arrLocal: "2026-03-12T15:45", airline: "AC", flightNumber: "2" });
    const bp = JSON.parse(buildBoardingPass(mkTrip([bare]), bare, index, opts)!.passJson).boardingPass;
    expect(bp.headerFields).toEqual([]); // same local day, no seat: nothing to show
    expect(bp.auxiliaryFields).toEqual([]);
    expect(bp.primaryFields[1].value).toBe("3:45 PM");

    const fwd = mkLeg({ originIata: "YYZ", destIata: "ICN", depLocal: "2026-03-04T12:45", arrLocal: "2026-03-06T17:05" });
    const bp2 = JSON.parse(buildBoardingPass(mkTrip([fwd]), fwd, index, opts)!.passJson).boardingPass;
    expect(bp2.headerFields).toEqual([{ key: "shift", label: "Local arrival", value: "+2 day" }]);
  });

  it("refuses legs it cannot resolve", () => {
    expect(buildBoardingPass(mkTrip([leg]), { ...leg, originIata: "ZZZ" }, index, opts)).toBeNull();
    expect(buildBoardingPass(mkTrip([leg]), { ...leg, depLocal: "nope" }, index, opts)).toBeNull();
  });

  it("derives a filesystem- and serial-safe, stable serial number", () => {
    const a = passSerialNumber(mkTrip([leg]), leg);
    expect(a).toBe(passSerialNumber(mkTrip([leg]), leg));
    expect(a).toMatch(/^layover-[A-Za-z0-9-]+$/);
    expect(a.length).toBeLessThanOrEqual(160);
  });
});

describe("pass package", () => {
  it("manifest lists SHA-1 of every file except manifest and signature", () => {
    const files = { "pass.json": utf8Encode("{}"), "icon.png": Uint8Array.from([1, 2, 3]) };
    const manifest = passManifest(files);
    expect(JSON.parse(utf8Decode(manifest))).toEqual({
      "icon.png": sha1(Uint8Array.from([1, 2, 3])),
      "pass.json": sha1(utf8Encode("{}")),
    });
    expect(utf8Decode(manifest)).toContain(sha1(utf8Encode("{}")));
  });

  it("packs files, manifest and signature into a ZIP in that order", () => {
    const files = { "pass.json": utf8Encode("{}") };
    const sig = Uint8Array.from([0x30, 0x82]);
    const zip = packPass(files, sig);
    const names: string[] = [];
    let i = 0;
    while (zip[i] === 0x50 && zip[i + 1] === 0x4b && zip[i + 2] === 3 && zip[i + 3] === 4) {
      const nameLen = zip[i + 26]! | (zip[i + 27]! << 8);
      const size = new DataView(zip.buffer, zip.byteOffset + i + 18, 4).getUint32(0, true);
      names.push(utf8Decode(zip.slice(i + 30, i + 30 + nameLen)));
      i += 30 + nameLen + size;
    }
    expect(names).toEqual(["pass.json", "manifest.json", "signature"]);
  });
});
