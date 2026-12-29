"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowDownRight, ArrowLeft, ArrowUpRight, CreditCard, TrendingUp } from "lucide-react";
import { useBudgetStore } from "@/store/useBudgetStore";
import { useTranslation } from "@/lib/i18n/useTranslation";
import {
  translateCategoryName,
  translatePaymentMethodName,
} from "@/lib/i18n/translations";
import { getMonthTransactions } from "@/lib/engines/budgetEngine";
import { buildMonthlyReport } from "@/lib/engines/reportsEngine";
import { formatCurrency, formatMonthLabel } from "@/lib/engines/currency";
import { formatShortDate, cn } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { Tooltip } from "@/components/ui/Tooltip";
import { BudgetWheelChart, type WheelSlice } from "@/components/charts/BudgetWheelChart";
import { SpendingTrendChart } from "@/components/charts/SpendingTrendChart";
import { BudgetVsActualChart } from "@/components/charts/BudgetVsActualChart";
import { PaymentMethodChart } from "@/components/charts/PaymentMethodChart";

type ReportTab = "overview" | "categories" | "actual" | "payments";

export default function ReportsPage() {
  const workspace = useBudgetStore((s) => s.workspace);
  const activeYear = useBudgetStore((s) => s.activeYear);
  const activeMonth = useBudgetStore((s) => s.activeMonth);
  const { language, t } = useTranslation();

  const [tab, setTab] = useState<ReportTab>("overview");
  const [trendMode, setTrendMode] = useState<"weekly" | "monthly">("weekly");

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

  const localizedCategories = report.categoryBreakdown.map((c) => ({
    ...c,
    name: translateCategoryName(c.name, language),
  }));
  const localizedPayments = report.paymentMethods.map((pm) => ({
    ...pm,
    name: translatePaymentMethodName(pm.name, language),
  }));

  const catMap = new Map(workspace.categories.map((c) => [c.id, c]));
  const pmMap = new Map(workspace.paymentMethods.map((p) => [p.id, p]));

  const spendingSlices: WheelSlice[] = localizedCategories
    .filter((c) => c.actual > 0)
    .map((c) => ({
      id: c.categoryId,
      name: c.name,
      value: c.actual,
      color: c.color,
      percent: c.percentOfSpending,
    }));

  return (
    <div className="space-y-5">
      <div data-tour="reports-section" className="space-y-4">
      <div className="space-y-1.5">
        <Tooltip text={t("btip.backTools")} className="lg:hidden">
          <Link
            href="/tools"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#6D28D9] dark:text-purple-300 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {t("nav.tools")}
          </Link>
        </Tooltip>
        <h1 className="font-display text-2xl font-bold text-[var(--text)]">
          {t("nav.reports")}
        </h1>
        <p className="text-xs text-[var(--muted)] mt-0.5">
          {t("rep.subtitle", {
            month: formatMonthLabel(activeYear, activeMonth, language),
            currency: baseCurrency,
          })}
        </p>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {(
          [
            { key: "overview", label: t("rep.tabOverview"), tip: t("btip.reportOverview") },
            { key: "categories", label: t("rep.tabCategories"), tip: t("btip.reportCategories") },
            { key: "actual", label: t("rep.tabActual"), tip: t("btip.reportActual") },
            { key: "payments", label: t("rep.tabPayments"), tip: t("btip.reportPayments") },
          ] as { key: ReportTab; label: string; tip: string }[]
        ).map((item) => (
          <Tooltip key={item.key} text={item.tip}>
            <button
              type="button"
              onClick={() => setTab(item.key)}
              className={cn(
                "min-h-[40px] rounded-full px-4 text-xs sm:text-sm font-semibold whitespace-nowrap transition-all cursor-pointer",
                tab === item.key
                  ? "bg-[#6D28D9] text-white shadow-sm"
                  : "border border-[var(--border)] bg-[var(--card)] text-[var(--muted)] hover:text-[var(--text)]"
              )}
            >
              {item.label}
            </button>
          </Tooltip>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <p className="text-xs font-medium text-[var(--muted)]">{t("tx.totalIncome")}</p>
          <p className="mt-1 font-display text-2xl font-bold text-[#10B981] tabular-nums">
            {formatCurrency(report.totalIncome, baseCurrency)}
          </p>
        </Card>
        <Card>
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-[var(--muted)]">{t("tx.totalSpent")}</p>
              <p className="mt-1 font-display text-2xl font-bold text-[var(--text)] tabular-nums">
                {formatCurrency(report.totalSpent, baseCurrency)}
              </p>
            </div>
            {report.momDeltaPct !== null && (
              <Badge variant={report.momDeltaPct > 0 ? "red" : "green"}>
                {report.momDeltaPct > 0 ? (
                  <ArrowUpRight className="h-3 w-3" />
                ) : (
                  <ArrowDownRight className="h-3 w-3" />
                )}
                {report.momDeltaPct > 0 ? "+" : ""}
                {Math.round(report.momDeltaPct)}% {t("rep.vsLastMo")}
              </Badge>
            )}
          </div>
        </Card>
        <Card>
          <p className="text-xs font-medium text-[var(--muted)]">{t("rep.totalSaved")}</p>
          <p className="mt-1 font-display text-2xl font-bold text-teal-600 dark:text-teal-400 tabular-nums">
            {formatCurrency(report.totalSaved, baseCurrency)}
          </p>
          <p className="text-[11px] text-[var(--muted)] mt-0.5 tabular-nums">
            {t("rep.explicitSavingsRate", { pct: Math.round(report.explicitSavingsRatePct) })}
          </p>
        </Card>
        <Card>
          <p className="text-xs font-medium text-[var(--muted)]">{t("rep.unspentCash")}</p>
          <p
            className={cn(
              "mt-1 font-display text-2xl font-bold tabular-nums",
              report.unspentCash >= 0 ? "text-[#10B981]" : "text-[#EF4444]"
            )}
          >
            {formatCurrency(report.unspentCash, baseCurrency)}
          </p>
          <p className="text-[11px] text-[var(--muted)] mt-0.5 tabular-nums">
            {t("rep.totalRetainedRate", { pct: Math.round(report.savingsRatePct) })}
          </p>
        </Card>
      </div>
      </div>

      {tab === "overview" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="font-display text-base font-bold text-[var(--text)]">
                  {t("rep.spendingOverview")}
                </h2>
                <p className="text-xs text-[var(--muted)]">
                  {trendMode === "weekly" ? t("rep.weeklySub") : t("rep.monthlySub")}
                </p>
              </div>
              <div className="inline-flex rounded-full bg-[var(--surface-subtle)] p-1">
                <Tooltip text={t("btip.trendWeekly")}>
                  <button
                    type="button"
                    onClick={() => setTrendMode("weekly")}
                    className={cn(
                      "rounded-full px-3 py-1 text-xs font-semibold cursor-pointer",
                      trendMode === "weekly" ? "bg-[#6D28D9] text-white" : "text-[var(--muted)]"
                    )}
                  >
                    {t("rep.weekly")}
                  </button>
                </Tooltip>
                <Tooltip text={t("btip.trendMonthly")}>
                  <button
                    type="button"
                    onClick={() => setTrendMode("monthly")}
                    className={cn(
                      "rounded-full px-3 py-1 text-xs font-semibold cursor-pointer",
                      trendMode === "monthly" ? "bg-[#6D28D9] text-white" : "text-[var(--muted)]"
                    )}
                  >
                    {t("rep.monthly")}
                  </button>
                </Tooltip>
              </div>
            </div>
            <SpendingTrendChart
              data={trendMode === "weekly" ? report.weeklyTrend : report.monthlyTrend}
              currency={baseCurrency}
              showIncome={trendMode === "monthly"}
            />
          </Card>

          <div className="lg:col-span-5 space-y-4">
            <Card>
              <p className="text-xs font-semibold text-[var(--muted)] mb-2">
                {t("rep.topCategory")}
              </p>
              {report.topCategory ? (
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <CategoryIcon
                      icon={report.topCategory.icon}
                      color={report.topCategory.color}
                      size="lg"
                    />
                    <div>
                      <p className="font-display text-base font-bold text-[var(--text)]">
                        {translateCategoryName(report.topCategory.name, language)}
                      </p>
                      <p className="text-xs text-[var(--muted)] tabular-nums">
                        {t("rep.pctOfSpending", {
                          pct: Math.round(report.topCategory.percentOfSpending),
                        })}
                      </p>
                    </div>
                  </div>
                  <p className="font-display text-lg font-bold text-[var(--text)] tabular-nums">
                    {formatCurrency(report.topCategory.actual, baseCurrency)}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-[var(--muted)]">{t("rep.noExpensesYet")}</p>
              )}
            </Card>

            {report.savingsBreakdown.length > 0 && (
              <Card className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#10B981]">
                    {t("rep.savingsBreakdownTitle")}
                  </p>
                  <Link
                    href="/goals"
                    className="text-[11px] font-semibold text-[#6D28D9] dark:text-purple-300 hover:underline"
                  >
                    {t("nav.goals")} →
                  </Link>
                </div>
                <div className="space-y-2">
                  {report.savingsBreakdown.map((item) => (
                    <div key={item.categoryId} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[var(--text)] truncate">
                          {translateCategoryName(item.name, language)}
                        </span>
                        <span className="font-bold text-teal-600 dark:text-teal-400 tabular-nums shrink-0">
                          {formatCurrency(item.actual, baseCurrency)}
                          {item.planned > 0 && (
                            <span className="font-normal text-[var(--muted)]">
                              {" "}
                              / {formatCurrency(item.planned, baseCurrency)}
                            </span>
                          )}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                        <div
                          className="h-full rounded-full bg-[#10B981]"
                          style={{
                            width: `${Math.min(100, Math.max(0, item.percentOfBudget))}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            )}

            <Card>
              <p className="text-xs font-semibold text-[var(--muted)] mb-2">
                {t("rep.topPaymentMethod")}
              </p>
              {report.topPaymentMethod ? (
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <CategoryIcon
                      icon="credit-card"
                      color={report.topPaymentMethod.color}
                      size="lg"
                    />
                    <div>
                      <p className="font-display text-base font-bold text-[var(--text)]">
                        {translatePaymentMethodName(report.topPaymentMethod.name, language)}
                      </p>
                      <p className="text-xs text-[var(--muted)] tabular-nums">
                        {t("rep.pctOfTotal", {
                          pct: Math.round(report.topPaymentMethod.percent),
                        })}
                      </p>
                    </div>
                  </div>
                  <p className="font-display text-lg font-bold text-[var(--text)] tabular-nums">
                    {formatCurrency(report.topPaymentMethod.total, baseCurrency)}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-[var(--muted)]">{t("rep.noExpensesYet")}</p>
              )}
            </Card>

            <Card>
              <h3 className="font-display text-sm font-bold text-[var(--text)] mb-3 flex items-center gap-1.5">
                <TrendingUp className="h-4 w-4 text-[#6D28D9]" />
                {t("rep.largestTx")}
              </h3>
              {report.largestTransactions.length === 0 ? (
                <p className="text-xs text-[var(--muted)]">{t("rep.noExpensesYet")}</p>
              ) : (
                <div className="space-y-2.5">
                  {report.largestTransactions.map((tx) => (
                    <div key={tx.id} className="flex items-center justify-between text-xs gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-[var(--text)] truncate">
                          {tx.description}
                        </p>
                        <p className="text-[11px] text-[var(--muted)]">
                          {translateCategoryName(
                            catMap.get(tx.categoryId ?? "")?.name ?? "Category",
                            language
                          )}{" "}
                          ·{" "}
                          {translatePaymentMethodName(
                            pmMap.get(tx.paymentMethodId ?? "")?.name ?? "Other",
                            language
                          )}{" "}
                          · {formatShortDate(tx.date, language)}
                        </p>
                      </div>
                      <span className="font-bold text-[var(--text)] tabular-nums shrink-0">
                        {formatCurrency(tx.amountBaseCurrency, baseCurrency)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      )}

      {tab === "categories" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-5">
            <h2 className="font-display text-base font-bold text-[var(--text)] mb-4">
              {t("dash.spendingWheel")}
            </h2>
            <BudgetWheelChart
              slices={spendingSlices}
              centerLabel={t("tx.totalSpent")}
              centerValue={report.totalSpent}
              currency={baseCurrency}
            />
          </Card>

          <Card className="lg:col-span-7">
            <h2 className="font-display text-base font-bold text-[var(--text)] mb-4">
              {t("rep.categoryBreakdown")}
            </h2>
            <div className="space-y-3">
              {localizedCategories.map((c) => (
                <div
                  key={c.categoryId}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border)] p-3.5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <CategoryIcon icon={c.icon} color={c.color} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--text)] truncate">
                        {c.name}{" "}
                        {c.archived && (
                          <span className="text-[11px] text-[var(--muted)]">
                            ({t("common.archived")})
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-[var(--muted)] tabular-nums">
                        {t("rep.pctOfSpending", { pct: Math.round(c.percentOfSpending) })}
                      </p>
                    </div>
                  </div>
                  <div className="text-right tabular-nums shrink-0">
                    <p className="font-display text-sm font-bold text-[var(--text)]">
                      {formatCurrency(c.actual, baseCurrency)}
                    </p>
                    <p className="text-[11px] text-[var(--muted)]">
                      {t("common.planned")} {formatCurrency(c.planned, baseCurrency)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {tab === "actual" && (
        <div className="space-y-5">
          <Card>
            <h2 className="font-display text-base font-bold text-[var(--text)] mb-4">
              {t("rep.plannedVsActual")}
            </h2>
            <BudgetVsActualChart items={localizedCategories} currency={baseCurrency} />
          </Card>

          <Card padding="none" className="overflow-x-auto">
            <table className="w-full text-left text-sm min-w-[540px]">
              <thead className="border-b border-[var(--border)] bg-[var(--surface-subtle)]/60 text-xs text-[var(--muted)]">
                <tr>
                  <th className="px-5 py-3 font-semibold">{t("rep.colCategory")}</th>
                  <th className="px-4 py-3 font-semibold text-right">{t("common.planned")}</th>
                  <th className="px-4 py-3 font-semibold text-right">{t("common.actual")}</th>
                  <th className="px-4 py-3 font-semibold text-right">{t("rep.colWeeklyGoal")}</th>
                  <th className="px-5 py-3 font-semibold text-right">{t("rep.colDifference")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)] tabular-nums">
                {localizedCategories.map((c) => (
                  <tr key={c.categoryId}>
                    <td className="px-5 py-3.5 font-semibold text-[var(--text)]">{c.name}</td>
                    <td className="px-4 py-3.5 text-right text-[var(--muted)]">
                      {formatCurrency(c.planned, baseCurrency)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold text-[var(--text)]">
                      {formatCurrency(c.actual, baseCurrency)}
                    </td>
                    <td className="px-4 py-3.5 text-right text-[var(--muted)]">
                      {formatCurrency(c.weeklyTarget, baseCurrency)}
                    </td>
                    <td
                      className={cn(
                        "px-5 py-3.5 text-right font-bold",
                        c.remaining < 0 ? "text-[#EF4444]" : "text-[#10B981]"
                      )}
                    >
                      {formatCurrency(c.remaining, baseCurrency, { signed: c.remaining > 0 })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
      )}

      {tab === "payments" && (
        <div className="space-y-5">
          <Card>
            <div className="flex items-center justify-between mb-4">
              <div>
                <p className="text-xs text-[var(--muted)]">{t("tx.totalSpent")}</p>
                <h2 className="font-display text-2xl font-bold text-[var(--text)] tabular-nums">
                  {formatCurrency(report.totalSpent, baseCurrency)}
                </h2>
              </div>
            </div>
            <PaymentMethodChart items={localizedPayments} currency={baseCurrency} />

            <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
              {localizedPayments.map((pm) => (
                <div
                  key={pm.paymentMethodId}
                  className="rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)]/50 p-3.5 text-center"
                >
                  <div
                    className="mx-auto mb-2 h-2 w-10 rounded-full"
                    style={{ backgroundColor: pm.color }}
                  />
                  <p className="text-xs font-semibold text-[var(--text)]">{pm.name}</p>
                  <p className="font-display text-sm font-bold text-[var(--text)] tabular-nums mt-0.5">
                    {formatCurrency(pm.total, baseCurrency)}
                  </p>
                  <p className="text-[11px] text-[var(--muted)] tabular-nums">
                    {Math.round(pm.percent)}%
                  </p>
                </div>
              ))}
            </div>
          </Card>

          <Card className="flex items-center gap-3 bg-purple-50/60 dark:bg-purple-500/10 border-purple-200 dark:border-purple-500/30">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white dark:bg-purple-500/20 text-[#6D28D9] dark:text-purple-300 shadow-sm">
              <CreditCard className="h-5 w-5" />
            </div>
            <p className="text-sm font-medium text-[var(--text)]">{report.paymentInsight}</p>
          </Card>
        </div>
      )}
    </div>
  );
}
