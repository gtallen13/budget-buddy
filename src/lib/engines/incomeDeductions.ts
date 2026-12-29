import type { Currency, DeductionMode, IncomeDeduction, Language, RecurringIncome } from "@/types/models";
import { round2 } from "@/lib/utils";
import { formatCurrency } from "./currency";

export const MAX_INCOME_DEDUCTIONS = 20;

export interface DeductionPreset {
  key: string;
  name: string;
  mode: DeductionMode;
  defaultValue?: number;
}

export const COMMON_DEDUCTION_PRESETS: DeductionPreset[] = [
  { key: "ihss", name: "IHSS", mode: "fixed" },
  { key: "rap", name: "RAP", mode: "percentage", defaultValue: 1.5 },
  { key: "isr", name: "Income Tax (ISR)", mode: "percentage" },
  { key: "health_insurance", name: "Health Insurance", mode: "percentage", defaultValue: 2 },
  { key: "life_insurance", name: "Life Insurance", mode: "fixed" },
  { key: "pension", name: "Pension Fund", mode: "percentage" },
];

export interface ComputedDeductionItem extends IncomeDeduction {
  computedAmount: number;
}

export interface IncomeBreakdown {
  grossAmount: number;
  totalDeductions: number;
  totalDeductionsPct: number;
  netAmount: number;
  exceedsGross: boolean;
  items: ComputedDeductionItem[];
}

export function computeDeductionAmount(
  grossAmount: number,
  deduction: Pick<IncomeDeduction, "mode" | "value">
): number {
  const safeGross = Number.isFinite(grossAmount) ? Math.max(0, grossAmount) : 0;
  const safeVal = Number.isFinite(deduction.value) ? Math.max(0, deduction.value) : 0;
  if (deduction.mode === "percentage") {
    const pct = Math.min(100, safeVal);
    return round2(safeGross * (pct / 100));
  }
  return round2(safeVal);
}

export function sanitizeDeductions(deductions?: IncomeDeduction[]): IncomeDeduction[] {
  if (!Array.isArray(deductions) || deductions.length === 0) return [];
  const cleaned: IncomeDeduction[] = [];
  for (const item of deductions) {
    if (cleaned.length >= MAX_INCOME_DEDUCTIONS) break;
    const name = (item.name ?? "").trim().slice(0, 120);
    const rawValue = Number(item.value);
    if (!name || !Number.isFinite(rawValue) || rawValue <= 0) continue;
    const mode: DeductionMode = item.mode === "percentage" ? "percentage" : "fixed";
    const value =
      mode === "percentage" ? round2(Math.min(100, Math.max(0, rawValue))) : round2(Math.max(0, rawValue));
    cleaned.push({
      id: item.id,
      name,
      mode,
      value,
    });
  }
  return cleaned;
}

export function computeIncomeBreakdown(
  grossAmount: number,
  deductions?: IncomeDeduction[]
): IncomeBreakdown {
  const safeGross = Number.isFinite(grossAmount) ? round2(Math.max(0, grossAmount)) : 0;
  const valid = sanitizeDeductions(deductions);
  const items: ComputedDeductionItem[] = valid.map((d) => ({
    ...d,
    computedAmount: computeDeductionAmount(safeGross, d),
  }));
  const totalDeductions = round2(items.reduce((sum, item) => sum + item.computedAmount, 0));
  const totalDeductionsPct =
    safeGross > 0 ? round2((totalDeductions / safeGross) * 100) : 0;
  const exceedsGross = totalDeductions > safeGross + 0.0001;
  const netAmount = round2(Math.max(0, safeGross - totalDeductions));

  return {
    grossAmount: safeGross,
    totalDeductions,
    totalDeductionsPct,
    netAmount,
    exceedsGross,
    items,
  };
}

export function getRecurringIncomeBreakdown(
  income: Pick<RecurringIncome, "expectedAmount" | "grossAmount" | "deductions">
): IncomeBreakdown {
  const hasDeductions = Array.isArray(income.deductions) && income.deductions.length > 0;
  if (!hasDeductions) {
    const net = Number.isFinite(income.expectedAmount)
      ? round2(Math.max(0, income.expectedAmount))
      : 0;
    return {
      grossAmount: net,
      totalDeductions: 0,
      totalDeductionsPct: 0,
      netAmount: net,
      exceedsGross: false,
      items: [],
    };
  }
  const gross =
    income.grossAmount !== undefined && Number.isFinite(income.grossAmount)
      ? income.grossAmount
      : income.expectedAmount;
  return computeIncomeBreakdown(gross, income.deductions);
}

export function formatDeductionsNote(
  breakdown: IncomeBreakdown,
  currency: Currency,
  lang: Language = "en"
): string | undefined {
  if (breakdown.items.length === 0) return undefined;
  const isEs = lang === "es";
  const grossLabel = isEs ? "Bruto" : "Pre-tax";
  const dedLabel = isEs ? "Deducciones" : "Deductions";
  const netLabel = isEs ? "Neto" : "Net";
  const parts = breakdown.items.map((item) => {
    const computedStr = formatCurrency(item.computedAmount, currency, {
      showDecimals: item.computedAmount % 1 !== 0,
    });
    if (item.mode === "percentage") {
      return `${item.name} ${item.value}% = ${computedStr}`;
    }
    return `${item.name} ${computedStr}`;
  });
  const grossStr = formatCurrency(breakdown.grossAmount, currency, {
    showDecimals: breakdown.grossAmount % 1 !== 0,
  });
  const dedStr = formatCurrency(breakdown.totalDeductions, currency, {
    showDecimals: breakdown.totalDeductions % 1 !== 0,
  });
  const netStr = formatCurrency(breakdown.netAmount, currency, {
    showDecimals: breakdown.netAmount % 1 !== 0,
  });
  const note = `${grossLabel}: ${grossStr} · ${dedLabel}: -${dedStr} (${parts.join(", ")}) · ${netLabel}: ${netStr}`;
  return note.length > 1500 ? `${note.slice(0, 1497)}...` : note;
}
