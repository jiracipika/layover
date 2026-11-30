"use client";

import { useEffect, useState } from "react";
import type { FlightLeg } from "@layover/core";

/**
 * "Add to Apple Wallet" for one flight. Renders nothing unless this deployment
 * can sign passes and the device can open them, so the button never appears
 * where it would only download a file the user cannot use.
 */

let statusPromise: Promise<boolean> | null = null;
function walletAvailable(): Promise<boolean> {
  if (!statusPromise) {
    statusPromise = fetch("/api/wallet/status", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<{ configured?: boolean }>) : { configured: false }))
      .then((s) => s.configured === true)
      .catch(() => false);
  }
  return statusPromise;
}

function appleDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  // iPadOS reports itself as a Mac with a touch screen
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}

function WalletGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 7V5.5A1.5 1.5 0 0 0 18.5 4h-13A1.5 1.5 0 0 0 4 5.5v13A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V17" />
      <path d="M21 10h-5a2 2 0 0 0 0 4h5z" />
    </svg>
  );
}

export function WalletButton({
  tripId,
  tripTitle,
  leg,
}: {
  tripId: string;
  tripTitle: string;
  leg: FlightLeg;
}) {
  const [available, setAvailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!appleDevice()) return;
    let on = true;
    void walletAvailable().then((a) => {
      if (on) setAvailable(a);
    });
    return () => {
      on = false;
    };
  }, []);

  if (!available) return null;

  const flight = `${leg.airline ?? ""}${leg.flightNumber ?? ""}` || "flight";

  const add = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/wallet/pass", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ tripId, tripTitle, leg }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? `Wallet returned HTTP ${res.status}.`);
      }
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = `${flight}-${leg.originIata}-${leg.destIata}.pkpass`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not create the pass.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <span className="no-print flex w-full flex-col items-start gap-1 md:w-auto">
      <button
        type="button"
        onClick={add}
        disabled={busy}
        className="inline-flex items-center gap-1.5 rounded-full bg-black px-3 py-1.5 text-sm font-semibold text-white transition-[transform,box-shadow] hover:-translate-y-0.5 hover:bg-ink disabled:opacity-60 sm:px-3.5"
      >
        <WalletGlyph />
        {busy ? "Adding..." : "Add to Apple Wallet"}
      </button>
      {error && (
        <span role="alert" className="max-w-[14rem] text-xs text-crimson">
          {error}
        </span>
      )}
    </span>
  );
}
