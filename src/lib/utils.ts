import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function generateId(prefix = "id"): string {
  const random = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${random}`;
}

export function toDateOnly(isoOrDate: string): string {
  return isoOrDate.slice(0, 10);
}

export function getTodayDateOnly(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatShortDate(dateStr: string, lang: "en" | "es" = "en"): string {
  const clean = toDateOnly(dateStr);
  const [y, m, d] = clean.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString(lang === "es" ? "es-HN" : "en-US", {
    month: "short",
    day: "numeric",
  });
}

export function formatFullDate(dateStr: string, lang: "en" | "es" = "en"): string {
  const clean = toDateOnly(dateStr);
  const [y, m, d] = clean.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString(lang === "es" ? "es-HN" : "en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
