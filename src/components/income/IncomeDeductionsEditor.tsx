"use client";

import { AlertTriangle, Percent, Plus, Trash2 } from "lucide-react";
import type { Currency, DeductionMode, IncomeDeduction } from "@/types/models";
import { useTranslation } from "@/lib/i18n/useTranslation";
import { translateDeductionPresetName } from "@/lib/i18n/translations";
import {
  COMMON_DEDUCTION_PRESETS,
  computeDeductionAmount,
  computeIncomeBreakdown,
  MAX_INCOME_DEDUCTIONS,
} from "@/lib/engines/incomeDeductions";
import { formatCurrency } from "@/lib/engines/currency";
import { cn, generateId, round2 } from "@/lib/utils";

export interface DeductionDraft {
  id: string;
  name: string;
  mode: DeductionMode;
  valueText: string;
}

export function deductionDraftsToModels(drafts: DeductionDraft[]): IncomeDeduction[] {
  return drafts
    .map((d) => ({
      id: d.id,
      name: d.name.trim(),
      mode: d.mode,
      value: Number(d.valueText),
    }))
    .filter((d) => d.name.length > 0 && Number.isFinite(d.value) && d.value > 0)
    .slice(0, MAX_INCOME_DEDUCTIONS)
    .map((d) => ({
      ...d,
      value: d.mode === "percentage" ? round2(Math.min(100, d.value)) : round2(d.value),
    }));
}

export function modelsToDeductionDrafts(items?: IncomeDeduction[]): DeductionDraft[] {
  if (!Array.isArray(items) || items.length === 0) return [];
  return items.map((d) => ({
    id: d.id,
    name: d.name,
    mode: d.mode,
    valueText: String(d.value),
  }));
}

interface IncomeDeductionsEditorProps {
  grossAmount: number;
  currency: Currency;
  drafts: DeductionDraft[];
  onChange: (next: DeductionDraft[]) => void;
  compact?: boolean;
}

export function IncomeDeductionsEditor({
  grossAmount,
  currency,
  drafts,
  onChange,
  compact = false,
}: IncomeDeductionsEditorProps) {
  const { language, t } = useTranslation();
  const curSymbol = currency === "HNL" ? "L." : "$";

  const models = deductionDraftsToModels(drafts);
  const breakdown = computeIncomeBreakdown(grossAmount, models);
  const atLimit = drafts.length >= MAX_INCOME_DEDUCTIONS;

  const addPreset = (presetKey: string) => {
    if (atLimit) return;
    const preset = COMMON_DEDUCTION_PRESETS.find((p) => p.key === presetKey);
    if (!preset) return;
    const localizedName = translateDeductionPresetName(preset.name, language);
    const exists = drafts.some(
      (d) => d.name.trim().toLowerCase() === localizedName.toLowerCase()
    );
    if (exists) return;
    onChange([
      ...drafts,
      {
        id: generateId("ded"),
        name: localizedName,
        mode: preset.mode,
        valueText: preset.defaultValue !== undefined ? String(preset.defaultValue) : "",
      },
    ]);
  };

  const addEmptyRow = () => {
    if (atLimit) return;
    onChange([
      ...drafts,
      {
        id: generateId("ded"),
        name: "",
        mode: "percentage",
        valueText: "",
      },
    ]);
  };

  const updateRow = (id: string, patch: Partial<DeductionDraft>) => {
    onChange(drafts.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  };

  const removeRow = (id: string) => {
    onChange(drafts.filter((d) => d.id !== id));
  };

  return (
    <div
      className={cn(
        "rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)]/50 space-y-3",
        compact ? "p-3" : "p-3.5"
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-bold text-[var(--text)]">{t("ded.sectionTitle")}</p>
          <p className="text-[11px] text-[var(--muted)] leading-snug">{t("ded.sectionDesc")}</p>
        </div>
      </div>

      {/* Quick Preset Chips */}
      <div className="flex flex-wrap gap-1.5">
        {COMMON_DEDUCTION_PRESETS.map((preset) => {
          const localizedName = translateDeductionPresetName(preset.name, language);
          const alreadyAdded = drafts.some(
            (d) => d.name.trim().toLowerCase() === localizedName.toLowerCase()
          );
          return (
            <button
              key={preset.key}
              type="button"
              disabled={alreadyAdded || atLimit}
              onClick={() => addPreset(preset.key)}
              className={cn(
                "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed",
                alreadyAdded
                  ? "border-[#6D28D9] bg-purple-50 text-[#6D28D9] dark:bg-purple-500/20 dark:text-purple-200"
                  : "border-[var(--border)] bg-[var(--card)] text-[var(--text)] hover:border-[#6D28D9]"
              )}
            >
              <Plus className="h-3 w-3" />
              {localizedName}
              {preset.defaultValue !== undefined && preset.mode === "percentage"
                ? ` (${preset.defaultValue}%)`
                : ""}
            </button>
          );
        })}
      </div>

      {/* Editable Deduction Rows */}
      {drafts.length > 0 && (
        <div className="space-y-2">
          {drafts.map((row) => {
            const valNum = Number(row.valueText);
            const rowComputed =
              Number.isFinite(valNum) && valNum > 0
                ? computeDeductionAmount(grossAmount, { mode: row.mode, value: valNum })
                : 0;
            return (
              <div
                key={row.id}
                className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-2.5 space-y-2"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder={t("ded.namePlaceholder")}
                    value={row.name}
                    onChange={(e) => updateRow(row.id, { name: e.target.value })}
                    className="flex-1 min-w-0 min-h-[36px] rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)]/40 px-2.5 text-xs font-medium text-[var(--text)] focus:border-[#6D28D9] focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label={t("setup.removeRow")}
                    onClick={() => removeRow(row.id)}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-red-50 hover:text-[#EF4444] dark:hover:bg-red-500/15 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => updateRow(row.id, { mode: "percentage" })}
                      className={cn(
                        "inline-flex items-center gap-0.5 rounded-md px-2 py-1 text-[11px] font-bold cursor-pointer",
                        row.mode === "percentage"
                          ? "bg-[#6D28D9] text-white"
                          : "text-[var(--muted)] hover:text-[var(--text)]"
                      )}
                      aria-label={t("ded.modePercent")}
                    >
                      <Percent className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => updateRow(row.id, { mode: "fixed" })}
                      className={cn(
                        "rounded-md px-2 py-1 text-[11px] font-bold cursor-pointer",
                        row.mode === "fixed"
                          ? "bg-[#6D28D9] text-white"
                          : "text-[var(--muted)] hover:text-[var(--text)]"
                      )}
                      aria-label={t("ded.modeFixed")}
                    >
                      {curSymbol}
                    </button>
                  </div>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    max={row.mode === "percentage" ? "100" : undefined}
                    step="any"
                    placeholder={row.mode === "percentage" ? "2" : "500"}
                    value={row.valueText}
                    onChange={(e) => updateRow(row.id, { valueText: e.target.value })}
                    className="w-24 sm:w-28 min-h-[36px] rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)]/40 px-2.5 text-right text-xs font-semibold text-[var(--text)] tabular-nums focus:border-[#6D28D9] focus:outline-none"
                  />
                  <span className="ml-auto text-xs font-semibold text-[#EF4444] tabular-nums whitespace-nowrap">
                    -{formatCurrency(rowComputed, currency, { showDecimals: rowComputed % 1 !== 0 })}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <button
        type="button"
        disabled={atLimit}
        onClick={addEmptyRow}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-[var(--border)] bg-[var(--card)] py-2 text-xs font-semibold text-[#6D28D9] dark:text-purple-300 hover:border-[#6D28D9] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
      >
        <Plus className="h-3.5 w-3.5" />
        {t("ded.addBtn")}
      </button>

      {/* Live Pre-Tax -> Post-Tax Summary */}
      {(grossAmount > 0 || breakdown.items.length > 0) && (
        <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-500/30 bg-[var(--card)] p-3 space-y-1.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[var(--muted)]">{t("ded.grossLabel")}</span>
            <span className="font-semibold text-[var(--text)] tabular-nums">
              {formatCurrency(breakdown.grossAmount, currency, { showDecimals: true })}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[var(--muted)]">
              {t("ded.totalDeductionsLabel")} ({breakdown.totalDeductionsPct}%)
            </span>
            <span className="font-semibold text-[#EF4444] tabular-nums">
              -{formatCurrency(breakdown.totalDeductions, currency, { showDecimals: true })}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[var(--border)]">
            <span className="font-bold text-[#10B981]">{t("ded.netLabel")}</span>
            <span className="font-display text-sm font-bold text-[#10B981] tabular-nums">
              {formatCurrency(breakdown.netAmount, currency, { showDecimals: true })}
            </span>
          </div>
          {breakdown.exceedsGross && (
            <p className="flex items-start gap-1.5 pt-1 text-[11px] font-medium text-amber-800 dark:text-amber-300">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#F59E0B]" />
              <span>{t("ded.exceedsGrossWarning")}</span>
            </p>
          )}
        </div>
      )}
    </div>
  );
}
