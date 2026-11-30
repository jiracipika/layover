"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { TripView } from "@/components/TripView";
import { useTrips } from "@/lib/store";

export default function TripPage() {
  const params = useParams<{ id: string }>();
  const store = useTrips();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  if (!mounted) {
    return <div className="mx-auto max-w-3xl px-6 py-16 text-ink-soft">Loading…</div>;
  }

  const trip = store.trips.find((t) => t.id === params.id);
  if (!trip) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-16">
        <p className="text-lg">Trip not found.</p>
        <p className="mt-2 text-sm text-ink-soft">
          It may live in another browser profile, or was deleted. Trips are stored locally in this
          browser — open the trip on the other device and use "Share trip" to send it here.
        </p>
        <Link href="/" className="mt-4 inline-block text-crimson hover:underline">
          ← Back to trips
        </Link>
      </main>
    );
  }

  return <TripView tripId={trip.id} />;
}
