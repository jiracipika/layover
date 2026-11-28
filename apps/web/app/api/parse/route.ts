import { lookup } from "node:dns/promises";
import { NextResponse } from "next/server";
import { z } from "zod";
import { normalizeDraft, sharedAirportIndex } from "@layover/core";
import type { ParsedFlightDraft } from "@layover/core";

/**
 * Proxy to an OpenAI-compatible vision endpoint. The API key stays server-side;
 * the client uploads data-URL screenshots and receives structured drafts plus
 * normalized legs (per-field confidence) for user review.
 *
 * SSRF hardening: the provider endpoint comes exclusively from operator env
 * config (never from request input), is validated on every call (protocol,
 * DNS-resolved private/loopback/link-local ranges blocked; loopback allowed
 * only outside production for local dev), and the request path is fixed.
 */

export const runtime = "nodejs";

const DATA_URL_RE = /^data:image\/(png|jpe?g|webp);base64,/;

const DRAFT_SCHEMA = z.object({
  airline: z.string().nullable().optional(),
  flight_number: z.string().nullable().optional(),
  origin_code: z.string().nullable().optional(),
  origin_city: z.string().nullable().optional(),
  destination_code: z.string().nullable().optional(),
  destination_city: z.string().nullable().optional(),
  departure_date: z.string().nullable().optional(),
  departure_time: z.string().nullable().optional(),
  arrival_date: z.string().nullable().optional(),
  arrival_time: z.string().nullable().optional(),
  terminal: z.string().nullable().optional(),
  gate: z.string().nullable().optional(),
  booking_ref: z.string().nullable().optional(),
  price: z.string().nullable().optional(),
  currency: z.string().nullable().optional(),
});

const MODEL_OUTPUT_SCHEMA = z.object({ flights: z.array(DRAFT_SCHEMA) });

const SYSTEM_PROMPT = `You extract flight bookings from screenshots (confirmations, e-tickets, check-in screens).
Return ONLY JSON, no prose, exactly:
{"flights":[{"airline":string|null,"flight_number":string|null,"origin_code":string|null,"origin_city":string|null,"destination_code":string|null,"destination_city":string|null,"departure_date":string|null,"arrival_date":string|null,"arrival_time":string|null,"departure_time":string|null,"terminal":string|null,"gate":string|null,"booking_ref":string|null,"price":string|null,"currency":string|null}]}
Rules:
- One object per flight leg visible across ALL images; do not duplicate a leg shown twice.
- origin_code/destination_code: the 3-letter IATA code if visible, else null (then fill origin_city/destination_city).
- departure_date/arrival_date: YYYY-MM-DD if the year is shown or determinable, otherwise the date exactly as written.
- departure_time/arrival_time: exactly as shown, keep AM/PM if present.
- booking_ref: the confirmation number / PNR / booking reference.
- price and currency only when clearly shown.
- Never invent values: use null for anything not visible.`;

function isPrivateAddress(addr: string, allowLoopback: boolean): boolean {
  const a = addr.toLowerCase();
  if (a === "::1") return !allowLoopback;
  if (a.startsWith("fc") || a.startsWith("fd") || a.startsWith("fe80:")) return true;
  const v4 = [/^127\./, /^10\./, /^192\.168\./, /^169\.254\./, /^0\./, /^172\.(1[6-9]|2\d|3[01])\./];
  for (const re of v4) {
    if (re.test(a) && !(re.source.startsWith("^127") && allowLoopback)) return true;
  }
  return false;
}

/** Validate the operator-configured endpoint; returns the sanitized base URL or null. */
async function safeEndpoint(rawBase: string): Promise<string | null> {
  const allowLoopback = process.env.NODE_ENV !== "production";
  let u: URL;
  try {
    u = new URL(rawBase);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;

  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  const isIpLiteral = /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(":");

  if (isIpLiteral) {
    if (isPrivateAddress(host, allowLoopback)) return null;
  } else {
    // Resolve and inspect every A/AAAA record (mitigates rebinding to private space)
    try {
      const records = await lookup(host, { all: true });
      if (records.length === 0) return null;
      for (const rec of records) {
        if (isPrivateAddress(rec.address, allowLoopback)) return null;
      }
    } catch {
      return null;
    }
  }

  const path = u.pathname.replace(/\/+$/, "");
  return `${u.protocol}//${u.host}${path}`;
}

function providerConfig() {
  const base = process.env.VISION_BASE_URL?.replace(/\/+$/, "");
  const key = process.env.VISION_API_KEY;
  const model = process.env.VISION_MODEL;
  return { base, key, model, configured: Boolean(base && key && model) };
}

export async function GET() {
  const { configured, model } = providerConfig();
  return NextResponse.json({ configured, model: model ?? null });
}

export async function POST(req: Request) {
  const { base, key, model, configured } = providerConfig();
  if (!configured || !base || !key || !model) {
    return NextResponse.json(
      {
        error:
          "Screenshot parsing is not configured. Set VISION_BASE_URL, VISION_API_KEY and VISION_MODEL in apps/web/.env.local (see .env.example), then restart.",
      },
      { status: 501 },
    );
  }

  const endpoint = await safeEndpoint(base);
  if (!endpoint) {
    return NextResponse.json(
      { error: "VISION_BASE_URL must point to a public HTTP(S) endpoint (private networks are blocked)." },
      { status: 501 },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const parsed = z.object({ images: z.array(z.string()).min(1).max(8) }).safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Expected { images: string[] } with 1-8 data URLs." }, { status: 400 });
  }
  for (const img of parsed.data.images) {
    if (!DATA_URL_RE.test(img)) {
      return NextResponse.json(
        { error: "Images must be data URLs of type image/png, image/jpeg or image/webp." },
        { status: 400 },
      );
    }
    if (img.length > 9_000_000) {
      return NextResponse.json({ error: "An image is too large (max ~6.5 MB each)." }, { status: 413 });
    }
  }

  const content: Array<Record<string, unknown>> = [
    { type: "text", text: "Extract every flight leg from these booking screenshots." },
    ...parsed.data.images.map((url) => ({ type: "image_url", image_url: { url } })),
  ];

  let res: Response;
  try {
    res = await fetch(`${endpoint}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      redirect: "error",
      body: JSON.stringify({
        model,
        temperature: 0,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content },
        ],
      }),
      signal: AbortSignal.timeout(120_000),
    });
  } catch (err) {
    return NextResponse.json(
      { error: `Vision provider request failed: ${err instanceof Error ? err.message : "unknown error"}` },
      { status: 502 },
    );
  }

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    return NextResponse.json(
      { error: `Vision provider error (HTTP ${res.status}): ${text.slice(0, 300)}` },
      { status: 502 },
    );
  }

  const payload = (await res.json().catch(() => null)) as {
    choices?: Array<{ message?: { content?: string } }>;
  } | null;
  const raw = payload?.choices?.[0]?.message?.content ?? "";
  const jsonStr = raw
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```\s*$/i, "")
    .trim();

  let modelJson: unknown;
  try {
    modelJson = JSON.parse(jsonStr);
  } catch {
    return NextResponse.json(
      { error: "The model did not return parseable JSON.", raw: jsonStr.slice(0, 500) },
      { status: 422 },
    );
  }
  const checked = MODEL_OUTPUT_SCHEMA.safeParse(modelJson);
  if (!checked.success) {
    return NextResponse.json({ error: "Model JSON did not match the expected schema." }, { status: 422 });
  }

  const index = sharedAirportIndex();
  const results = checked.data.flights.map((draft: ParsedFlightDraft) => ({
    draft,
    normalized: normalizeDraft(draft, index),
  }));
  return NextResponse.json({ results });
}
