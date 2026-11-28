"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { FlightLeg } from "@layover/core";
import {
  computeLayovers,
  formatDuration,
  sharedAirportIndex,
  tripSummary,
  tripToIcs,
  validateTrip,
} from "@layover/core";
import { downloadFile, useTrips } from "../lib/store";
import { FlightForm } from "./FlightForm";
import { LayoverCard } from "./LayoverCard";
import { LegCard } from "./LegCard";
import { Modal } from "./Modal";
import { ScreenshotIngest } from "./ScreenshotIngest";
import { WarningsPanel } from "./WarningsPanel";

type ModalState = { type: "add" } | { type: "edit"; leg: FlightLeg } | { type: "shots" } | null;

const btn =
  "rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:border-sky-300 hover:text-sky-700";
const btnPrimary =
  "rounded-lg bg-sky-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-sky-700";

export function TripView({ tripId }: { tripId: string }) {
  const store = useTrips();
  const index = useMemo(() => sharedAirportIndex(), []);
  const [modal, setModal] = useState<ModalState>(null);

  const trip = store.trips.find((t) => t.id === tripId);
  const legs = trip?.legs ?? [];
  const layovers = useMemo(() => computeLayovers(legs, index), [legs, index]);
  const issues = useMemo(() => (trip ? validateTrip(trip, index) : []), [trip, index]);
  const summary = useMemo(() => (trip ? tripSummary(trip, index) : null), [trip, index]);

  if (!trip || !summary) return null;

  const saveLeg = (leg: FlightLeg) => {
    if (modal?.type === "edit") store.updateLeg(tripId, leg);
    else store.addLeg(tripId, leg);
    setModal(null);
  };

  const fileName = trip.title.replace(/[^a-z0-9]+/gi, "-").toLowerCase() || "trip";

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <div className="no-print mb-4">
        <Link href="/" className="text-sm text-slate-500 hover:text-sky-700">
          ← All trips
        </Link>
      </div>

      <header className="print-card mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <input
          defaultValue={trip.title}
          onBlur={(e) => store.renameTrip(tripId, e.target.value)}
          className="w-full rounded-lg border border-transparent px-1 py-0.5 text-2xl font-bold outline-none hover:border-slate-200 focus:border-sky-400"
          aria-label="Trip title"
        />
        <div className="mt-1 font-mono text-lg text-slate-700">
          {summary.route.join(" → ") || "—"}
        </div>
        <div className="mt-3 flex flex-wrap gap-2 text-xs">
          <span className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-700">
            {summary.legCount} flight{summary.legCount === 1 ? "" : "s"}
          </span>
          <span className="rounded-full bg-sky-50 px-2.5 py-1 text-sky-700">
            in air {formatDuration(summary.totalFlightMinutes)}
          </span>
          {summary.totalLayoverMinutes > 0 && (
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-600">
              on ground {formatDuration(summary.totalLayoverMinutes)}
            </span>
          )}
          {Object.entries(summary.costByCurrency).map(([cur, amt]) => (
            <span key={cur} className="rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-700">
              {cur} {amt.toLocaleString()}
            </span>
          ))}
          {summary.warningCount > 0 && (
            <span className="rounded-full bg-amber-50 px-2.5 py-1 text-amber-700">
              {summary.warningCount} layover warning{summary.warningCount === 1 ? "" : "s"}
            </span>
          )}
          {summary.issueCount > 0 && (
            <span className="rounded-full bg-red-50 px-2.5 py-1 text-red-700">
              {summary.issueCount} problem{summary.issueCount === 1 ? "" : "s"}
            </span>
          )}
        </div>

        <div className="no-print mt-4 flex flex-wrap gap-2">
          <button className={btnPrimary} onClick={() => setModal({ type: "add" })}>
            + Add flight
          </button>
          <button className={btn} onClick={() => setModal({ type: "shots" })}>
            From screenshots
          </button>
          <button
            className={btn}
            onClick={() => store.sortByDeparture(tripId)}
            disabled={legs.length === 0}
          >
            Sort by departure
          </button>
          <button
            className={btn}
            onClick={() =>
              downloadFile(`${fileName}.ics`, tripToIcs(trip, index), "text/calendar")
            }
            disabled={legs.length === 0}
          >
            Export .ics
          </button>
          <button
            className={btn}
            onClick={() => downloadFile(`${fileName}.json`, JSON.stringify(trip, null, 2), "application/json")}
            disabled={legs.length === 0}
          >
            Export JSON
          </button>
          <button className={btn} onClick={() => window.print()} disabled={legs.length === 0}>
            Print
          </button>
        </div>
      </header>

      {issues.length > 0 && (
        <div className="mb-6">
          <WarningsPanel issues={issues} />
        </div>
      )}

      {legs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white/60 p-10 text-center">
          <p className="text-lg font-medium">No flights yet.</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">
            Add each ticket you booked as a separate flight — even across airlines and sites. Layover
            will chain them, do the timezone math, and warn you about tight or broken connections.
          </p>
          <div className="mt-5 flex justify-center gap-2">
            <button className={btnPrimary} onClick={() => setModal({ type: "add" })}>
              Add flight manually
            </button>
            <button className={btn} onClick={() => setModal({ type: "shots" })}>
              Parse screenshots
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {legs.map((leg, i) => {
            const layover = i < legs.length - 1 ? layovers[i] : undefined;
            return (
              <div key={leg.id} className="space-y-3">
                <LegCard
                  leg={leg}
                  index={index}
                  onEdit={() => setModal({ type: "edit", leg })}
                  onDelete={() => store.removeLeg(tripId, leg.id)}
                  onMove={(dir) => store.moveLeg(tripId, leg.id, dir)}
                  canMoveUp={i > 0}
                  canMoveDown={i < legs.length - 1}
                />
                {layover && legs[i + 1] && (
                  <LayoverCard layover={layover} fromLeg={leg} toLeg={legs[i + 1]} index={index} />
                )}
              </div>
            );
          })}
        </div>
      )}

      {modal?.type === "add" && (
        <Modal title="Add flight" onClose={() => setModal(null)}>
          <FlightForm onSave={saveLeg} onCancel={() => setModal(null)} />
        </Modal>
      )}
      {modal?.type === "edit" && (
        <Modal title="Edit flight" onClose={() => setModal(null)}>
          <FlightForm initial={modal.leg} onSave={saveLeg} onCancel={() => setModal(null)} />
        </Modal>
      )}
      {modal?.type === "shots" && (
        <Modal title="Add flights from screenshots" onClose={() => setModal(null)} wide>
          <ScreenshotIngest
            onAdd={(added) => {
              store.addLegs(tripId, added);
              setModal(null);
            }}
            onCancel={() => setModal(null)}
          />
        </Modal>
      )}
    </main>
  );
}
