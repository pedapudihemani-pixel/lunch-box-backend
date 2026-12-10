const IST_OFFSET_MS = 330 * 60 * 1000;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function nowIso(): string {
  return new Date().toISOString();
}

/** YYYY-MM-DD of the given instant in Asia/Kolkata. */
export function istDateKey(value: Date | string = new Date()): string {
  const t = new Date(value).getTime() + IST_OFFSET_MS;
  return new Date(t).toISOString().slice(0, 10);
}

/** UTC ISO string of 00:00 IST on the given IST date key. */
export function istDayStartIso(dateKey: string): string {
  return new Date(Date.parse(`${dateKey}T00:00:00.000Z`) - IST_OFFSET_MS).toISOString();
}

export function addDaysToKey(dateKey: string, days: number): string {
  const t = Date.parse(`${dateKey}T00:00:00.000Z`) + days * 86400000;
  return new Date(t).toISOString().slice(0, 10);
}

/** Oldest → newest list of the last `n` IST date keys ending today. */
export function lastNDayKeys(n: number): string[] {
  const today = istDateKey();
  return Array.from({ length: n }, (_, i) => addDaysToKey(today, i - (n - 1)));
}

export function weekdayShort(dateKey: string): string {
  return WEEKDAYS[new Date(`${dateKey}T00:00:00.000Z`).getUTCDay()];
}

export function isValidDateKey(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
}
