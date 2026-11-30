"use client";

import { useEffect, useRef, useState } from "react";
import type { Trip } from "@layover/core";
import { tripShareUrl, tripShareUrlAsync } from "@layover/core";
import { Modal } from "./Modal";

const INK = "#16233a";
const PAPER = "#fffdf8";

/** Share the whole trip as one link (the data rides in the URL fragment) with a QR for phones. */
export function ShareModal({ trip, onClose }: { trip: Trip; onClose: () => void }) {
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);
  const [qrError, setQrError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const canNativeShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  useEffect(() => {
    let on = true;
    // Deflated first (shorter link, sparser QR); plain encoding as a fallback.
    void tripShareUrlAsync(window.location.origin, trip).then((url) => {
      if (on) setLink(url ?? tripShareUrl(window.location.origin, trip));
    });
  }, [trip]);

  useEffect(() => {
    if (!link || !canvasRef.current) return;
    let on = true;
    void import("qrcode")
      .then(({ toCanvas }) =>
        toCanvas(canvasRef.current, link, {
          width: 320,
          margin: 1,
          errorCorrectionLevel: "L",
          color: { dark: INK, light: PAPER },
        }),
      )
      .then(() => {
        if (on) setQrError(null);
      })
      .catch(() => {
        if (on) setQrError("This trip is too long for a QR code. Send the link instead.");
      });
    return () => {
      on = false;
    };
  }, [link]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      canvasRef.current?.parentElement?.querySelector("input")?.select();
    }
  };

  return (
    <Modal title="Share this trip" onClose={onClose} wide>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-[auto_1fr] sm:items-center">
        <div className="justify-self-center">
          <canvas
            ref={canvasRef}
            width={320}
            height={320}
            role="img"
            aria-label="QR code that opens this trip on a phone"
            className="block rounded-md border border-line bg-card"
          />
          {qrError && <p className="mt-2 max-w-[14rem] text-center text-xs text-amber">{qrError}</p>}
        </div>
        <div className="min-w-0">
          <p className="text-sm text-ink-soft">
            The whole trip is packed into this link, so nothing is stored on a server. Scan the code with your
            phone camera, or send the link to a travel partner.
          </p>
          <label className="mt-4 block">
            <span className="field-label">Link</span>
            <input readOnly value={link} onFocus={(e) => e.currentTarget.select()} className="field w-full font-mono text-xs" />
          </label>
          <div className="mt-4 flex flex-wrap gap-2">
            <button className="btn btn-primary" onClick={copy}>
              {copied ? "Copied" : "Copy link"}
            </button>
            {canNativeShare && (
              <button
                className="btn"
                onClick={() => void navigator.share({ title: trip.title, url: link }).catch(() => undefined)}
              >
                Share...
              </button>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
