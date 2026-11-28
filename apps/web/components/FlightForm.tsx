"use client";

import { useState } from "react";
import type { FlightLeg } from "@layover/core";
import { cryptoRandomId, sharedAirportIndex } from "@layover/core";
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
        <Field label="Airline code">
          <input value={airline} onChange={(e) => setAirline(e.target.value)} placeholder="AC" maxLength={2} className={inputCls} />
        </Field>
        <Field label="Flight no.">
          <input value={flightNumber} onChange={(e) => setFlightNumber(e.target.value)} placeholder="65" className={inputCls} />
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
