import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const inr = (n: number | string | null | undefined) =>
  n === null || n === undefined || n === "" ? "" : `₹${Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

/** "YYYY-MM-DD" for the current moment in the given IANA timezone. */
export function todayIn(tz: string, offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

/** "HH:MM" current wall-clock time in tz. */
export function nowTimeIn(tz: string) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());
}

export function fmtTime(t: string | null | undefined) {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  const ampm = h >= 12 ? "PM" : "AM";
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${ampm}`;
}

export function fmtDate(d: string, opts: Intl.DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long", year: "numeric" }) {
  return new Date(`${d}T12:00:00Z`).toLocaleDateString("en-IN", { ...opts, timeZone: "UTC" });
}

export function fmtDateTime(iso: string | null | undefined, tz = "Asia/Kolkata") {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-IN", { timeZone: tz, dateStyle: "medium", timeStyle: "short" });
}

export function siteUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
}

export const slugify = (s: string) =>
  s.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
