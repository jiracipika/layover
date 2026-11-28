"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Trip } from "@layover/core";
import { downloadFile, useTrips } from "../lib/store";
import { sampleLegs } from "../lib/sample";

function routeChain(trip: Trip): string {
  const chain = [trip.legs[0]?.originIata, ...trip.legs.map((l) => l.destIata)].filter(Boolean);
  return chain.join(" → ") || "No flights yet";
}

export default function HomePage() {
  const store = useTrips();
  const [mounted, setMounted] = useState(false);
  const [title, setTitle] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => setMounted(true), []);

  if (!mounted) {
    return <div className="mx-auto max-w-3xl px-6 py-16 text-slate-400">Loading trips…</div>;
  }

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
    <main className="mx-auto max-w-3xl px-6 py-12">
      <header className="mb-10">
        <h1 className="text-4xl font-bold tracking-tight">
          Layover<span className="text-sky-500">.</span>
        </h1>
        <p className="mt-2 text-slate-600">
          Multi-ticket trips, planned as one chain. Paste booking screenshots, get legs, layover math,
          and warnings — no spreadsheet required.
        </p>
      </header>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <form
          className="flex gap-2"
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
            placeholder="New trip name — e.g. Korea + Japan"
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
          />
          <button
            type="submit"
            className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700"
          >
            Create trip
          </button>
        </form>
        <div className="mt-3 flex flex-wrap gap-3 text-sm">
          <button onClick={createSample} className="text-sky-600 hover:underline">
            Load sample trip (YYZ → ICN → KIX → YYZ)
          </button>
          <button onClick={() => fileRef.current?.click()} className="text-slate-500 hover:underline">
            Import JSON backup
          </button>
          {store.trips.length > 0 && (
            <button
              onClick={() =>
                downloadFile("layover-backup.json", JSON.stringify(store.trips, null, 2), "application/json")
              }
              className="text-slate-500 hover:underline"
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
      </section>

      <section className="mt-8">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">
          Your trips
        </h2>
        {store.trips.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-slate-300 bg-white/50 p-8 text-center text-slate-500">
            No trips yet. Create one above, or load the sample to see how layovers and warnings work.
          </p>
        ) : (
          <ul className="space-y-3">
            {store.trips.map((t) => (
              <li key={t.id} className="print-card flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <Link href={`/t/${t.id}`} className="group min-w-0 flex-1">
                  <div className="font-medium group-hover:text-sky-700">{t.title}</div>
                  <div className="mt-1 truncate text-sm text-slate-500">
                    {routeChain(t)} · {t.legs.length} flight{t.legs.length === 1 ? "" : "s"}
                  </div>
                </Link>
                <button
                  onClick={() => {
                    if (confirm(`Delete trip "${t.title}"?`)) store.deleteTrip(t.id);
                  }}
                  className="no-print ml-3 rounded-lg px-2 py-1 text-sm text-slate-400 hover:bg-red-50 hover:text-red-600"
                  aria-label={`Delete ${t.title}`}
                >
                  Delete
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
