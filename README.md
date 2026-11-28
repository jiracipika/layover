# Layover

Plan multi-ticket trips as one chain. Booked Toronto → Seoul on one site and Seoul →
Osaka on another? Layover keeps every ticket as its own leg, does the timezone math
between them, and flags the connections that would ruin your day — before you buy,
not at the airport.

## What it does

- **Trips as ordered legs** — each booking is an independent leg (airline, flight,
  local times, price, booking ref), across any number of airlines and sites.
- **Layover engine** — between every consecutive pair: connection length with
  timezone-correct math, clock shift, and warnings for
  - *impossible* connections (departure before arrival)
  - *tight* connections (below a 45 min domestic / 90 min international heuristic)
  - *self-transfers* (you land ICN but depart GMP — caught via airport coordinates)
  - *chain breaks* (next flight leaves a different city — a leg is missing or misordered)
  - *overnight*, *long* (6h+), and *stopover* (24h+) gaps
- **Screenshot ingest** — drag booking screenshots, a vision model extracts the
  flights, you review field-by-field with confidence indicators, then add. Nothing is
  added silently: the review step is the product.
- **Flight-number lookup** — type or paste `AC65` (or pick an airline and number):
  the airline resolves against a bundled 1,180-carrier dataset, the callsign
  (`ACA65`) is looked up on the free adsbdb service, and origin/destination airports
  autofill with timezones. Schedule times still come from your booking.
- **Trip overview** — route chain, total in-air and on-ground time, costs grouped by
  currency, issue panel, per-leg timeline with local times + tz labels.
- **Export** — `.ics` calendar, JSON backup (per trip or all), print view.

## Screenshot parsing setup

Parsing calls an OpenAI-compatible vision endpoint; the key never leaves the server.

```bash
cp apps/web/.env.example apps/web/.env.local
# then fill in:
#   VISION_BASE_URL  e.g. https://api.z.ai/api/paas/v4 (GLM-4.5V)
#                    or https://openrouter.ai/api/v1 / https://api.openai.com/v1
#   VISION_API_KEY
#   VISION_MODEL     e.g. glm-4.5v / gpt-4o-mini / google/gemini-2.0-flash
```

Without it, the app still works fully with manual entry. The endpoint is validated
on every call: HTTPS in production, private/loopback/link-local networks blocked
(loopback allowed in dev), fixed request path, no redirects.

## Architecture

```
layover/
├── packages/core/       # @layover/core — zero-dependency TypeScript domain:
│                        #   types, 5.5k-airport dataset (OpenFlights) with IANA
│                        #   timezones, tz math via Intl, layover engine,
│                        #   validators, screenshot-output normalizer, .ics serializer
│                        #   (48 unit tests, reusable by mobile later)
└── apps/web/            # Next.js 15 + Tailwind 4 + local-first store
    ├── app/             # home (trips list, backup/import), /t/[id] (trip view),
    │                    # /api/parse (vision proxy with SSRF hardening)
    └── components/      # timeline, leg/layover cards, flight form,
                         # airport autocomplete, screenshot review flow
```

- **Local-first**: trips live in `localStorage`; no accounts, no backend beyond the
  parse proxy. JSON backup/import moves trips between browsers.
- **`@layover/core` is UI-free** and depends on nothing but the bundled airport
  dataset — designed to be imported by a future Expo app unchanged.

## Getting started

```bash
pnpm install
pnpm dev          # http://localhost:3000
pnpm test         # runs @layover/core test suite
pnpm build        # builds web
```

Click "Load sample trip" on the home page to see a YYZ → ICN → KIX → HND → YYZ
chain with stopovers, an overnight, and a same-day reverse-timezone arrival.

## Roadmap

- Mobile (Expo) sharing `@layover/core`; screenshot ingest from the camera roll
- Forwarded booking emails → legs (PDF/HTML parsing)
- Enrichment: scheduled times for looked-up flights (needs a keyed provider such as
  AviationStack), per-airport MCT table instead of the 45/90 heuristic,
  visa/transit requirement hints per nationality
- Cloud sync + share links (v1 is deliberately local-first)
- Ground-transport legs (train/bus/ferry) so chain breaks can be resolved in-app
- IATA codes → airline names for display

## Data

Airport dataset: OpenFlights (ODbL), trimmed via `scripts/convert-airports.mjs`
(5,515 airports with IATA codes and IANA timezones). Regenerate with:

```bash
node scripts/convert-airports.mjs downloads/openflights/airports.dat packages/core/src/data/airports.json
```
