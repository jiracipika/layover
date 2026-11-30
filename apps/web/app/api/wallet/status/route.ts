import { NextResponse } from "next/server";
import { walletStatus } from "@/lib/pkpass";

/** Whether this deployment can sign Apple Wallet passes. Never cached. */
export async function GET() {
  return NextResponse.json(walletStatus(), {
    headers: { "Cache-Control": "no-store" },
  });
}
