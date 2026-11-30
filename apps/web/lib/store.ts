"use client";

import { useEffect, useState } from "react";
import type { FlightLeg, Trip } from "@layover/core";

/**
 * Local-first trip store: localStorage-backed with a tiny pub-sub so every
 * subscribed component re-renders on mutation. No accounts in v1.
 */

const KEY = "layover.trips.v1";

type Listener = () => void;
const listeners = new Set<Listener>();
let cache: Trip[] | null = null;

function readFromStorage(): Trip[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as Trip[]) : [];
  } catch {
    return [];
  }
}

function getTrips(): Trip[] {
  if (cache === null) cache = readFromStorage();
  return cache;
}

function commit(next: Trip[]) {
  cache = next;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // storage full/unavailable: keep in-memory state, surface on next load
    }
  }
  listeners.forEach((l) => l());
}

function mutate(id: string, fn: (t: Trip) => Trip) {
  const trips = getTrips();
  const idx = trips.findIndex((t) => t.id === id);
  if (idx === -1) return;
  const next = [...trips];
  next[idx] = { ...fn(trips[idx]), updatedAt: new Date().toISOString() };
  commit(next);
}

export function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `id-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
}

export function useTrips() {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const l = () => setVersion((v) => v + 1);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);

  const trips = getTrips();
  void version;

  return {
    trips,
    createTrip(title: string): Trip {
      const now = new Date().toISOString();
      const trip: Trip = {
        id: newId(),
        title: title.trim() || "Untitled trip",
        legs: [],
        createdAt: now,
        updatedAt: now,
      };
      commit([...getTrips(), trip]);
      return trip;
    },
    deleteTrip(id: string) {
      commit(getTrips().filter((t) => t.id !== id));
    },
    renameTrip(id: string, title: string) {
      mutate(id, (t) => ({ ...t, title: title.trim() || t.title }));
    },
    addLeg(tripId: string, leg: FlightLeg) {
      mutate(tripId, (t) => ({ ...t, legs: [...t.legs, leg] }));
    },
    addLegs(tripId: string, legs: FlightLeg[]) {
      if (legs.length === 0) return;
      mutate(tripId, (t) => ({ ...t, legs: [...t.legs, ...legs] }));
    },
    updateLeg(tripId: string, leg: FlightLeg) {
      mutate(tripId, (t) => ({
        ...t,
        legs: t.legs.map((l) => (l.id === leg.id ? leg : l)),
      }));
    },
    removeLeg(tripId: string, legId: string) {
      mutate(tripId, (t) => ({ ...t, legs: t.legs.filter((l) => l.id !== legId) }));
    },
    moveLeg(tripId: string, legId: string, dir: -1 | 1) {
      mutate(tripId, (t) => {
        const idx = t.legs.findIndex((l) => l.id === legId);
        const to = idx + dir;
        if (idx === -1 || to < 0 || to >= t.legs.length) return t;
        const legs = [...t.legs];
        [legs[idx], legs[to]] = [legs[to], legs[idx]];
        return { ...t, legs };
      });
    },
    sortByDeparture(tripId: string) {
      mutate(tripId, (t) => ({
        ...t,
        legs: [...t.legs].sort((a, b) => (a.depLocal || "9999").localeCompare(b.depLocal || "9999")),
      }));
    },
    /** Overwrite a trip with a version from elsewhere (a share link), keeping its id. */
    replaceTrip(incoming: Trip) {
      mutate(incoming.id, () => ({ ...incoming, updatedAt: new Date().toISOString() }));
    },
    importTrips(incoming: Trip[]): number {
      const existing = getTrips();
      const ids = new Set(existing.map((t) => t.id));
      let added = 0;
      const merged = [...existing];
      for (const t of incoming) {
        if (!t || typeof t.id !== "string" || !Array.isArray(t.legs)) continue;
        if (ids.has(t.id)) continue;
        merged.push(t);
        ids.add(t.id);
        added += 1;
      }
      if (added > 0) commit(merged);
      return added;
    },
  };
}

/** Download helper for exports. */
export function downloadFile(name: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
