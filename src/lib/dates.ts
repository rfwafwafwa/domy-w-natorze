/** Daty trzymamy jako 'YYYY-MM-DD' (czas UTC) – bez pułapek stref czasowych. */

export const MS_DAY = 24 * 60 * 60 * 1000;

export function parseISO(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map((v) => Number(v));
  return new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1));
}

export function toISO(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function todayISO(): string {
  return toISO(new Date());
}

export function addDays(dateStr: string, days: number): string {
  return toISO(new Date(parseISO(dateStr).getTime() + days * MS_DAY));
}

export function diffDays(from: string, to: string): number {
  return Math.round((parseISO(to).getTime() - parseISO(from).getTime()) / MS_DAY);
}

export function nightsBetween(checkIn: string, checkOut: string): number {
  return diffDays(checkIn, checkOut);
}

/** Lista nocy pomiędzy zameldowaniem a wymeldowaniem. */
export function nightsList(checkIn: string, checkOut: string): string[] {
  const out: string[] = [];
  let cursor = checkIn;
  let guard = 0;
  while (parseISO(cursor) < parseISO(checkOut) && guard < 400) {
    out.push(cursor);
    cursor = addDays(cursor, 1);
    guard += 1;
  }
  return out;
}

/** 1 = poniedziałek ... 7 = niedziela */
export function isoWeekday(dateStr: string): number {
  const day = parseISO(dateStr).getUTCDay();
  return day === 0 ? 7 : day;
}

export function isValidISODate(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(parseISO(value).getTime());
}

const MONTHS_PL = [
  "stycznia",
  "lutego",
  "marca",
  "kwietnia",
  "maja",
  "czerwca",
  "lipca",
  "sierpnia",
  "września",
  "października",
  "listopada",
  "grudnia",
];

const WEEKDAYS_PL = [
  "poniedziałek",
  "wtorek",
  "środa",
  "czwartek",
  "piątek",
  "sobota",
  "niedziela",
];

export function formatDatePL(dateStr: string, withWeekday = false): string {
  if (!isValidISODate(dateStr)) return dateStr;
  const d = parseISO(dateStr);
  const base = `${d.getUTCDate()} ${MONTHS_PL[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  if (!withWeekday) return base;
  return `${WEEKDAYS_PL[isoWeekday(dateStr) - 1]}, ${base}`;
}

export function formatShortPL(dateStr: string): string {
  if (!isValidISODate(dateStr)) return dateStr;
  const d = parseISO(dateStr);
  return `${String(d.getUTCDate()).padStart(2, "0")}.${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function formatDateTimePL(value: Date | string | null | undefined): string {
  if (!value) return "–";
  const d = typeof value === "string" ? new Date(value) : value;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
