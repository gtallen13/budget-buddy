"use client";

import { useMemo, useState } from "react";
import {
  Calendar as CalendarIcon,
  CheckCircle2,
  Edit3,
  List,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import type { Transaction } from "@/types/models";
import { useBudgetStore } from "@/store/useBudgetStore";
import { useTranslation } from "@/lib/i18n/useTranslation";
import {
  getWeekdayLabels,
  translateCategoryName,
  translatePaymentMethodName,
} from "@/lib/i18n/translations";
import { getEffectiveTransactionType, getMonthTransactions } from "@/lib/engines/budgetEngine";
import { formatCurrency, getDaysInMonth, getMonthKey } from "@/lib/engines/currency";
import { formatFullDate, formatShortDate, cn } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { EmptyState } from "@/components/ui/EmptyState";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { Tooltip } from "@/components/ui/Tooltip";

type TabMode = "all" | "expense" | "savings" | "income";
type ViewMode = "list" | "calendar";

export default function TransactionsPage() {
  const workspace = useBudgetStore((s) => s.workspace);
  const activeYear = useBudgetStore((s) => s.activeYear);
  const activeMonth = useBudgetStore((s) => s.activeMonth);
  const openQuickAdd = useBudgetStore((s) => s.openQuickAdd);
  const deleteTransaction = useBudgetStore((s) => s.deleteTransaction);
  const confirmRecurringTransaction = useBudgetStore((s) => s.confirmRecurringTransaction);
  const { language, t } = useTranslation();

  const [tab, setTab] = useState<TabMode>("all");
  const [view, setView] = useState<ViewMode>("list");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [pmFilter, setPmFilter] = useState("all");
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [detailTx, setDetailTx] = useState<Transaction | null>(null);

  const activeBudget = workspace?.budgets.find(
    (b) => b.year === activeYear && b.month === activeMonth
  );
  const monthTxs = useMemo(() => {
    if (!workspace) return [];
    return getMonthTransactions(
      workspace.transactions,
      activeBudget?.id ?? "",
      activeYear,
      activeMonth
    ).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }, [workspace, activeBudget, activeYear, activeMonth]);

  if (!workspace) return null;

  const baseCurrency = workspace.user.baseCurrency;
  const catMap = new Map(workspace.categories.map((c) => [c.id, c]));
  const pmMap = new Map(workspace.paymentMethods.map((p) => [p.id, p]));

  const totalExpenses = monthTxs
    .filter((tItem) => getEffectiveTransactionType(tItem, catMap) === "expense")
    .reduce((a, tItem) => a + tItem.amountBaseCurrency, 0);
  const totalSaved = monthTxs
    .filter((tItem) => getEffectiveTransactionType(tItem, catMap) === "savings")
    .reduce((a, tItem) => a + tItem.amountBaseCurrency, 0);
  const totalIncome = monthTxs
    .filter((tItem) => getEffectiveTransactionType(tItem, catMap) === "income")
    .reduce((a, tItem) => a + tItem.amountBaseCurrency, 0);

  const filtered = monthTxs.filter((tx) => {
    const effType = getEffectiveTransactionType(tx, catMap);
    if (tab !== "all" && effType !== tab) return false;
    if (categoryFilter !== "all" && tx.categoryId !== categoryFilter) return false;
    if (pmFilter !== "all" && tx.paymentMethodId !== pmFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      const catName = tx.categoryId
        ? translateCategoryName(catMap.get(tx.categoryId)?.name ?? "", language)
        : "";
      const pmName = tx.paymentMethodId
        ? translatePaymentMethodName(pmMap.get(tx.paymentMethodId)?.name ?? "", language)
        : "";
      const hay = `${tx.description ?? ""} ${tx.sourceName ?? ""} ${catName} ${pmName} ${tx.notes ?? ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const grouped = new Map<string, Transaction[]>();
  for (const tx of filtered) {
    const dayKey = tx.date.slice(0, 10);
    const list = grouped.get(dayKey) ?? [];
    list.push(tx);
    grouped.set(dayKey, list);
  }

  const daysInMonth = getDaysInMonth(activeYear, activeMonth);
  const firstWeekday = new Date(activeYear, activeMonth - 1, 1).getDay();
  const monthKey = getMonthKey(activeYear, activeMonth);
  const dayStats = new Map<
    number,
    { income: number; expense: number; savings: number; txs: Transaction[] }
  >();
  for (const tx of filtered) {
    const d = Number(tx.date.slice(8, 10));
    if (!d) continue;
    const entry = dayStats.get(d) ?? { income: 0, expense: 0, savings: 0, txs: [] };
    const effType = getEffectiveTransactionType(tx, catMap);
    if (effType === "income") entry.income += tx.amountBaseCurrency;
    else if (effType === "savings") entry.savings += tx.amountBaseCurrency;
    else entry.expense += tx.amountBaseCurrency;
    entry.txs.push(tx);
    dayStats.set(d, entry);
  }

  const headerGradient =
    tab === "expense"
      ? "from-[#EF4444] to-rose-500"
      : tab === "savings"
        ? "from-teal-600 to-emerald-600"
        : tab === "income"
          ? "from-[#10B981] to-emerald-600"
          : "from-[#6D28D9] to-[#7C3AED]";

  const headerLabel =
    tab === "expense"
      ? t("tx.totalSpent")
      : tab === "savings"
        ? t("rep.totalSaved")
        : tab === "income"
          ? t("tx.totalIncome")
          : t("tx.netBalance");
  const headerValue =
    tab === "expense"
      ? totalExpenses
      : tab === "savings"
        ? totalSaved
        : tab === "income"
          ? totalIncome
          : totalIncome - totalExpenses - totalSaved;

  const quickAddDefault =
    tab === "income" ? "income" : tab === "savings" ? "savings" : "expense";

  const weekdays = getWeekdayLabels(language);

  return (
    <div className="space-y-5">
      <div data-tour="transactions-section" className="space-y-4">
      <div
        className={cn(
          "rounded-[24px] bg-gradient-to-r px-6 py-5 text-white shadow-md flex flex-wrap items-center justify-between gap-4",
          headerGradient
        )}
      >
        <div>
          <p className="text-xs font-medium text-white/85">{headerLabel}</p>
          <p className="mt-1 font-display text-3xl font-bold tabular-nums">
            {formatCurrency(headerValue, baseCurrency)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-full bg-white/20 p-1">
            <Tooltip text={t("btip.viewList")}>
              <button
                type="button"
                onClick={() => setView("list")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors",
                  view === "list" ? "bg-white text-slate-900" : "text-white"
                )}
              >
                <List className="h-3.5 w-3.5" /> {t("tx.list")}
              </button>
            </Tooltip>
            <Tooltip text={t("btip.viewCalendar")}>
              <button
                type="button"
                onClick={() => setView("calendar")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors",
                  view === "calendar" ? "bg-white text-slate-900" : "text-white"
                )}
              >
                <CalendarIcon className="h-3.5 w-3.5" /> {t("tx.calendar")}
              </button>
            </Tooltip>
          </div>
          <Button
            size="sm"
            variant="secondary"
            tooltip={t("btip.addTx")}
            className="bg-white text-slate-900 hover:bg-white/90"
            onClick={() => openQuickAdd(quickAddDefault)}
          >
            <Plus className="h-4 w-4" />
            {tab === "income"
              ? t("tx.addIncome")
              : tab === "savings"
                ? t("tx.addSavings")
                : t("common.add")}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-1.5">
        {(
          [
            { key: "all", label: t("tx.allTab", { count: monthTxs.length }) },
            {
              key: "expense",
              label: t("tx.expensesTab", { amount: formatCurrency(totalExpenses, baseCurrency) }),
            },
            {
              key: "savings",
              label: t("tx.savingsTab", { amount: formatCurrency(totalSaved, baseCurrency) }),
            },
            {
              key: "income",
              label: t("tx.incomeTab", { amount: formatCurrency(totalIncome, baseCurrency) }),
            },
          ] as { key: TabMode; label: string }[]
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={cn(
              "min-h-[40px] rounded-xl px-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer truncate tabular-nums",
              tab === item.key
                ? item.key === "expense"
                  ? "bg-[#EF4444] text-white"
                  : item.key === "savings"
                    ? "bg-teal-600 text-white"
                    : item.key === "income"
                      ? "bg-[#10B981] text-white"
                      : "bg-[#6D28D9] text-white"
                : "text-[var(--muted)] hover:text-[var(--text)]"
            )}
          >
            {item.label}
          </button>
        ))}
      </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
        <div className="sm:col-span-6 relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--muted)]" />
          <input
            type="text"
            placeholder={t("tx.searchPlaceholder")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full min-h-[44px] rounded-2xl border border-[var(--border)] bg-[var(--card)] pl-10 pr-4 text-sm text-[var(--text)] focus:border-[#6D28D9] focus:outline-none"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label={t("tx.allCategories")}
          className="sm:col-span-3 min-h-[44px] rounded-2xl border border-[var(--border)] bg-[var(--card)] px-3.5 text-sm text-[var(--text)]"
        >
          <option value="all">{t("tx.allCategories")}</option>
          {workspace.categories
            .filter((c) => !c.isSystem)
            .map((c) => (
              <option key={c.id} value={c.id}>
                {translateCategoryName(c.name, language)}{" "}
                {c.archived ? `(${t("common.archived")})` : ""}
              </option>
            ))}
        </select>
        <select
          value={pmFilter}
          onChange={(e) => setPmFilter(e.target.value)}
          aria-label={t("tx.allPaymentMethods")}
          className="sm:col-span-3 min-h-[44px] rounded-2xl border border-[var(--border)] bg-[var(--card)] px-3.5 text-sm text-[var(--text)]"
        >
          <option value="all">{t("tx.allPaymentMethods")}</option>
          {workspace.paymentMethods.map((p) => (
            <option key={p.id} value={p.id}>
              {translatePaymentMethodName(p.name, language)}{" "}
              {p.archived ? `(${t("common.archived")})` : ""}
            </option>
          ))}
        </select>
      </div>

      {view === "list" ? (
        filtered.length === 0 ? (
          <EmptyState
            title={t("tx.emptyTitle")}
            description={t("tx.emptyDesc")}
            action={
              <Button onClick={() => openQuickAdd(quickAddDefault)}>
                <Plus className="h-4 w-4" />
                {tab === "income"
                  ? t("tx.addIncome")
                  : tab === "savings"
                    ? t("tx.addSavings")
                    : t("tx.addTransaction")}
              </Button>
            }
          />
        ) : (
          <div className="space-y-4">
            {[...grouped.entries()].map(([dayKey, items]) => (
              <div key={dayKey}>
                <div className="mb-2 flex items-center justify-between px-1">
                  <p className="text-xs font-semibold text-[var(--muted)]">
                    {formatFullDate(dayKey, language)}
                  </p>
                  <p className="text-xs font-semibold text-[var(--muted)] tabular-nums">
                    {t("tx.itemsCount", { count: items.length })}
                  </p>
                </div>
                <Card padding="none" className="divide-y divide-[var(--border)] overflow-hidden">
                  {items.map((tx) => {
                    const cat = tx.categoryId ? catMap.get(tx.categoryId) : undefined;
                    const pm = tx.paymentMethodId ? pmMap.get(tx.paymentMethodId) : undefined;
                    const effType = getEffectiveTransactionType(tx, catMap);
                    const isIncome = effType === "income";
                    const isSavings = effType === "savings";
                    return (
                      <button
                        key={tx.id}
                        type="button"
                        onClick={() => setDetailTx(tx)}
                        className="flex w-full items-center justify-between gap-3 px-4 sm:px-5 py-3.5 text-left hover:bg-[var(--surface-subtle)]/60 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <CategoryIcon
                            icon={isIncome ? "trending-up" : cat?.icon ?? (isSavings ? "piggy-bank" : "tag")}
                            color={isIncome ? "#10B981" : cat?.color ?? (isSavings ? "#14B8A6" : "#64748B")}
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="truncate text-sm font-semibold text-[var(--text)]">
                                {tx.description || tx.sourceName || t("nav.transactions")}
                              </p>
                              {tx.goalEntryId && (
                                <Badge variant="green" className="text-[10px] py-0.5 px-2">
                                  {t("goals.txBadge")}
                                </Badge>
                              )}
                              {tx.debtPaymentId && (
                                <Badge variant="purple" className="text-[10px] py-0.5 px-2">
                                  {t("debt.txBadge")}
                                </Badge>
                              )}
                              {tx.recurringExpenseId && !tx.recurringConfirmed && (
                                <Badge variant="amber">{t("common.review")}</Badge>
                              )}
                            </div>
                            <p className="truncate text-xs text-[var(--muted)]">
                              {isIncome
                                ? `${t("common.income")} · ${tx.currency}`
                                : `${translateCategoryName(cat?.name ?? "Category", language)} · ${translatePaymentMethodName(pm?.name ?? "Other", language)}`}
                              {tx.currency !== baseCurrency &&
                                ` · ${formatCurrency(tx.amountOriginal, tx.currency, { showDecimals: true })}`}
                            </p>
                          </div>
                        </div>
                        <p
                          className={cn(
                            "shrink-0 font-display text-sm font-bold tabular-nums",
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
                      </button>
                    );
                  })}
                </Card>
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-7">
            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-[var(--muted)] mb-2">
              {weekdays.map((d) => (
                <div key={d} className="py-1">
                  {d}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {Array.from({ length: firstWeekday }).map((_, idx) => (
                <div key={`empty-${idx}`} className="h-14 sm:h-16" />
              ))}
              {Array.from({ length: daysInMonth }).map((_, idx) => {
                const day = idx + 1;
                const info = dayStats.get(day);
                const selected = selectedDay === day;
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => setSelectedDay(day)}
                    className={cn(
                      "flex h-14 sm:h-16 flex-col items-center justify-between rounded-2xl border p-1.5 text-xs transition-all cursor-pointer",
                      selected
                        ? "border-[#6D28D9] bg-purple-50 dark:bg-purple-500/20"
                        : "border-[var(--border)] bg-[var(--card)] hover:bg-[var(--surface-subtle)]"
                    )}
                  >
                    <span className="font-semibold text-[var(--text)]">{day}</span>
                    {info ? (
                      <div className="flex flex-col items-center gap-0.5 w-full">
                        <div className="flex gap-1">
                          {info.income > 0 && (
                            <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
                          )}
                          {info.savings > 0 && (
                            <span className="h-1.5 w-1.5 rounded-full bg-teal-500" />
                          )}
                          {info.expense > 0 && (
                            <span className="h-1.5 w-1.5 rounded-full bg-[#EF4444]" />
                          )}
                        </div>
                        <span className="text-[10px] font-medium text-[var(--muted)] truncate max-w-full tabular-nums">
                          {formatCurrency(
                            info.expense > 0
                              ? info.expense
                              : info.savings > 0
                                ? info.savings
                                : info.income,
                            baseCurrency,
                            { compact: true }
                          )}
                        </span>
                      </div>
                    ) : (
                      <span className="h-2" />
                    )}
                  </button>
                );
              })}
            </div>
          </Card>

          <Card className="lg:col-span-5">
            {selectedDay ? (
              (() => {
                const info = dayStats.get(selectedDay) ?? {
                  income: 0,
                  expense: 0,
                  savings: 0,
                  txs: [],
                };
                const dayStr = `${monthKey}-${String(selectedDay).padStart(2, "0")}`;
                return (
                  <div>
                    <h3 className="font-display text-base font-bold text-[var(--text)]">
                      {formatFullDate(dayStr, language)}
                    </h3>
                    <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-xl bg-emerald-50 dark:bg-emerald-500/10 p-2.5">
                        <p className="text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                          {t("common.income")}
                        </p>
                        <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300 tabular-nums mt-0.5">
                          {formatCurrency(info.income, baseCurrency)}
                        </p>
                      </div>
                      <div className="rounded-xl bg-red-50 dark:bg-red-500/10 p-2.5">
                        <p className="text-[10px] font-medium text-red-700 dark:text-red-300">
                          {t("common.expenses")}
                        </p>
                        <p className="text-xs font-bold text-red-700 dark:text-red-300 tabular-nums mt-0.5">
                          {formatCurrency(info.expense, baseCurrency)}
                        </p>
                      </div>
                      <div className="rounded-xl bg-teal-50 dark:bg-teal-500/10 p-2.5">
                        <p className="text-[10px] font-medium text-teal-700 dark:text-teal-300">
                          {t("common.savedAmount")}
                        </p>
                        <p className="text-xs font-bold text-teal-700 dark:text-teal-300 tabular-nums mt-0.5">
                          {formatCurrency(info.savings, baseCurrency)}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 divide-y divide-[var(--border)]">
                      {info.txs.length === 0 ? (
                        <p className="py-6 text-center text-xs text-[var(--muted)]">
                          {t("tx.noTxDay")}
                        </p>
                      ) : (
                        info.txs.map((tx) => {
                          const cat = tx.categoryId ? catMap.get(tx.categoryId) : undefined;
                          const effType = getEffectiveTransactionType(tx, catMap);
                          const isIncome = effType === "income";
                          const isSavings = effType === "savings";
                          return (
                            <button
                              key={tx.id}
                              type="button"
                              onClick={() => setDetailTx(tx)}
                              className="flex w-full items-center justify-between py-2.5 text-left cursor-pointer"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-xs font-semibold text-[var(--text)]">
                                  {tx.description || tx.sourceName}
                                </p>
                                <p className="text-[11px] text-[var(--muted)]">
                                  {isIncome
                                    ? t("common.income")
                                    : translateCategoryName(cat?.name ?? "Category", language)}
                                </p>
                              </div>
                              <span
                                className={cn(
                                  "text-xs font-bold tabular-nums",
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
                              </span>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })()
            ) : (
              <div className="flex h-full min-h-[200px] flex-col items-center justify-center text-center">
                <CalendarIcon className="h-8 w-8 text-[#6D28D9] mb-2" />
                <p className="font-display text-sm font-semibold text-[var(--text)]">
                  {t("tx.selectDay")}
                </p>
                <p className="text-xs text-[var(--muted)] mt-1">{t("tx.selectDayDesc")}</p>
              </div>
            )}
          </Card>
        </div>
      )}

      <Modal
        open={Boolean(detailTx)}
        onClose={() => setDetailTx(null)}
        title={t("tx.detailsTitle")}
        subtitle={detailTx ? formatShortDate(detailTx.date, language) : undefined}
        size="sm"
      >
        {detailTx && (() => {
          const detailEffType = getEffectiveTransactionType(detailTx, catMap);
          return (
          <div className="space-y-4">
            <div className="text-center rounded-2xl bg-[var(--surface-subtle)] p-5">
              <div className="flex items-center justify-center gap-2">
                <p className="text-xs font-medium text-[var(--muted)] uppercase">
                  {detailEffType === "income"
                    ? t("common.income")
                    : detailEffType === "savings"
                      ? t("common.savings")
                      : t("common.expense")}
                </p>
                {detailTx.goalEntryId && (
                  <Badge variant="green" className="text-[10px] py-0.5 px-2">
                    {t("goals.txBadge")}
                  </Badge>
                )}
                {detailTx.debtPaymentId && (
                  <Badge variant="purple" className="text-[10px] py-0.5 px-2">
                    {t("debt.txBadge")}
                  </Badge>
                )}
              </div>
              <p
                className={cn(
                  "mt-1 font-display text-3xl font-bold tabular-nums",
                  detailEffType === "income"
                    ? "text-[#10B981]"
                    : detailEffType === "savings"
                      ? "text-teal-600 dark:text-teal-400"
                      : "text-[var(--text)]"
                )}
              >
                {formatCurrency(detailTx.amountOriginal, detailTx.currency, {
                  showDecimals: true,
                })}
              </p>
              {detailTx.currency !== baseCurrency && (
                <p className="mt-1 text-xs text-[var(--muted)] tabular-nums">
                  {formatCurrency(detailTx.amountBaseCurrency, baseCurrency, {
                    showDecimals: true,
                  })}{" "}
                  (1 USD = {detailTx.exchangeRate.toFixed(2)} HNL)
                </p>
              )}
            </div>

            <div className="space-y-2.5 text-sm">
              <div className="flex items-start justify-between gap-4">
                <span className="text-[var(--muted)] shrink-0">{t("common.description")}</span>
                <span className="font-semibold text-[var(--text)] text-right break-words min-w-0">
                  {detailTx.description || detailTx.sourceName}
                </span>
              </div>
              {detailTx.categoryId && (
                <div className="flex items-start justify-between gap-4">
                  <span className="text-[var(--muted)] shrink-0">{t("common.category")}</span>
                  <span className="font-semibold text-[var(--text)] text-right break-words min-w-0">
                    {translateCategoryName(
                      catMap.get(detailTx.categoryId)?.name ?? "Category",
                      language
                    )}
                  </span>
                </div>
              )}
              {detailTx.paymentMethodId && (
                <div className="flex items-start justify-between gap-4">
                  <span className="text-[var(--muted)] shrink-0">{t("common.paymentMethod")}</span>
                  <span className="font-semibold text-[var(--text)] text-right break-words min-w-0">
                    {translatePaymentMethodName(
                      pmMap.get(detailTx.paymentMethodId)?.name ?? "Other",
                      language
                    )}
                  </span>
                </div>
              )}
              <div className="flex items-start justify-between gap-4">
                <span className="text-[var(--muted)] shrink-0">{t("common.date")}</span>
                <span className="font-semibold text-[var(--text)] text-right">
                  {formatFullDate(detailTx.date, language)}
                </span>
              </div>
              <div className="flex items-start justify-between gap-4">
                <span className="text-[var(--muted)] shrink-0">{t("tx.rateSnapshot")}</span>
                <span className="font-semibold text-[var(--text)] text-right tabular-nums">
                  1 USD = {detailTx.exchangeRate.toFixed(2)} HNL
                </span>
              </div>
              {detailTx.notes && (
                <div className="rounded-xl bg-[var(--surface-subtle)] p-3 text-xs text-[var(--text)] break-words">
                  {detailTx.notes}
                </div>
              )}
            </div>

            {detailTx.recurringExpenseId && !detailTx.recurringConfirmed && (
              <Button
                fullWidth
                variant="success"
                tooltip={t("btip.confirmBill")}
                onClick={async () => {
                  await confirmRecurringTransaction(detailTx.id);
                  setDetailTx(null);
                }}
              >
                <CheckCircle2 className="h-4 w-4" />
                {t("tx.confirmRecurring")}
              </Button>
            )}

            <div className="flex gap-2.5 pt-2">
              <Button
                fullWidth
                variant="outline"
                tooltip={t("btip.editTx")}
                onClick={() => {
                  const tx = detailTx;
                  setDetailTx(null);
                  openQuickAdd(detailEffType, tx);
                }}
              >
                <Edit3 className="h-4 w-4" />
                {t("common.edit")}
              </Button>
              <Button
                variant="danger"
                tooltip={t("btip.deleteTx")}
                onClick={async () => {
                  await deleteTransaction(detailTx.id);
                  setDetailTx(null);
                }}
                aria-label={t("common.delete")}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </div>
          );
        })()}
      </Modal>
    </div>
  );
}
