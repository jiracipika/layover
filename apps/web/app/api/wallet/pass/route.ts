import { NextResponse } from "next/server";
import { z } from "zod";
import { buildBoardingPass, packPass, passManifest, sharedAirportIndex, utf8Encode } from "@layover/core";
import { loadWallet, signManifest } from "@/lib/pkpass";
import { clientIp, rateLimited } from "@/lib/rateLimit";

/**
 * Signs one flight as an Apple Wallet pass. The server never stores trips: the
 * browser posts a single leg, gets back a .pkpass, and forgets.
 *
 * Safety notes:
 * - Signing material is server-side env only; this route returns pass bytes,
 *   never key material or env values.
 * - The body is capped and validated field-by-field; free text is length-limited
 *   and lands only in JSON string values inside the pass.
 * - Rate limited per IP (an RSA signature is not free).
 */

export const runtime = "nodejs";

const IATA = /^[A-Z]{3}$/;
const LOCAL = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/;
const MAX_BODY_BYTES = 16 * 1024;

const LEG_SCHEMA = z.object({
  id: z.string().min(1).max(200),
  originIata: z.string().regex(IATA),
  destIata: z.string().regex(IATA),
  airline: z.string().regex(/^[A-Z0-9]{2,3}$/).optional(),
  flightNumber: z.string().regex(/^[A-Z0-9]{1,6}$/).optional(),
  depLocal: z.string().regex(LOCAL),
  arrLocal: z.string().regex(LOCAL),
  terminal: z.string().max(8).optional(),
  gate: z.string().max(8).optional(),
  bookingRef: z.string().max(32).optional(),
  seat: z.string().max(8).optional(),
  source: z.enum(["manual", "screenshot", "import"]),
});

const BODY_SCHEMA = z.object({
  tripId: z.string().min(1).max(200),
  tripTitle: z.string().max(200),
  leg: LEG_SCHEMA,
});

export async function POST(req: Request) {
  if (rateLimited(`wallet:${clientIp(req)}`, 20)) {
    return NextResponse.json({ error: "Too many requests - slow down a moment." }, { status: 429 });
  }
  const cfg = loadWallet();
  if (!cfg) {
    return NextResponse.json({ error: "Apple Wallet is not configured on this server." }, { status: 503 });
  }
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "Request too large." }, { status: 413 });
  }

  const checked = BODY_SCHEMA.safeParse(await req.json().catch(() => null));
  if (!checked.success) {
    return NextResponse.json({ error: "That flight could not be read." }, { status: 400 });
  }
  const { tripId, tripTitle, leg } = checked.data;

  const now = new Date().toISOString();
  const built = buildBoardingPass(
    { id: tripId, title: tripTitle, legs: [leg], createdAt: now, updatedAt: now },
    leg,
    sharedAirportIndex(),
    { passTypeIdentifier: cfg.passTypeIdentifier, teamIdentifier: cfg.teamIdentifier, organizationName: "Layover" },
  );
  if (!built) {
    return NextResponse.json(
      { error: "That flight's airports or times could not be resolved, so no pass was made." },
      { status: 422 },
    );
  }

  const files = { "pass.json": utf8Encode(built.passJson), ...cfg.assets };
  let signature: Uint8Array;
  try {
    signature = signManifest(passManifest(files), cfg.signer);
  } catch (err) {
    return NextResponse.json(
      { error: `Signing failed: ${err instanceof Error ? err.message : "unknown error"}` },
      { status: 500 },
    );
  }
  const pkpass = packPass(files, signature);

  const flight = `${leg.airline ?? ""}${leg.flightNumber ?? ""}`.replace(/[^A-Z0-9]/g, "") || "flight";
  return new NextResponse(Buffer.from(pkpass) as BodyInit, {
    headers: {
      "Content-Type": "application/vnd.apple.pkpass",
      "Content-Disposition": `attachment; filename="${flight}-${leg.originIata}-${leg.destIata}.pkpass"`,
      "Cache-Control": "no-store",
    },
  });
}
