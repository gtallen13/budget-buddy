"use client";

import Link from "next/link";
import { BarChart3, ChevronRight, Snowflake, Target, TrendingUp } from "lucide-react";
import { useBudgetStore } from "@/store/useBudgetStore";
import { useTranslation } from "@/lib/i18n/useTranslation";
import { translateCategoryName } from "@/lib/i18n/translations";
import { getMonthTransactions } from "@/lib/engines/budgetEngine";
import { buildMonthlyReport } from "@/lib/engines/reportsEngine";
import { isMortgageDebt, simulateSnowballPlan } from "@/lib/engines/debtEngine";
import { summarizeSavingsGoals } from "@/lib/engines/goalsEngine";
import {
  formatCurrency,
  formatShortMonthLabel,
  getExchangeRateForMonth,
} from "@/lib/engines/currency";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";

export default function ToolsPage() {
  const workspace = useBudgetStore((s) => s.workspace);
  const activeYear = useBudgetStore((s) => s.activeYear);
  const activeMonth = useBudgetStore((s) => s.activeMonth);
  const { language, t } = useTranslation();

  if (!workspace) return null;

  const baseCurrency = workspace.user.baseCurrency;
  const activeRate = getExchangeRateForMonth(
    workspace.monthlyExchangeRates,
    activeYear,
    activeMonth
  );

  const goalsSummary = summarizeSavingsGoals({
    goals: workspace.savingsGoals ?? [],
    baseCurrency,
    usdToHnl: activeRate,
  });

  const debts = workspace.debts ?? [];
  const debtPlan = workspace.debtPlan ?? {
    extraMonthlyPayment: 0,
    cushionTipDismissed: false,
    updatedAt: "",
  };
  const snowball = simulateSnowballPlan({
    debts,
    extraMonthlyPayment: debtPlan.extraMonthlyPayment,
    baseCurrency,
    usdToHnl: activeRate,
    startYear: activeYear,
    startMonth: activeMonth,
  });
  const activeMortgages = debts.filter((d) => isMortgageDebt(d) && d.status === "active");

  const activeBudget =
    workspace.budgets.find((b) => b.year === activeYear && b.month === activeMonth) ?? null;
  const monthTxs = getMonthTransactions(
    workspace.transactions,
    activeBudget?.id ?? "",
    activeYear,
    activeMonth
  );
  const report = buildMonthlyReport({
    budget: activeBudget,
    budgets: workspace.budgets,
    transactions: monthTxs,
    allTransactions: workspace.transactions,
    categories: workspace.categories,
    paymentMethods: workspace.paymentMethods,
    year: activeYear,
    month: activeMonth,
    lang: language,
  });

  const topCategories = report.categoryBreakdown.filter((c) => c.actual > 0).slice(0, 4);
  const maxCatActual = topCategories[0]?.actual ?? 0;

  return (
    <div className="space-y-5 max-w-3xl mx-auto">
      <div data-tour="tools-hub" className="space-y-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--text)]">
            {t("tools.title")}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--muted)] mt-0.5">
            {t("tools.subtitle")}
          </p>
        </div>

        {/* Featured Card 1: Savings Goals (Cuenta Objetivo) */}
        <Link href="/goals" className="block group">
          <Card className="transition-all hover:border-[#10B981]/50 hover:shadow-md space-y-4">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-100 to-teal-100 dark:from-emerald-500/20 dark:to-teal-500/20 text-[#10B981]">
                <Target className="h-6 w-6" />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="font-display text-base sm:text-lg font-bold text-[var(--text)] group-hover:text-[#10B981] transition-colors">
                  {t("tools.goalsTitle")}
                </h2>
                <p className="text-xs text-[var(--muted)] mt-0.5">
                  {t("tools.goalsSubtitle")}
                </p>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-[var(--muted)] group-hover:translate-x-0.5 transition-transform" />
            </div>

            <div className="border-t border-[var(--border)] pt-3.5 space-y-3">
              {goalsSummary.activeCount > 0 ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-medium text-[var(--muted)]">
                        {t("tools.goalsTotalSaved")}
                      </p>
                      <p className="font-display text-xl font-bold text-[#10B981] tabular-nums">
                        {formatCurrency(goalsSummary.totalSavedBase, baseCurrency)}
                      </p>
                    </div>
                    <Badge variant="green">
                      {t("tools.goalsActiveBadge", { count: goalsSummary.activeCount })}
                    </Badge>
                  </div>

                  <div className="space-y-1.5">
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                      <div
                        className="h-full rounded-full bg-[#10B981] transition-all duration-500"
                        style={{
                          width: `${Math.min(100, Math.max(0, goalsSummary.overallProgressPct))}%`,
                        }}
                      />
                    </div>
                    <p className="text-[11px] font-medium text-[var(--muted)] tabular-nums">
                      {t("tools.goalsProgressPct", {
                        pct: Math.round(goalsSummary.overallProgressPct),
                        target: formatCurrency(goalsSummary.totalTargetBase, baseCurrency),
                      })}
                    </p>
                  </div>

                  {goalsSummary.topActiveGoal && (
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 dark:bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-800 dark:text-emerald-200 max-w-full">
                      <span className="h-2 w-2 rounded-full bg-[#10B981] shrink-0" />
                      <span className="truncate">
                        {t("tools.goalsTopChip", {
                          name: goalsSummary.topActiveGoal.name,
                        })}
                      </span>
                    </div>
                  )}
                </>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-[var(--muted)]">{t("tools.goalsEmptyTitle")}</p>
                  <Badge variant="green">{t("tools.goalsEmptyCta")}</Badge>
                </div>
              )}
            </div>
          </Card>
        </Link>

        {/* Featured Card 2: Debt Snowball */}
        <Link href="/debt" className="block group">
          <Card className="transition-all hover:border-[#6D28D9]/50 hover:shadow-md space-y-4">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-100 to-purple-100 dark:from-emerald-500/20 dark:to-purple-500/20 text-[#10B981]">
                <Snowflake className="h-6 w-6" />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="font-display text-base sm:text-lg font-bold text-[var(--text)] group-hover:text-[#6D28D9] dark:group-hover:text-purple-300 transition-colors">
                  {t("tools.debtTitle")}
                </h2>
                <p className="text-xs text-[var(--muted)] mt-0.5">
                  {t("tools.debtSubtitle")}
                </p>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-[var(--muted)] group-hover:translate-x-0.5 transition-transform" />
            </div>

            <div className="border-t border-[var(--border)] pt-3.5 space-y-3">
              {snowball.consumerDebtsCount > 0 ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-medium text-[var(--muted)]">
                        {t("tools.debtRemaining")}
                      </p>
                      <p className="font-display text-xl font-bold text-[var(--text)] tabular-nums">
                        {formatCurrency(snowball.totalDebtBase, baseCurrency)}
                      </p>
                    </div>
                    {snowball.totalDebtBase <= 0.005 ? (
                      <Badge variant="green">{t("debt.heroAllFree")}</Badge>
                    ) : snowball.stalled ? (
                      <Badge variant="amber">{t("debt.homeCardStalled")}</Badge>
                    ) : (
                      snowball.debtFreeYear &&
                      snowball.debtFreeMonth && (
                        <Badge variant="green">
                          {t("tools.debtFreeBadge", {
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

                  <div className="space-y-1.5">
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                      <div
                        className="h-full rounded-full bg-[#10B981] transition-all duration-500"
                        style={{ width: `${Math.min(100, Math.max(0, snowball.progressPct))}%` }}
                      />
                    </div>
                    <p className="text-[11px] font-medium text-[var(--muted)] tabular-nums">
                      {t("tools.debtPaidOffPct", { pct: Math.round(snowball.progressPct) })}
                    </p>
                  </div>

                  {snowball.focusTarget && (
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-purple-100 dark:bg-purple-500/20 px-3 py-1 text-xs font-semibold text-[#6D28D9] dark:text-purple-200 max-w-full">
                      <span className="h-2 w-2 rounded-full bg-[#6D28D9] shrink-0" />
                      <span className="truncate">
                        {t("tools.debtFocusChip", { name: snowball.focusTarget.debt.name })}
                      </span>
                    </div>
                  )}
                </>
              ) : activeMortgages.length > 0 ? (
                <p className="text-xs font-medium text-[var(--muted)]">
                  {t("tools.debtMortgageOnly", { count: activeMortgages.length })}
                </p>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-[var(--muted)]">{t("tools.debtEmptyTitle")}</p>
                  <Badge variant="purple">{t("tools.debtEmptyCta")}</Badge>
                </div>
              )}
            </div>
          </Card>
        </Link>

        {/* Card 2: Reports & Analytics */}
        <Link href="/reports" className="block group">
          <Card className="transition-all hover:border-[#6D28D9]/50 hover:shadow-md space-y-4">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-purple-100 dark:bg-purple-500/20 text-[#6D28D9] dark:text-purple-300">
                <BarChart3 className="h-6 w-6" />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="font-display text-base sm:text-lg font-bold text-[var(--text)] group-hover:text-[#6D28D9] dark:group-hover:text-purple-300 transition-colors">
                  {t("tools.reportsTitle")}
                </h2>
                <p className="text-xs text-[var(--muted)] mt-0.5">
                  {t("tools.reportsSubtitle")}
                </p>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-[var(--muted)] group-hover:translate-x-0.5 transition-transform" />
            </div>

            <div className="border-t border-[var(--border)] pt-3.5 space-y-3">
              {report.topCategory ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-[var(--muted)]">
                        {t("tools.reportsTopCat")}
                      </p>
                      <p className="font-display text-lg font-bold text-[var(--text)] tabular-nums truncate">
                        {translateCategoryName(report.topCategory.name, language)} (
                        {formatCurrency(report.topCategory.actual, baseCurrency)})
                      </p>
                    </div>
                    {report.momDeltaPct !== null && (
                      <Badge variant={report.momDeltaPct > 0 ? "amber" : "green"}>
                        <TrendingUp className="h-3 w-3" />
                        {t("tools.reportsVsPrev", {
                          delta: `${report.momDeltaPct > 0 ? "+" : ""}${Math.round(report.momDeltaPct)}%`,
                        })}
                      </Badge>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    {topCategories.map((cat, idx) => {
                      const widthPct = maxCatActual > 0 ? Math.max(8, (cat.actual / maxCatActual) * 100) : 0;
                      const barColor = idx % 2 === 0 ? "bg-[#6D28D9]" : "bg-[#10B981]";
                      return (
                        <div
                          key={cat.categoryId}
                          className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]"
                        >
                          <div
                            className={`h-full rounded-full ${barColor}`}
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : (
                <p className="text-xs text-[var(--muted)]">{t("tools.reportsNoData")}</p>
              )}
            </div>
          </Card>
        </Link>

        {/* Future Tools Placeholder */}
        <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface-subtle)]/40 px-5 py-6 text-center">
          <p className="font-display text-sm font-semibold text-[var(--text)]/70">
            {t("tools.comingSoonTitle")}
          </p>
          <p className="text-xs text-[var(--muted)] mt-1">
            {t("tools.comingSoonSubtitle")}
          </p>
        </div>
      </div>
    </div>
  );
}
