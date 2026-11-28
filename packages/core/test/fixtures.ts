import type { Airport, FlightLeg } from "../src/types";
import { AirportIndex } from "../src/airports";

/** Small deterministic airport set covering city-transfer and gap scenarios. */
export const FIXTURE_AIRPORTS: Airport[] = [
  { iata: "YYZ", icao: "CYYZ", name: "Toronto Pearson International", city: "Toronto", country: "Canada", tz: "America/Toronto", lat: 43.677, lon: -79.63 },
  { iata: "ICN", icao: "RKSI", name: "Incheon International", city: "Seoul", country: "South Korea", tz: "Asia/Seoul", lat: 37.469, lon: 126.451 },
  { iata: "GMP", icao: "RKSS", name: "Gimpo International", city: "Seoul", country: "South Korea", tz: "Asia/Seoul", lat: 37.558, lon: 126.791 },
  { iata: "KIX", icao: "RJBB", name: "Kansai International", city: "Osaka", country: "Japan", tz: "Asia/Tokyo", lat: 34.435, lon: 135.244 },
  { iata: "ITM", icao: "RJOO", name: "Osaka International (Itami)", city: "Osaka", country: "Japan", tz: "Asia/Tokyo", lat: 34.786, lon: 135.438 },
  { iata: "HND", icao: "RJTT", name: "Tokyo Haneda", city: "Tokyo", country: "Japan", tz: "Asia/Tokyo", lat: 35.549, lon: 139.78 },
  { iata: "NRT", icao: "RJAA", name: "Narita International", city: "Tokyo", country: "Japan", tz: "Asia/Tokyo", lat: 35.772, lon: 140.393 },
  { iata: "JFK", icao: "KJFK", name: "John F. Kennedy International", city: "New York", country: "United States", tz: "America/New_York", lat: 40.641, lon: -73.778 },
  { iata: "LAX", icao: "KLAX", name: "Los Angeles International", city: "Los Angeles", country: "United States", tz: "America/Los_Angeles", lat: 33.942, lon: -118.408 },
];

let counter = 0;
export function mkLeg(p: Partial<FlightLeg> & Pick<FlightLeg, "originIata" | "destIata" | "depLocal" | "arrLocal">): FlightLeg {
  counter += 1;
  return {
    id: `leg-${counter}`,
    source: "manual",
    ...p,
  };
}

export function fixtureIndex(): AirportIndex {
  return new AirportIndex(FIXTURE_AIRPORTS);
}
