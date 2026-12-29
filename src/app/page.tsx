"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Info,
  PieChart,
  Plus,
  Snowflake,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react";
import { useBudgetStore } from "@/store/useBudgetStore";
import { useTranslation } from "@/lib/i18n/useTranslation";
import {
  translateBudgetStatus,
  translateCategoryName,
  translateHealthLevel,
  translatePaymentMethodName,
} from "@/lib/i18n/translations";
import {
  computeBudgetTotals,
  computeDailyPacing,
  detectOverspendingSuggestions,
  getEffectiveTransactionType,
  getMonthTransactions,
} from "@/lib/engines/budgetEngine";
import { calculateBudgetHealthScore } from "@/lib/engines/healthScoreEngine";
import { isMortgageDebt, simulateSnowballPlan } from "@/lib/engines/debtEngine";
import { summarizeSavingsGoals } from "@/lib/engines/goalsEngine";
import {
  formatCurrency,
  formatMonthLabel,
  formatShortMonthLabel,
  getExchangeRateForMonth,
} from "@/lib/engines/currency";
import { formatShortDate, cn } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { HelpTip } from "@/components/ui/HelpTip";
import { Tooltip } from "@/components/ui/Tooltip";
import { BudgetWheelChart, type WheelSlice } from "@/components/charts/BudgetWheelChart";

export default function DashboardPage() {
  const workspace = useBudgetStore((s) => s.workspace);
  const activeYear = useBudgetStore((s) => s.activeYear);
  const activeMonth = useBudgetStore((s) => s.activeMonth);
  const openQuickAdd = useBudgetStore((s) => s.openQuickAdd);
  const reallocateBetweenCategories = useBudgetStore((s) => s.reallocateBetweenCategories);
  const confirmRecurringTransaction = useBudgetStore((s) => s.confirmRecurringTransaction);
  const { language, t } = useTranslation();

  const [wheelMode, setWheelMode] = useState<"planned" | "actual">("planned");
  const [showHealthDetails, setShowHealthDetails] = useState(false);

  if (!workspace) return null;

  const baseCurrency = workspace.user.baseCurrency;
  const activeBudget =
    workspace.budgets.find((b) => b.year === activeYear && b.month === activeMonth) ?? null;
  const monthTxs = getMonthTransactions(
    workspace.transactions,
    activeBudget?.id ?? "",
    activeYear,
    activeMonth
  );
  const totals = computeBudgetTotals(activeBudget, monthTxs, workspace.categories);
  const refDate = workspace.isDemoData ? new Date(2026, 6, 14) : new Date();
  const pacing = computeDailyPacing(
    activeBudget,
    totals,
    activeYear,
    activeMonth,
    refDate,
    language
  );
  const health = calculateBudgetHealthScore(
    activeBudget,
    monthTxs,
    workspace.categories,
    refDate,
    language
  );
  const suggestions = detectOverspendingSuggestions(activeBudget, totals, workspace.categories);

  const activeRate = getExchangeRateForMonth(
    workspace.monthlyExchangeRates,
    activeYear,
    activeMonth
  );
  const allDebts = workspace.debts ?? [];
  const activeDebts = allDebts.filter((d) => d.status === "active" && d.currentBalance > 0.005);
  const activeMortgages = activeDebts.filter((d) => isMortgageDebt(d));
  const snowball =
    activeDebts.length > 0
      ? simulateSnowballPlan({
          debts: allDebts,
          extraMonthlyPayment: workspace.debtPlan?.extraMonthlyPayment ?? 0,
          baseCurrency,
          usdToHnl: activeRate,
          startYear: activeYear,
          startMonth: activeMonth,
        })
      : null;

  const goalsSummary = summarizeSavingsGoals({
    goals: workspace.savingsGoals ?? [],
    baseCurrency,
    usdToHnl: activeRate,
  });

  const catMap = new Map(workspace.categories.map((c) => [c.id, c]));
  const pmMap = new Map(workspace.paymentMethods.map((p) => [p.id, p]));

  const plannedSlices: WheelSlice[] = totals.categorySummaries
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
    plannedSlices.push({
      id: "unallocated",
      name: t("common.unallocated"),
      value: totals.unallocatedAmount,
      color: "#94A3B8",
      percent: totals.totalIncome > 0 ? (totals.unallocatedAmount / totals.totalIncome) * 100 : 0,
    });
  }

  const spendingSlices: WheelSlice[] = totals.categorySummaries
    .filter((s) => s.kind !== "savings" && s.spent > 0)
    .map((s) => {
      const cat = catMap.get(s.categoryId);
      return {
        id: s.categoryId,
        name: translateCategoryName(cat?.name ?? "Category", language),
        value: s.spent,
        color: cat?.color ?? "#64748B",
        percent: totals.totalSpent > 0 ? (s.spent / totals.totalSpent) * 100 : 0,
      };
    })
    .sort((a, b) => b.value - a.value);

  const recentTxs = [...monthTxs]
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
    .slice(0, 5);

  const pendingRecurring = monthTxs.filter(
    (tItem) => tItem.type === "expense" && Boolean(tItem.recurringExpenseId) && !tItem.recurringConfirmed
  );

  const activeAlerts = workspace.notifications
    .filter((n) => !n.isRead || n.severity === "critical" || n.severity === "warning")
    .slice(0, 3);

  const usedClamped = Math.min(100, Math.max(0, totals.budgetUsedPct));
  const paceColor =
    pacing.paceStatus === "ahead"
      ? "bg-[#10B981]"
      : pacing.paceStatus === "on_track"
        ? "bg-[#3B82F6]"
        : pacing.paceStatus === "watch"
          ? "bg-[#F59E0B]"
          : "bg-[#EF4444]";

  const healthStrokeDash = 2 * Math.PI * 34;
  const healthOffset = healthStrokeDash - (health.score / 100) * healthStrokeDash;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card padding="none" data-tour="dashboard-overview" className="lg:col-span-7 overflow-hidden">
          <div className="bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] px-6 py-4 text-white flex items-center justify-between gap-2">
            <div>
              <p className="font-display text-lg font-bold">
                {formatMonthLabel(activeYear, activeMonth, language)}
              </p>
              <p className="text-xs text-purple-100">{t("dash.monthlyOverview")}</p>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="neutral" className="bg-white/20 text-white border-0 capitalize">
                {activeBudget ? translateBudgetStatus(activeBudget.status, language) : t("dash.noBudget")}
              </Badge>
            </div>
          </div>

          <div className="p-6">
            <div className="grid grid-cols-2 gap-4 sm:gap-5">
              <div>
                <p className="text-xs font-medium text-[var(--muted)]">{t("common.income")}</p>
                <p className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#10B981] tabular-nums">
                  {formatCurrency(totals.totalIncome, baseCurrency)}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-[var(--muted)]">{t("common.spent")}</p>
                <p className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#EF4444] tabular-nums">
                  {formatCurrency(totals.totalSpent, baseCurrency)}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-[var(--muted)]">{t("common.savedAmount")}</p>
                <p className="mt-1 font-display text-xl sm:text-2xl font-bold text-teal-600 dark:text-teal-400 tabular-nums">
                  {formatCurrency(totals.totalSaved, baseCurrency)}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-[var(--muted)]">{t("common.remaining")}</p>
                <p className="mt-1 font-display text-xl sm:text-2xl font-bold text-[var(--text)] tabular-nums">
                  {formatCurrency(totals.remainingCash, baseCurrency)}
                </p>
              </div>
            </div>

            <div className="mt-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-[var(--muted)]">{t("dash.budgetUsed")}</p>
                <span className="font-display text-sm font-bold text-[var(--text)] tabular-nums">
                  {Math.round(totals.budgetUsedPct)}%
                </span>
              </div>
              <div className="mt-2 h-3 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                <div
                  className={cn(
                    "h-full rounded-full transition-all duration-500",
                    totals.budgetUsedPct > 100
                      ? "bg-[#EF4444]"
                      : totals.budgetUsedPct >= 85 && totals.budgetUsedPct < 100
                        ? "bg-[#F59E0B]"
                        : "bg-[#10B981]"
                  )}
                  style={{ width: `${usedClamped}%` }}
                />
              </div>
            </div>

            <div className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)]/60 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CalendarClock className="h-4 w-4 text-[#6D28D9]" />
                  <span className="text-xs font-semibold text-[var(--text)]">
                    {t("dash.dailySafeToSpend")}
                  </span>
                  <HelpTip text={t("tip.safeToSpend")} align="left" />
                  <Badge
                    variant={
                      pacing.paceStatus === "ahead"
                        ? "green"
                        : pacing.paceStatus === "on_track"
                          ? "blue"
                          : pacing.paceStatus === "watch"
                            ? "amber"
                            : "red"
                    }
                  >
                    {pacing.paceLabel}
                  </Badge>
                </div>
                <span className="font-display text-base font-bold text-[var(--text)] tabular-nums">
                  {formatCurrency(pacing.safeToSpendToday, baseCurrency)}
                  <span className="text-xs font-normal text-[var(--muted)]">
                    {" "}
                    / {t("common.day")}
                  </span>
                </span>
              </div>

              <div className="mt-3 relative h-2.5 w-full rounded-full bg-[var(--border)] overflow-hidden">
                <div
                  className={cn("h-full rounded-full transition-all duration-500", paceColor)}
                  style={{ width: `${Math.min(100, pacing.budgetUsedPct)}%` }}
                />
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-[var(--text)]"
                  style={{ left: `${Math.min(99, Math.max(1, pacing.monthProgressPct))}%` }}
                />
              </div>
              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--muted)]">
                <span>{pacing.paceMessage}</span>
                <span className="tabular-nums font-medium">
                  {t("dash.daysProgress", {
                    current: pacing.currentDay,
                    total: pacing.daysInMonth,
                    remaining: pacing.remainingDays,
                  })}
                </span>
              </div>
            </div>
          </div>
        </Card>

        <Card className="lg:col-span-5 flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)] flex items-center gap-1.5">
                  {t("dash.healthScore")}
                  <HelpTip text={t("tip.healthScore")} align="left" />
                </p>
                <div className="mt-1 flex items-center gap-2">
                  <span className="font-display text-xl font-bold text-[var(--text)]">
                    {translateHealthLevel(health.level, language)}
                  </span>
                  <Badge
                    variant={
                      health.score >= 90
                        ? "green"
                        : health.score >= 80
                          ? "blue"
                          : health.score >= 70
                            ? "amber"
                            : "red"
                    }
                  >
                    {health.score}/100
                  </Badge>
                </div>
              </div>

              <div className="relative flex h-20 w-20 shrink-0 items-center justify-center">
                <svg className="h-20 w-20 -rotate-90" viewBox="0 0 80 80">
                  <circle
                    cx="40"
                    cy="40"
                    r="34"
                    fill="none"
                    stroke="var(--surface-subtle)"
                    strokeWidth="8"
                  />
                  <circle
                    cx="40"
                    cy="40"
                    r="34"
                    fill="none"
                    stroke={health.color}
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={healthStrokeDash}
                    strokeDashoffset={healthOffset}
                    className="transition-all duration-700"
                  />
                </svg>
                <span className="absolute font-display text-lg font-bold text-[var(--text)] tabular-nums">
                  {health.score}
                </span>
              </div>
            </div>

            <div className="mt-4 space-y-2">
              {health.positives.slice(0, 2).map((p, idx) => (
                <div key={idx} className="flex items-start gap-2 text-xs text-[var(--text)]">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#10B981] mt-0.5" />
                  <span>{p}</span>
                </div>
              ))}
              {health.improvements.slice(0, 2).map((imp, idx) => (
                <div key={idx} className="flex items-start gap-2 text-xs text-[var(--muted)]">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-[#F59E0B] mt-0.5" />
                  <span>{imp}</span>
                </div>
              ))}
            </div>

            {showHealthDetails && (
              <div className="mt-4 pt-4 border-t border-[var(--border)] space-y-2.5">
                {health.components.map((c) => (
                  <div key={c.key}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[var(--text)]">{c.label}</span>
                      <span className="font-semibold text-[var(--text)] tabular-nums">
                        {c.score} / {c.maxScore}
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 w-full rounded-full bg-[var(--surface-subtle)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#6D28D9]"
                        style={{ width: `${c.percent}%` }}
                      />
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--muted)]">{c.summary}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <Tooltip text={t("btip.healthBreakdown")} className="w-full mt-4">
            <button
              type="button"
              onClick={() => setShowHealthDetails((v) => !v)}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--surface-subtle)] py-2 text-xs font-semibold text-[var(--text)] hover:opacity-90 cursor-pointer"
            >
              {showHealthDetails ? t("dash.hideBreakdown") : t("dash.showBreakdown")}
              {showHealthDetails ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          </Tooltip>
        </Card>
      </div>

      {totals.totalIncome <= 0 && (
        <Card className="border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-500/10 space-y-3.5">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#10B981] text-white shadow-sm">
              <TrendingUp className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <Badge variant="green" className="mb-1.5">
                {t("dash.incomePromptBadge")}
              </Badge>
              <h2 className="font-display text-base sm:text-lg font-bold text-[var(--text)]">
                {t("dash.incomePromptTitle")}
              </h2>
              <p className="mt-0.5 text-xs sm:text-sm text-[var(--muted)] leading-relaxed">
                {t("dash.incomePromptDesc")}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Button
              size="sm"
              variant="success"
              tooltip={t("btip.quickIncome")}
              onClick={() => openQuickAdd("income")}
            >
              <Plus className="h-4 w-4" />
              {t("dash.incomePromptAddNow")}
            </Button>
            <Link
              href="/profile/recurring-income"
              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-2xl border border-[var(--border)] bg-[var(--card)] px-4 text-xs font-semibold text-[var(--text)] hover:border-[#10B981]/50 transition-colors"
            >
              {t("dash.incomePromptRecInc")}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            {workspace.recurringExpenses.length === 0 && (
              <Link
                href="/profile/recurring-expenses"
                className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-2xl border border-[var(--border)] bg-[var(--card)] px-4 text-xs font-semibold text-[var(--text)] hover:border-[#6D28D9]/50 transition-colors"
              >
                {t("dash.incomePromptRecExp")}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        </Card>
      )}

      {goalsSummary.activeCount > 0 && (
        <Tooltip text={t("btip.savingsGoals")} className="w-full block">
          <Link href="/goals" className="block group">
            <Card className="flex items-center gap-3.5 transition-all hover:border-teal-500/50 hover:shadow-md">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-100 to-emerald-100 dark:from-teal-500/20 dark:to-emerald-500/20 text-teal-600 dark:text-teal-400">
                <Target className="h-6 w-6" />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-2">
                  <p className="font-display text-sm sm:text-base font-bold text-[var(--text)] group-hover:text-teal-600 dark:group-hover:text-teal-300 transition-colors">
                    {t("nav.goals")}
                  </p>
                  <Badge variant="green" className="text-[10px] py-0.5 px-2">
                    {t("tools.goalsActiveBadge", { count: goalsSummary.activeCount })}
                  </Badge>
                </div>
                <p className="text-xs text-[var(--muted)] truncate tabular-nums">
                  {t("goals.homeCardSubtitle", {
                    saved: formatCurrency(goalsSummary.totalSavedBase, baseCurrency),
                    target: formatCurrency(goalsSummary.totalTargetBase, baseCurrency),
                    pct: Math.round(goalsSummary.overallProgressPct),
                  })}
                </p>
                {goalsSummary.topActiveGoal && (
                  <p className="text-[11px] font-medium text-teal-700 dark:text-teal-300 truncate tabular-nums">
                    {t("tools.goalsTopChip", {
                      name: goalsSummary.topActiveGoal.name,
                      pct: Math.round(
                        goalsSummary.topActiveGoal.targetAmount > 0
                          ? (goalsSummary.topActiveGoal.currentBalance /
                              goalsSummary.topActiveGoal.targetAmount) *
                              100
                          : 0
                      ),
                    })}
                  </p>
                )}
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-[var(--muted)] group-hover:translate-x-0.5 transition-transform" />
            </Card>
          </Link>
        </Tooltip>
      )}

      {snowball && activeDebts.length > 0 && (
        <Tooltip text={t("btip.debtSnowball")} className="w-full block">
          <Link href="/debt" className="block group">
            <Card className="flex items-center gap-3.5 transition-all hover:border-[#6D28D9]/50 hover:shadow-md">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-100 to-purple-100 dark:from-emerald-500/20 dark:to-purple-500/20 text-[#10B981]">
                <Snowflake className="h-6 w-6" />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <p className="font-display text-sm sm:text-base font-bold text-[var(--text)] group-hover:text-[#6D28D9] dark:group-hover:text-purple-300 transition-colors">
                  {t("nav.debtSnowball")}
                </p>
                <p className="text-xs text-[var(--muted)] truncate tabular-nums">
                  {snowball.focusTarget
                    ? t("debt.homeCardSubtitle", {
                        name: snowball.focusTarget.debt.name,
                        balance: formatCurrency(
                          snowball.focusTarget.debt.currentBalance,
                          snowball.focusTarget.debt.currency
                        ),
                      })
                    : activeMortgages[0]
                      ? t("debt.homeCardMortgageSubtitle", {
                          balance: formatCurrency(
                            activeMortgages[0].currentBalance,
                            activeMortgages[0].currency
                          ),
                        })
                      : t("debt.heroAllFree")}
                </p>
                {snowball.focusTarget && (
                  <div className="pt-0.5">
                    {snowball.stalled ? (
                      <Badge variant="amber">{t("debt.homeCardStalled")}</Badge>
                    ) : (
                      snowball.debtFreeYear &&
                      snowball.debtFreeMonth && (
                        <Badge variant="green">
                          {t("debt.homeCardDebtFree", {
                            date: formatShortMonthLabel(
                              snowball.debtFreeYear,
                              snowball.debtFreeMonth,
                              language
                            ),
                          })}
                        </Badge>
                      )
                    )}
                  </div>
                )}
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-[var(--muted)] group-hover:translate-x-0.5 transition-transform" />
            </Card>
          </Link>
        </Tooltip>
      )}

      <div className="grid grid-cols-4 gap-3 sm:gap-4">
        <Tooltip text={t("btip.quickExpense")} className="w-full">
          <button
            type="button"
            onClick={() => openQuickAdd("expense")}
            className="w-full flex flex-col items-center gap-2 rounded-[22px] border border-[var(--border)] bg-[var(--card)] py-4 px-2 hover:border-[#6D28D9]/40 transition-all cursor-pointer"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#6D28D9] text-white shadow-sm">
              <Plus className="h-6 w-6" />
            </span>
            <span className="text-[11px] sm:text-xs font-semibold text-[var(--text)] text-center">
              {t("dash.addExpense")}
            </span>
          </button>
        </Tooltip>
        <Tooltip text={t("btip.quickIncome")} className="w-full">
          <button
            type="button"
            onClick={() => openQuickAdd("income")}
            className="w-full flex flex-col items-center gap-2 rounded-[22px] border border-[var(--border)] bg-[var(--card)] py-4 px-2 hover:border-[#10B981]/40 transition-all cursor-pointer"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#10B981] text-white shadow-sm">
              <TrendingUp className="h-6 w-6" />
            </span>
            <span className="text-[11px] sm:text-xs font-semibold text-[var(--text)] text-center">
              {t("dash.addIncome")}
            </span>
          </button>
        </Tooltip>
        <Tooltip text={t("btip.quickBudget")} className="w-full">
          <Link
            href="/budget"
            className="w-full flex flex-col items-center gap-2 rounded-[22px] border border-[var(--border)] bg-[var(--card)] py-4 px-2 hover:border-[#F97316]/40 transition-all"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F97316] text-white shadow-sm">
              <PieChart className="h-6 w-6" />
            </span>
            <span className="text-[11px] sm:text-xs font-semibold text-[var(--text)] text-center">
              {t("nav.budget")}
            </span>
          </Link>
        </Tooltip>
        <Tooltip text={t("btip.quickReports")} className="w-full">
          <Link
            href="/reports"
            className="w-full flex flex-col items-center gap-2 rounded-[22px] border border-[var(--border)] bg-[var(--card)] py-4 px-2 hover:border-[#3B82F6]/40 transition-all"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#3B82F6] text-white shadow-sm">
              <BarChart3 className="h-6 w-6" />
            </span>
            <span className="text-[11px] sm:text-xs font-semibold text-[var(--text)] text-center">
              {t("nav.reports")}
            </span>
          </Link>
        </Tooltip>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="font-display text-base font-bold text-[var(--text)] flex items-center gap-1.5">
                {wheelMode === "planned" ? t("dash.budgetWheel") : t("dash.spendingWheel")}
                <HelpTip text={t("tip.wheelsToggle")} align="left" />
              </h2>
              <p className="text-xs text-[var(--muted)]">
                {wheelMode === "planned" ? t("dash.plannedSub") : t("dash.actualSub")}
              </p>
            </div>
            <div className="inline-flex rounded-full bg-[var(--surface-subtle)] p-1">
              <Tooltip text={t("btip.wheelPlanned")}>
                <button
                  type="button"
                  onClick={() => setWheelMode("planned")}
                  className={cn(
                    "rounded-full px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer",
                    wheelMode === "planned"
                      ? "bg-[#6D28D9] text-white shadow-sm"
                      : "text-[var(--muted)]"
                  )}
                >
                  {t("common.planned")}
                </button>
              </Tooltip>
              <Tooltip text={t("btip.wheelActual")}>
                <button
                  type="button"
                  onClick={() => setWheelMode("actual")}
                  className={cn(
                    "rounded-full px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer",
                    wheelMode === "actual"
                      ? "bg-[#6D28D9] text-white shadow-sm"
                      : "text-[var(--muted)]"
                  )}
                >
                  {t("common.actual")}
                </button>
              </Tooltip>
            </div>
          </div>

          <BudgetWheelChart
            slices={wheelMode === "planned" ? plannedSlices : spendingSlices}
            centerLabel={wheelMode === "planned" ? t("tx.totalIncome") : t("tx.totalSpent")}
            centerValue={wheelMode === "planned" ? totals.totalIncome : totals.totalSpent}
            currency={baseCurrency}
            emptyText={wheelMode === "planned" ? t("dash.emptyPlanned") : t("dash.emptyActual")}
          />
        </Card>

        <div className="lg:col-span-6 space-y-5">
          {pendingRecurring.length > 0 && (
            <Card className="border-purple-200 dark:border-purple-500/30 bg-purple-50/50 dark:bg-purple-500/10">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-[#6D28D9] dark:text-purple-300 flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5" />
                    {t("dash.recurringCheckIn")}
                  </p>
                  <p className="text-xs text-[var(--muted)] mt-0.5">
                    {t("dash.recurringCheckInDesc")}
                  </p>
                </div>
                <Link
                  href="/profile/recurring-expenses"
                  className="text-xs font-semibold text-[#6D28D9] whitespace-nowrap"
                >
                  {t("common.manage")}
                </Link>
              </div>
              <div className="mt-3 space-y-2">
                {pendingRecurring.slice(0, 2).map((tx) => (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between gap-3 rounded-2xl bg-[var(--card)] border border-[var(--border)] px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[var(--text)] truncate">
                        {tx.description}
                      </p>
                      <p className="text-[11px] text-[var(--muted)] tabular-nums">
                        {t("dash.expected", {
                          amount: formatCurrency(tx.amountOriginal, tx.currency),
                        })}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="success"
                      tooltip={t("btip.confirmBill")}
                      onClick={() => confirmRecurringTransaction(tx.id)}
                    >
                      {t("common.confirm")}
                    </Button>
                  </div>
                ))}
              </div>
            </Card>
          )}

          <Card>
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-base font-bold text-[var(--text)]">
                {t("dash.alertsTitle")}
              </h2>
              <Link
                href="/notifications"
                className="text-xs font-semibold text-[#6D28D9] hover:underline"
              >
                {t("common.viewAll")}
              </Link>
            </div>

            {activeAlerts.length === 0 ? (
              <p className="text-xs text-[var(--muted)] py-3">{t("dash.alertsClear")}</p>
            ) : (
              <div className="space-y-2.5">
                {activeAlerts.map((alert) => {
                  const style =
                    alert.severity === "critical"
                      ? "bg-red-50 border-red-200 text-red-700 dark:bg-red-500/10 dark:border-red-500/30 dark:text-red-300"
                      : alert.severity === "warning"
                        ? "bg-amber-50 border-amber-200 text-amber-800 dark:bg-amber-500/10 dark:border-amber-500/30 dark:text-amber-300"
                        : "bg-blue-50 border-blue-200 text-blue-700 dark:bg-blue-500/10 dark:border-blue-500/30 dark:text-blue-300";
                  const Icon = alert.severity === "info" ? Info : AlertTriangle;
                  return (
                    <div key={alert.id} className={cn("rounded-2xl border p-3.5 text-xs", style)}>
                      <div className="flex items-start gap-2.5">
                        <Icon className="h-4 w-4 shrink-0 mt-0.5" />
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold">{alert.title}</p>
                          <p className="mt-0.5 opacity-90">{alert.message}</p>
                          {alert.actionType === "reallocate" &&
                            activeBudget &&
                            alert.actionPayload?.toCategoryId &&
                            alert.actionPayload?.amount && (
                              <Tooltip text={t("btip.approveRealloc")}>
                                <button
                                  type="button"
                                  onClick={() =>
                                    reallocateBetweenCategories({
                                      budgetId: activeBudget.id,
                                      fromCategoryId: alert.actionPayload?.fromCategoryId ?? null,
                                      toCategoryId: alert.actionPayload!.toCategoryId!,
                                      amount: alert.actionPayload!.amount!,
                                    })
                                  }
                                  className="mt-2 inline-flex items-center gap-1 font-bold underline cursor-pointer"
                                >
                                  {t("dash.approveReallocation")}
                                  <ArrowRight className="h-3 w-3" />
                                </button>
                              </Tooltip>
                            )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {suggestions.length > 0 && activeBudget && (
              <p className="mt-3 text-[11px] text-[var(--muted)]">{t("dash.reallocationTip")}</p>
            )}
          </Card>

          <Card>
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-base font-bold text-[var(--text)]">
                {t("dash.recentTransactions")}
              </h2>
              <Link
                href="/transactions"
                className="text-xs font-semibold text-[#6D28D9] hover:underline"
              >
                {t("common.seeAll")}
              </Link>
            </div>

            {recentTxs.length === 0 ? (
              <div className="py-5 text-center">
                <p className="text-sm text-[var(--muted)]">{t("dash.emptyTransactions")}</p>
                <Button
                  size="sm"
                  className="mt-3"
                  tooltip={t("btip.addTx")}
                  onClick={() => openQuickAdd("expense")}
                >
                  <Plus className="h-4 w-4" />
                  {t("dash.addFirstTransaction")}
                </Button>
              </div>
            ) : (
              <div className="divide-y divide-[var(--border)]">
                {recentTxs.map((tx) => {
                  const cat = tx.categoryId ? catMap.get(tx.categoryId) : undefined;
                  const pm = tx.paymentMethodId ? pmMap.get(tx.paymentMethodId) : undefined;
                  const effType = getEffectiveTransactionType(tx, catMap);
                  const isIncome = effType === "income";
                  const isSavings = effType === "savings";
                  return (
                    <button
                      key={tx.id}
                      type="button"
                      onClick={() => openQuickAdd(effType, tx)}
                      className="flex w-full items-center justify-between gap-3 py-3 text-left hover:opacity-85 transition-opacity cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <CategoryIcon
                          icon={isIncome ? "trending-up" : cat?.icon ?? (isSavings ? "piggy-bank" : "tag")}
                          color={isIncome ? "#10B981" : cat?.color ?? (isSavings ? "#14B8A6" : "#64748B")}
                          size="md"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <p className="truncate text-sm font-semibold text-[var(--text)]">
                              {tx.description || tx.sourceName || t("nav.transactions")}
                            </p>
                            {tx.goalEntryId && (
                              <Badge variant="green" className="text-[10px] py-0.5 px-1.5 shrink-0">
                                {t("goals.txBadge")}
                              </Badge>
                            )}
                          </div>
                          <p className="truncate text-xs text-[var(--muted)]">
                            {isIncome
                              ? `${t("common.income")} · ${tx.currency}`
                              : `${translateCategoryName(cat?.name ?? "Category", language)} · ${translatePaymentMethodName(pm?.name ?? "Other", language)}`}
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <p
                          className={cn(
                            "text-sm font-bold",
                            isIncome
                              ? "text-[#10B981]"
                              : isSavings
                                ? "text-teal-600 dark:text-teal-400"
                                : "text-[var(--text)]"
                          )}
                        >
                          {isSavings
                            ? formatCurrency(tx.amountBaseCurrency, baseCurrency)
                            : formatCurrency(
                                isIncome ? tx.amountBaseCurrency : -tx.amountBaseCurrency,
                                baseCurrency,
                                { signed: isIncome }
                              )}
                        </p>
                        <p className="text-[11px] text-[var(--muted)]">
                          {formatShortDate(tx.date, language)}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
