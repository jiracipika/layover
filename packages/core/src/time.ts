/**
 * Timezone-correct time math with zero dependencies.
 * Local wall-clock strings are converted to UTC instants via Intl offset probing.
 */

const partsCache = new Map<string, Intl.DateTimeFormat>();

function formatterFor(tz: string): Intl.DateTimeFormat {
  let f = partsCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    partsCache.set(tz, f);
  }
  return f;
}

/** Offset (ms) of tz at a given instant. Positive = ahead of UTC. */
export function tzOffsetMs(instant: Date, tz: string): number {
  const parts = formatterFor(tz).formatToParts(instant);
  const m: Record<string, number> = {};
  for (const p of parts) {
    if (p.type !== "literal") m[p.type] = Number(p.value);
  }
  const asUtc = Date.UTC(m.year, m.month - 1, m.day, m.hour, m.minute, m.second);
  return asUtc - instant.getTime();
}

/**
 * Convert a local wall-clock string ("2026-03-04T12:35:00" or "2026-03-04T12:35")
 * in the given IANA timezone to the real UTC instant. Probes twice to settle DST.
 */
export function zonedTimeToUtc(local: string, tz: string): Date {
  const naive = Date.parse(local.length === 16 ? `${local}:00Z` : `${local}Z`);
  if (Number.isNaN(naive)) throw new Error(`bad datetime: ${local}`);
  let ts = naive;
  for (let i = 0; i < 2; i++) {
    ts = naive - tzOffsetMs(new Date(ts), tz);
  }
  return new Date(ts);
}

/** "2026-03-04" for the given instant as seen in the given timezone. */
export function localDateKey(instant: Date, tz: string): string {
  return formatterFor(tz)
    .format(instant)
    .replace(/^(\d+)\/(\d+)\/(\d+).*/, (_s, mo, d, y) => {
      return `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
    });
}

/** "Mar 4, 12:35" in the given timezone. */
export function formatLocal(instant: Date, tz: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(instant);
}

/** "1:30 PM" in the given timezone. */
export function formatTime(instant: Date, tz: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(instant);
}

/** Best-effort timezone abbreviation: "EST", "JST"; falls back to "UTC+09:00" style. */
export function tzAbbrev(instant: Date, tz: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    timeZoneName: "short",
  }).formatToParts(instant);
  const name = parts.find((p) => p.type === "timeZoneName")?.value ?? "";
  return name || tz;
}

/** Minutes between two instants. */
export function minutesBetween(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / 60000);
}

/** "14h 20m" (negative-safe). */
export function formatDuration(minutes: number): string {
  const abs = Math.abs(minutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  const sign = minutes < 0 ? "-" : "";
  if (h === 0) return `${sign}${m}m`;
  return `${sign}${h}h ${String(m).padStart(2, "0")}m`;
}

/** Format a Date as a UTC basic string for iCalendar: 20260304T124500Z */
export function icsUtc(instant: Date): string {
  return instant.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}
