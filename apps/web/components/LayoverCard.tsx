"use client";

import type { FlightLeg, Layover, LayoverWarningKind } from "@layover/core";
import { formatDuration, formatLocal, legArrUtc, legDepUtc, type AirportIndex } from "@layover/core";

const KIND_STYLE: Record<LayoverWarningKind, string> = {
  impossible: "bg-red-100 text-red-700",
  tight: "bg-red-100 text-red-700",
  gap: "bg-red-100 text-red-700",
  "city-transfer": "bg-amber-100 text-amber-800",
  overnight: "bg-indigo-100 text-indigo-700",
  long: "bg-sky-100 text-sky-700",
  stopover: "bg-violet-100 text-violet-700",
};

const KIND_LABEL: Record<LayoverWarningKind, string> = {
  impossible: "Impossible",
  tight: "Tight",
  gap: "Chain break",
  "city-transfer": "Self-transfer",
  overnight: "Overnight",
  long: "Long layover",
  stopover: "Stopover",
};

export function LayoverCard({
  layover,
  fromLeg,
  toLeg,
  index,
}: {
  layover: Layover;
  fromLeg: FlightLeg;
  toLeg: FlightLeg;
  index: AirportIndex;
}) {
  const destA = index.get(fromLeg.destIata);
  const originB = index.get(toLeg.originIata);

  let arr: Date | null = null;
  let dep: Date | null = null;
  try {
    arr = legArrUtc(fromLeg, index);
    dep = legDepUtc(toLeg, index);
  } catch {
    arr = null;
    dep = null;
  }

  return (
    <div className="print-card mx-4 rounded-xl border border-dashed border-slate-300 bg-slate-50/80 px-4 py-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-medium">
          Layover in {layover.city ?? fromLeg.destIata}
        </span>
        <span className="rounded-md bg-white px-2 py-0.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-200">
          {formatDuration(layover.minutes)}
        </span>
        {layover.tzShiftHours !== 0 && (
          <span className="rounded-md bg-white px-2 py-0.5 text-xs text-slate-600 ring-1 ring-slate-200">
            clocks {layover.tzShiftHours > 0 ? "+" : ""}
            {layover.tzShiftHours}h
          </span>
        )}
        {arr && destA && (
          <span className="text-xs text-slate-500">
            in {formatLocal(arr, destA.tz)} · out{" "}
            {dep && originB ? formatLocal(dep, originB.tz) : "—"}
          </span>
        )}
      </div>
      {layover.warnings.length > 0 && (
        <ul className="mt-2 space-y-1">
          {layover.warnings.map((w, i) => (
            <li key={i} className="flex items-start gap-2 text-xs">
              <span className={`mt-0.5 rounded px-1.5 py-0.5 font-medium ${KIND_STYLE[w.kind]}`}>
                {KIND_LABEL[w.kind]}
              </span>
              <span className="text-slate-600">{w.message}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
