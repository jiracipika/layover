"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { Trip } from "@layover/core";
import {
  formatLocal,
  legArrUtc,
  legDepUtc,
  sharedAirportIndex,
  tripFromShareHashAsync,
  type AirportIndex,
} from "@layover/core";
import { useTrips } from "@/lib/store";

type State = { status: "loading" } | { status: "invalid" } | { status: "ready"; trip: Trip };

/** Landing page for a share link: previews the trip and offers to save it. */
export default function SharePage() {
  const store = useTrips();
  const router = useRouter();
  const index = useMemo(() => sharedAirportIndex(), []);
  const [state, setState] = useState<State>({ status: "loading" });

  useEffect(() => {
    let on = true;
    void tripFromShareHashAsync(window.location.hash).then((trip) => {
      if (on) setState(trip ? { status: "ready", trip } : { status: "invalid" });
    });
    return () => {
      on = false;
    };
  }, []);

  if (state.status === "loading") {
    return <div className="mx-auto max-w-3xl px-6 py-16 text-ink-soft">Reading the link...</div>;
  }
  if (state.status === "invalid") {
    return (
      <main className="mx-auto max-w-3xl px-6 py-16">
        <h1 className="font-display text-4xl font-bold leading-none">No trip in this link.</h1>
        <p className="mt-3 max-w-md text-sm text-ink-soft">
          It may have been cut off when it was copied. Ask for the link again, or start a new trip.
        </p>
        <a href="/" className="btn btn-primary mt-6 inline-block no-underline">
          Start a trip
        </a>
      </main>
    );
  }

  const { trip } = state;
  const exists = store.trips.some((t) => t.id === trip.id);
  const route = [trip.legs[0]?.originIata, ...trip.legs.map((l) => l.destIata)].filter(Boolean).join(" > ");

  const save = () => {
    if (store.trips.some((t) => t.id === trip.id)) store.replaceTrip(trip);
    else store.importTrips([trip]);
    router.push(`/t/${trip.id}`);
  };

  return (
    <main className="mx-auto max-w-3xl px-6 py-8">
      <p className="text-sm font-semibold text-crimson">Shared trip</p>
      <h1 className="mt-1 font-display text-5xl font-bold leading-none sm:text-6xl">{trip.title}</h1>
      <p className="mt-2 font-mono text-base text-ink-soft">{route || "No flights yet"}</p>

      <div className="ticket mt-6 overflow-hidden">
        <div className="airmail h-3" aria-hidden />
        <ul className="divide-y-2 divide-dashed divide-line">
          {trip.legs.map((leg) => (
            <li key={leg.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-5 py-4">
              <span className="font-mono text-sm text-ink-soft">
                {leg.airline ?? ""}
                {leg.flightNumber ?? ""}
              </span>
              <span className="font-display text-3xl font-bold leading-none">
                {leg.originIata} <span className="text-crimson">&rsaquo;</span> {leg.destIata}
              </span>
              <LegTimes leg={leg} index={index} />
            </li>
          ))}
          {trip.legs.length === 0 && <li className="px-5 py-4 text-sm text-ink-soft">No flights yet.</li>}
        </ul>
      </div>

      <div className="mt-6">
        {exists ? (
          <>
            <p className="text-sm text-ink-soft">You already have this trip. Saving replaces it with this version.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button className="btn btn-primary" onClick={save}>
                Update to this version
              </button>
              <a href={`/t/${trip.id}`} className="btn no-underline">
                Open my copy
              </a>
            </div>
          </>
        ) : (
          <button className="btn btn-primary" onClick={save}>
            Save to my trips
          </button>
        )}
        <p className="mt-4 max-w-md text-xs text-ink-soft">
          Trips live in this browser only. After saving, nothing else is needed - the link keeps working for other
          people.
        </p>
      </div>
    </main>
  );
}

function LegTimes({ leg, index }: { leg: Trip["legs"][number]; index: AirportIndex }) {
  const origin = index.get(leg.originIata);
  const dest = index.get(leg.destIata);
  let text = "times to be confirmed";
  try {
    if (origin && dest) {
      text = `${formatLocal(legDepUtc(leg, index), origin.tz)} - ${formatLocal(legArrUtc(leg, index), dest.tz)}`;
    }
  } catch {
    // unparseable times keep the placeholder
  }
  return <span className="ml-auto text-sm text-ink-soft">{text}</span>;
}
