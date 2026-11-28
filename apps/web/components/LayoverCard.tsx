"use client";

import type { FlightLeg, Layover, LayoverWarningKind } from "@layover/core";
import { formatDuration, formatLocal, legArrUtc, legDepUtc, type AirportIndex } from "@layover/core";

/** Urgent connections get a solid stamp; informational ones an outlined one. */
const KIND_STYLE: Record<LayoverWarningKind, string> = {
  impossible: "stamp stamp-alert",
  tight: "stamp stamp-alert",
  gap: "stamp stamp-alert",
  "city-transfer": "stamp stamp-plain text-amber",
  overnight: "stamp stamp-plain text-ink",
  long: "stamp stamp-plain text-post",
  stopover: "stamp stamp-plain text-plum",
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

  const bits: string[] = [];
  if (layover.tzShiftHours !== 0) {
    bits.push(`clocks ${layover.tzShiftHours > 0 ? "+" : ""}${layover.tzShiftHours}h`);
  }
  if (arr && destA) bits.push(`in ${formatLocal(arr, destA.tz)}`);
  if (dep && originB) bits.push(`out ${formatLocal(dep, originB.tz)}`);

  return (
    <div className="print-card relative mx-4 py-3 sm:mx-8">
      {/* Dashed connector spilling out of the tickets above and below. */}
      <span className="absolute bottom-0 left-1/2 top-0 border-l-2 border-dashed border-ink" aria-hidden />
      <div className="relative mx-auto w-fit max-w-full rounded-md border border-ink bg-paper px-5 py-3 text-center">
        <div className="text-xs font-semibold text-ink-soft">Layover in {layover.city ?? fromLeg.destIata}</div>
        <div className="font-display text-3xl font-bold leading-tight tabular-nums">
          {formatDuration(layover.minutes)}
        </div>
        {bits.length > 0 && <div className="text-xs text-ink-soft">{bits.join(" · ")}</div>}
        {layover.warnings.length > 0 && (
          <ul className="mt-3 space-y-2">
            {layover.warnings.map((w, i) => (
              <li key={i} className="flex items-start gap-2 text-left text-xs">
                <span className={`${KIND_STYLE[w.kind]} shrink-0`}>{KIND_LABEL[w.kind]}</span>
                <span className="pt-1 text-ink">{w.message}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
