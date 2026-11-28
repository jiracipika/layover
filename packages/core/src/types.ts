export type LegSource = "manual" | "screenshot" | "import";

export interface Airport {
  iata: string;
  icao?: string;
  name: string;
  city: string;
  country: string;
  /** IANA timezone, e.g. "America/Toronto" */
  tz: string;
  lat: number;
  lon: number;
}

export interface FlightLeg {
  id: string;
  originIata: string;
  destIata: string;
  /** Airline IATA code, e.g. "AC" */
  airline?: string;
  /** Flight number without airline prefix, e.g. "65"; combined key is airline+flightNumber */
  flightNumber?: string;
  /** Local wall-clock at origin, ISO-like "2026-03-04T12:35:00" (no offset) */
  depLocal: string;
  /** Local wall-clock at destination, may be on a different calendar day */
  arrLocal: string;
  terminal?: string;
  gate?: string;
  bookingRef?: string;
  seat?: string;
  price?: number;
  currency?: string;
  notes?: string;
  source: LegSource;
}

export interface Trip {
  id: string;
  title: string;
  travelers?: string[];
  /** Ordered legs; index 0 is the first flight of the trip */
  legs: FlightLeg[];
  createdAt: string;
  updatedAt: string;
}

export type LayoverWarningKind =
  | "impossible"
  | "tight"
  | "overnight"
  | "long"
  | "stopover"
  | "city-transfer"
  | "gap";

export interface LayoverWarning {
  kind: LayoverWarningKind;
  message: string;
}

export interface Layover {
  fromLegId: string;
  toLegId: string;
  /** Minutes between arrival (leg A) and departure (leg B). Negative = impossible. */
  minutes: number;
  /** Departure is on a later local calendar day than arrival */
  overnight: boolean;
  /** City where the layover happens (arrival airport of leg A) */
  city?: string;
  /** How many hours the clock shifts between arrival and departure */
  tzShiftHours: number;
  warnings: LayoverWarning[];
}

export type TripIssueKind =
  | "discontinuity"
  | "missing-fields"
  | "bad-datetime"
  | "duplicate"
  | "arrival-before-departure";

export interface TripIssue {
  kind: TripIssueKind;
  legId?: string;
  message: string;
}

export interface TripSummary {
  legCount: number;
  route: string[];
  /** Total airborne time in minutes (sum of leg durations) */
  totalFlightMinutes: number;
  /** Total ground time between legs in minutes */
  totalLayoverMinutes: number;
  /** Costs grouped by currency, e.g. { CAD: 2470, JPY: 31000 } */
  costByCurrency: Record<string, number>;
  warningCount: number;
  issueCount: number;
}
