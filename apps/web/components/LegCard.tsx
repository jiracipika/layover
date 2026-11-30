"use client";

import type { CSSProperties } from "react";
import type { FlightLeg } from "@layover/core";
import {
  formatDuration,
  formatLocal,
  legArrUtc,
  legDayShift,
  legDepUtc,
  legDurationMinutes,
  sharedAirlineIndex,
  tzAbbrev,
  type AirportIndex,
} from "@layover/core";
import { WalletButton } from "./WalletButton";

const SOURCE_LABEL: Record<FlightLeg["source"], string> = {
  manual: "Manual",
  screenshot: "From screenshot",
  import: "Imported",
};

function PlaneIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 rotate-90 fill-crimson" aria-hidden>
      <path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z" />
    </svg>
  );
}

const act = "btn-ghost";
const actDanger = "btn-ghost hover:!bg-crimson hover:!text-paper";

export function LegCard({
  leg,
  index,
  pos = 0,
  tripId,
  tripTitle,
  onEdit,
  onDelete,
  onMove,
  canMoveUp,
  canMoveDown,
}: {
  leg: FlightLeg;
  index: AirportIndex;
  /** Position in the trip; only drives the print-in animation delay. */
  pos?: number;
  tripId: string;
  tripTitle: string;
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
  const dayShift = legDayShift(leg);
  const arrivalLabel = `${arr && dest ? formatLocal(arr, dest.tz) : "—"}${dayShift && dayShift > 0 ? ` (+${dayShift} day${dayShift === 1 ? "" : "s"} later)` : dayShift && dayShift < 0 ? ` (${dayShift} day${dayShift === -1 ? "" : "s"})` : ""}`;

  return (
    <div
      className="print-card ticket ticket-in grid grid-cols-1 overflow-hidden md:grid-cols-[1fr_164px]"
      style={{ "--i": String(pos) } as CSSProperties}
    >
      <div className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-sm bg-ink px-2 py-0.5 font-display text-base font-bold tracking-wider text-paper">
            {flight || "Ticket"}
          </span>
          {airlineName && <span className="text-sm font-semibold">{airlineName}</span>}
          <span className="text-xs text-ink-soft">{SOURCE_LABEL[leg.source]}</span>
          <span className="no-print ml-auto flex items-center gap-0.5">
            <button disabled={!canMoveUp} onClick={() => onMove(-1)} className={act} aria-label="Move earlier">
              ↑
            </button>
            <button disabled={!canMoveDown} onClick={() => onMove(1)} className={act} aria-label="Move later">
              ↓
            </button>
            <button onClick={onEdit} className={act}>
              Edit
            </button>
            <button onClick={onDelete} className={actDanger} aria-label="Delete flight">
              Delete
            </button>
          </span>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-display text-5xl font-bold leading-none tracking-wide">{leg.originIata}</span>
          <PlaneIcon />
          <span className="font-display text-5xl font-bold leading-none tracking-wide">{leg.destIata}</span>
          <span className="text-sm text-ink-soft">
            {origin?.city ?? "?"} to {dest?.city ?? "?"}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-end gap-3">
          <div>
            <div className="font-display text-xl font-semibold leading-none tabular-nums sm:text-2xl">
              {dep && origin ? formatLocal(dep, origin.tz) : "—"}
            </div>
            <div className="mt-1 text-xs text-ink-soft">
              departs · {dep && origin ? tzAbbrev(dep, origin.tz) : leg.originIata}
              {leg.terminal ? ` · T${leg.terminal}` : ""}
            </div>
          </div>
          <div className="pb-1 text-center">
            <div className="text-xs font-semibold text-ink-soft">in air</div>
            <div className="font-display text-xl font-bold leading-tight tabular-nums">
              {durationMin !== null ? formatDuration(durationMin) : "—"}
            </div>
          </div>
          <div className="text-right">
            <div
              className="font-display text-xl font-semibold leading-none tabular-nums sm:text-2xl"
              aria-label={arrivalLabel}
            >
              {arr && dest ? formatLocal(arr, dest.tz) : "—"}
              {dayShift ? (
                <span className="ml-1.5 inline-block -rotate-3 rounded-sm border-2 border-crimson px-1.5 align-middle font-display text-sm font-bold leading-tight text-crimson">
                  {dayShift > 0 ? `+${dayShift}` : dayShift}d
                </span>
              ) : null}
            </div>
            <div className="mt-1 text-xs text-ink-soft">
              arrives · {arr && dest ? tzAbbrev(arr, dest.tz) : leg.destIata}
              {dayShift ? ` · local day ${dayShift > 0 ? "+" : ""}${dayShift}` : ""}
            </div>
          </div>
        </div>

        {(leg.bookingRef || leg.seat || leg.gate) && (
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 font-mono text-xs text-ink-soft">
            {leg.bookingRef && <span>Ref {leg.bookingRef}</span>}
            {leg.seat && <span>Seat {leg.seat}</span>}
            {leg.gate && <span>Gate {leg.gate}</span>}
          </div>
        )}
      </div>

      {/* Tear-off stub: bottom strip on phones, right column on wider screens. */}
      <div className="relative flex flex-wrap items-center justify-between gap-3 border-t-2 border-dashed border-line px-4 py-4 md:flex-col md:flex-nowrap md:items-stretch md:justify-center md:border-l-2 md:border-t-0">
        <span className="ticket-notch -left-[11px] -top-[11px]" aria-hidden />
        <span
          className="ticket-notch -right-[11px] -top-[11px] md:-bottom-[11px] md:-left-[11px] md:right-auto md:top-auto"
          aria-hidden
        />
        <div>
          <div className="text-xs font-semibold text-ink-soft">Flight</div>
          <div className="font-display text-3xl font-bold leading-none">{flight || "—"}</div>
        </div>
        {typeof leg.price === "number" ? (
          <div className="md:text-right">
            <div className="text-xs font-semibold text-ink-soft">Paid</div>
            <div className="font-display text-2xl font-bold leading-none text-teal tabular-nums">
              {leg.currency ? `${leg.currency} ` : ""}
              {leg.price.toLocaleString()}
            </div>
          </div>
        ) : (
          <div className="barcode hidden h-10 w-full md:block" aria-hidden />
        )}
        <WalletButton tripId={tripId} tripTitle={tripTitle} leg={leg} />
      </div>
    </div>
  );
}
