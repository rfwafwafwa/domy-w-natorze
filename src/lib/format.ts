/** Formatowanie kwot – wszystkie kwoty w bazie są w groszach. */

export function formatPLN(grosze: number, opts: { decimals?: boolean } = {}): string {
  const value = (grosze ?? 0) / 100;
  const decimals = opts.decimals ?? !Number.isInteger(value);
  return new Intl.NumberFormat("pl-PL", {
    style: "currency",
    currency: "PLN",
    minimumFractionDigits: decimals ? 2 : 0,
    maximumFractionDigits: decimals ? 2 : 0,
  }).format(value);
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat("pl-PL").format(value);
}

export function zlToGrosze(value: number): number {
  return Math.round(value * 100);
}

export function groszeToZl(value: number): number {
  return Math.round(value / 100);
}

export function slugify(value: string): string {
  const map: Record<string, string> = {
    ą: "a",
    ć: "c",
    ę: "e",
    ł: "l",
    ń: "n",
    ó: "o",
    ś: "s",
    ź: "z",
    ż: "z",
  };
  return value
    .toLowerCase()
    .replace(/[ąćęłńóśźż]/g, (c) => map[c] ?? c)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90);
}

export function truncate(value: string, max = 140): string {
  if (value.length <= max) return value;
  return `${value.slice(0, max - 1).trimEnd()}…`;
}
