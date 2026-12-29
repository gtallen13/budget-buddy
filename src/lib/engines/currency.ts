import type { Currency, Language, MonthlyExchangeRate } from "@/types/models";
import { round2 } from "@/lib/utils";

export const DEFAULT_USD_TO_HNL = 26.97;

export function round4(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 10000) / 10000;
}

export function getMonthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

export function getBudgetId(year: number, month: number, userId: string): string {
  return `${getMonthKey(year, month)}-${userId}`;
}

export function parseMonthKey(key: string): { year: number; month: number } {
  const [y, m] = key.split("-").map(Number);
  return { year: y || new Date().getFullYear(), month: m || new Date().getMonth() + 1 };
}

export function formatMonthLabel(
  year: number,
  month: number,
  lang: Language = "en"
): string {
  const dt = new Date(year, month - 1, 1);
  if (lang === "es") {
    const m = dt.toLocaleDateString("es-HN", { month: "long" });
    const capitalized = m.charAt(0).toUpperCase() + m.slice(1);
    return `${capitalized} ${year}`;
  }
  return dt.toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

export function formatShortMonthLabel(
  year: number,
  month: number,
  lang: Language = "en"
): string {
  const dt = new Date(year, month - 1, 1);
  if (lang === "es") {
    const m = dt.toLocaleDateString("es-HN", { month: "short" }).replace(".", "");
    const capitalized = m.charAt(0).toUpperCase() + m.slice(1);
    return `${capitalized} ${year}`;
  }
  return dt.toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

export function shiftMonth(
  year: number,
  month: number,
  delta: number
): { year: number; month: number } {
  const dt = new Date(year, month - 1 + delta, 1);
  return { year: dt.getFullYear(), month: dt.getMonth() + 1 };
}

export function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

export function getWeeksInMonth(year: number, month: number): number {
  return Math.max(4, Math.ceil(getDaysInMonth(year, month) / 7));
}

export function getExchangeRateForMonth(
  rates: MonthlyExchangeRate[],
  year: number,
  month: number
): number {
  const key = getMonthKey(year, month);
  const found = rates.find((r) => r.id === key);
  if (found && found.usdToHnl > 0) return found.usdToHnl;
  if (rates.length > 0) {
    const sorted = [...rates].sort((a, b) => b.id.localeCompare(a.id));
    if (sorted[0].usdToHnl > 0) return sorted[0].usdToHnl;
  }
  return DEFAULT_USD_TO_HNL;
}

export function convertCurrency(
  amount: number,
  from: Currency,
  to: Currency,
  usdToHnl: number
): number {
  if (!Number.isFinite(amount)) return 0;
  if (from === to) return round2(amount);
  const safeRate = usdToHnl > 0 ? usdToHnl : DEFAULT_USD_TO_HNL;
  if (from === "USD" && to === "HNL") {
    return round2(amount * safeRate);
  }
  return round2(amount / safeRate);
}

export interface FormatCurrencyOptions {
  showDecimals?: boolean;
  signed?: boolean;
  compact?: boolean;
}

export function formatCurrency(
  amount: number,
  currency: Currency,
  options: FormatCurrencyOptions = {}
): string {
  const { showDecimals = false, signed = false, compact = false } = options;
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const abs = Math.abs(safeAmount);
  const sign = signed ? (safeAmount > 0 ? "+" : safeAmount < 0 ? "-" : "") : safeAmount < 0 ? "-" : "";

  let formattedNum: string;
  if (compact && abs >= 1000) {
    const k = abs / 1000;
    formattedNum = `${k % 1 === 0 ? k.toFixed(0) : k.toFixed(1)}K`;
  } else {
    formattedNum = abs.toLocaleString("en-US", {
      minimumFractionDigits: showDecimals ? 2 : 0,
      maximumFractionDigits: showDecimals ? 2 : 0,
    });
  }

  const prefix = currency === "HNL" ? "L. " : "$";
  return `${sign}${prefix}${formattedNum}`;
}
