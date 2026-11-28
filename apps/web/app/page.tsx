"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Trip } from "@layover/core";
import { downloadFile, useTrips } from "../lib/store";
import { sampleLegs } from "../lib/sample";
import { Hero } from "../components/Hero";

function routeChain(trip: Trip): string {
  const chain = [trip.legs[0]?.originIata, ...trip.legs.map((l) => l.destIata)].filter(Boolean);
  return chain.join(" > ") || "No flights yet";
}

export default function HomePage() {
  const store = useTrips();
  const [mounted, setMounted] = useState(false);
  const [title, setTitle] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => setMounted(true), []);

  const createAndOpen = (name: string) => {
    const trip = store.createTrip(name);
    window.location.href = `/t/${trip.id}`;
  };

  const createSample = () => {
    const trip = store.createTrip("Korea + Japan (sample)");
    store.addLegs(trip.id, sampleLegs());
    window.location.href = `/t/${trip.id}`;
  };

  const importJson = async (file: File) => {
    try {
      const data = JSON.parse(await file.text()) as unknown;
      const trips = Array.isArray(data) ? data : [data];
      const added = store.importTrips(trips as Trip[]);
      alert(`Imported ${added} trip${added === 1 ? "" : "s"}.`);
    } catch {
      alert("Could not parse that file as Layover JSON.");
    }
  };

  return (
    <main>
      <Hero />

      <div className="relative mx-auto max-w-3xl px-6 pb-20">
        {/* The new-trip ticket straddles the sky and the paper. */}
        <section className="ticket -mt-16 p-5 sm:p-6">
          <h2 className="font-display text-3xl font-bold leading-none">Start a trip</h2>
          <form
            className="mt-4 flex flex-col gap-2 sm:flex-row"
            onSubmit={(e) => {
              e.preventDefault();
              if (!title.trim()) return;
              createAndOpen(title);
              setTitle("");
            }}
          >
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="New trip name - e.g. Korea + Japan"
              aria-label="New trip name"
              className="field sm:flex-1"
            />
            <button type="submit" className="btn btn-primary sm:px-5">
              Create trip
            </button>
          </form>

          {mounted && (
            <div className="mt-4 flex flex-wrap gap-x-2 gap-y-1 text-sm">
              <button onClick={createSample} className="btn-ghost">
                Load sample trip (YYZ &gt; ICN &gt; KIX &gt; YYZ)
              </button>
              <button onClick={() => fileRef.current?.click()} className="btn-ghost">
                Import JSON backup
              </button>
              {store.trips.length > 0 && (
                <button
                  onClick={() =>
                    downloadFile(
                      "layover-backup.json",
                      JSON.stringify(store.trips, null, 2),
                      "application/json",
                    )
                  }
                  className="btn-ghost"
                >
                  Export all trips
                </button>
              )}
              <input
                ref={fileRef}
                type="file"
                accept="application/json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void importJson(f);
                  e.target.value = "";
                }}
              />
            </div>
          )}
        </section>

        <section className="mt-10">
          <h2 className="mb-3 font-display text-3xl font-bold leading-none">Your trips</h2>
          {!mounted ? (
            <p className="text-ink-soft">Loading trips...</p>
          ) : store.trips.length === 0 ? (
            <p className="rounded-lg border-2 border-dashed border-line bg-card p-8 text-center text-ink-soft">
              No trips yet. Create one above, or load the sample to see how layovers and warnings work.
            </p>
          ) : (
            <ul className="space-y-4">
              {store.trips.map((t, i) => (
                <li
                  key={t.id}
                  className="print-card ticket ticket-in overflow-hidden"
                  style={{ "--i": String(i) } as CSSProperties}
                >
                  <Link href={`/t/${t.id}`} className="flex min-w-0 flex-1 items-stretch no-underline">
                    <span className="airmail w-3 shrink-0" aria-hidden />
                    <span className="min-w-0 flex-1 px-4 py-4">
                      <span className="block font-display text-2xl font-bold leading-tight text-ink">
                        {t.title}
                      </span>
                      <span className="mt-1 block truncate text-sm text-ink-soft">
                        <span className="font-mono text-ink">{routeChain(t)}</span> · {t.legs.length}{" "}
                        flight{t.legs.length === 1 ? "" : "s"}
                      </span>
                    </span>
                    <span className="self-center pr-3 font-display text-2xl font-bold text-crimson sm:pr-4" aria-hidden>
                      ›
                    </span>
                  </Link>
                  <button
                    onClick={() => {
                      if (confirm(`Delete trip "${t.title}"?`)) store.deleteTrip(t.id);
                    }}
                    className="no-print btn-ghost m-3 shrink-0 self-center hover:!bg-crimson hover:!text-paper"
                    aria-label={`Delete ${t.title}`}
                  >
                    Delete
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
