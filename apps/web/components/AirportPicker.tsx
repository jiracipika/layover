"use client";

import { useMemo, useState } from "react";
import { sharedAirportIndex } from "@layover/core";

/**
 * Autocomplete input over the bundled airport dataset. Value is the IATA code.
 */
export function AirportPicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (iata: string) => void;
}) {
  const index = useMemo(() => sharedAirportIndex(), []);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);

  const selected = index.get(value);
  const display = open ? query : selected ? `${value} — ${selected.city}` : query;
  const results = useMemo(
    () => (open && query.trim().length >= 2 ? index.search(query, 7) : []),
    [open, query, index],
  );

  return (
    <label className="relative block">
      <span className="field-label">{label}</span>
      <input
        value={display}
        placeholder="City or code — e.g. Seoul or ICN"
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
            <li key={a.iata}>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onChange(a.iata);
                  setOpen(false);
                }}
                className="block w-full px-3 py-1.5 text-left text-sm hover:bg-cream"
              >
                <span className="font-medium">{a.iata}</span> — {a.city}
                <span className="block text-xs text-ink-soft">{a.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </label>
  );
}
