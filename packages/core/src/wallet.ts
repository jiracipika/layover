import type { FlightLeg, Trip } from "./types";
import type { AirportIndex } from "./airports";
import { legArrUtc, legDepUtc, legDurationMinutes } from "./layover";
import { formatDuration, formatLocal, formatTime, tzAbbrev } from "./time";
import { buildZip, sha1, utf8Encode, type ZipEntry } from "./bytes";
import { legDayShift } from "./itinerary";

/**
 * Apple Wallet pass assembly. Everything here is deterministic and depends
 * only on the trip; the PKCS#7 signature over the manifest needs Apple
 * certificates and lives on the server (apps/web/lib/pkpass.ts).
 */

export interface PassOptions {
  /** e.g. "pass.com.example.layover"; must match the signing certificate. */
  passTypeIdentifier: string;
  /** Apple Developer Team ID; must match the signing certificate. */
  teamIdentifier: string;
  organizationName: string;
}

export interface BoardingPass {
  /** pass.json as a string. */
  passJson: string;
  serialNumber: string;
}

/** Stable serial number so re-adding the same flight updates rather than duplicates. */
export function passSerialNumber(trip: Trip, leg: FlightLeg): string {
  const clean = (s: string) => s.replace(/[^A-Za-z0-9-]/g, "-").slice(0, 64);
  return `layover-${clean(trip.id)}-${clean(leg.id)}`;
}

interface PassField {
  key: string;
  label: string;
  value: string;
  textAlignment?: string;
}

function field(key: string, label: string, value: string | undefined): PassField | null {
  return value ? { key, label, value } : null;
}

/** Returns null when the leg cannot be resolved (unknown airport or bad times). */
export function buildBoardingPass(
  trip: Trip,
  leg: FlightLeg,
  index: AirportIndex,
  opts: PassOptions,
): BoardingPass | null {
  const origin = index.get(leg.originIata);
  const dest = index.get(leg.destIata);
  if (!origin || !dest) return null;
  let dep: Date;
  let arr: Date;
  try {
    dep = legDepUtc(leg, index);
    arr = legArrUtc(leg, index);
  } catch {
    return null;
  }
  const duration = formatDuration(legDurationMinutes(leg, index));
  const shift = legDayShift(leg) ?? 0;
  const flight = `${leg.airline ?? ""}${leg.flightNumber ?? ""}`.trim();
  const serialNumber = passSerialNumber(trip, leg);
  const destTime = `${formatTime(arr, dest.tz)}${shift > 0 ? ` (+${shift}d)` : shift < 0 ? ` (${shift}d)` : ""}`;

  const header = leg.seat
    ? field("seat", "Seat", leg.seat)
    : shift !== 0
      ? field("shift", "Local arrival", shift > 0 ? `+${shift} day` : `${shift} day`)
      : null;

  const auxiliary = [
    field("terminal", "Terminal", leg.terminal),
    field("gate", "Gate", leg.gate),
    field("ref", "Booking ref", leg.bookingRef),
  ].filter(Boolean);

  const back = [
    field("departs", "Departs", `${formatLocal(dep, origin.tz)} ${tzAbbrev(dep, origin.tz)}`),
    field("arrives", "Arrives", `${formatLocal(arr, dest.tz)} ${tzAbbrev(arr, dest.tz)}`),
    field("duration", "Duration", duration),
    field("trip", "Trip", trip.title),
    field("route", "Route", trip.legs.map((l) => l.originIata).concat(trip.legs.at(-1)?.destIata ?? []).join(" > ") || undefined),
    field(
      "notice",
      "Not a boarding pass",
      flight
        ? `Added from Layover. Check in with the airline for ${flight} to get your real boarding pass.`
        : "Added from Layover. Check in with your airline to get your real boarding pass.",
    ),
  ].filter(Boolean);

  const pass = {
    formatVersion: 1,
    passTypeIdentifier: opts.passTypeIdentifier,
    serialNumber,
    teamIdentifier: opts.teamIdentifier,
    organizationName: opts.organizationName,
    description: `${flight || "Flight"} ${leg.originIata} to ${leg.destIata}${shift ? `, arriving ${shift > 0 ? "+" : ""}${shift} day` : ""}`,
    label: `${leg.originIata} to ${leg.destIata}`,
    relevantDate: dep.toISOString(),
    foregroundColor: "rgb(22, 35, 58)",
    backgroundColor: "rgb(250, 247, 240)",
    boardingPass: {
      transitType: "air",
      headerFields: header ? [header] : [],
      primaryFields: [
        { key: "origin", label: `${leg.originIata} ${origin.city}`, value: formatTime(dep, origin.tz) },
        {
          key: "destination",
          label: `${leg.destIata} ${dest.city}`,
          value: destTime,
          textAlignment: "PKTextAlignmentRight",
        },
      ],
      secondaryFields: [
        field("flight", "Flight", flight),
        field("duration", "In air", duration),
        field("trip", "Trip", trip.title),
      ].filter(Boolean),
      auxiliaryFields: auxiliary,
      backFields: back,
    },
  };

  return { passJson: JSON.stringify(pass), serialNumber };
}

/** manifest.json: SHA-1 (hex) of every file in the pass, as Apple requires. */
export function passManifest(files: Record<string, Uint8Array>): Uint8Array {
  const hashes: Record<string, string> = {};
  for (const name of Object.keys(files).sort()) hashes[name] = sha1(files[name]!);
  return utf8Encode(JSON.stringify(hashes, null, 2));
}

/** The .pkpass file: a ZIP of the pass files, manifest.json, and the signature. */
export function packPass(files: Record<string, Uint8Array>, signature: Uint8Array): Uint8Array {
  const entries: ZipEntry[] = [
    ...Object.keys(files).sort().map((name) => ({ name, data: files[name]! })),
    { name: "manifest.json", data: passManifest(files) },
    { name: "signature", data: signature },
  ];
  return buildZip(entries);
}
