"use client";

import type { FlightLeg } from "@layover/core";
import {
  formatDuration,
  formatLocal,
  legArrUtc,
  legDepUtc,
  legDurationMinutes,
  sharedAirlineIndex,
  tzAbbrev,
  type AirportIndex,
} from "@layover/core";

const SOURCE_LABEL: Record<FlightLeg["source"], string> = {
  manual: "Manual",
  screenshot: "From screenshot",
  import: "Imported",
};

export function LegCard({
  leg,
  index,
  onEdit,
  onDelete,
  onMove,
  canMoveUp,
  canMoveDown,
}: {
  leg: FlightLeg;
  index: AirportIndex;
  onEdit: () => void;
  onDelete: () => void;
  onMove: (dir: -1 | 1) => void;
  canMoveUp: boolean;
  canMoveDown: boolean;
}) {
  const origin = index.get(leg.originIata);
  const dest = index.get(leg.destIata);

  let dep: Date | null = null;
  let arr: Date | null = null;
  let durationMin: number | null = null;
  try {
    dep = legDepUtc(leg, index);
    arr = legArrUtc(leg, index);
    durationMin = legDurationMinutes(leg, index);
  } catch {
    // unparseable fields render as em-dashes; validateTrip explains why
  }

  const flight = `${leg.airline ?? ""}${leg.flightNumber ? ` ${leg.flightNumber}` : ""}`.trim();
  const airlineName = leg.airline ? sharedAirlineIndex().get(leg.airline)?.name : undefined;

  return (
    <div className="print-card rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-2">
        <span className="rounded-md bg-sky-100 px-2 py-0.5 text-xs font-semibold text-sky-800">
          {flight || "Flight"}
        </span>
        {airlineName && <span className="text-xs text-slate-500">{airlineName}</span>}
        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-500">
          {SOURCE_LABEL[leg.source]}
        </span>
        {typeof leg.price === "number" && (
          <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-xs text-emerald-700">
            {leg.currency ?? ""} {leg.price.toLocaleString()}
          </span>
        )}
        <span className="no-print ml-auto flex items-center gap-1 text-xs text-slate-400">
          <button
            disabled={!canMoveUp}
            onClick={() => onMove(-1)}
            className="rounded px-1 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
            aria-label="Move earlier"
          >
            ↑
          </button>
          <button
            disabled={!canMoveDown}
            onClick={() => onMove(1)}
            className="rounded px-1 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
            aria-label="Move later"
          >
            ↓
          </button>
          <button onClick={onEdit} className="rounded px-1 hover:bg-slate-100 hover:text-slate-700">
            Edit
          </button>
          <button
            onClick={onDelete}
            className="rounded px-1 hover:bg-red-50 hover:text-red-600"
            aria-label="Delete flight"
          >
            Delete
          </button>
        </span>
      </div>

      <div className="mt-3 flex items-baseline gap-2 text-lg font-semibold">
        <span>{leg.originIata}</span>
        <span className="text-slate-300">→</span>
        <span>{leg.destIata}</span>
        <span className="text-sm font-normal text-slate-500">
          {origin?.city ?? "?"} → {dest?.city ?? "?"}
        </span>
      </div>

      <div className="mt-2 grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-sm">
        <div>
          <div className="font-medium">{dep && origin ? formatLocal(dep, origin.tz) : "—"}</div>
          <div className="text-xs text-slate-500">
            departs · {dep && origin ? tzAbbrev(dep, origin.tz) : leg.originIata}
            {leg.terminal ? ` · T${leg.terminal}` : ""}
          </div>
        </div>
        <div className="text-center text-xs text-slate-400">
          {durationMin !== null ? formatDuration(durationMin) : "—"}
        </div>
        <div className="text-right">
          <div className="font-medium">{arr && dest ? formatLocal(arr, dest.tz) : "—"}</div>
          <div className="text-xs text-slate-500">
            arrives · {arr && dest ? tzAbbrev(arr, dest.tz) : leg.destIata}
          </div>
        </div>
      </div>

      {(leg.bookingRef || leg.seat || leg.gate) && (
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
          {leg.bookingRef && <span>Ref {leg.bookingRef}</span>}
          {leg.seat && <span>Seat {leg.seat}</span>}
          {leg.gate && <span>Gate {leg.gate}</span>}
        </div>
      )}
    </div>
  );
}
