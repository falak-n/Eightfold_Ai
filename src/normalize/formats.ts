import { parsePhoneNumberFromString } from "libphonenumber-js";

export function normalizeEmail(raw: string): string | null {
  const trimmed = raw.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return null;
  return trimmed;
}

export function normalizePhone(raw: string, defaultCountry = "US"): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = parsePhoneNumberFromString(trimmed, defaultCountry as "US");
    if (parsed?.isValid()) return parsed.format("E.164");
  } catch {
    /* invalid */
  }
  return null;
}

export function normalizeName(raw: string): string | null {
  const trimmed = raw.trim().replace(/\s+/g, " ");
  if (!trimmed) return null;
  return trimmed
    .split(" ")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
}

/** Normalize date strings to YYYY-MM. Returns null if unparseable. */
export function normalizeMonth(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || /present|current|now/i.test(trimmed)) return null;

  const iso = trimmed.match(/^(\d{4})-(\d{2})(?:-\d{2})?$/);
  if (iso) return `${iso[1]}-${iso[2]}`;

  const slash = trimmed.match(/^(\d{1,2})\/(\d{4})$/);
  if (slash) return `${slash[2]}-${slash[1].padStart(2, "0")}`;

  const yearMonth = trimmed.match(/^(\d{4})[-/](\d{1,2})$/);
  if (yearMonth) return `${yearMonth[1]}-${yearMonth[2].padStart(2, "0")}`;

  const yearOnly = trimmed.match(/^(\d{4})$/);
  if (yearOnly) return `${yearOnly[1]}-01`;

  const monthYear = trimmed.match(/^([A-Za-z]{3,9})\s+(\d{4})$/);
  if (monthYear) {
    const month = monthNameToNumber(monthYear[1]);
    if (month) return `${monthYear[2]}-${month}`;
  }

  return null;
}

export function normalizeYear(raw: string | number | null | undefined): number | null {
  if (raw == null) return null;
  const n = typeof raw === "number" ? raw : parseInt(String(raw).trim(), 10);
  return Number.isFinite(n) && n >= 1950 && n <= 2100 ? n : null;
}

function monthNameToNumber(name: string): string | null {
  const months: Record<string, string> = {
    jan: "01", january: "01",
    feb: "02", february: "02",
    mar: "03", march: "03",
    apr: "04", april: "04",
    may: "05",
    jun: "06", june: "06",
    jul: "07", july: "07",
    aug: "08", august: "08",
    sep: "09", sept: "09", september: "09",
    oct: "10", october: "10",
    nov: "11", november: "11",
    dec: "12", december: "12",
  };
  return months[name.toLowerCase()] ?? null;
}

const COUNTRY_MAP: Record<string, string> = {
  us: "US", usa: "US", "united states": "US", "u.s.": "US",
  uk: "GB", gb: "GB", "united kingdom": "GB", england: "GB",
  ca: "CA", canada: "CA",
  in: "IN", india: "IN",
  de: "DE", germany: "DE",
  fr: "FR", france: "FR",
  au: "AU", australia: "AU",
};

export function normalizeCountry(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (/^[A-Z]{2}$/.test(trimmed)) return trimmed.toUpperCase();
  return COUNTRY_MAP[trimmed.toLowerCase()] ?? null;
}

export function normalizeMatchKeyEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizeMatchKeyName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}
