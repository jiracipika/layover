import Link from "next/link";

export const metadata = { title: "Offline - Layover" };

/** Shown by the service worker when a page is requested with no network. */
export default function OfflinePage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <p className="text-sm font-semibold text-crimson">No connection</p>
      <h1 className="mt-1 font-display text-5xl font-bold leading-none">You are offline.</h1>
      <p className="mt-4 max-w-md text-sm text-ink-soft">
        Your trips are saved in this browser, so any trip you have opened here before still works. Flights you
        have not opened yet, flight-number lookup, and screenshot parsing need a connection.
      </p>
      <Link href="/" className="btn btn-primary mt-6 inline-block no-underline">
        Go to my trips
      </Link>
    </main>
  );
}
