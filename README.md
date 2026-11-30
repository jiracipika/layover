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
- **Day-shift stamps and hotel nights** — every arrival that lands on a different
  local calendar day is stamped `+1d` / `-1d`; a "Where you sleep" strip counts the
  nights in each stop (local midnights between landing and the next take-off, with
  same-city airports such as ICN/GMP merged).
- **Share links** — "Share trip" packs the whole trip into a URL (deflated, so a
  4-flight trip is ~700 characters) and shows a QR code. Open it on a phone and tap
  "Save to my trips". Nothing is stored on a server.
- **Apple Wallet** — each flight can be added to Apple Wallet as a trip pass with
  the times, seat, terminal and booking ref. See [Apple Wallet setup](#apple-wallet-setup).
- **Installable and offline** — add to the home screen; pages you have opened keep
  working without a connection.
- **Export** — `.ics` calendar with a check-in reminder 3 hours before each
  departure, JSON backup (per trip or all), print view.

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

## Apple Wallet setup

Wallet passes must be signed by a certificate Apple issued, so this needs an Apple
Developer account (US$99/yr). Without the variables below the app works normally
and the "Add to Apple Wallet" button is simply not shown.

1. In Certificates, Identifiers & Profiles register a **Pass Type ID**
   (e.g. `pass.com.yourname.layover`) and create its certificate. Download the
   `.cer` and export it from Keychain Access as a `.p12` with a password.
2. Set the variables (local: `apps/web/.env.local`; Vercel: project settings):

```bash
APPLE_TEAM_ID=ABCDEFGHIJ                  # Team ID, shown top-right in the developer portal
APPLE_PASS_TYPE_ID=pass.com.yourname.layover
APPLE_PASS_P12_BASE64=                    # base64 -w0 cert.p12
APPLE_PASS_P12_PASSWORD=                  # the export password
```

   PEM form is also accepted: `APPLE_PASS_CERT_PEM` + `APPLE_PASS_KEY_PEM`
   (+ `APPLE_PASS_KEY_PASSWORD`), with `\n` for line breaks.
3. `GET /api/wallet/status` reports `{"configured":true}` or the names of the
   variables that are missing or inconsistent. The Team ID and Pass Type ID are
   checked against the certificate, since a mismatch is the usual reason a pass is
   silently rejected.

The signing certificate's intermediate (Apple WWDR G4) is bundled at
`apps/web/lib/apple-wwdr-g4.pem`; override with `APPLE_WWDR_CERT_PEM`. The private
key is used only inside `/api/wallet/pass`; the browser receives a finished
`.pkpass` and nothing else.

What is verified: the pass structure, SHA-1 manifest, detached PKCS#7 signature
(checks out under `openssl smime -verify`, including tamper detection) and both
`.p12` encodings, all against a self-signed test certificate. What is *not*
verified: opening the pass on a real iPhone, which needs a genuine Apple
certificate. These are trip passes, not boarding passes - they carry no barcode and
say so on the back.

## Architecture

```
layover/
├── packages/core/       # @layover/core — zero-dependency TypeScript domain:
│                        #   types, 5.5k-airport dataset (OpenFlights) with IANA
│                        #   timezones, tz math via Intl, layover engine, itinerary
│                        #   (day shift, nights per stop), validators, screenshot
│                        #   normalizer, .ics serializer, share-link codec, Apple
│                        #   Wallet pass builder (pass.json, SHA-1 manifest, ZIP)
│                        #   (83 unit tests, reusable by mobile later)
└── apps/web/            # Next.js 15 + Tailwind 4 + local-first store
    ├── app/             # home (trips list, backup/import), /t/[id] (trip view),
    │                    # /share (open a shared trip), /offline, manifest,
    │                    # /api/parse (vision proxy), /api/flight-lookup,
    │                    # /api/wallet/status + /api/wallet/pass (pass signing)
    ├── lib/pkpass.ts    # PKCS#7 signing with node-forge; reads Apple certs from env
    └── components/      # timeline, leg/layover cards, flight form, share modal
                         # with QR, wallet button, screenshot review flow
```

- **Local-first**: trips live in `localStorage`; no accounts, no backend beyond the
  parse, lookup and signing routes. Share links and JSON backup/import move trips
  between browsers.
- **`@layover/core` is UI-free** and depends on nothing but the bundled airport
  dataset — designed to be imported by a future Expo app unchanged.
- **Offline**: `public/sw.js` serves pages network-first from cache and build
  assets cache-first; `/api/*` is never cached.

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
- Cloud sync (v1 is deliberately local-first)
- Ground-transport legs (train/bus/ferry) so chain breaks can be resolved in-app
- Google Wallet passes alongside Apple Wallet
- Push reminders for check-in and tight connections

## Assets

App icons and Apple Wallet artwork are rendered by `scripts/gen-assets.mjs`
(headless Chromium; images are re-encoded without an alpha channel):

```bash
PLAYWRIGHT_CORE=/path/to/node_modules/playwright-core/index.js CHROMIUM=/path/to/chromium \
  node scripts/gen-assets.mjs
```

## Data

Airport dataset: OpenFlights (ODbL), trimmed via `scripts/convert-airports.mjs`
(5,515 airports with IATA codes and IANA timezones). Regenerate with:

```bash
node scripts/convert-airports.mjs downloads/openflights/airports.dat packages/core/src/data/airports.json
```
