import { formatInTimeZone } from "date-fns-tz";

export const IST_TZ = "Asia/Kolkata";

/** Formats any ISO timestamp in India time: "30 Dec 2026, 8:15 PM". */
export function formatIstDateTime(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return formatInTimeZone(d, IST_TZ, "dd MMM yyyy, h:mm a");
}

export function formatIstDate(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return formatInTimeZone(d, IST_TZ, "dd MMM yyyy");
}

export function todayIstDate(): string {
  return formatInTimeZone(new Date(), IST_TZ, "yyyy-MM-dd");
}

/** Converts a local datetime-local input value into an ISO 8601 string with +05:30 offset. */
export function toIstIso(dateTimeLocal: string): string {
  if (!dateTimeLocal) return "";
  if (/[zZ]|[+-]\d{2}:\d{2}$/.test(dateTimeLocal)) return dateTimeLocal;
  const normalized = dateTimeLocal.length === 16 ? `${dateTimeLocal}:00` : dateTimeLocal;
  return `${normalized}+05:30`;
}

/** Checks whether a LOCAL outpass is same-day and ends strictly before hostel curfew (HH:mm). */
export function validateLocalOutpassAgainstCurfew(
  startLocal: string,
  endLocal: string,
  curfewTime: string,
): string | null {
  const start = new Date(toIstIso(startLocal));
  const end = new Date(toIstIso(endLocal));
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return "Enter valid departure and return times.";
  }
  if (end <= start) return "Return time must be after departure time.";

  const startDay = formatInTimeZone(start, IST_TZ, "yyyy-MM-dd");
  const endDay = formatInTimeZone(end, IST_TZ, "yyyy-MM-dd");
  if (startDay !== endDay) {
    return "LOCAL outpass must start and end on the same day.";
  }
  const endHm = formatInTimeZone(end, IST_TZ, "HH:mm");
  if (endHm > curfewTime) {
    return `LOCAL outpass must end before hostel curfew (${curfewTime}).`;
  }
  return null;
}

/** Milliseconds until next QR refresh: 75% of lifetime measured from fetch time. */
export function qrRefreshDelayMs(ttlSeconds?: number | null): number {
  const ttl = ttlSeconds && ttlSeconds > 0 ? ttlSeconds : 60;
  return Math.max(1000, Math.floor(ttl * 0.75 * 1000));
}
