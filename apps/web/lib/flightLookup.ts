export interface LookupAirport {
  iata: string | null;
  name: string;
  city: string;
  country: string;
  tz: string | null;
}

export interface LookupResult {
  ok: true;
  callsign: string;
  callsignIata: string | null;
  airline: { iata: string | null; icao: string; name: string };
  origin: LookupAirport;
  destination: LookupAirport;
}

/**
 * Client helper for /api/flight-lookup. Throws with a user-readable message
 * on any non-ok response.
 */
export async function lookupFlight(flight: string, signal?: AbortSignal): Promise<LookupResult> {
  const res = await fetch(`/api/flight-lookup?flight=${encodeURIComponent(flight)}`, { signal });
  const data = (await res.json().catch(() => null)) as
    | LookupResult
    | { ok: false; error: string }
    | null;
  if (!data) throw new Error("Route lookup failed.");
  if (!data.ok) throw new Error(data.error);
  return data;
}
