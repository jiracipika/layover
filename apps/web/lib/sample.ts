import type { FlightLeg } from "@layover/core";
import { newId } from "./store";

/**
 * Demo trip matching the classic "two one-way tickets" scenario:
 * Toronto -> Seoul (one booking), then Seoul -> Osaka -> Tokyo -> Toronto
 * on separate tickets, with stopovers and a same-day reverse-timezone arrival.
 */
export function sampleLegs(): FlightLeg[] {
  return [
    {
      id: newId(),
      originIata: "YYZ",
      destIata: "ICN",
      airline: "AC",
      flightNumber: "65",
      depLocal: "2026-03-04T12:45",
      arrLocal: "2026-03-05T17:05",
      terminal: "1",
      seat: "34K",
      bookingRef: "L8XK2M",
      price: 1250,
      currency: "CAD",
      source: "manual",
    },
    {
      id: newId(),
      originIata: "ICN",
      destIata: "KIX",
      airline: "JL",
      flightNumber: "16",
      depLocal: "2026-03-07T09:25",
      arrLocal: "2026-03-07T11:10",
      terminal: "1",
      bookingRef: "JP7Q4N",
      price: 142000,
      currency: "KRW",
      source: "manual",
    },
    {
      id: newId(),
      originIata: "KIX",
      destIata: "HND",
      airline: "NH",
      flightNumber: "38",
      depLocal: "2026-03-10T10:00",
      arrLocal: "2026-03-10T11:15",
      terminal: "1",
      bookingRef: "NH8T3W",
      price: 31000,
      currency: "JPY",
      source: "manual",
    },
    {
      id: newId(),
      originIata: "HND",
      destIata: "YYZ",
      airline: "AC",
      flightNumber: "2",
      depLocal: "2026-03-12T17:30",
      arrLocal: "2026-03-12T15:45",
      terminal: "3",
      seat: "12A",
      bookingRef: "L8XK2M",
      price: 1180,
      currency: "CAD",
      source: "manual",
    },
  ];
}
