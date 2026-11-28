"use client";

import { useEffect, useRef, useState } from "react";
import type { FlightLeg, NormalizedLeg, ParsedFlightDraft } from "@layover/core";
import { normalizedToLeg, parseFlightNumber, sharedAirlineIndex } from "@layover/core";
import { lookupFlight } from "../lib/flightLookup";
import { AirportPicker } from "./AirportPicker";

const inputCls =
  "w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100";

interface ParseResult {
  draft: ParsedFlightDraft;
  normalized: NormalizedLeg;
}

interface Edits {
  origin?: string;
  dest?: string;
  depDate?: string;
  depTime?: string;
  arrDate?: string;
  arrTime?: string;
  airline?: string;
  flightNumber?: string;
  price?: string;
  currency?: string;
  bookingRef?: string;
}

const CONFIDENCE_DOT: Record<string, string> = {
  exact: "bg-emerald-500",
  resolved: "bg-sky-500",
  ambiguous: "bg-amber-500",
  missing: "bg-red-400",
};

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function buildLeg(r: ParseResult, e: Edits | undefined): FlightLeg | null {
  return normalizedToLeg(r.normalized, {
    originIata: e?.origin || undefined,
    destIata: e?.dest || undefined,
    depLocal: e?.depDate && e?.depTime ? `${e.depDate}T${e.depTime}` : undefined,
    arrLocal: e?.arrDate && e?.arrTime ? `${e.arrDate}T${e.arrTime}` : undefined,
    airline: e?.airline || undefined,
    flightNumber: e?.flightNumber || undefined,
    price: e?.price && e.price.trim() ? Number(e.price) : undefined,
    currency: e?.currency || undefined,
    bookingRef: e?.bookingRef || undefined,
  });
}

function Dot({ level }: { level: string }) {
  return <span className={`inline-block h-2 w-2 rounded-full ${CONFIDENCE_DOT[level] ?? "bg-slate-300"}`} />;
}

function ReviewRow({
  result,
  edits,
  onEdit,
  onAdd,
}: {
  result: ParseResult;
  edits: Edits;
  onEdit: (patch: Edits) => void;
  onAdd: () => void;
}) {
  const n = result.normalized;
  const leg = buildLeg(result, edits);
  const c = n.confidence;
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupMsg, setLookupMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const airlineCode = edits.airline ?? n.airline ?? "";
  const flightNo = edits.flightNumber ?? n.flightNumber ?? "";
  const airlineName = airlineCode ? sharedAirlineIndex().get(airlineCode)?.name : undefined;

  const doLookup = async () => {
    const probe = parseFlightNumber(`${airlineCode}${flightNo}`) ?? parseFlightNumber(flightNo);
    if (!probe?.airline || !probe.number) {
      setLookupMsg({ tone: "err", text: "Need an airline code + number, e.g. AC65." });
      return;
    }
    setLookingUp(true);
    setLookupMsg(null);
    try {
      const r = await lookupFlight(`${probe.airline}${probe.number}`);
      onEdit({
        origin: r.origin.iata ?? undefined,
        dest: r.destination.iata ?? undefined,
        airline: r.airline.iata ?? undefined,
        flightNumber: probe.number,
      });
      setLookupMsg({
        tone: "ok",
        text: `${r.callsign} — ${r.airline.name}: ${r.origin.city || r.origin.name} → ${r.destination.city || r.destination.name}`,
      });
    } catch (e) {
      setLookupMsg({ tone: "err", text: e instanceof Error ? e.message : "Lookup failed." });
    } finally {
      setLookingUp(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 p-4">
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
        <span className="flex items-center gap-1"><Dot level={c.origin} /> route</span>
        <span className="flex items-center gap-1"><Dot level={c.when} /> departure</span>
        <span className="flex items-center gap-1"><Dot level={c.whenArr} /> arrival</span>
        <span className="flex items-center gap-1"><Dot level={c.identity} /> flight no.</span>
        <span className="text-slate-400">green = read directly, blue = derived, amber = check, red = missing</span>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <AirportPicker label="From" value={edits.origin ?? n.originCode ?? n.originCandidates[0]?.iata ?? ""} onChange={(v) => onEdit({ origin: v })} />
        <AirportPicker label="To" value={edits.dest ?? n.destCode ?? n.destCandidates[0]?.iata ?? ""} onChange={(v) => onEdit({ dest: v })} />
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <label className="block">
          <span className="mb-1 block text-xs text-slate-500">Departure date</span>
          <input type="date" value={edits.depDate ?? n.date ?? ""} onChange={(e) => onEdit({ depDate: e.target.value })} className={inputCls} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs text-slate-500">Time</span>
          <input type="time" value={edits.depTime ?? n.time ?? ""} onChange={(e) => onEdit({ depTime: e.target.value })} className={inputCls} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs text-slate-500">Arrival date</span>
          <input type="date" value={edits.arrDate ?? n.arrDate ?? ""} onChange={(e) => onEdit({ arrDate: e.target.value })} className={inputCls} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs text-slate-500">Time</span>
          <input type="time" value={edits.arrTime ?? n.arrTime ?? ""} onChange={(e) => onEdit({ arrTime: e.target.value })} className={inputCls} />
        </label>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
        <label className="block">
          <span className="mb-1 block text-xs text-slate-500">Airline</span>
          <input value={edits.airline ?? n.airline ?? ""} onChange={(e) => onEdit({ airline: e.target.value })} maxLength={3} className={inputCls} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs text-slate-500">Flight no.</span>
          <input value={edits.flightNumber ?? n.flightNumber ?? ""} onChange={(e) => onEdit({ flightNumber: e.target.value })} className={inputCls} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs text-slate-500">Price</span>
          <input value={edits.price ?? (n.price != null ? String(n.price) : "")} onChange={(e) => onEdit({ price: e.target.value })} inputMode="decimal" className={inputCls} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs text-slate-500">Currency</span>
          <input value={edits.currency ?? n.currency ?? ""} onChange={(e) => onEdit({ currency: e.target.value })} maxLength={3} className={inputCls} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs text-slate-500">Booking ref</span>
          <input value={edits.bookingRef ?? n.bookingRef ?? ""} onChange={(e) => onEdit({ bookingRef: e.target.value })} className={inputCls} />
        </label>
      </div>

      {flightNo && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void doLookup()}
            disabled={lookingUp}
            className="rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-medium text-sky-700 hover:bg-sky-100 disabled:opacity-50"
          >
            {lookingUp ? "Looking up…" : "Look up route"}
          </button>
          {lookupMsg && (
            <span className={`text-xs ${lookupMsg.tone === "ok" ? "text-emerald-700" : "text-red-600"}`}>
              {lookupMsg.text}
            </span>
          )}
          {airlineName && <span className="text-xs text-slate-500">{airlineName}</span>}
        </div>
      )}

      <div className="mt-3 flex items-center justify-end gap-3">
        {!leg && <span className="text-xs text-red-500">Needs origin, destination, date and time before adding.</span>}
        <button
          onClick={onAdd}
          disabled={!leg}
          className="rounded-lg bg-sky-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Add this flight
        </button>
      </div>
    </div>
  );
}

export function ScreenshotIngest({
  onAdd,
  onCancel,
}: {
  onAdd: (legs: FlightLeg[]) => void;
  onCancel: () => void;
}) {
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<ParseResult[]>([]);
  const [edits, setEdits] = useState<Record<number, Edits>>({});
  const inputRef = useRef<HTMLInputElement>(null);
  const previewsRef = useRef<string[]>([]);

  useEffect(() => {
    fetch("/api/parse")
      .then((r) => r.json())
      .then((d: { configured?: boolean }) => setConfigured(Boolean(d.configured)))
      .catch(() => setConfigured(false));
  }, []);

  useEffect(() => {
    return () => {
      previewsRef.current.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  const acceptFiles = (list: FileList | null) => {
    const imgs = Array.from(list ?? [])
      .filter((f) => f.type.startsWith("image/"))
      .slice(0, 8);
    const urls = imgs.map((f) => URL.createObjectURL(f));
    previewsRef.current.forEach((u) => URL.revokeObjectURL(u));
    previewsRef.current = urls;
    setFiles(imgs);
    setPreviews(urls);
    setResults([]);
    setEdits({});
    setError(null);
  };

  const parse = async () => {
    if (files.length === 0) return;
    setParsing(true);
    setError(null);
    try {
      const images = await Promise.all(files.map(fileToDataUrl));
      const res = await fetch("/api/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ images }),
      });
      const data = (await res.json().catch(() => ({}))) as { results?: ParseResult[]; error?: string };
      if (!res.ok) {
        setError(data.error ?? `Parsing failed (HTTP ${res.status})`);
        return;
      }
      setResults(data.results ?? []);
      setEdits({});
    } catch (err) {
      setError(err instanceof Error ? err.message : "Parsing failed");
    } finally {
      setParsing(false);
    }
  };

  const addRow = (idx: number) => {
    const leg = buildLeg(results[idx], edits[idx]);
    if (!leg) return;
    onAdd([leg]);
    setResults(results.filter((_, i) => i !== idx));
    setEdits(Object.fromEntries(Object.entries(edits).filter(([k]) => Number(k) !== idx)));
  };

  const addAll = () => {
    const legs = results
      .map((r, i) => buildLeg(r, edits[i]))
      .filter((l): l is FlightLeg => l !== null);
    if (legs.length === 0) return;
    onAdd(legs);
  };

  const validCount = results.filter((r, i) => buildLeg(r, edits[i]) !== null).length;

  return (
    <div className="space-y-4">
      {configured === false && (
        <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">
          <p className="font-medium">Screenshot parsing is not configured yet.</p>
          <p className="mt-1">
            Set <code className="rounded bg-amber-100 px-1">VISION_BASE_URL</code>,{" "}
            <code className="rounded bg-amber-100 px-1">VISION_API_KEY</code> and{" "}
            <code className="rounded bg-amber-100 px-1">VISION_MODEL</code> in{" "}
            <code className="rounded bg-amber-100 px-1">apps/web/.env.local</code> (see{" "}
            <code className="rounded bg-amber-100 px-1">.env.example</code>) and restart the dev server.
            Manual entry always works without it.
          </p>
        </div>
      )}

      {results.length === 0 && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            acceptFiles(e.dataTransfer.files);
          }}
          onClick={() => inputRef.current?.click()}
          className={`cursor-pointer rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
            dragOver ? "border-sky-400 bg-sky-50" : "border-slate-300 hover:border-sky-300 hover:bg-slate-50"
          }`}
        >
          <p className="font-medium">Drop booking screenshots here</p>
          <p className="mt-1 text-sm text-slate-500">
            Confirmations, e-tickets, check-in screens — PNG or JPG, up to 8 at once.
          </p>
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              acceptFiles(e.target.files);
              e.target.value = "";
            }}
          />
        </div>
      )}

      {previews.length > 0 && results.length === 0 && (
        <div className="flex flex-wrap gap-2">
          {previews.map((url, i) => (
            <div key={url} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt={`screenshot ${i + 1}`} className="h-24 w-36 rounded-lg border border-slate-200 object-cover" />
              <button
                onClick={() => {
                  URL.revokeObjectURL(url);
                  previewsRef.current = previewsRef.current.filter((u) => u !== url);
                  setFiles(files.filter((_, j) => j !== i));
                  setPreviews(previews.filter((_, j) => j !== i));
                }}
                className="absolute -right-1.5 -top-1.5 rounded-full bg-slate-800 px-1.5 text-xs text-white"
                aria-label="Remove image"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}

      {error && <div className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</div>}

      {results.length === 0 && (
        <div className="flex items-center justify-end gap-2">
          <button onClick={onCancel} className="rounded-lg px-4 py-2 text-sm text-slate-600 hover:bg-slate-100">
            Cancel
          </button>
          <button
            onClick={() => void parse()}
            disabled={configured === false || files.length === 0 || parsing}
            className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {parsing ? "Reading screenshots…" : `Extract flights${files.length > 0 ? ` from ${files.length}` : ""}`}
          </button>
        </div>
      )}

      {results.length > 0 && (
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Found {results.length} flight{results.length === 1 ? "" : "s"}. Check the amber and red fields, then
            add them to your trip.
          </p>
          {results.map((r, i) => (
            <ReviewRow key={i} result={r} edits={edits[i] ?? {}} onEdit={(patch) => setEdits({ ...edits, [i]: { ...edits[i], ...patch } })} onAdd={() => addRow(i)} />
          ))}
          <div className="flex items-center justify-between">
            <button onClick={onCancel} className="rounded-lg px-4 py-2 text-sm text-slate-600 hover:bg-slate-100">
              Close
            </button>
            <button
              onClick={addAll}
              disabled={validCount === 0}
              className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Add {validCount} flight{validCount === 1 ? "" : "s"} to trip
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
