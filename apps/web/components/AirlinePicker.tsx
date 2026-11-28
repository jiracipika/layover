"use client";

import { useMemo, useState } from "react";
import { sharedAirlineIndex } from "@layover/core";

/** Autocomplete over the bundled airline dataset. Value is the IATA code when known. */
export function AirlinePicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (iata: string) => void;
}) {
  const index = useMemo(() => sharedAirlineIndex(), []);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);

  const selected = index.get(value);
  const display = open ? query : selected ? `${value} — ${selected.name}` : query;
  const results = useMemo(
    () => (open && query.trim().length >= 2 ? index.search(query, 7) : []),
    [open, query, index],
  );

  return (
    <label className="relative block">
      <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-500">Airline</span>
      <input
        value={display}
        placeholder="Code or name — e.g. AC or Air Canada"
        onFocus={() => {
          setOpen(true);
          setQuery("");
        }}
        onBlur={() => setOpen(false)}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
      />
      {open && results.length > 0 && (
        <ul className="absolute z-10 mt-1 max-h-60 w-72 overflow-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
          {results.map((a) => (
            <li key={`${a.iata ?? a.icao}`}>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onChange(a.iata ?? a.icao ?? "");
                  setOpen(false);
                }}
                className="block w-full px-3 py-1.5 text-left text-sm hover:bg-sky-50"
              >
                <span className="font-medium">{a.iata ?? "?"}</span> — {a.name}
                <span className="block text-xs text-slate-500">{a.country}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </label>
  );
}
