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
      <span className="field-label">Airline</span>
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
        className="field"
      />
      {open && results.length > 0 && (
        <ul className="dropdown">
          {results.map((a) => (
            <li key={`${a.iata ?? a.icao}`}>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onChange(a.iata ?? a.icao ?? "");
                  setOpen(false);
                }}
                className="block w-full px-3 py-1.5 text-left text-sm hover:bg-cream"
              >
                <span className="font-medium">{a.iata ?? "?"}</span> — {a.name}
                <span className="block text-xs text-ink-soft">{a.country}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </label>
  );
}
