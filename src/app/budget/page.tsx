"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  CheckCircle2,
  History,
  PieChart,
  Plus,
  Repeat,
  RotateCcw,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  Wand2,
  X,
} from "lucide-react";
import type { BudgetAllocation, QuickAllocateStrategy } from "@/types/models";
import { useBudgetStore } from "@/store/useBudgetStore";
import { useTranslation } from "@/lib/i18n/useTranslation";
import {
  translateBudgetStatus,
  translateCategoryName,
} from "@/lib/i18n/translations";
import {
  applyQuickAllocate,
  computeBudgetTotals,
  computeWizardSeedAllocations,
  detectOverspendingSuggestions,
  getMonthTransactions,
  isSavingsCategory,
  isUnallocatedCategory,
  sortCategoriesWithOtherLast,
} from "@/lib/engines/budgetEngine";
import {
  getDefaultCategoryIdForDebtType,
  simulateSnowballPlan,
} from "@/lib/engines/debtEngine";
import {
  formatCurrency,
  formatMonthLabel,
  getExchangeRateForMonth,
  convertCurrency,
  shiftMonth,
} from "@/lib/engines/currency";
import { getRecurringIncomeBreakdown } from "@/lib/engines/incomeDeductions";
import { formatShortDate, round2, cn } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { EmptyState } from "@/components/ui/EmptyState";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { HelpTip } from "@/components/ui/HelpTip";
import { Tooltip } from "@/components/ui/Tooltip";
import {
  AmountMathInput,
  AmountMathKeypad,
  type MathQuickChip,
} from "@/components/ui/AmountMathInput";
import {
  evaluateMathExpression,
  hasMathOperator,
} from "@/lib/engines/mathExpression";
import { BudgetWheelChart, type WheelSlice } from "@/components/charts/BudgetWheelChart";

type SubView = "wheel" | "edit" | "history";

export default function BudgetPage() {
  const workspace = useBudgetStore((s) => s.workspace);
  const activeYear = useBudgetStore((s) => s.activeYear);
  const activeMonth = useBudgetStore((s) => s.activeMonth);
  const setActiveMonth = useBudgetStore((s) => s.setActiveMonth);
  const createMonthBudget = useBudgetStore((s) => s.createMonthBudget);
  const activateBudget = useBudgetStore((s) => s.activateBudget);
  const archiveBudget = useBudgetStore((s) => s.archiveBudget);
  const saveBudgetAllocationsBatch = useBudgetStore((s) => s.saveBudgetAllocationsBatch);
  const reallocateBetweenCategories = useBudgetStore((s) => s.reallocateBetweenCategories);
  const { language, t } = useTranslation();

  const [subView, setSubView] = useState<SubView>("wheel");
  const [draftAllocs, setDraftAllocs] = useState<BudgetAllocation[]>([]);
  const [historyModalCatId, setHistoryModalCatId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [openCalcCatId, setOpenCalcCatId] = useState<string | null>(null);
  const [calcExprMap, setCalcExprMap] = useState<Record<string, string>>({});
  const [wizOpenCalcCatId, setWizOpenCalcCatId] = useState<string | null>(null);
  const [wizCalcExprMap, setWizCalcExprMap] = useState<Record<string, string>>({});

  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState(1);
  const [wizYear, setWizYear] = useState(activeYear);
  const [wizMonth, setWizMonth] = useState(activeMonth);
  const [wizImportPrev, setWizImportPrev] = useState(true);
  const [wizIncomeIds, setWizIncomeIds] = useState<string[]>([]);
  const [wizExpenseIds, setWizExpenseIds] = useState<string[]>([]);
  const [wizSnowballDebtIds, setWizSnowballDebtIds] = useState<string[]>([]);
  const [wizEditedCatIds, setWizEditedCatIds] = useState<string[]>([]);
  const [wizAllocs, setWizAllocs] = useState<BudgetAllocation[]>([]);
  const [wizConfirmOverwrite, setWizConfirmOverwrite] = useState<{
    activateImmediately: boolean;
  } | null>(null);
  const [wizReplaceIncome, setWizReplaceIncome] = useState(true);
  const [wizSaving, setWizSaving] = useState(false);
  const [wizError, setWizError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const showSavedToast = (message: string) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToastMessage(message);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 3500);
  };

  const activeBudget =
    workspace?.budgets.find((b) => b.year === activeYear && b.month === activeMonth) ?? null;

  useEffect(() => {
    if (!workspace) return;
    const activeCats = sortCategoriesWithOtherLast(
      workspace.categories.filter((c) => !c.archived && !isUnallocatedCategory(c))
    );
    const existingMap = new Map(
      (activeBudget?.allocations ?? []).map((a) => [a.categoryId, a])
    );
    setDraftAllocs(
      activeCats.map(
        (c) =>
          existingMap.get(c.id) ?? {
            categoryId: c.id,
            plannedAmount: 0,
            currentAmount: 0,
            adjustmentHistory: [],
          }
      )
    );
  }, [activeBudget, workspace]);

  if (!workspace) return null;

  const baseCurrency = workspace.user.baseCurrency;
  const catMap = new Map(workspace.categories.map((c) => [c.id, c]));
  const activeRate = getExchangeRateForMonth(
    workspace.monthlyExchangeRates,
    activeYear,
    activeMonth
  );
  const activeRecurringExpenses = workspace.recurringExpenses
    .filter((r) => r.active)
    .sort((a, b) => (a.dueDay ?? 1) - (b.dueDay ?? 1));
  const plannedRecurringByCat = new Map<string, number>();
  let plannedRecurringTotal = 0;
  for (const r of activeRecurringExpenses) {
    const baseAmt = convertCurrency(r.expectedAmount, r.currency, baseCurrency, activeRate);
    plannedRecurringTotal = round2(plannedRecurringTotal + baseAmt);
    plannedRecurringByCat.set(
      r.categoryId,
      round2((plannedRecurringByCat.get(r.categoryId) ?? 0) + baseAmt)
    );
  }
  const getRecurringChipsForCategory = (categoryId: string): MathQuickChip[] =>
    workspace.recurringExpenses
      .filter((r) => r.active && r.categoryId === categoryId)
      .map((r) => ({
        label: r.name,
        amount: convertCurrency(r.expectedAmount, r.currency, baseCurrency, activeRate),
      }));
  const monthTxs = getMonthTransactions(
    workspace.transactions,
    activeBudget?.id ?? "",
    activeYear,
    activeMonth
  );
  const totals = computeBudgetTotals(activeBudget, monthTxs, workspace.categories);
  const suggestions = detectOverspendingSuggestions(activeBudget, totals, workspace.categories);

  const editAllocatedSum = round2(draftAllocs.reduce((a, b) => a + Math.max(0, b.currentAmount), 0));
  const editDiff = round2(editAllocatedSum - totals.totalIncome);
  const editFullyAllocated = totals.totalIncome > 0 && Math.abs(editDiff) < 0.01;
  const editOverBy = totals.totalIncome > 0 && editDiff >= 0.01 ? editDiff : 0;
  const editRemaining = totals.totalIncome > 0 && editDiff <= -0.01 ? round2(-editDiff) : 0;
  const editAllocPct =
    totals.totalIncome > 0 ? Math.min(100, (editAllocatedSum / totals.totalIncome) * 100) : 0;

  const wheelSlices: WheelSlice[] = totals.categorySummaries
    .filter((s) => s.allocated > 0)
    .map((s) => {
      const cat = catMap.get(s.categoryId);
      return {
        id: s.categoryId,
        name: translateCategoryName(cat?.name ?? "Category", language),
        value: s.allocated,
        color: cat?.color ?? "#64748B",
        percent: totals.totalIncome > 0 ? (s.allocated / totals.totalIncome) * 100 : 0,
      };
    });
  if (totals.unallocatedAmount > 0) {
    wheelSlices.push({
      id: "unallocated",
      name: t("common.unallocated"),
      value: totals.unallocatedAmount,
      color: "#94A3B8",
      percent: totals.totalIncome > 0 ? (totals.unallocatedAmount / totals.totalIncome) * 100 : 0,
    });
  }

  const handleQuickHelper = (strategy: QuickAllocateStrategy) => {
    const next = applyQuickAllocate(
      strategy,
      totals.totalIncome,
      draftAllocs,
      workspace.categories
    );
    setDraftAllocs(next);
    setOpenCalcCatId(null);
    setCalcExprMap({});
  };

  const handleSaveAllocations = async () => {
    if (!activeBudget) return;
    await saveBudgetAllocationsBatch(activeBudget.id, draftAllocs, "Edited budget allocations");
    setSubView("wheel");
    showSavedToast(t("bud.savedToast"));
  };

  const sortedBudgets = [...workspace.budgets].sort((a, b) =>
    `${b.year}-${String(b.month).padStart(2, "0")}`.localeCompare(
      `${a.year}-${String(a.month).padStart(2, "0")}`
    )
  );
  const wizPrevBudget = sortedBudgets[0] ?? null;
  const wizExistingBudget =
    workspace.budgets.find((b) => b.year === wizYear && b.month === wizMonth) ?? null;

  const computeWizSnowballForMonth = (year: number, month: number) => {
    const rate = getExchangeRateForMonth(workspace.monthlyExchangeRates, year, month);
    const plan = simulateSnowballPlan({
      debts: workspace.debts ?? [],
      extraMonthlyPayment: workspace.debtPlan?.extraMonthlyPayment ?? 0,
      baseCurrency,
      usdToHnl: rate,
      startYear: year,
      startMonth: month,
    });
    const items = plan.orderedDebts
      .map((item) => ({
        item,
        categoryId: getDefaultCategoryIdForDebtType(item.debt.type, workspace.categories) ?? "",
      }))
      .filter((entry) => Boolean(entry.categoryId));
    return { rate, plan, items };
  };

  const { rate: wizRate, items: wizSnowballItems } = computeWizSnowballForMonth(wizYear, wizMonth);
  const selectedWizSnowballItems = wizSnowballItems.filter((entry) =>
    wizSnowballDebtIds.includes(entry.item.debt.id)
  );
  const selectedWizRecurringExpenses = workspace.recurringExpenses.filter(
    (r) => r.active && wizExpenseIds.includes(r.id)
  );

  const wizSeed = computeWizardSeedAllocations({
    categories: workspace.categories,
    previousBudget: wizImportPrev ? wizPrevBudget : null,
    selectedRecurringExpenses: selectedWizRecurringExpenses,
    selectedSnowballItems: selectedWizSnowballItems.map((entry) => ({
      debtId: entry.item.debt.id,
      categoryId: entry.categoryId,
      amountBase: entry.item.recommendedPaymentBase,
    })),
    baseCurrency,
    usdToHnl: wizRate,
  });

  const wizSnowballTotal = round2(
    selectedWizSnowballItems.reduce((sum, entry) => sum + entry.item.recommendedPaymentBase, 0)
  );
  const wizSnowballExtraTotal = round2(
    selectedWizSnowballItems.reduce((sum, entry) => sum + entry.item.extraAppliedBase, 0)
  );
  const wizSnowballCategoryNames = [
    ...new Set(
      selectedWizSnowballItems
        .map((entry) => catMap.get(entry.categoryId)?.name)
        .filter((n): n is string => Boolean(n))
        .map((n) => translateCategoryName(n, language))
    ),
  ];
  const wizOverlapCategoryNames = [
    ...new Set(
      Object.keys(wizSeed.snowballByCategory)
        .filter((catId) => (wizSeed.recurringByCategory[catId] ?? 0) > 0)
        .map((catId) => catMap.get(catId)?.name)
        .filter((n): n is string => Boolean(n))
        .map((n) => translateCategoryName(n, language))
    ),
  ];

  const syncWizardAllocations = (opts: {
    year?: number;
    month?: number;
    importPrev?: boolean;
    expenseIds?: string[];
    snowballDebtIds?: string[];
    editedCatIds?: string[];
    currentAllocs?: BudgetAllocation[];
  }) => {
    const targetYear = opts.year ?? wizYear;
    const targetMonth = opts.month ?? wizMonth;
    const nextImportPrev = opts.importPrev ?? wizImportPrev;
    const nextExpenseIds = opts.expenseIds ?? wizExpenseIds;
    const nextSnowballIds = opts.snowballDebtIds ?? wizSnowballDebtIds;
    const nextEdited = opts.editedCatIds ?? wizEditedCatIds;
    const baseAllocs = opts.currentAllocs ?? wizAllocs;

    const { rate, items } = computeWizSnowballForMonth(targetYear, targetMonth);
    const seed = computeWizardSeedAllocations({
      categories: workspace.categories,
      previousBudget: nextImportPrev ? wizPrevBudget : null,
      selectedRecurringExpenses: workspace.recurringExpenses.filter(
        (r) => r.active && nextExpenseIds.includes(r.id)
      ),
      selectedSnowballItems: items
        .filter((entry) => nextSnowballIds.includes(entry.item.debt.id))
        .map((entry) => ({
          debtId: entry.item.debt.id,
          categoryId: entry.categoryId,
          amountBase: entry.item.recommendedPaymentBase,
        })),
      baseCurrency,
      usdToHnl: rate,
    });

    const editedSet = new Set(nextEdited);
    const existingMap = new Map(baseAllocs.map((a) => [a.categoryId, a]));
    const merged = seed.allocations.map((seeded) => {
      if (editedSet.has(seeded.categoryId)) {
        return existingMap.get(seeded.categoryId) ?? seeded;
      }
      return seeded;
    });
    setWizAllocs(merged);
  };

  const getWizardChipsForCategory = (categoryId: string): MathQuickChip[] => {
    const recChips: MathQuickChip[] = selectedWizRecurringExpenses
      .filter((r) => r.categoryId === categoryId)
      .map((r) => ({
        label: r.name,
        amount: convertCurrency(r.expectedAmount, r.currency, baseCurrency, wizRate),
      }));
    const snowChips: MathQuickChip[] = selectedWizSnowballItems
      .filter((entry) => entry.categoryId === categoryId)
      .map((entry) => ({
        label: entry.item.debt.name,
        amount: entry.item.recommendedPaymentBase,
      }));
    return [...recChips, ...snowChips];
  };

  const openWizard = () => {
    const nextMonth = shiftMonth(activeYear, activeMonth, activeBudget ? 1 : 0);
    const initialIncomeIds = workspace.recurringIncome.filter((r) => r.active).map((r) => r.id);
    const initialExpenseIds = workspace.recurringExpenses.filter((r) => r.active).map((r) => r.id);
    const { rate, items } = computeWizSnowballForMonth(nextMonth.year, nextMonth.month);
    const initialSnowballIds = items.map((entry) => entry.item.debt.id);
    const initialSeed = computeWizardSeedAllocations({
      categories: workspace.categories,
      previousBudget: wizPrevBudget,
      selectedRecurringExpenses: workspace.recurringExpenses.filter(
        (r) => r.active && initialExpenseIds.includes(r.id)
      ),
      selectedSnowballItems: items.map((entry) => ({
        debtId: entry.item.debt.id,
        categoryId: entry.categoryId,
        amountBase: entry.item.recommendedPaymentBase,
      })),
      baseCurrency,
      usdToHnl: rate,
    });

    setWizYear(nextMonth.year);
    setWizMonth(nextMonth.month);
    setWizImportPrev(true);
    setWizIncomeIds(initialIncomeIds);
    setWizExpenseIds(initialExpenseIds);
    setWizSnowballDebtIds(initialSnowballIds);
    setWizEditedCatIds([]);
    setWizAllocs(initialSeed.allocations);
    setWizOpenCalcCatId(null);
    setWizCalcExprMap({});
    setWizConfirmOverwrite(null);
    setWizReplaceIncome(true);
    setWizSaving(false);
    setWizError(null);
    setWizardStep(1);
    setWizardOpen(true);
  };

  const commitWizardBudget = async (activateImmediately: boolean, overwriteExisting: boolean) => {
    if (wizSaving) return;
    setWizSaving(true);
    setWizError(null);
    try {
      const sanitizedAllocs: BudgetAllocation[] = wizAllocs.map((a) => {
        const safeAmt = round2(Math.max(0, Number(a.currentAmount) || 0));
        return {
          ...a,
          currentAmount: safeAmt,
          plannedAmount: safeAmt,
          adjustmentHistory: Array.isArray(a.adjustmentHistory) ? a.adjustmentHistory : [],
        };
      });
      await createMonthBudget({
        year: wizYear,
        month: wizMonth,
        importPrevious: wizImportPrev,
        selectedIncomeIds: wizIncomeIds,
        selectedExpenseIds: wizExpenseIds,
        customAllocations: sanitizedAllocs,
        activateImmediately,
        plannedOnly: true,
        overwriteExisting,
        replaceExistingIncome: overwriteExisting ? wizReplaceIncome : false,
      });
      const label = formatMonthLabel(wizYear, wizMonth, language);
      setWizConfirmOverwrite(null);
      setWizardOpen(false);
      showSavedToast(
        overwriteExisting
          ? t("bud.wizOverwrittenToast", { month: label })
          : t("bud.wizCreatedToast", { month: label })
      );
    } catch (err) {
      console.error("Failed to save monthly budget:", err);
      setWizError(t("bud.wizSaveError"));
    } finally {
      setWizSaving(false);
    }
  };

  const wizExpectedIncome = round2(
    workspace.recurringIncome
      .filter((r) => wizIncomeIds.includes(r.id))
      .reduce((a, r) => {
        const net = getRecurringIncomeBreakdown(r).netAmount;
        return a + convertCurrency(net, r.currency, baseCurrency, wizRate);
      }, 0)
  );
  const wizAllocatedSum = round2(wizAllocs.reduce((a, b) => a + Math.max(0, b.currentAmount), 0));
  const wizEffectiveIncome =
    wizExpectedIncome > 0 ? wizExpectedIncome : wizImportPrev ? wizPrevBudget?.totalIncome ?? 0 : 0;
  const wizExistingIncomeTxs = wizExistingBudget
    ? getMonthTransactions(
        workspace.transactions,
        wizExistingBudget.id,
        wizYear,
        wizMonth
      ).filter((tx) => tx.type === "income")
    : [];
  const wizExistingIncomeSum = round2(
    wizExistingIncomeTxs.reduce((acc, tx) => acc + tx.amountBaseCurrency, 0)
  );
  const wizDiff = round2(wizAllocatedSum - wizEffectiveIncome);
  const wizFullyAllocated = wizEffectiveIncome > 0 && Math.abs(wizDiff) < 0.01;
  const wizOverBy = wizEffectiveIncome > 0 && wizDiff >= 0.01 ? wizDiff : 0;
  const wizRemaining = wizEffectiveIncome > 0 && wizDiff <= -0.01 ? round2(-wizDiff) : 0;

  const historyCatAlloc = historyModalCatId
    ? activeBudget?.allocations.find((a) => a.categoryId === historyModalCatId)
    : null;

  const activeMonthLabel = formatMonthLabel(activeYear, activeMonth, language);

  return (
    <div className="space-y-5">
      <div data-tour="budget-controls" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display text-2xl font-bold text-[var(--text)]">
              {t("bud.title", { month: activeMonthLabel })}
            </h1>
            {activeBudget && (
              <Badge
                variant={
                  activeBudget.status === "active"
                    ? "green"
                    : activeBudget.status === "draft"
                      ? "amber"
                      : "neutral"
                }
                className="capitalize"
              >
                {translateBudgetStatus(activeBudget.status, language)}
              </Badge>
            )}
          </div>
          <p className="text-xs text-[var(--muted)] mt-0.5">{t("bud.subtitle")}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeBudget?.status === "draft" && (
            <Button
              variant="success"
              size="sm"
              tooltip={t("btip.activateBudget")}
              onClick={() => activateBudget(activeBudget.id)}
            >
              <CheckCircle2 className="h-4 w-4" />
              {t("bud.activate")}
            </Button>
          )}
          {activeBudget?.status === "active" && (
            <Button
              variant="outline"
              size="sm"
              tooltip={t("btip.archiveBudget")}
              onClick={() => archiveBudget(activeBudget.id)}
            >
              <Archive className="h-4 w-4" />
              {t("common.archive")}
            </Button>
          )}
          <Button size="sm" tooltip={t("btip.newMonthBudget")} onClick={openWizard}>
            <Plus className="h-4 w-4" />
            {t("bud.newMonth")}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-1.5">
        {(
          [
            { key: "wheel", label: t("bud.tabWheel"), icon: PieChart },
            { key: "edit", label: t("bud.tabEdit"), icon: SlidersHorizontal },
            { key: "history", label: t("bud.tabHistory"), icon: History },
          ] as { key: SubView; label: string; icon: typeof PieChart }[]
        ).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setSubView(item.key)}
              className={cn(
                "min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer",
                subView === item.key
                  ? "bg-[#6D28D9] text-white shadow-sm"
                  : "text-[var(--muted)] hover:text-[var(--text)]"
              )}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </button>
          );
        })}
      </div>
      </div>

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-24 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-md rounded-2xl bg-emerald-600 text-white shadow-xl ring-1 ring-emerald-400/40 px-4 py-3.5 text-sm font-semibold flex items-center justify-between gap-3 animate-in fade-in slide-in-from-bottom-3 duration-200"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-100" />
            <span className="break-words">{toastMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            aria-label={t("common.close")}
            className="shrink-0 rounded-full p-1 text-emerald-100 hover:bg-white/15 hover:text-white transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {!activeBudget && subView !== "history" ? (
        <EmptyState
          title={t("bud.emptyTitle", { month: activeMonthLabel })}
          description={t("bud.emptyDesc")}
          action={
            <Button onClick={openWizard}>
              <Plus className="h-4 w-4" />
              {t("bud.createMonthly")}
            </Button>
          }
        />
      ) : subView === "wheel" ? (
        <div className="space-y-5">
          {suggestions.length > 0 && activeBudget && (
            <Card className="border-red-200 bg-red-50/70 dark:border-red-500/30 dark:bg-red-500/10">
              <div className="space-y-3">
                {suggestions.map((s) => (
                  <div
                    key={s.overCategoryId}
                    className="flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="h-5 w-5 shrink-0 text-[#EF4444] mt-0.5" />
                      <div>
                        <p className="text-sm font-bold text-red-700 dark:text-red-300">
                          {t("bud.exceededBy", {
                            category: translateCategoryName(s.overCategoryName, language),
                            amount: formatCurrency(s.exceededAmount, baseCurrency),
                          })}
                        </p>
                        <p className="text-xs text-red-700/80 dark:text-red-200/80">
                          {t("bud.suggestMove", {
                            amount: formatCurrency(s.recommendedMoveAmount, baseCurrency),
                            source: translateCategoryName(s.suggestedFromCategoryName, language),
                          })}
                        </p>
                      </div>
                    </div>
                    {s.availableFromSource > 0 && (
                      <Button
                        size="sm"
                        variant="danger"
                        tooltip={t("btip.approveRealloc")}
                        onClick={() =>
                          reallocateBetweenCategories({
                            budgetId: activeBudget.id,
                            fromCategoryId: s.suggestedFromCategoryId,
                            toCategoryId: s.overCategoryId,
                            amount: s.recommendedMoveAmount,
                          })
                        }
                      >
                        {t("bud.moveFunds")}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <Card className="lg:col-span-5">
              <h2 className="font-display text-base font-bold text-[var(--text)] mb-4">
                {t("bud.plannedAllocation")}
              </h2>
              <BudgetWheelChart
                slices={wheelSlices}
                centerLabel={t("tx.totalIncome")}
                centerValue={totals.totalIncome}
                currency={baseCurrency}
              />
              <div className="mt-5 grid grid-cols-2 gap-3 border-t border-[var(--border)] pt-4">
                <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 p-3">
                  <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                    {t("common.allocated")}
                  </p>
                  <p className="font-display text-base font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                    {formatCurrency(totals.totalAllocated, baseCurrency)}
                  </p>
                  <p className="text-[11px] text-emerald-600/80 dark:text-emerald-300/80 tabular-nums">
                    {Math.round(totals.allocatedPct)}%
                  </p>
                </div>
                <div className="rounded-2xl bg-purple-50 dark:bg-purple-500/10 p-3">
                  <p className="text-[11px] font-medium text-[#6D28D9] dark:text-purple-300 flex items-center gap-1">
                    {t("common.unallocated")}
                    <HelpTip text={t("tip.unallocated")} align="right" />
                  </p>
                  <p className="font-display text-base font-bold text-[#6D28D9] dark:text-purple-300 tabular-nums">
                    {formatCurrency(totals.unallocatedAmount, baseCurrency)}
                  </p>
                  <p className="text-[11px] text-purple-600/80 dark:text-purple-300/80 tabular-nums">
                    {Math.round(totals.unallocatedPct)}%
                  </p>
                </div>
              </div>
            </Card>

            <Card className="lg:col-span-7">
              <div className="flex items-center justify-between gap-2 mb-4">
                <div>
                  <h2 className="font-display text-base font-bold text-[var(--text)] flex items-center gap-1.5">
                    {t("bud.categoryProgress")}
                    <HelpTip text={t("tip.weeklyGoals")} align="left" />
                  </h2>
                  <p className="text-xs text-[var(--muted)]">{t("bud.historyHint")}</p>
                </div>
                <Button size="sm" variant="outline" onClick={() => setSubView("edit")}>
                  {t("bud.editAllocations")}
                </Button>
              </div>

              <div className="space-y-5">
                {(() => {
                  const savingsSummaries = totals.categorySummaries.filter((s) => s.kind === "savings");
                  const expenseSummaries = totals.categorySummaries.filter((s) => s.kind === "expense");

                  const renderSummaryRow = (s: (typeof totals.categorySummaries)[number]) => {
                    const cat = catMap.get(s.categoryId);
                    const allocObj = activeBudget?.allocations.find(
                      (a) => a.categoryId === s.categoryId
                    );
                    const isSavings = s.kind === "savings";
                    const isCompleted =
                      !s.isOverBudget && s.allocated > 0 && Math.abs(s.remaining) < 0.01;
                    const pctClamped = Math.min(100, Math.max(0, s.percentUsed));
                    return (
                      <div key={s.categoryId} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <CategoryIcon
                              icon={cat?.icon ?? "tag"}
                              color={cat?.color ?? "#64748B"}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-[var(--text)]">
                                {translateCategoryName(cat?.name ?? "Category", language)}
                              </p>
                              <p className="text-[11px] text-[var(--muted)] tabular-nums">
                                {t("bud.weeklyGoal", {
                                  amount: formatCurrency(s.weeklyTarget, baseCurrency),
                                })}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <div className="text-right tabular-nums">
                              <p className="text-xs font-bold text-[var(--text)]">
                                {formatCurrency(s.spent, baseCurrency)}{" "}
                                <span className="font-normal text-[var(--muted)]">
                                  / {formatCurrency(s.allocated, baseCurrency)}
                                </span>
                              </p>
                              <p
                                className={cn(
                                  "text-[11px] font-semibold",
                                  isSavings
                                    ? "text-[#10B981]"
                                    : s.isOverBudget
                                      ? "text-[#EF4444]"
                                      : isCompleted
                                        ? "text-[#10B981]"
                                        : s.percentUsed >= 85
                                          ? "text-[#F59E0B]"
                                          : "text-[#10B981]"
                                )}
                              >
                                {isSavings && s.isGoalExceeded
                                  ? t("bud.savingsGoalExceeded")
                                  : s.isOverBudget
                                    ? t("bud.overBy", {
                                        amount: formatCurrency(s.exceededBy, baseCurrency),
                                      })
                                    : isCompleted
                                      ? t("bud.completed100")
                                      : t("bud.left", {
                                          amount: formatCurrency(s.remaining, baseCurrency),
                                        })}
                              </p>
                            </div>
                            {allocObj && (allocObj.adjustmentHistory ?? []).length > 0 && (
                              <Tooltip text={t("btip.viewHistory")}>
                                <button
                                  type="button"
                                  onClick={() => setHistoryModalCatId(s.categoryId)}
                                  aria-label={t("btip.viewHistory")}
                                  className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--surface-subtle)] text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                                >
                                  <History className="h-3.5 w-3.5" />
                                </button>
                              </Tooltip>
                            )}
                          </div>
                        </div>
                        <div className="h-2 w-full rounded-full bg-[var(--surface-subtle)] overflow-hidden">
                          <div
                            className={cn(
                              "h-full rounded-full transition-all duration-300",
                              isSavings
                                ? "bg-[#10B981]"
                                : s.isOverBudget
                                  ? "bg-[#EF4444]"
                                  : isCompleted
                                    ? "bg-[#10B981]"
                                    : s.percentUsed >= 85
                                      ? "bg-[#F59E0B]"
                                      : ""
                            )}
                            style={{
                              width: `${pctClamped}%`,
                              backgroundColor:
                                !isSavings && !s.isOverBudget && !isCompleted && s.percentUsed < 85
                                  ? cat?.color ?? "#10B981"
                                  : undefined,
                            }}
                          />
                        </div>
                      </div>
                    );
                  };

                  return (
                    <>
                      {savingsSummaries.length > 0 && (
                        <div className="space-y-3">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-[#10B981]">
                            {t("cat.savingsSectionHeading")}
                          </p>
                          <div className="space-y-3.5">{savingsSummaries.map(renderSummaryRow)}</div>
                        </div>
                      )}
                      {expenseSummaries.length > 0 && (
                        <div className="space-y-3">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted)]">
                            {t("cat.expenseSectionHeading")}
                          </p>
                          <div className="space-y-3.5">{expenseSummaries.map(renderSummaryRow)}</div>
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            </Card>
          </div>

          {activeRecurringExpenses.length > 0 && (
            <Card>
              <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-purple-100 text-[#6D28D9] dark:bg-purple-500/20 dark:text-purple-300">
                    <Repeat className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-display text-base font-bold text-[var(--text)]">
                      {t("bud.plannedRecurringTitle")}
                    </h2>
                    <p className="text-xs text-[var(--muted)] mt-0.5">
                      {t("bud.plannedRecurringDesc")}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-display text-sm font-bold text-[var(--text)] tabular-nums whitespace-nowrap">
                    {formatCurrency(plannedRecurringTotal, baseCurrency)}
                  </span>
                  <Link
                    href="/profile/recurring-expenses"
                    className="text-xs font-semibold text-[#6D28D9] hover:underline whitespace-nowrap"
                  >
                    {t("common.manage")}
                  </Link>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {activeRecurringExpenses.map((rec) => {
                  const cat = catMap.get(rec.categoryId);
                  const baseAmt = convertCurrency(
                    rec.expectedAmount,
                    rec.currency,
                    baseCurrency,
                    activeRate
                  );
                  return (
                    <div
                      key={rec.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)]/50 px-3.5 py-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <CategoryIcon
                          icon={cat?.icon ?? "repeat"}
                          color={cat?.color ?? "#6D28D9"}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[var(--text)]">
                            {rec.name}
                          </p>
                          <p className="truncate text-[11px] text-[var(--muted)]">
                            {translateCategoryName(cat?.name ?? "Category", language)} ·{" "}
                            {t("bud.wizDueDay", { day: rec.dueDay ?? 1 })}
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <p className="text-xs font-bold text-[var(--text)] whitespace-nowrap">
                          {formatCurrency(rec.expectedAmount, rec.currency)}
                        </p>
                        {rec.currency !== baseCurrency && (
                          <p className="text-[10px] text-[var(--muted)] whitespace-nowrap">
                            ≈ {formatCurrency(baseAmt, baseCurrency)}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          )}
        </div>
      ) : subView === "edit" ? (
        <div className="max-w-2xl mx-auto space-y-5">
          <Card padding="none" className="overflow-hidden">
            <div className="bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] px-6 py-5 text-white text-center">
              <p className="text-xs text-purple-100">{t("tx.totalIncome")}</p>
              <p className="mt-1 font-display text-3xl font-bold tabular-nums">
                {formatCurrency(totals.totalIncome, baseCurrency)}
              </p>
            </div>

            <div className="p-6 space-y-5">
              <div className="rounded-2xl border border-purple-200 dark:border-purple-500/30 bg-purple-50/50 dark:bg-purple-500/10 p-3.5">
                <p className="text-xs font-bold text-[#6D28D9] dark:text-purple-300 flex items-center gap-1.5 mb-2.5">
                  <Wand2 className="h-3.5 w-3.5" />
                  {t("bud.quickHelpers")}
                  <HelpTip text={t("tip.quickHelpers")} align="left" />
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    tooltip={t("btip.helperSavings")}
                    onClick={() => handleQuickHelper("autofill_savings")}
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#10B981]" />
                    {t("bud.autofillSavings")}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    tooltip={t("btip.helper503020")}
                    onClick={() => handleQuickHelper("split_50_30_20")}
                  >
                    {t("bud.split503020")}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    tooltip={t("btip.helperEven")}
                    onClick={() => handleQuickHelper("distribute_even")}
                  >
                    {t("bud.distributeEven")}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    tooltip={t("btip.helperReset")}
                    onClick={() => handleQuickHelper("match_planned")}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {t("bud.resetPlanned")}
                  </Button>
                </div>
              </div>

              <p className="text-[11px] font-medium text-[var(--muted)] px-1">
                {t("bud.mathTip")}
              </p>

              <div className="space-y-4">
                {draftAllocs.map((alloc) => {
                  const cat = catMap.get(alloc.categoryId);
                  if (!cat) return null;
                  const pct =
                    totals.totalIncome > 0
                      ? Math.round((alloc.currentAmount / totals.totalIncome) * 100)
                      : 0;
                  const sliderMax = Math.max(totals.totalIncome, alloc.currentAmount, 1000);
                  const isCalcOpen = openCalcCatId === alloc.categoryId;
                  const exprText = calcExprMap[alloc.categoryId] ?? String(alloc.currentAmount);
                  const chips = getRecurringChipsForCategory(alloc.categoryId);

                  return (
                    <div key={alloc.categoryId} className="space-y-2">
                      <div className="flex items-center justify-between gap-2 sm:gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <CategoryIcon icon={cat.icon} color={cat.color} size="sm" />
                          <span className="truncate text-sm font-semibold text-[var(--text)]">
                            {translateCategoryName(cat.name, language)}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                          <div className="w-[152px] sm:w-[168px]">
                            <AmountMathInput
                              size="sm"
                              currency={baseCurrency}
                              value={alloc.currentAmount}
                              hideInlineKeypad
                              open={isCalcOpen}
                              onOpenChange={(nextOpen) => {
                                if (nextOpen) {
                                  setOpenCalcCatId(alloc.categoryId);
                                  setCalcExprMap((m) => ({
                                    ...m,
                                    [alloc.categoryId]: String(alloc.currentAmount),
                                  }));
                                } else {
                                  setOpenCalcCatId(null);
                                }
                              }}
                              onChange={(val) => {
                                setDraftAllocs((prev) =>
                                  prev.map((a) =>
                                    a.categoryId === alloc.categoryId
                                      ? { ...a, currentAmount: val }
                                      : a
                                  )
                                );
                                setCalcExprMap((m) => ({
                                  ...m,
                                  [alloc.categoryId]: String(val),
                                }));
                              }}
                            />
                          </div>
                          <span className="w-9 text-right text-xs font-semibold text-[var(--muted)] tabular-nums">
                            {pct}%
                          </span>
                        </div>
                      </div>
                      {(plannedRecurringByCat.get(alloc.categoryId) ?? 0) > 0 && (
                        <p className="pl-11 -mt-1 text-[11px] text-[var(--muted)] tabular-nums">
                          {t("bud.plannedBillsHint", {
                            amount: formatCurrency(
                              plannedRecurringByCat.get(alloc.categoryId) ?? 0,
                              baseCurrency
                            ),
                          })}
                        </p>
                      )}

                      {isCalcOpen && (
                        <AmountMathKeypad
                          expression={exprText}
                          currency={baseCurrency}
                          quickChips={chips}
                          onExpressionChange={(nextExpr) => {
                            setCalcExprMap((m) => ({ ...m, [alloc.categoryId]: nextExpr }));
                            const res = evaluateMathExpression(nextExpr);
                            if (res.ok && !hasMathOperator(nextExpr)) {
                              setDraftAllocs((prev) =>
                                prev.map((a) =>
                                  a.categoryId === alloc.categoryId
                                    ? { ...a, currentAmount: res.value }
                                    : a
                                )
                              );
                            } else if (res.ok) {
                              setDraftAllocs((prev) =>
                                prev.map((a) =>
                                  a.categoryId === alloc.categoryId
                                    ? { ...a, currentAmount: res.value }
                                    : a
                                )
                              );
                            }
                          }}
                          onApply={() => {
                            const res = evaluateMathExpression(exprText);
                            if (res.ok) {
                              setDraftAllocs((prev) =>
                                prev.map((a) =>
                                  a.categoryId === alloc.categoryId
                                    ? { ...a, currentAmount: res.value }
                                    : a
                                )
                              );
                              setCalcExprMap((m) => ({
                                ...m,
                                [alloc.categoryId]: String(res.value),
                              }));
                            }
                            setOpenCalcCatId(null);
                          }}
                          onClose={() => setOpenCalcCatId(null)}
                        />
                      )}

                      <input
                        type="range"
                        min={0}
                        max={sliderMax}
                        step={50}
                        value={alloc.currentAmount}
                        onChange={(e) => {
                          const val = Number(e.target.value) || 0;
                          setDraftAllocs((prev) =>
                            prev.map((a) =>
                              a.categoryId === alloc.categoryId
                                ? { ...a, currentAmount: val }
                                : a
                            )
                          );
                          setCalcExprMap((m) => ({ ...m, [alloc.categoryId]: String(val) }));
                        }}
                        className="w-full accent-[#6D28D9] cursor-pointer"
                      />
                    </div>
                  );
                })}
              </div>

              <div className="rounded-2xl bg-[var(--surface-subtle)] p-4">
                <div className="flex justify-between items-center text-sm mb-2">
                  <div>
                    <span className="text-xs text-[var(--muted)] block">
                      {t("common.allocated")}
                    </span>
                    <span className="font-display font-bold text-[#10B981] tabular-nums">
                      {formatCurrency(editAllocatedSum, baseCurrency)} ({Math.round(editAllocPct)}%)
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-xs text-[var(--muted)] inline-flex items-center justify-end gap-1">
                      {editOverBy > 0 ? t("bud.overAllocated") : t("bud.remainingUnallocated")}
                      <HelpTip text={t("tip.unallocated")} align="right" />
                    </span>
                    <span
                      className={cn(
                        "font-display font-bold tabular-nums",
                        editOverBy > 0
                          ? "text-[#EF4444]"
                          : editFullyAllocated
                            ? "text-[#10B981]"
                            : "text-[#6D28D9] dark:text-purple-300"
                      )}
                    >
                      {editOverBy > 0
                        ? formatCurrency(editOverBy, baseCurrency, {
                            showDecimals: editOverBy < 1 || editOverBy % 1 !== 0,
                          })
                        : formatCurrency(editRemaining, baseCurrency)}
                    </span>
                  </div>
                </div>
                <div className="h-2.5 w-full rounded-full bg-[var(--border)] overflow-hidden">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all",
                      editOverBy > 0 ? "bg-[#EF4444]" : "bg-[#10B981]"
                    )}
                    style={{ width: `${editAllocPct}%` }}
                  />
                </div>
                {editFullyAllocated && (
                  <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#10B981]">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    {t("bud.fullyAllocated")}
                  </p>
                )}
              </div>

              <Button fullWidth size="lg" tooltip={t("btip.saveBudget")} onClick={handleSaveAllocations}>
                {t("bud.saveBudget")}
              </Button>
            </div>
          </Card>
        </div>
      ) : (
        <div className="space-y-3">
          {sortedBudgets.map((b) => {
            const isCurrent = b.year === activeYear && b.month === activeMonth;
            return (
              <Card
                key={b.id}
                className={cn(
                  "flex flex-wrap items-center justify-between gap-4 transition-all",
                  isCurrent && "border-[#6D28D9]"
                )}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-base font-bold text-[var(--text)]">
                      {formatMonthLabel(b.year, b.month, language)}
                    </h3>
                    <Badge
                      variant={
                        b.status === "active"
                          ? "green"
                          : b.status === "draft"
                            ? "amber"
                            : "neutral"
                      }
                      className="capitalize"
                    >
                      {translateBudgetStatus(b.status, language)}
                    </Badge>
                  </div>
                  <p className="text-xs text-[var(--muted)] mt-1 tabular-nums">
                    {t("common.income")} {formatCurrency(b.totalIncome, baseCurrency)} ·{" "}
                    {t("common.allocated")} {formatCurrency(b.totalAllocated, baseCurrency)} ·{" "}
                    {t("common.spent")} {formatCurrency(b.totalSpent, baseCurrency)}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant={isCurrent ? "primary" : "outline"}
                  onClick={() => {
                    setActiveMonth(b.year, b.month);
                    setSubView("wheel");
                  }}
                >
                  {isCurrent ? t("bud.viewing") : t("bud.viewMonth")}
                </Button>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(historyModalCatId)}
        onClose={() => setHistoryModalCatId(null)}
        title={t("bud.historyTitle")}
        subtitle={
          historyModalCatId
            ? translateCategoryName(catMap.get(historyModalCatId)?.name ?? "", language)
            : undefined
        }
        size="sm"
      >
        <div className="space-y-2.5">
          {(historyCatAlloc?.adjustmentHistory ?? []).length === 0 ? (
            <p className="text-sm text-[var(--muted)] text-center py-4">{t("bud.noHistory")}</p>
          ) : (
            [...(historyCatAlloc?.adjustmentHistory ?? [])]
              .reverse()
              .map((adj, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)]/50 p-3.5 text-xs"
                >
                  <div className="flex items-center justify-between font-semibold text-[var(--text)] tabular-nums">
                    <span>
                      {formatCurrency(adj.previousAmount, baseCurrency)} →{" "}
                      {formatCurrency(adj.newAmount, baseCurrency)}
                    </span>
                    <span className="text-[var(--muted)] font-normal">
                      {formatShortDate(adj.modifiedAt, language)}
                    </span>
                  </div>
                  {adj.reason && <p className="mt-1 text-[var(--muted)]">{adj.reason}</p>}
                </div>
              ))
          )}
        </div>
      </Modal>

      <Modal
        open={wizardOpen}
        onClose={() => {
          if (wizSaving) return;
          if (wizConfirmOverwrite) {
            setWizConfirmOverwrite(null);
            setWizError(null);
            return;
          }
          setWizardOpen(false);
        }}
        title={wizConfirmOverwrite ? t("bud.wizOverwriteTitle") : t("bud.wizTitle", { step: wizardStep })}
        subtitle={formatMonthLabel(wizYear, wizMonth, language)}
        size={wizConfirmOverwrite ? "sm" : "lg"}
      >
        {wizConfirmOverwrite ? (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-2xl border border-amber-300/80 dark:border-amber-500/35 bg-amber-50/80 dark:bg-amber-500/10 p-4">
              <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
              <div className="space-y-1.5 text-sm">
                <p className="font-semibold text-[var(--text)] leading-snug">
                  {t("bud.wizOverwriteBody", {
                    month: formatMonthLabel(wizYear, wizMonth, language),
                    status: wizExistingBudget
                      ? translateBudgetStatus(wizExistingBudget.status, language)
                      : "",
                  })}
                </p>
                <p className="text-xs text-[var(--muted)] leading-relaxed">
                  {t("bud.wizOverwriteKeepTxHint")}
                </p>
              </div>
            </div>

            {wizExistingIncomeTxs.length > 0 && (
              <label className="flex items-start gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5 text-xs text-[var(--text)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={wizReplaceIncome}
                  onChange={(e) => setWizReplaceIncome(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded accent-[#6D28D9] cursor-pointer"
                />
                <span className="leading-relaxed">
                  {t("bud.wizOverwriteReplaceIncome", {
                    count: wizExistingIncomeTxs.length,
                    oldAmount: formatCurrency(wizExistingIncomeSum, baseCurrency),
                    newAmount: formatCurrency(wizEffectiveIncome, baseCurrency),
                  })}
                </span>
              </label>
            )}

            {wizError && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-300"
              >
                {wizError}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
              <Button
                variant="secondary"
                disabled={wizSaving}
                onClick={() => {
                  setWizConfirmOverwrite(null);
                  setWizError(null);
                }}
              >
                {t("common.cancel")}
              </Button>
              <Button
                variant="danger"
                disabled={wizSaving}
                onClick={async () => {
                  await commitWizardBudget(wizConfirmOverwrite.activateImmediately, true);
                }}
              >
                {t("bud.wizOverwriteConfirmBtn")}
              </Button>
            </div>
          </div>
        ) : (
        <div className="space-y-5">
          <div className="flex gap-1.5">
            {[1, 2, 3, 4, 5].map((n) => (
              <div
                key={n}
                className={cn(
                  "h-1.5 flex-1 rounded-full transition-colors",
                  n <= wizardStep ? "bg-[#6D28D9]" : "bg-[var(--surface-subtle)]"
                )}
              />
            ))}
          </div>

          {wizardStep === 1 && (
            <div className="space-y-4">
              <p className="text-sm text-[var(--muted)]">{t("bud.wizStep1Desc")}</p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-[var(--text)]">
                    {t("bud.wizMonth")}
                  </label>
                  <select
                    value={wizMonth}
                    onChange={(e) => {
                      const nextM = Number(e.target.value);
                      setWizMonth(nextM);
                      syncWizardAllocations({ month: nextM });
                    }}
                    className="mt-1 w-full min-h-[44px] rounded-2xl border border-[var(--border)] bg-[var(--card)] px-3 text-sm"
                  >
                    {Array.from({ length: 12 }).map((_, i) => (
                      <option key={i + 1} value={i + 1}>
                        {formatMonthLabel(2026, i + 1, language).split(" ")[0]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-[var(--text)]">
                    {t("bud.wizYear")}
                  </label>
                  <input
                    type="number"
                    value={wizYear}
                    onChange={(e) => {
                      const nextY = Number(e.target.value) || 2026;
                      setWizYear(nextY);
                      syncWizardAllocations({ year: nextY });
                    }}
                    className="mt-1 w-full min-h-[44px] rounded-2xl border border-[var(--border)] bg-[var(--card)] px-3 text-sm"
                  />
                </div>
              </div>
              {wizExistingBudget && (
                <div className="flex items-start gap-2.5 rounded-2xl border border-amber-300/80 dark:border-amber-500/35 bg-amber-50/80 dark:bg-amber-500/10 p-3.5 text-xs text-amber-900 dark:text-amber-200">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
                  <p className="leading-relaxed">
                    {t("bud.wizExistingBanner", {
                      month: formatMonthLabel(wizYear, wizMonth, language),
                      status: translateBudgetStatus(wizExistingBudget.status, language),
                    })}
                  </p>
                </div>
              )}
              <label className="flex items-center gap-3 rounded-2xl border border-[var(--border)] p-4 cursor-pointer">
                <input
                  type="checkbox"
                  checked={wizImportPrev}
                  onChange={(e) => {
                    const nextImport = e.target.checked;
                    setWizImportPrev(nextImport);
                    setWizEditedCatIds([]);
                    syncWizardAllocations({ importPrev: nextImport, editedCatIds: [] });
                  }}
                  className="h-4 w-4 accent-[#6D28D9]"
                />
                <div>
                  <p className="text-sm font-semibold text-[var(--text)]">
                    {t("bud.wizCopyPrev")}
                  </p>
                  <p className="text-xs text-[var(--muted)]">{t("bud.wizCopyPrevDesc")}</p>
                </div>
              </label>
            </div>
          )}

          {wizardStep === 2 && (
            <div className="space-y-3">
              <p className="text-sm text-[var(--muted)]">
                {t("bud.wizStep2Desc", { month: formatMonthLabel(wizYear, wizMonth, language) })}
              </p>
              {workspace.recurringIncome.filter((r) => r.active).length === 0 ? (
                <p className="rounded-2xl bg-[var(--surface-subtle)] p-4 text-xs text-[var(--muted)]">
                  {t("bud.wizNoIncome")}
                </p>
              ) : (
                workspace.recurringIncome
                  .filter((r) => r.active)
                  .map((r) => {
                    const checked = wizIncomeIds.includes(r.id);
                    const breakdown = getRecurringIncomeBreakdown(r);
                    const hasDeductions = breakdown.items.length > 0;
                    return (
                      <label
                        key={r.id}
                        className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--border)] p-3.5 cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setWizIncomeIds((prev) =>
                                checked ? prev.filter((id) => id !== r.id) : [...prev, r.id]
                              )
                            }
                            className="h-4 w-4 shrink-0 accent-[#10B981]"
                          />
                          <div className="min-w-0">
                            <span className="block truncate text-sm font-semibold text-[var(--text)]">
                              {r.sourceName}
                            </span>
                            {hasDeductions && (
                              <span className="block text-[11px] text-[var(--muted)] tabular-nums">
                                {t("ri.deductionSummaryLine", {
                                  gross: formatCurrency(breakdown.grossAmount, r.currency),
                                  deductions: formatCurrency(breakdown.totalDeductions, r.currency),
                                  count: breakdown.items.length,
                                })}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="block text-sm font-bold text-[#10B981] tabular-nums">
                            {formatCurrency(breakdown.netAmount, r.currency)}
                          </span>
                          {hasDeductions && (
                            <span className="block text-[10px] font-medium text-[var(--muted)]">
                              {t("ri.netTag")}
                            </span>
                          )}
                        </div>
                      </label>
                    );
                  })
              )}
            </div>
          )}

          {wizardStep === 3 && (
            <div className="space-y-4 max-h-[380px] overflow-y-auto pr-1">
              <p className="text-sm text-[var(--muted)]">{t("bud.wizStep3Desc")}</p>

              <div className="space-y-2.5">
                {workspace.recurringExpenses.filter((r) => r.active).length === 0 ? (
                  <p className="rounded-2xl bg-[var(--surface-subtle)] p-4 text-xs text-[var(--muted)]">
                    {t("bud.wizNoExpense")}
                  </p>
                ) : (
                  workspace.recurringExpenses
                    .filter((r) => r.active)
                    .map((r) => {
                      const checked = wizExpenseIds.includes(r.id);
                      return (
                        <label
                          key={r.id}
                          className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--border)] p-3.5 cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => {
                                const nextIds = checked
                                  ? wizExpenseIds.filter((id) => id !== r.id)
                                  : [...wizExpenseIds, r.id];
                                const nextEdited = wizEditedCatIds.filter(
                                  (cid) => cid !== r.categoryId
                                );
                                setWizExpenseIds(nextIds);
                                setWizEditedCatIds(nextEdited);
                                syncWizardAllocations({
                                  expenseIds: nextIds,
                                  editedCatIds: nextEdited,
                                });
                              }}
                              className="h-4 w-4 shrink-0 accent-[#6D28D9]"
                            />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-[var(--text)]">
                                {r.name}
                              </p>
                              <p className="text-xs text-[var(--muted)]">
                                {t("bud.wizDueDay", { day: r.dueDay ?? 1 })} ·{" "}
                                {translateCategoryName(
                                  catMap.get(r.categoryId)?.name ?? "Category",
                                  language
                                )}
                              </p>
                            </div>
                          </div>
                          <span className="shrink-0 text-sm font-bold text-[var(--text)] tabular-nums">
                            {formatCurrency(r.expectedAmount, r.currency)}
                          </span>
                        </label>
                      );
                    })
                )}
              </div>

              {wizSnowballItems.length > 0 && (
                <div className="rounded-2xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-500/10 p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Snowflake className="h-4 w-4 text-[#10B981]" />
                      <p className="text-xs font-bold text-[var(--text)]">
                        {t("bud.wizSnowballTitle")}
                      </p>
                    </div>
                    <Badge variant="green" className="tabular-nums">
                      {t("bud.wizSnowballTotalBadge", {
                        amount: formatCurrency(wizSnowballTotal, baseCurrency),
                      })}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-[var(--muted)] leading-relaxed">
                    {t("bud.wizSnowballDesc")}
                  </p>
                  <div className="space-y-2">
                    {wizSnowballItems.map(({ item, categoryId }) => {
                      const checked = wizSnowballDebtIds.includes(item.debt.id);
                      const targetCatName = translateCategoryName(
                        catMap.get(categoryId)?.name ?? "Loans",
                        language
                      );
                      return (
                        <label
                          key={item.debt.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] p-3 cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => {
                                const nextIds = checked
                                  ? wizSnowballDebtIds.filter((id) => id !== item.debt.id)
                                  : [...wizSnowballDebtIds, item.debt.id];
                                const nextEdited = wizEditedCatIds.filter(
                                  (cid) => cid !== categoryId
                                );
                                setWizSnowballDebtIds(nextIds);
                                setWizEditedCatIds(nextEdited);
                                syncWizardAllocations({
                                  snowballDebtIds: nextIds,
                                  editedCatIds: nextEdited,
                                });
                              }}
                              className="h-4 w-4 shrink-0 accent-[#10B981]"
                            />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="truncate text-xs sm:text-sm font-semibold text-[var(--text)]">
                                  #{item.rank} {item.debt.name}
                                </span>
                                {item.rank === 1 && (
                                  <Badge variant="green" className="text-[10px] py-0 px-1.5">
                                    {t("debt.focusBadge", { rank: item.rank })}
                                  </Badge>
                                )}
                              </div>
                              <p className="text-[11px] text-[var(--muted)] tabular-nums">
                                {targetCatName}
                                {item.extraAppliedBase > 0
                                  ? ` · ${t("bud.wizSnowballMinPlusExtra", {
                                      min: formatCurrency(item.minimumBase, baseCurrency),
                                      extra: formatCurrency(item.extraAppliedBase, baseCurrency),
                                    })}`
                                  : ` · ${t("bud.wizSnowballMinOnly")}`}
                              </p>
                            </div>
                          </div>
                          <div className="text-right shrink-0 tabular-nums">
                            <span className="block text-sm font-bold text-[#10B981]">
                              {formatCurrency(item.recommendedPaymentBase, baseCurrency)}
                            </span>
                            {item.debt.currency !== baseCurrency && (
                              <span className="block text-[10px] text-[var(--muted)]">
                                {formatCurrency(item.recommendedPaymentNative, item.debt.currency)}
                              </span>
                            )}
                          </div>
                        </label>
                      );
                    })}
                  </div>

                  {wizOverlapCategoryNames.length > 0 && (
                    <div className="flex items-start gap-2 rounded-xl border border-amber-300/70 dark:border-amber-500/30 bg-amber-50/80 dark:bg-amber-500/10 p-2.5 text-[11px] text-amber-800 dark:text-amber-300">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                      <span>
                        {t("bud.wizSnowballOverlapWarn", {
                          categories: wizOverlapCategoryNames.join(", "),
                        })}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {wizardStep === 4 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <p className="text-xs font-semibold text-[var(--muted)] tabular-nums">
                    {t("bud.wizEstIncome", {
                      amount: formatCurrency(wizEffectiveIncome, baseCurrency),
                    })}
                  </p>
                  {wizOverBy > 0 ? (
                    <p className="text-xs font-semibold text-[#EF4444] tabular-nums">
                      {t("bud.overBy", {
                        amount: formatCurrency(wizOverBy, baseCurrency, {
                          showDecimals: wizOverBy < 1 || wizOverBy % 1 !== 0,
                        }),
                      })}
                    </p>
                  ) : wizFullyAllocated ? (
                    <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#10B981]">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      {t("bud.fullyAllocated")}
                    </p>
                  ) : (
                    <p className="text-xs font-semibold text-[#6D28D9] dark:text-purple-300 tabular-nums">
                      {t("bud.wizAllocatedSummary", {
                        allocated: formatCurrency(wizAllocatedSum, baseCurrency),
                        remaining: formatCurrency(wizRemaining, baseCurrency),
                      })}
                    </p>
                  )}
                </div>
                <div className="flex gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const next = applyQuickAllocate(
                        "split_50_30_20",
                        wizEffectiveIncome,
                        wizAllocs,
                        workspace.categories
                      );
                      setWizAllocs(next);
                      setWizEditedCatIds(next.map((a) => a.categoryId));
                    }}
                  >
                    50/30/20
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const next = applyQuickAllocate(
                        "autofill_savings",
                        wizEffectiveIncome,
                        wizAllocs,
                        workspace.categories
                      );
                      setWizAllocs(next);
                      setWizEditedCatIds(next.map((a) => a.categoryId));
                    }}
                  >
                    {t("bud.wizFillSavings")}
                  </Button>
                </div>
              </div>

              {selectedWizSnowballItems.length > 0 && (
                <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/60 dark:bg-emerald-500/10 p-3">
                  <Snowflake className="h-4 w-4 shrink-0 text-[#10B981] mt-0.5" />
                  <div className="min-w-0 text-xs">
                    <p className="font-semibold text-[var(--text)] tabular-nums">
                      {t("bud.wizSnowballBannerTitle", {
                        amount: formatCurrency(wizSnowballTotal, baseCurrency),
                        count: selectedWizSnowballItems.length,
                      })}
                    </p>
                    <p className="text-[11px] text-[var(--muted)] mt-0.5 leading-relaxed">
                      {t("bud.wizSnowballBannerDesc", {
                        categories: wizSnowballCategoryNames.join(", "),
                      })}
                      {wizSnowballExtraTotal > 0
                        ? ` · ${t("bud.wizSnowballExtraIncluded", {
                            extra: formatCurrency(wizSnowballExtraTotal, baseCurrency),
                          })}`
                        : ""}
                    </p>
                  </div>
                </div>
              )}

              <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1">
                {wizAllocs.map((a) => {
                  const cat = catMap.get(a.categoryId);
                  if (!cat) return null;
                  const isWizOpen = wizOpenCalcCatId === a.categoryId;
                  const wizExpr = wizCalcExprMap[a.categoryId] ?? String(a.currentAmount);
                  const chips = getWizardChipsForCategory(a.categoryId);
                  const recAmt = wizSeed.recurringByCategory[a.categoryId] ?? 0;
                  const snowAmt = wizSeed.snowballByCategory[a.categoryId] ?? 0;
                  const isSav = isSavingsCategory(cat);
                  return (
                    <div key={a.categoryId} className="space-y-2">
                      <div className="flex items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <CategoryIcon icon={cat.icon} color={cat.color} size="sm" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="truncate text-sm font-medium text-[var(--text)]">
                                {translateCategoryName(cat.name, language)}
                              </span>
                              {isSav && (
                                <span className="shrink-0 rounded-full bg-teal-100 dark:bg-teal-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-teal-700 dark:text-teal-300">
                                  {t("common.savings")}
                                </span>
                              )}
                            </div>
                            {(recAmt > 0 || snowAmt > 0) && (
                              <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] tabular-nums">
                                {recAmt > 0 && (
                                  <span className="rounded-full bg-[var(--surface-subtle)] px-1.5 py-0.5 font-medium text-[var(--muted)]">
                                    {t("bud.wizRecurringPill", {
                                      amount: formatCurrency(recAmt, baseCurrency),
                                    })}
                                  </span>
                                )}
                                {snowAmt > 0 && (
                                  <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100/80 dark:bg-emerald-500/20 px-1.5 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300">
                                    <Snowflake className="h-2.5 w-2.5" />
                                    {t("bud.wizSnowballPill", {
                                      amount: formatCurrency(snowAmt, baseCurrency),
                                    })}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="w-[156px] shrink-0">
                          <AmountMathInput
                            size="sm"
                            currency={baseCurrency}
                            value={a.currentAmount}
                            hideInlineKeypad
                            open={isWizOpen}
                            onOpenChange={(nextOpen) => {
                              if (nextOpen) {
                                setWizOpenCalcCatId(a.categoryId);
                                setWizCalcExprMap((m) => ({
                                  ...m,
                                  [a.categoryId]: String(a.currentAmount),
                                }));
                              } else {
                                setWizOpenCalcCatId(null);
                              }
                            }}
                            onChange={(v) => {
                              setWizAllocs((prev) =>
                                prev.map((x) =>
                                  x.categoryId === a.categoryId
                                    ? { ...x, currentAmount: v, plannedAmount: v }
                                    : x
                                )
                              );
                              setWizEditedCatIds((prev) =>
                                prev.includes(a.categoryId) ? prev : [...prev, a.categoryId]
                              );
                              setWizCalcExprMap((m) => ({
                                ...m,
                                [a.categoryId]: String(v),
                              }));
                            }}
                          />
                        </div>
                      </div>
                      {isWizOpen && (
                        <AmountMathKeypad
                          expression={wizExpr}
                          currency={baseCurrency}
                          quickChips={chips}
                          onExpressionChange={(nextExpr) => {
                            setWizCalcExprMap((m) => ({ ...m, [a.categoryId]: nextExpr }));
                            const res = evaluateMathExpression(nextExpr);
                            if (res.ok) {
                              setWizAllocs((prev) =>
                                prev.map((x) =>
                                  x.categoryId === a.categoryId
                                    ? { ...x, currentAmount: res.value, plannedAmount: res.value }
                                    : x
                                )
                              );
                              setWizEditedCatIds((prev) =>
                                prev.includes(a.categoryId) ? prev : [...prev, a.categoryId]
                              );
                            }
                          }}
                          onApply={() => {
                            const res = evaluateMathExpression(wizExpr);
                            if (res.ok) {
                              setWizAllocs((prev) =>
                                prev.map((x) =>
                                  x.categoryId === a.categoryId
                                    ? { ...x, currentAmount: res.value, plannedAmount: res.value }
                                    : x
                                )
                              );
                              setWizEditedCatIds((prev) =>
                                prev.includes(a.categoryId) ? prev : [...prev, a.categoryId]
                              );
                              setWizCalcExprMap((m) => ({
                                ...m,
                                [a.categoryId]: String(res.value),
                              }));
                            }
                            setWizOpenCalcCatId(null);
                          }}
                          onClose={() => setWizOpenCalcCatId(null)}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {wizardStep === 5 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-center">
                <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 p-3 min-w-0">
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-300 break-words">
                    {t("common.income")}
                  </p>
                  <p className="font-display text-sm font-bold text-emerald-700 dark:text-emerald-300 tabular-nums mt-0.5 break-words">
                    {formatCurrency(wizEffectiveIncome, baseCurrency)}
                  </p>
                </div>
                <div className="rounded-2xl bg-purple-50 dark:bg-purple-500/10 p-3 min-w-0">
                  <p className="text-[11px] text-[#6D28D9] dark:text-purple-300 break-words">
                    {t("common.allocated")}
                  </p>
                  <p className="font-display text-sm font-bold text-[#6D28D9] dark:text-purple-300 tabular-nums mt-0.5 break-words">
                    {formatCurrency(wizAllocatedSum, baseCurrency)}
                  </p>
                </div>
                <div
                  className={cn(
                    "rounded-2xl p-3 min-w-0",
                    wizOverBy > 0
                      ? "bg-red-50 dark:bg-red-500/10"
                      : wizFullyAllocated
                        ? "bg-emerald-50 dark:bg-emerald-500/10"
                        : "bg-[var(--surface-subtle)]"
                  )}
                >
                  <p
                    className={cn(
                      "text-[11px] break-words",
                      wizOverBy > 0
                        ? "text-red-700 dark:text-red-300"
                        : wizFullyAllocated
                          ? "text-emerald-700 dark:text-emerald-300"
                          : "text-[var(--muted)]"
                    )}
                  >
                    {wizOverBy > 0 ? t("bud.overAllocated") : t("common.unallocated")}
                  </p>
                  <p
                    className={cn(
                      "font-display text-sm font-bold tabular-nums mt-0.5 break-words",
                      wizOverBy > 0
                        ? "text-[#EF4444]"
                        : wizFullyAllocated
                          ? "text-[#10B981]"
                          : "text-[var(--text)]"
                    )}
                  >
                    {wizOverBy > 0
                      ? formatCurrency(wizOverBy, baseCurrency, {
                          showDecimals: wizOverBy < 1 || wizOverBy % 1 !== 0,
                        })
                      : formatCurrency(wizRemaining, baseCurrency)}
                  </p>
                </div>
              </div>
              {wizFullyAllocated && (
                <div className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{t("bud.fullyAllocated")}</span>
                </div>
              )}
              {wizOverBy > 0 && (
                <div className="flex items-center justify-center gap-1.5 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 px-3 py-2 text-xs font-semibold text-red-700 dark:text-red-300 tabular-nums">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>
                    {t("bud.overBy", {
                      amount: formatCurrency(wizOverBy, baseCurrency, {
                        showDecimals: wizOverBy < 1 || wizOverBy % 1 !== 0,
                      }),
                    })}
                  </span>
                </div>
              )}
              {wizSnowballTotal > 0 && (
                <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
                  <Snowflake className="h-3.5 w-3.5" />
                  <span>
                    {t("bud.wizStep5SnowballLine", {
                      amount: formatCurrency(wizSnowballTotal, baseCurrency),
                    })}
                  </span>
                </div>
              )}
              {wizError && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-300"
                >
                  {wizError}
                </div>
              )}
              <p className="text-xs text-[var(--muted)] text-center break-words leading-relaxed">
                {t("bud.wizStep5Note")}
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-[var(--border)]">
            <Button
              variant="secondary"
              disabled={wizSaving}
              onClick={() =>
                wizardStep > 1 ? setWizardStep((s) => s - 1) : setWizardOpen(false)
              }
            >
              {wizardStep > 1 ? t("common.back") : t("common.cancel")}
            </Button>

            {wizardStep < 5 ? (
              <Button
                onClick={() => {
                  if (wizardStep === 3) {
                    syncWizardAllocations({});
                  }
                  setWizardStep((s) => s + 1);
                }}
              >
                {t("common.next")}
              </Button>
            ) : (
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  disabled={wizSaving}
                  onClick={async () => {
                    if (wizExistingBudget) {
                      setWizError(null);
                      setWizReplaceIncome(true);
                      setWizConfirmOverwrite({ activateImmediately: false });
                      return;
                    }
                    await commitWizardBudget(false, false);
                  }}
                >
                  {t("bud.wizSaveDraft")}
                </Button>
                <Button
                  variant="success"
                  disabled={wizSaving}
                  onClick={async () => {
                    if (wizExistingBudget) {
                      setWizError(null);
                      setWizReplaceIncome(true);
                      setWizConfirmOverwrite({ activateImmediately: true });
                      return;
                    }
                    await commitWizardBudget(true, false);
                  }}
                >
                  {t("bud.activate")}
                </Button>
              </div>
            )}
          </div>
        </div>
        )}
      </Modal>
    </div>
  );
}
