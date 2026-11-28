#!/usr/bin/env node
// Convert OpenFlights airports.dat -> trimmed JSON bundled by @layover/core.
// Usage: node scripts/convert-airports.mjs <airports.dat> <output.json>

import { readFileSync, writeFileSync } from "node:fs";

const [input, output] = process.argv.slice(2);
if (!input || !output) {
  console.error("usage: node scripts/convert-airports.mjs <airports.dat> <out.json>");
  process.exit(1);
}

// Minimal CSV parser handling the quoting style OpenFlights uses.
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
const airports = [];
for (const line of rows) {
  const [, name, city, country, iata, icao, lat, lon, , , , tz, type] = parseCsvLine(line);
  if (type !== "airport") continue;
  if (!/^[A-Z]{3}$/.test(iata)) continue;
  if (!tz || tz === "\\N") continue;
  airports.push({
    iata,
    icao: icao && icao !== "\\N" ? icao : undefined,
    name,
    city,
    country,
    tz,
    lat: Number(lat),
    lon: Number(lon),
  });
}
airports.sort((a, b) => a.iata.localeCompare(b.iata));
writeFileSync(output, JSON.stringify(airports));
console.log(`wrote ${airports.length} airports -> ${output}`);
