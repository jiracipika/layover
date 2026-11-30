"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { FlightLeg } from "@layover/core";
import {
  computeLayovers,
  formatDuration,
  nightsPerStop,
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
import { ShareModal } from "./ShareModal";
import { WarningsPanel } from "./WarningsPanel";

type ModalState =
  | { type: "add" }
  | { type: "edit"; leg: FlightLeg }
  | { type: "shots" }
  | { type: "share" }
  | null;

const btn = "btn";
const btnPrimary = "btn btn-primary";

/** Header pills: solid ink outline, filled only where the number matters. */
const pill = "rounded-sm border border-ink px-2.5 py-0.5 font-display text-sm font-bold tracking-wide";

export function TripView({ tripId }: { tripId: string }) {
  const store = useTrips();
  const index = useMemo(() => sharedAirportIndex(), []);
  const [modal, setModal] = useState<ModalState>(null);

  const trip = store.trips.find((t) => t.id === tripId);
  const legs = trip?.legs ?? [];
  const layovers = useMemo(() => computeLayovers(legs, index), [legs, index]);
  const issues = useMemo(() => (trip ? validateTrip(trip, index) : []), [trip, index]);
  const summary = useMemo(() => (trip ? tripSummary(trip, index) : null), [trip, index]);
  const stays = useMemo(() => (trip ? nightsPerStop(trip, index) : []), [trip, index]);

  if (!trip || !summary) return null;

  const saveLeg = (leg: FlightLeg) => {
    if (modal?.type === "edit") store.updateLeg(tripId, leg);
    else store.addLeg(tripId, leg);
    setModal(null);
  };

  const fileName = trip.title.replace(/[^a-z0-9]+/gi, "-").toLowerCase() || "trip";

  return (
    <main className="mx-auto max-w-3xl px-6 py-8">
      <div className="no-print mb-4">
        <Link href="/" className="btn-ghost">
          ‹ All trips
        </Link>
      </div>

      {/* Trip header: the ticket jacket, with the airmail edge. */}
      <header className="print-card ticket mb-6 overflow-hidden">
        <div className="airmail h-3" aria-hidden />
        <div className="p-5 sm:p-6">
          <input
            defaultValue={trip.title}
            onBlur={(e) => store.renameTrip(tripId, e.target.value)}
            className="w-full rounded-md border border-transparent bg-transparent px-1 py-0.5 font-display text-3xl font-bold leading-tight text-ink outline-none hover:border-line focus:border-crimson sm:text-5xl"
            aria-label="Trip title"
          />
          <div className="mt-2 px-1 font-mono text-base text-ink-soft">
            {summary.route.join(" > ") || "—"}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <span className={`${pill} bg-card`}>
              {summary.legCount} flight{summary.legCount === 1 ? "" : "s"}
            </span>
            <span className={`${pill} bg-post text-paper`}>
              in air {formatDuration(summary.totalFlightMinutes)}
            </span>
            {summary.totalLayoverMinutes > 0 && (
              <span className={`${pill} bg-card`}>
                on ground {formatDuration(summary.totalLayoverMinutes)}
              </span>
            )}
            {Object.entries(summary.costByCurrency).map(([cur, amt]) => (
              <span key={cur} className={`${pill} bg-teal text-paper`}>
                {cur} {amt.toLocaleString()}
              </span>
            ))}
            {summary.warningCount > 0 && (
              <span className={`${pill} bg-amber text-paper`}>
                {summary.warningCount} layover warning{summary.warningCount === 1 ? "" : "s"}
              </span>
            )}
            {summary.issueCount > 0 && (
              <span className={`${pill} bg-crimson text-paper`}>
                {summary.issueCount} problem{summary.issueCount === 1 ? "" : "s"}
              </span>
            )}
          </div>

          <div className="no-print mt-5 flex flex-wrap gap-2">
          <button className={btnPrimary} onClick={() => setModal({ type: "add" })}>
            + Add flight
          </button>
          <button className={btn} onClick={() => setModal({ type: "shots" })}>
            From screenshots
          </button>
          <button className={btn} onClick={() => setModal({ type: "share" })}>
            Share trip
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
        </div>
      </header>

      {/* Hotel nights per stop: local midnights between landing and the next take-off. */}
      {stays.length > 0 && (
        <section className="ticket mb-6 flex flex-wrap items-center gap-x-6 gap-y-3 p-4 sm:p-5" aria-label="Where you sleep">
          <h2 className="font-display text-2xl font-bold leading-none">Where you sleep</h2>
          <ul className="flex flex-wrap gap-x-5 gap-y-2">
            {stays.map((s) => (
              <li key={s.iata + s.arriveLegId} className="flex items-baseline gap-1.5">
                <span className="font-display text-2xl font-semibold text-post">{s.city}</span>
                <span className="text-sm text-ink-soft">
                  {s.nights} night{s.nights === 1 ? "" : "s"}
                </span>
              </li>
            ))}
          </ul>
          <span className="ml-auto font-mono text-xs text-ink-soft">
            {stays.reduce((n, s) => n + s.nights, 0)} nights away
          </span>
        </section>
      )}

      {issues.length > 0 && (
        <div className="mb-6">
          <WarningsPanel issues={issues} />
        </div>
      )}

      {legs.length === 0 ? (
        <div className="rounded-lg border-2 border-dashed border-line bg-card p-10 text-center">
          <p className="font-display text-3xl font-bold">No flights yet.</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-ink-soft">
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
                  pos={i}
                  tripId={tripId}
                  tripTitle={trip.title}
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

      {modal?.type === "share" && <ShareModal trip={trip} onClose={() => setModal(null)} />}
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
