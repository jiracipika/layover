#!/usr/bin/env node
// Convert OpenFlights airlines.dat -> trimmed JSON bundled by @layover/core.
// Usage: node scripts/convert-airlines.mjs <airlines.dat> <output.json>

import { readFileSync, writeFileSync } from "node:fs";

const [input, output] = process.argv.slice(2);
if (!input || !output) {
  console.error("usage: node scripts/convert-airlines.mjs <airlines.dat> <out.json>");
  process.exit(1);
}

function parseCsvLine(line) {
  const out = [];
  let cur = "";
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (inQ) {
      if (c === '"') {
        if (line[i + 1] === '"') { cur += '"'; i++; } else inQ = false;
      } else cur += c;
    } else if (c === '"') inQ = true;
    else if (c === ",") { out.push(cur); cur = ""; }
    else cur += c;
  }
  out.push(cur);
  return out;
}

const rows = readFileSync(input, "utf8").split("\n").filter((l) => l.trim() !== "");
const byKey = new Map();
for (const line of rows) {
  const cols = parseCsvLine(line);
  const name = cols[1];
  const iata = cols[3] && cols[3] !== "\\N" ? cols[3] : null;
  const icao = cols[4] && cols[4] !== "\\N" ? cols[4] : null;
  const country = cols[6];
  const active = cols[7];
  if (active !== "Y") continue;
  if (iata && !/^[A-Z0-9]{2}$/.test(iata)) continue;
  if (icao && !/^[A-Z]{3}$/.test(icao)) continue;
  if (!iata && !icao) continue;
  // Dedupe: prefer rows that carry an IATA code.
  const key = icao ?? `name:${name}|${country}`;
  const existing = byKey.get(key);
  if (existing && existing.iata) continue;
  byKey.set(key, { iata: iata ?? undefined, icao: icao ?? undefined, name, country });
}
const airlines = [...byKey.values()].sort((a, b) =>
  (a.iata ?? a.icao ?? "").localeCompare(b.iata ?? b.icao ?? ""),
);
writeFileSync(output, JSON.stringify(airlines));
console.log(`wrote ${airlines.length} airlines -> ${output}`);
