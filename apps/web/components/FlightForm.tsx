"use client";

import { useState } from "react";
import type { FlightLeg } from "@layover/core";
import { cryptoRandomId, parseFlightNumber, sharedAirlineIndex, sharedAirportIndex } from "@layover/core";
import { lookupFlight } from "../lib/flightLookup";
import { AirlinePicker } from "./AirlinePicker";
import { AirportPicker } from "./AirportPicker";

const inputCls =
  "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-500">{label}</span>
      {children}
    </label>
  );
}

export function FlightForm({
  initial,
  onSave,
  onCancel,
}: {
  initial?: FlightLeg;
  onSave: (leg: FlightLeg) => void;
  onCancel: () => void;
}) {
  const index = sharedAirportIndex();
  const [origin, setOrigin] = useState(initial?.originIata ?? "");
  const [dest, setDest] = useState(initial?.destIata ?? "");
  const [depDate, setDepDate] = useState(initial?.depLocal.slice(0, 10) ?? "");
  const [depTime, setDepTime] = useState(initial?.depLocal.slice(11, 16) ?? "");
  const [arrDate, setArrDate] = useState(initial?.arrLocal.slice(0, 10) ?? "");
  const [arrTime, setArrTime] = useState(initial?.arrLocal.slice(11, 16) ?? "");
  const [airline, setAirline] = useState(initial?.airline ?? "");
  const [flightNumber, setFlightNumber] = useState(initial?.flightNumber ?? "");
  const [price, setPrice] = useState(initial?.price != null ? String(initial.price) : "");
  const [currency, setCurrency] = useState(initial?.currency ?? "");
  const [bookingRef, setBookingRef] = useState(initial?.bookingRef ?? "");
  const [seat, setSeat] = useState(initial?.seat ?? "");
  const [terminal, setTerminal] = useState(initial?.terminal ?? "");
  const [errors, setErrors] = useState<string[]>([]);
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupMsg, setLookupMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  const lookupRoute = async () => {
    if (!airline || !flightNumber) return;
    setLookingUp(true);
    setLookupMsg(null);
    try {
      const r = await lookupFlight(`${airline}${flightNumber}`);
      setOrigin(r.origin.iata ?? "");
      setDest(r.destination.iata ?? "");
      if (r.airline.iata) setAirline(r.airline.iata);
      setLookupMsg({
        tone: "ok",
        text: `${r.callsign} — ${r.airline.name}: ${r.origin.city || r.origin.name} → ${r.destination.city || r.destination.name}. Schedule times are not included - add them from your booking.`,
      });
    } catch (e) {
      setLookupMsg({ tone: "err", text: e instanceof Error ? e.message : "Lookup failed." });
    } finally {
      setLookingUp(false);
    }
  };

  const submit = () => {
    const errs: string[] = [];
    if (!index.get(origin)) errs.push("Pick a valid origin airport.");
    if (!index.get(dest)) errs.push("Pick a valid destination airport.");
    if (!depDate || !depTime) errs.push("Departure date and time are required.");
    if (!arrDate || !arrTime) errs.push("Arrival date and time are required.");
    if (errs.length > 0) {
      setErrors(errs);
      return;
    }
    onSave({
      id: initial?.id ?? cryptoRandomId(),
      originIata: origin.toUpperCase(),
      destIata: dest.toUpperCase(),
      depLocal: `${depDate}T${depTime}`,
      arrLocal: `${arrDate}T${arrTime}`,
      airline: airline.trim().toUpperCase() || undefined,
      flightNumber: flightNumber.trim() || undefined,
      price: price.trim() ? Number(price) : undefined,
      currency: currency.trim().toUpperCase() || undefined,
      bookingRef: bookingRef.trim() || undefined,
      seat: seat.trim() || undefined,
      terminal: terminal.trim() || undefined,
      source: initial?.source ?? "manual",
    });
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="space-y-4"
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <AirportPicker label="From" value={origin} onChange={setOrigin} />
        <AirportPicker label="To" value={dest} onChange={setDest} />
      </div>

      {airline && flightNumber && (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void lookupRoute()}
            disabled={lookingUp}
            className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-sm font-medium text-sky-700 hover:bg-sky-100 disabled:opacity-50"
          >
            {lookingUp ? "Looking up route…" : `Look up route for ${airline}${flightNumber}`}
          </button>
          {lookupMsg && (
            <span className={`text-xs ${lookupMsg.tone === "ok" ? "text-emerald-700" : "text-red-600"}`}>
              {lookupMsg.text}
            </span>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="grid grid-cols-2 gap-2">
          <Field label="Departs (local)">
            <input type="date" value={depDate} onChange={(e) => setDepDate(e.target.value)} className={inputCls} />
          </Field>
          <Field label="Time">
            <input type="time" value={depTime} onChange={(e) => setDepTime(e.target.value)} className={inputCls} />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Arrives (local)">
            <input type="date" value={arrDate} onChange={(e) => setArrDate(e.target.value)} className={inputCls} />
          </Field>
          <Field label="Time">
            <input type="time" value={arrTime} onChange={(e) => setArrTime(e.target.value)} className={inputCls} />
          </Field>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <AirlinePicker value={airline} onChange={setAirline} />
        <Field label="Flight no.">
          <input
            value={flightNumber}
            onChange={(e) => setFlightNumber(e.target.value)}
            onBlur={() => {
              // Accept a full "AC65" pasted into the number field
              const parsed = parseFlightNumber(flightNumber);
              if (parsed?.airline) {
                const al = sharedAirlineIndex().get(parsed.airline);
                if (al) {
                  setAirline(al.iata ?? parsed.airline);
                  setFlightNumber(parsed.number ?? "");
                }
              }
            }}
            placeholder="65"
            className={inputCls}
          />
        </Field>
        <Field label="Price">
          <input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" placeholder="1250" className={inputCls} />
        </Field>
        <Field label="Currency">
          <input value={currency} onChange={(e) => setCurrency(e.target.value)} placeholder="CAD" maxLength={3} className={inputCls} />
        </Field>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Field label="Booking ref">
          <input value={bookingRef} onChange={(e) => setBookingRef(e.target.value)} placeholder="ABC123" className={inputCls} />
        </Field>
        <Field label="Terminal">
          <input value={terminal} onChange={(e) => setTerminal(e.target.value)} placeholder="1" className={inputCls} />
        </Field>
        <Field label="Seat">
          <input value={seat} onChange={(e) => setSeat(e.target.value)} placeholder="34K" className={inputCls} />
        </Field>
      </div>

      {errors.length > 0 && (
        <ul className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {errors.map((e, i) => (
            <li key={i}>{e}</li>
          ))}
        </ul>
      )}

      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="rounded-lg px-4 py-2 text-sm text-slate-600 hover:bg-slate-100">
          Cancel
        </button>
        <button type="submit" className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700">
          {initial ? "Save changes" : "Add flight"}
        </button>
      </div>
    </form>
  );
}
