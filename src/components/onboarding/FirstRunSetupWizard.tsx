"use client";

import { useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Percent,
  Plus,
  Repeat,
  Trash2,
  TrendingUp,
} from "lucide-react";
import type { Currency } from "@/types/models";
import { useBudgetStore } from "@/store/useBudgetStore";
import { useTranslation } from "@/lib/i18n/useTranslation";
import {
  translateCategoryName,
  translateIncomePresetName,
  translateRecurringPresetName,
} from "@/lib/i18n/translations";
import {
  COMMON_RECURRING_INCOME_PRESETS,
  COMMON_RECURRING_PRESETS,
} from "@/lib/engines/seedData";
import {
  convertCurrency,
  formatCurrency,
  formatMonthLabel,
  getExchangeRateForMonth,
} from "@/lib/engines/currency";
import { computeIncomeBreakdown } from "@/lib/engines/incomeDeductions";
import {
  IncomeDeductionsEditor,
  deductionDraftsToModels,
  type DeductionDraft,
} from "@/components/income/IncomeDeductionsEditor";
import { cn, generateId, round2 } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/FormFields";
import { LanguageToggle } from "@/components/ui/LanguageToggle";
import { Tooltip } from "@/components/ui/Tooltip";

interface IncomeRow {
  rowId: string;
  sourceName: string;
  amountText: string;
  currency: Currency;
  deductions: DeductionDraft[];
}

interface ExpenseRow {
  rowId: string;
  name: string;
  amountText: string;
  currency: Currency;
  categoryName: string;
  dueDayText: string;
  presetKey?: string;
}

const EXPENSE_CATEGORY_OPTIONS = [
  "Housing",
  "Utilities",
  "Food",
  "Transportation",
  "Loans",
  "Credit Cards",
  "Entertainment",
  "Savings",
  "Other",
];

export function FirstRunSetupWizard() {
  const workspace = useBudgetStore((s) => s.workspace);
  const activeYear = useBudgetStore((s) => s.activeYear);
  const activeMonth = useBudgetStore((s) => s.activeMonth);
  const completeInitialSetup = useBudgetStore((s) => s.completeInitialSetup);
  const { language, t } = useTranslation();

  const initialCurrency: Currency = workspace?.user.baseCurrency ?? "HNL";
  const initialName = workspace?.user.displayName ?? "";
  const isGenericName = ["friend", "amigo", ""].includes(initialName.trim().toLowerCase());

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [saving, setSaving] = useState(false);

  const [displayName, setDisplayName] = useState(isGenericName ? "" : initialName);
  const [baseCurrency, setBaseCurrency] = useState<Currency>(initialCurrency);

  const [incomeRows, setIncomeRows] = useState<IncomeRow[]>([
    {
      rowId: "inc_init_1",
      sourceName: translateIncomePresetName("Salary", language),
      amountText: "",
      currency: initialCurrency,
      deductions: [],
    },
  ]);

  const [expenseRows, setExpenseRows] = useState<ExpenseRow[]>([]);
  const [applyToCurrentMonth, setApplyToCurrentMonth] = useState(true);

  if (!workspace) return null;

  const activeRate = getExchangeRateForMonth(
    workspace.monthlyExchangeRates,
    activeYear,
    activeMonth
  );
  const monthLabel = formatMonthLabel(activeYear, activeMonth, language);

  const validIncomeEntries = incomeRows
    .map((r) => {
      const grossNum = Number(r.amountText);
      const cleanDeductions = deductionDraftsToModels(r.deductions);
      const breakdown = computeIncomeBreakdown(grossNum, cleanDeductions);
      return {
        sourceName: r.sourceName.trim(),
        expectedAmount: breakdown.netAmount,
        grossAmount: cleanDeductions.length > 0 ? round2(grossNum) : undefined,
        deductions: cleanDeductions.length > 0 ? cleanDeductions : undefined,
        currency: r.currency,
        breakdown,
      };
    })
    .filter((r) => r.sourceName.length > 0 && Number.isFinite(r.breakdown.grossAmount) && r.breakdown.grossAmount > 0);

  const validIncome = validIncomeEntries.map(
    ({ sourceName, expectedAmount, grossAmount, deductions, currency }) => ({
      sourceName,
      expectedAmount,
      ...(grossAmount !== undefined ? { grossAmount } : {}),
      ...(deductions !== undefined ? { deductions } : {}),
      currency,
    })
  );

  const validExpenses = expenseRows
    .map((r) => ({
      name: r.name.trim(),
      expectedAmount: Number(r.amountText),
      currency: r.currency,
      categoryName: r.categoryName,
      dueDay: Math.min(31, Math.max(1, Math.round(Number(r.dueDayText) || 1))),
    }))
    .filter((r) => r.name.length > 0 && Number.isFinite(r.expectedAmount) && r.expectedAmount > 0);

  const totalIncomeBase = round2(
    validIncomeEntries.reduce(
      (sum, r) => sum + convertCurrency(r.breakdown.netAmount, r.currency, baseCurrency, activeRate),
      0
    )
  );
  const totalGrossIncomeBase = round2(
    validIncomeEntries.reduce(
      (sum, r) => sum + convertCurrency(r.breakdown.grossAmount, r.currency, baseCurrency, activeRate),
      0
    )
  );
  const totalDeductionsBase = round2(
    validIncomeEntries.reduce(
      (sum, r) => sum + convertCurrency(r.breakdown.totalDeductions, r.currency, baseCurrency, activeRate),
      0
    )
  );
  const totalExpensesBase = round2(
    validExpenses.reduce(
      (sum, r) => sum + convertCurrency(r.expectedAmount, r.currency, baseCurrency, activeRate),
      0
    )
  );
  const leftToBudgetBase = round2(totalIncomeBase - totalExpensesBase);
  const hasAnyItems = validIncome.length > 0 || validExpenses.length > 0;
  const validIncomeRows = incomeRows.filter((r) => {
    const n = Number(r.amountText);
    return r.sourceName.trim().length > 0 && Number.isFinite(n) && n > 0;
  });
  const hasAnyDeductions = validIncomeEntries.some((e) => e.breakdown.items.length > 0);

  const goToStep = (next: 1 | 2 | 3 | 4) => {
    setStep(next);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const addIncomePreset = (presetName: string) => {
    const localized = translateIncomePresetName(presetName, language);
    const alreadyExists = incomeRows.some(
      (r) => r.sourceName.trim().toLowerCase() === localized.toLowerCase()
    );
    if (alreadyExists) return;
    const blankIdx = incomeRows.findIndex((r) => !r.sourceName.trim() && !r.amountText.trim());
    if (blankIdx >= 0) {
      setIncomeRows((prev) =>
        prev.map((r, i) => (i === blankIdx ? { ...r, sourceName: localized } : r))
      );
    } else {
      setIncomeRows((prev) => [
        ...prev,
        {
          rowId: generateId("inc_row"),
          sourceName: localized,
          amountText: "",
          currency: baseCurrency,
          deductions: [],
        },
      ]);
    }
  };

  const addIncomeRow = () => {
    setIncomeRows((prev) => [
      ...prev,
      {
        rowId: generateId("inc_row"),
        sourceName: "",
        amountText: "",
        currency: baseCurrency,
        deductions: [],
      },
    ]);
  };

  const updateIncomeRow = (rowId: string, patch: Partial<IncomeRow>) => {
    setIncomeRows((prev) => prev.map((r) => (r.rowId === rowId ? { ...r, ...patch } : r)));
  };

  const removeIncomeRow = (rowId: string) => {
    setIncomeRows((prev) => prev.filter((r) => r.rowId !== rowId));
  };

  const toggleExpensePreset = (presetName: string) => {
    const preset = COMMON_RECURRING_PRESETS.find((p) => p.name === presetName);
    if (!preset) return;
    const exists = expenseRows.find((r) => r.presetKey === preset.name);
    if (exists) {
      setExpenseRows((prev) => prev.filter((r) => r.rowId !== exists.rowId));
      return;
    }
    setExpenseRows((prev) => [
      ...prev,
      {
        rowId: generateId("exp_row"),
        name: translateRecurringPresetName(preset.name, language),
        amountText: "",
        currency: baseCurrency,
        categoryName: preset.categoryName,
        dueDayText: String(preset.dueDay ?? 1),
        presetKey: preset.name,
      },
    ]);
  };

  const addCustomExpenseRow = () => {
    setExpenseRows((prev) => [
      ...prev,
      {
        rowId: generateId("exp_row"),
        name: "",
        amountText: "",
        currency: baseCurrency,
        categoryName: "Other",
        dueDayText: "1",
      },
    ]);
  };

  const updateExpenseRow = (rowId: string, patch: Partial<ExpenseRow>) => {
    setExpenseRows((prev) => prev.map((r) => (r.rowId === rowId ? { ...r, ...patch } : r)));
  };

  const removeExpenseRow = (rowId: string) => {
    setExpenseRows((prev) => prev.filter((r) => r.rowId !== rowId));
  };

  const handleBaseCurrencyChange = (nextCur: Currency) => {
    const prevCur = baseCurrency;
    setBaseCurrency(nextCur);
    setIncomeRows((prev) =>
      prev.map((r) => (r.currency === prevCur && !r.amountText.trim() ? { ...r, currency: nextCur } : r))
    );
    setExpenseRows((prev) =>
      prev.map((r) => (r.currency === prevCur && !r.amountText.trim() ? { ...r, currency: nextCur } : r))
    );
  };

  const handleSkipAll = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await completeInitialSetup({
        displayName: displayName.trim() || undefined,
        baseCurrency,
        recurringIncome: [],
        recurringExpenses: [],
        applyToCurrentMonth: false,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleFinish = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await completeInitialSetup({
        displayName: displayName.trim() || undefined,
        baseCurrency,
        recurringIncome: validIncome,
        recurringExpenses: validExpenses,
        applyToCurrentMonth: applyToCurrentMonth && hasAnyItems,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] px-4 pt-[calc(1.5rem+var(--safe-top))] pb-[calc(1.5rem+var(--safe-bottom))] sm:py-10">
      <div className="mx-auto w-full max-w-lg space-y-4">
        {/* Header Bar */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 overflow-hidden rounded-xl bg-white border border-slate-100 shadow-sm shrink-0 p-0.5">
              <img
                src="/images/buddy-mascot.jpg"
                alt="Budget Buddy"
                className="h-full w-full object-contain"
              />
            </div>
            <p className="font-display text-sm font-bold text-[var(--text)] truncate">
              Budget <span className="text-[#10B981]">Buddy</span>
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <LanguageToggle size="sm" />
            <button
              type="button"
              onClick={handleSkipAll}
              disabled={saving}
              className="text-xs font-semibold text-[var(--muted)] hover:text-[var(--text)] cursor-pointer disabled:opacity-50"
            >
              {t("setup.skip")}
            </button>
          </div>
        </div>

        {/* Step Progress */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold text-[var(--muted)]">
            <span>{t("setup.stepCounter", { current: step, total: 4 })}</span>
            <span>{Math.round((step / 4) * 100)}%</span>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {[1, 2, 3, 4].map((idx) => (
              <span
                key={idx}
                className={cn(
                  "h-1.5 rounded-full transition-colors",
                  idx <= step ? "bg-[#10B981]" : "bg-[var(--border)]"
                )}
              />
            ))}
          </div>
        </div>

        {/* STEP 1: Recurring Income First */}
        {step === 1 && (
          <Card padding="lg" className="space-y-5">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-[#10B981] dark:bg-emerald-500/20">
                <TrendingUp className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                <h1 className="font-display text-xl font-bold text-[var(--text)] leading-snug">
                  {t("setup.step1Title")}
                </h1>
                <p className="mt-1 text-xs sm:text-sm text-[var(--muted)] leading-relaxed">
                  {t("setup.step1Subtitle")}
                </p>
              </div>
            </div>

            {/* Name + Base Currency */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Input
                id="wizard-name"
                label={t("setup.nameLabel")}
                placeholder={t("setup.namePlaceholder")}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
              />
              <div>
                <p className="mb-1.5 text-sm font-medium text-[var(--text)]">
                  {t("setup.baseCurrency")}
                </p>
                <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] p-1 min-h-[44px]">
                  {(["HNL", "USD"] as Currency[]).map((cur) => (
                    <button
                      key={cur}
                      type="button"
                      onClick={() => handleBaseCurrencyChange(cur)}
                      className={cn(
                        "rounded-xl text-xs font-bold transition-all cursor-pointer",
                        baseCurrency === cur
                          ? "bg-[#6D28D9] text-white shadow-sm"
                          : "text-[var(--muted)] hover:text-[var(--text)]"
                      )}
                    >
                      {cur === "HNL" ? "HNL (L.)" : "USD ($)"}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Income Quick-Fill Presets */}
            <div>
              <p className="text-xs font-semibold text-[var(--muted)] mb-2">
                {t("setup.presetsLabel")}
              </p>
              <div className="flex flex-wrap gap-2">
                {COMMON_RECURRING_INCOME_PRESETS.map((preset) => {
                  const localized = translateIncomePresetName(preset.name, language);
                  const active = incomeRows.some(
                    (r) => r.sourceName.trim().toLowerCase() === localized.toLowerCase()
                  );
                  return (
                    <button
                      key={preset.key}
                      type="button"
                      onClick={() => addIncomePreset(preset.name)}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                        active
                          ? "border-[#10B981] bg-emerald-50 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                          : "border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text)] hover:border-[#10B981]"
                      )}
                    >
                      {active ? <Check className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                      {localized}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Editable Income Rows */}
            <div className="space-y-2.5">
              {incomeRows.map((row) => {
                const grossNum = Number(row.amountText);
                const safeGross = Number.isFinite(grossNum) && grossNum > 0 ? grossNum : 0;
                const cleanRowDeds = deductionDraftsToModels(row.deductions);
                const rowBreakdown = computeIncomeBreakdown(safeGross, cleanRowDeds);
                const hasRowDeds = cleanRowDeds.length > 0;
                return (
                  <div
                    key={row.rowId}
                    className="rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)]/50 p-3 space-y-2"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        placeholder={t("setup.sourceNamePlaceholder")}
                        value={row.sourceName}
                        onChange={(e) => updateIncomeRow(row.rowId, { sourceName: e.target.value })}
                        className="flex-1 min-w-0 min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 text-sm text-[var(--text)] focus:border-[#10B981] focus:outline-none"
                      />
                      <Tooltip text={t("setup.removeRow")}>
                        <button
                          type="button"
                          onClick={() => removeIncomeRow(row.rowId)}
                          aria-label={t("setup.removeRow")}
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[var(--muted)] hover:bg-red-50 hover:text-[#EF4444] dark:hover:bg-red-500/15 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </Tooltip>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--card)] p-0.5 shrink-0">
                        {(["HNL", "USD"] as Currency[]).map((cur) => (
                          <button
                            key={cur}
                            type="button"
                            onClick={() => updateIncomeRow(row.rowId, { currency: cur })}
                            className={cn(
                              "rounded-lg px-2.5 py-1.5 text-[11px] font-bold cursor-pointer",
                              row.currency === cur
                                ? "bg-[#10B981] text-white"
                                : "text-[var(--muted)] hover:text-[var(--text)]"
                            )}
                          >
                            {cur}
                          </button>
                        ))}
                      </div>
                      <input
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="any"
                        placeholder="0.00"
                        value={row.amountText}
                        onChange={(e) => updateIncomeRow(row.rowId, { amountText: e.target.value })}
                        className="flex-1 min-w-0 min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 text-right text-sm font-semibold text-[var(--text)] tabular-nums focus:border-[#10B981] focus:outline-none"
                      />
                    </div>

                    {hasRowDeds && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-purple-50/80 dark:bg-purple-500/15 border border-purple-200/70 dark:border-purple-500/30 px-2.5 py-1.5 text-[11px]">
                        <span className="font-semibold text-[#6D28D9] dark:text-purple-200 tabular-nums">
                          {t("ded.toggleSummary", {
                            count: cleanRowDeds.length,
                            deductions: formatCurrency(rowBreakdown.totalDeductions, row.currency),
                            net: formatCurrency(rowBreakdown.netAmount, row.currency),
                          })}
                        </span>
                        <button
                          type="button"
                          onClick={() => goToStep(2)}
                          className="font-bold text-[#6D28D9] dark:text-purple-200 hover:underline cursor-pointer shrink-0"
                        >
                          {t("setup.editDeductionsStep2")}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}

              <Button
                type="button"
                variant="outline"
                size="sm"
                fullWidth
                onClick={addIncomeRow}
              >
                <Plus className="h-4 w-4" />
                {t("setup.addIncomeRow")}
              </Button>
            </div>

            <p className="text-[11px] font-medium text-[var(--muted)] leading-relaxed">
              {t("setup.incomeAmountHint")}
            </p>

            {/* Live Income Total */}
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 dark:bg-emerald-500/10 dark:border-emerald-500/30 px-4 py-3 space-y-1">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-200">
                  {t("setup.totalMonthlyIncome")}
                </span>
                <span className="font-display text-lg font-bold text-[#10B981] tabular-nums whitespace-nowrap shrink-0">
                  {formatCurrency(totalIncomeBase, baseCurrency)}
                </span>
              </div>
              {totalDeductionsBase > 0 && (
                <p className="text-[11px] font-medium text-emerald-900/80 dark:text-emerald-200/80 tabular-nums">
                  {t("setup.totalGrossDedLine", {
                    gross: formatCurrency(totalGrossIncomeBase, baseCurrency),
                    deductions: formatCurrency(totalDeductionsBase, baseCurrency),
                  })}
                </p>
              )}
            </div>

            <p className="text-[11px] text-[var(--muted)] leading-relaxed">
              {t("setup.irregularHint")}
            </p>

            <Button fullWidth size="lg" variant="success" onClick={() => goToStep(2)}>
              {t("setup.nextDeductions")}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Card>
        )}

        {/* STEP 2: Dedicated Automatic Payroll Deductions */}
        {step === 2 && (
          <Card padding="lg" className="space-y-5">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-purple-100 text-[#6D28D9] dark:bg-purple-500/20 dark:text-purple-300">
                <Percent className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                <h1 className="font-display text-xl font-bold text-[var(--text)] leading-snug">
                  {t("setup.dedStepTitle")}
                </h1>
                <p className="mt-1 text-xs sm:text-sm text-[var(--muted)] leading-relaxed">
                  {t("setup.dedStepSubtitle")}
                </p>
              </div>
            </div>

            {validIncomeRows.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface-subtle)]/50 p-5 text-center space-y-3">
                <p className="text-sm font-semibold text-[var(--text)]">
                  {t("setup.dedEmptyTitle")}
                </p>
                <p className="text-xs text-[var(--muted)] leading-relaxed">
                  {t("setup.dedEmptyDesc")}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => goToStep(1)}
                >
                  <ArrowLeft className="h-4 w-4" />
                  {t("setup.dedBackToIncome")}
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                {validIncomeRows.map((row) => {
                  const grossNum = Number(row.amountText);
                  const cleanRowDeds = deductionDraftsToModels(row.deductions);
                  const rowBreakdown = computeIncomeBreakdown(grossNum, cleanRowDeds);
                  return (
                    <div
                      key={row.rowId}
                      className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-3.5 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[var(--text)] truncate">
                            {row.sourceName.trim()}
                          </p>
                          <p className="text-xs text-[var(--muted)] tabular-nums">
                            {t("setup.dedPreTaxTag")}: {formatCurrency(grossNum, row.currency)}
                          </p>
                        </div>
                        {cleanRowDeds.length > 0 && (
                          <span className="inline-flex items-center rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 px-2.5 py-1 text-[11px] font-bold text-[#10B981] tabular-nums shrink-0">
                            {t("ri.netTag")}: {formatCurrency(rowBreakdown.netAmount, row.currency)}
                          </span>
                        )}
                      </div>

                      <IncomeDeductionsEditor
                        compact
                        grossAmount={grossNum}
                        currency={row.currency}
                        drafts={row.deductions}
                        onChange={(next) => updateIncomeRow(row.rowId, { deductions: next })}
                      />
                    </div>
                  );
                })}

                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5">
                  <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
                    <div>
                      <p className="text-[10px] font-medium text-[var(--muted)]">
                        {t("setup.summaryGross")}
                      </p>
                      <p className="font-display text-xs sm:text-sm font-bold text-[var(--text)]">
                        {formatCurrency(totalGrossIncomeBase, baseCurrency)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-medium text-[var(--muted)]">
                        {t("setup.summaryDeductions")}
                      </p>
                      <p className="font-display text-xs sm:text-sm font-bold text-[#EF4444]">
                        -{formatCurrency(totalDeductionsBase, baseCurrency)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-medium text-[var(--muted)]">
                        {t("setup.summaryNetIncome")}
                      </p>
                      <p className="font-display text-xs sm:text-sm font-bold text-[#10B981]">
                        {formatCurrency(totalIncomeBase, baseCurrency)}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-center gap-2.5">
              <Button variant="secondary" onClick={() => goToStep(1)}>
                <ArrowLeft className="h-4 w-4" />
                {t("common.back")}
              </Button>
              <Button
                fullWidth
                size="lg"
                variant={hasAnyDeductions ? "success" : "primary"}
                onClick={() => goToStep(3)}
              >
                {hasAnyDeductions ? t("setup.nextExpenses") : t("setup.skipDeductionsNext")}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </Card>
        )}

        {/* STEP 3: Recurring Expenses (NO hidden fake amounts) */}
        {step === 3 && (
          <Card padding="lg" className="space-y-5">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-purple-100 text-[#6D28D9] dark:bg-purple-500/20 dark:text-purple-300">
                <Repeat className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                <h1 className="font-display text-xl font-bold text-[var(--text)] leading-snug">
                  {t("setup.step2Title")}
                </h1>
                <p className="mt-1 text-xs sm:text-sm text-[var(--muted)] leading-relaxed">
                  {t("setup.step2Subtitle")}
                </p>
              </div>
            </div>

            {/* Common Bill Preset Chips */}
            <div>
              <p className="text-xs font-semibold text-[var(--muted)] mb-2">
                {t("setup.billPresetsLabel")}
              </p>
              <div className="flex flex-wrap gap-2">
                {COMMON_RECURRING_PRESETS.map((preset) => {
                  const active = expenseRows.some((r) => r.presetKey === preset.name);
                  return (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() => toggleExpensePreset(preset.name)}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                        active
                          ? "border-[#6D28D9] bg-[#6D28D9] text-white"
                          : "border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text)] hover:border-[#6D28D9]"
                      )}
                    >
                      {active ? <Check className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                      {translateRecurringPresetName(preset.name, language)}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Editable Expense Rows */}
            <div className="space-y-2.5">
              {expenseRows.map((row) => {
                const amtNum = Number(row.amountText);
                const missingAmt = row.name.trim().length > 0 && (!Number.isFinite(amtNum) || amtNum <= 0);
                return (
                  <div
                    key={row.rowId}
                    className={cn(
                      "rounded-2xl border bg-[var(--surface-subtle)]/50 p-3 space-y-2",
                      missingAmt
                        ? "border-amber-300 dark:border-amber-500/40"
                        : "border-[var(--border)]"
                    )}
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        placeholder={t("setup.billNamePlaceholder")}
                        value={row.name}
                        onChange={(e) => updateExpenseRow(row.rowId, { name: e.target.value })}
                        className="flex-1 min-w-0 min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 text-sm text-[var(--text)] focus:border-[#6D28D9] focus:outline-none"
                      />
                      <Tooltip text={t("setup.removeRow")}>
                        <button
                          type="button"
                          onClick={() => removeExpenseRow(row.rowId)}
                          aria-label={t("setup.removeRow")}
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[var(--muted)] hover:bg-red-50 hover:text-[#EF4444] dark:hover:bg-red-500/15 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </Tooltip>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--card)] p-0.5 shrink-0">
                        {(["HNL", "USD"] as Currency[]).map((cur) => (
                          <button
                            key={cur}
                            type="button"
                            onClick={() => updateExpenseRow(row.rowId, { currency: cur })}
                            className={cn(
                              "rounded-lg px-2 py-1.5 text-[11px] font-bold cursor-pointer",
                              row.currency === cur
                                ? "bg-[#6D28D9] text-white"
                                : "text-[var(--muted)] hover:text-[var(--text)]"
                            )}
                          >
                            {cur}
                          </button>
                        ))}
                      </div>
                      <input
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="any"
                        placeholder="0.00"
                        value={row.amountText}
                        onChange={(e) => updateExpenseRow(row.rowId, { amountText: e.target.value })}
                        className="flex-1 min-w-0 min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 text-right text-sm font-semibold text-[var(--text)] tabular-nums focus:border-[#6D28D9] focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={row.categoryName}
                        onChange={(e) =>
                          updateExpenseRow(row.rowId, { categoryName: e.target.value })
                        }
                        className="min-h-[38px] rounded-xl border border-[var(--border)] bg-[var(--card)] px-2.5 text-xs text-[var(--text)] focus:border-[#6D28D9] focus:outline-none"
                      >
                        {EXPENSE_CATEGORY_OPTIONS.map((catName) => (
                          <option key={catName} value={catName}>
                            {translateCategoryName(catName, language)}
                          </option>
                        ))}
                      </select>
                      <div className="flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--card)] px-2.5 min-h-[38px]">
                        <span className="text-[11px] text-[var(--muted)] whitespace-nowrap">
                          {t("setup.dueDayShort")}
                        </span>
                        <input
                          type="number"
                          min="1"
                          max="31"
                          step="1"
                          value={row.dueDayText}
                          onChange={(e) =>
                            updateExpenseRow(row.rowId, { dueDayText: e.target.value })
                          }
                          className="w-full text-right text-xs font-semibold text-[var(--text)] tabular-nums bg-transparent focus:outline-none"
                        />
                      </div>
                    </div>

                    {missingAmt && (
                      <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                        {t("setup.billNeedsAmount")}
                      </p>
                    )}
                  </div>
                );
              })}

              <Button
                type="button"
                variant="outline"
                size="sm"
                fullWidth
                onClick={addCustomExpenseRow}
              >
                <Plus className="h-4 w-4" />
                {t("setup.addBillRow")}
              </Button>
            </div>

            {/* Live Comparison Strip */}
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5 space-y-2">
              <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
                <div>
                  <p className="text-[10px] font-medium text-[var(--muted)]">
                    {t("setup.summaryIncome")}
                  </p>
                  <p className="font-display text-xs sm:text-sm font-bold text-[#10B981]">
                    {formatCurrency(totalIncomeBase, baseCurrency)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-medium text-[var(--muted)]">
                    {t("setup.summaryBills")}
                  </p>
                  <p className="font-display text-xs sm:text-sm font-bold text-[var(--text)]">
                    {formatCurrency(totalExpensesBase, baseCurrency)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-medium text-[var(--muted)]">
                    {t("setup.summaryLeft")}
                  </p>
                  <p
                    className={cn(
                      "font-display text-xs sm:text-sm font-bold",
                      leftToBudgetBase < 0
                        ? "text-[#EF4444]"
                        : "text-[#6D28D9] dark:text-purple-300"
                    )}
                  >
                    {formatCurrency(leftToBudgetBase, baseCurrency)}
                  </p>
                </div>
              </div>
              {totalDeductionsBase > 0 && (
                <p className="text-[11px] font-medium text-[var(--muted)] text-center tabular-nums">
                  {t("setup.totalGrossDedLine", {
                    gross: formatCurrency(totalGrossIncomeBase, baseCurrency),
                    deductions: formatCurrency(totalDeductionsBase, baseCurrency),
                  })}
                </p>
              )}
              {totalIncomeBase > 0 && leftToBudgetBase < 0 && (
                <p className="flex items-start gap-1.5 text-[11px] font-medium text-amber-800 dark:text-amber-300 pt-1">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#F59E0B]" />
                  <span>{t("setup.overIncomeWarning")}</span>
                </p>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <Button variant="secondary" onClick={() => goToStep(2)}>
                <ArrowLeft className="h-4 w-4" />
                {t("common.back")}
              </Button>
              <Button fullWidth size="lg" onClick={() => goToStep(4)}>
                {t("setup.nextReview")}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </Card>
        )}

        {/* STEP 4: Review & Apply */}
        {step === 4 && (
          <Card padding="lg" className="space-y-5">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-[#10B981] dark:bg-emerald-500/20">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                <h1 className="font-display text-xl font-bold text-[var(--text)] leading-snug">
                  {t("setup.step3Title")}
                </h1>
                <p className="mt-1 text-xs sm:text-sm text-[var(--muted)] leading-relaxed">
                  {t("setup.step3Subtitle")}
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)]/50 p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-[#10B981]">
                    {t("setup.incomeSection", { count: validIncome.length })}
                  </span>
                  <span className="tabular-nums text-[#10B981]">
                    {formatCurrency(totalIncomeBase, baseCurrency)}
                  </span>
                </div>
                {totalDeductionsBase > 0 && (
                  <p className="text-[11px] font-medium text-[var(--muted)] tabular-nums">
                    {t("setup.totalGrossDedLine", {
                      gross: formatCurrency(totalGrossIncomeBase, baseCurrency),
                      deductions: formatCurrency(totalDeductionsBase, baseCurrency),
                    })}
                  </p>
                )}
                {validIncomeEntries.length === 0 ? (
                  <p className="text-xs text-[var(--muted)]">{t("setup.noneAdded")}</p>
                ) : (
                  <div className="space-y-2">
                    {validIncomeEntries.map((item, idx) => (
                      <div key={idx} className="space-y-0.5">
                        <div className="flex justify-between text-xs gap-2">
                          <span className="text-[var(--text)] truncate">{item.sourceName}</span>
                          <span className="font-semibold tabular-nums text-[var(--text)] shrink-0">
                            {formatCurrency(item.breakdown.netAmount, item.currency)}
                            {item.breakdown.items.length > 0 && (
                              <span className="ml-1 text-[10px] font-medium text-[var(--muted)]">
                                ({t("ri.netTag")})
                              </span>
                            )}
                          </span>
                        </div>
                        {item.breakdown.items.length > 0 && (
                          <p className="text-[11px] text-[var(--muted)] tabular-nums">
                            {t("ri.deductionSummaryLine", {
                              gross: formatCurrency(item.breakdown.grossAmount, item.currency),
                              deductions: formatCurrency(
                                item.breakdown.totalDeductions,
                                item.currency
                              ),
                              count: item.breakdown.items.length,
                            })}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)]/50 p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-[var(--text)]">
                    {t("setup.billsSection", { count: validExpenses.length })}
                  </span>
                  <span className="tabular-nums text-[var(--text)]">
                    {formatCurrency(totalExpensesBase, baseCurrency)}
                  </span>
                </div>
                {validExpenses.length === 0 ? (
                  <p className="text-xs text-[var(--muted)]">{t("setup.noneAdded")}</p>
                ) : (
                  <div className="space-y-1">
                    {validExpenses.map((item, idx) => (
                      <div key={idx} className="flex justify-between text-xs gap-2">
                        <span className="text-[var(--text)] truncate">
                          {item.name} · {translateCategoryName(item.categoryName, language)}
                        </span>
                        <span className="font-semibold tabular-nums text-[var(--text)] shrink-0">
                          {formatCurrency(item.expectedAmount, item.currency)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 rounded-2xl bg-purple-50 border border-purple-200 dark:bg-purple-500/15 dark:border-purple-500/30 px-4 py-3 text-xs">
                <span className="font-semibold text-[#6D28D9] dark:text-purple-200">
                  {t("setup.flexibleLeft")}
                </span>
                <span className="font-display text-base font-bold text-[#6D28D9] dark:text-purple-200 tabular-nums shrink-0">
                  {formatCurrency(Math.max(0, leftToBudgetBase), baseCurrency)}
                </span>
              </div>
            </div>

            {hasAnyItems && (
              <div className="space-y-2.5">
                <p
                  id="setup-start-month-question"
                  className="text-sm font-semibold text-[var(--text)]"
                >
                  {t("setup.startMonthQuestion", { month: monthLabel })}
                </p>
                <div
                  role="radiogroup"
                  aria-labelledby="setup-start-month-question"
                  className="space-y-2"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={applyToCurrentMonth}
                    onClick={() => setApplyToCurrentMonth(true)}
                    className={`w-full flex items-start gap-3 rounded-2xl border-2 p-3.5 text-left transition-colors cursor-pointer ${
                      applyToCurrentMonth
                        ? "border-[#10B981] bg-emerald-50/70 dark:bg-emerald-500/10"
                        : "border-[var(--border)] bg-[var(--card)] hover:border-[var(--border-strong)]"
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 ${
                        applyToCurrentMonth ? "border-[#10B981]" : "border-[var(--muted)]"
                      }`}
                    >
                      {applyToCurrentMonth && (
                        <span className="h-2 w-2 rounded-full bg-[#10B981]" />
                      )}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-[var(--text)]">
                        {t("setup.startMonthYesTitle", { month: monthLabel })}
                      </span>
                      <span className="block mt-0.5 text-xs text-[var(--muted)] leading-relaxed">
                        {t("setup.startMonthYesDesc", { month: monthLabel })}
                      </span>
                    </span>
                  </button>

                  <button
                    type="button"
                    role="radio"
                    aria-checked={!applyToCurrentMonth}
                    onClick={() => setApplyToCurrentMonth(false)}
                    className={`w-full flex items-start gap-3 rounded-2xl border-2 p-3.5 text-left transition-colors cursor-pointer ${
                      !applyToCurrentMonth
                        ? "border-[#6D28D9] bg-purple-50/70 dark:bg-purple-500/10"
                        : "border-[var(--border)] bg-[var(--card)] hover:border-[var(--border-strong)]"
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 ${
                        !applyToCurrentMonth ? "border-[#6D28D9]" : "border-[var(--muted)]"
                      }`}
                    >
                      {!applyToCurrentMonth && (
                        <span className="h-2 w-2 rounded-full bg-[#6D28D9]" />
                      )}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-[var(--text)]">
                        {t("setup.startMonthNoTitle")}
                      </span>
                      <span className="block mt-0.5 text-xs text-[var(--muted)] leading-relaxed">
                        {t("setup.startMonthNoDesc", { month: monthLabel })}
                      </span>
                    </span>
                  </button>
                </div>
              </div>
            )}

            <div className="flex items-center gap-2.5">
              <Button variant="secondary" onClick={() => goToStep(3)}>
                <ArrowLeft className="h-4 w-4" />
                {t("common.back")}
              </Button>
              <Button
                fullWidth
                size="lg"
                variant="success"
                disabled={saving}
                onClick={handleFinish}
              >
                {hasAnyItems && applyToCurrentMonth
                  ? t("setup.finishStartMonth", { month: monthLabel })
                  : t("setup.finishSaveOnly")}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
