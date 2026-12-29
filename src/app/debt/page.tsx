"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  History,
  Home,
  Link2,
  PartyPopper,
  Plus,
  RotateCcw,
  Save,
  Shield,
  Snowflake,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type { Debt, DebtPayment, DebtType } from "@/types/models";
import { useBudgetStore } from "@/store/useBudgetStore";
import { useTranslation } from "@/lib/i18n/useTranslation";
import { computeBudgetTotals, getMonthTransactions } from "@/lib/engines/budgetEngine";
import {
  DEBT_TYPE_META,
  isMortgageDebt,
  simulateMortgageSummary,
  simulateSnowballPlan,
} from "@/lib/engines/debtEngine";
import {
  convertCurrency,
  formatCurrency,
  formatMonthLabel,
  formatShortMonthLabel,
  getExchangeRateForMonth,
} from "@/lib/engines/currency";
import { cn, formatShortDate, round2 } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { Modal } from "@/components/ui/Modal";
import { Tooltip } from "@/components/ui/Tooltip";
import { AmountMathInput } from "@/components/ui/AmountMathInput";
import { DebtPayoffChart } from "@/components/charts/DebtPayoffChart";
import { DebtFormModal } from "@/components/debt/DebtFormModal";
import { LogDebtPaymentModal } from "@/components/debt/LogDebtPaymentModal";

export default function DebtSnowballPage() {
  const workspace = useBudgetStore((s) => s.workspace);
  const activeYear = useBudgetStore((s) => s.activeYear);
  const activeMonth = useBudgetStore((s) => s.activeMonth);
  const deleteDebt = useBudgetStore((s) => s.deleteDebt);
  const deleteDebtPayment = useBudgetStore((s) => s.deleteDebtPayment);
  const setDebtExtraMonthlyPayment = useBudgetStore((s) => s.setDebtExtraMonthlyPayment);
  const dismissDebtCushionTip = useBudgetStore((s) => s.dismissDebtCushionTip);
  const { language, t } = useTranslation();

  const [formOpen, setFormOpen] = useState(false);
  const [formDefaultType, setFormDefaultType] = useState<DebtType>("credit_card");
  const [editingDebt, setEditingDebt] = useState<Debt | null>(null);

  const [payDebt, setPayDebt] = useState<Debt | null>(null);
  const [paySuggestedNative, setPaySuggestedNative] = useState<number | undefined>(undefined);

  const [confirmDeleteDebt, setConfirmDeleteDebt] = useState<Debt | null>(null);
  const [confirmDeletePayment, setConfirmDeletePayment] = useState<{
    payment: DebtPayment;
    debtName: string;
  } | null>(null);

  const [expandedHistoryIds, setExpandedHistoryIds] = useState<Record<string, boolean>>({});
  const [windfallOpen, setWindfallOpen] = useState(false);
  const [windfallAmount, setWindfallAmount] = useState(0);

  const savedExtra = workspace?.debtPlan?.extraMonthlyPayment ?? 0;
  const [draftExtra, setDraftExtra] = useState<number>(savedExtra);
  const [draftExtraInput, setDraftExtraInput] = useState<string>(
    savedExtra > 0 ? String(savedExtra) : ""
  );
  const [savingExtra, setSavingExtra] = useState(false);
  const [extraSaveError, setExtraSaveError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setDraftExtra(savedExtra);
    setDraftExtraInput(savedExtra > 0 ? String(savedExtra) : "");
  }, [savedExtra]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  if (!workspace) return null;

  const baseCurrency = workspace.user.baseCurrency;
  const activeRate = getExchangeRateForMonth(
    workspace.monthlyExchangeRates,
    activeYear,
    activeMonth
  );
  const debts = workspace.debts ?? [];
  const debtPayments = workspace.debtPayments ?? [];
  const debtPlan = workspace.debtPlan ?? {
    extraMonthlyPayment: 0,
    cushionTipDismissed: false,
    updatedAt: "",
  };

  const showSavedToast = (message: string) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToastMessage(message);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 3500);
  };

  const hasUnsavedExtra = Math.abs(round2(draftExtra) - round2(savedExtra)) >= 0.01;

  const applyDraftExtra = (val: number) => {
    const clamped = round2(Math.max(0, Number.isFinite(val) ? val : 0));
    setDraftExtra(clamped);
    setDraftExtraInput(clamped > 0 ? String(clamped) : "");
    setExtraSaveError(null);
  };

  const handleSaveExtra = async () => {
    if (savingExtra) return;
    const cleanVal = round2(Math.max(0, Number.isFinite(draftExtra) ? draftExtra : 0));
    setSavingExtra(true);
    setExtraSaveError(null);
    try {
      const ok = await setDebtExtraMonthlyPayment(cleanVal);
      if (ok) {
        setDraftExtra(cleanVal);
        setDraftExtraInput(cleanVal > 0 ? String(cleanVal) : "");
        showSavedToast(
          t("debt.extraSavedToast", {
            amount: formatCurrency(cleanVal, baseCurrency),
          })
        );
      } else {
        setExtraSaveError(t("debt.extraSaveError"));
      }
    } catch {
      setExtraSaveError(t("debt.extraSaveError"));
    } finally {
      setSavingExtra(false);
    }
  };

  // Active month's unallocated surplus for quick snowball suggestion
  const activeBudget =
    workspace.budgets.find((b) => b.year === activeYear && b.month === activeMonth) ?? null;
  const monthTxs = getMonthTransactions(
    workspace.transactions,
    activeBudget?.id ?? "",
    activeYear,
    activeMonth
  );
  const activeTotals = computeBudgetTotals(activeBudget, monthTxs, workspace.categories);
  const unallocatedSurplus = activeTotals.unallocatedAmount;

  // Strict Snowball simulation (excludes mortgages) — live preview driven by draftExtra
  const snowball = simulateSnowballPlan({
    debts,
    extraMonthlyPayment: draftExtra,
    baseCurrency,
    usdToHnl: activeRate,
    startYear: activeYear,
    startMonth: activeMonth,
  });

  // Optional one-time windfall simulation comparison (does not mutate saved plan)
  const windfallSim =
    windfallAmount > 0
      ? simulateSnowballPlan({
          debts,
          extraMonthlyPayment: draftExtra,
          oneTimeWindfall: windfallAmount,
          baseCurrency,
          usdToHnl: activeRate,
          startYear: activeYear,
          startMonth: activeMonth,
        })
      : null;

  const windfallInterestSaved = windfallSim
    ? Math.max(0, snowball.totalInterestSnowballBase - windfallSim.totalInterestSnowballBase)
    : 0;
  const windfallMonthsSaved =
    windfallSim && snowball.monthsToDebtFree !== null && windfallSim.monthsToDebtFree !== null
      ? Math.max(0, snowball.monthsToDebtFree - windfallSim.monthsToDebtFree)
      : 0;

  const paidOffConsumerDebts = debts.filter(
    (d) => !isMortgageDebt(d) && (d.status === "paid_off" || d.currentBalance <= 0.005)
  );
  const mortgages = debts.filter((d) => isMortgageDebt(d));

  const sliderMax = Math.max(
    baseCurrency === "HNL" ? 15000 : 600,
    Math.ceil(draftExtra / 100) * 100,
    Math.ceil(savedExtra / 100) * 100,
    Math.ceil(unallocatedSurplus / 100) * 100
  );
  const sliderStep = baseCurrency === "HNL" ? 100 : 10;

  const openAddDebt = (type: DebtType = "credit_card") => {
    setEditingDebt(null);
    setFormDefaultType(type);
    setFormOpen(true);
  };

  const openEditDebt = (debt: Debt) => {
    setEditingDebt(debt);
    setFormDefaultType(debt.type);
    setFormOpen(true);
  };

  const openLogPayment = (debt: Debt, suggestedNative?: number) => {
    setPayDebt(debt);
    setPaySuggestedNative(suggestedNative);
  };

  const toggleHistory = (debtId: string) => {
    setExpandedHistoryIds((prev) => ({ ...prev, [debtId]: !prev[debtId] }));
  };

  const getDebtHistory = (debtId: string) =>
    debtPayments
      .filter((p) => p.debtId === debtId)
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));

  const renderHistoryBlock = (debt: Debt) => {
    const history = getDebtHistory(debt.id);
    const expanded = Boolean(expandedHistoryIds[debt.id]);

    return (
      <div className="pt-2.5 border-t border-[var(--border)]">
        <button
          type="button"
          onClick={() => toggleHistory(debt.id)}
          className="flex w-full items-center justify-between text-xs font-semibold text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
        >
          <span className="flex items-center gap-1.5">
            <History className="h-3.5 w-3.5" />
            {t("debt.historyTitle", { count: history.length })}
          </span>
          {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>

        {expanded && (
          <div className="mt-2.5 space-y-2">
            {history.length === 0 ? (
              <p className="text-xs text-[var(--muted)]">{t("debt.historyEmpty")}</p>
            ) : (
              history.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-[var(--surface-subtle)] px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-[var(--text)] tabular-nums">
                        {formatCurrency(p.amountOriginal, p.currency, { showDecimals: true })}
                      </span>
                      <span className="text-[var(--muted)]">{formatShortDate(p.date, language)}</span>
                      {p.linkedTransactionId && (
                        <Badge variant="purple" className="text-[10px] py-0.5 px-2">
                          <Link2 className="h-2.5 w-2.5" />
                          {t("debt.historyLinked")}
                        </Badge>
                      )}
                    </div>
                    <p className="text-[11px] text-[var(--muted)] mt-0.5 tabular-nums">
                      {t("debt.historyApplied", {
                        amount: formatCurrency(p.amountAppliedToDebt, debt.currency, {
                          showDecimals: true,
                        }),
                      })}{" "}
                      ·{" "}
                      {t("debt.historyAfter", {
                        amount: formatCurrency(p.balanceAfter, debt.currency, {
                          showDecimals: true,
                        }),
                      })}
                    </p>
                  </div>
                  <Tooltip text={t("btip.deleteDebtPayment")}>
                    <button
                      type="button"
                      onClick={() => setConfirmDeletePayment({ payment: p, debtName: debt.name })}
                      aria-label={t("btip.deleteDebtPayment")}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-red-50 hover:text-[#EF4444] dark:hover:bg-red-500/15 cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  </Tooltip>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    );
  };

  const renderMortgageSection = () => (
    <section className="space-y-3.5 pt-2">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-display text-xs sm:text-sm font-bold uppercase tracking-wider text-[var(--muted)] flex items-center gap-1.5">
            <Home className="h-4 w-4" />
            {t("debt.mortgageSectionTitle")}
          </h2>
          <p className="text-xs text-[var(--muted)] mt-0.5">{t("debt.mortgageSectionDesc")}</p>
        </div>
        <Button
          size="sm"
          variant="outline"
          tooltip={t("debt.addMortgage")}
          onClick={() => openAddDebt("mortgage")}
        >
          <Plus className="h-4 w-4" />
          {t("debt.addMortgage")}
        </Button>
      </div>

      {mortgages.length === 0 ? (
        <Card className="border-dashed text-center py-6">
          <p className="text-xs sm:text-sm text-[var(--muted)]">{t("debt.mortgageEmpty")}</p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {mortgages.map((m) => {
            const summary = simulateMortgageSummary(m, activeYear, activeMonth);
            const isPaid = m.status === "paid_off" || m.currentBalance <= 0.005;
            return (
              <Card key={m.id} className="space-y-3.5">
                <div className="flex items-start gap-3">
                  <CategoryIcon icon="home" color="#64748B" size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-base font-bold text-[var(--text)] truncate">
                        {m.name}
                      </h3>
                      {isPaid && <Badge variant="green">{t("debt.paidOffBadge")}</Badge>}
                    </div>
                    <p className="text-xs text-[var(--muted)] tabular-nums mt-0.5">
                      {formatCurrency(m.currentBalance, m.currency)} ·{" "}
                      {m.apr === 0 ? t("debt.zeroInterest") : t("debt.aprShort", { apr: m.apr })}
                      {m.dueDay ? ` · ${t("debt.dueDayBadge", { day: m.dueDay })}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Tooltip text={t("btip.editDebt")}>
                      <button
                        type="button"
                        onClick={() => openEditDebt(m)}
                        aria-label={t("btip.editDebt")}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)] cursor-pointer"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                    </Tooltip>
                    <Tooltip text={t("btip.deleteDebt")}>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteDebt(m)}
                        aria-label={t("btip.deleteDebt")}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-red-50 hover:text-[#EF4444] dark:hover:bg-red-500/15 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </Tooltip>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                    <div
                      className="h-full rounded-full bg-slate-500 dark:bg-slate-400 transition-all"
                      style={{ width: `${summary.progressPct}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap justify-between gap-2 text-[11px] text-[var(--muted)] tabular-nums">
                    <span>{t("debt.paidOffPct", { pct: Math.round(summary.progressPct) })}</span>
                    {summary.payoffYear && summary.payoffMonth && (
                      <span>
                        {t("debt.mortgageEstPayoff", {
                          date: formatShortMonthLabel(
                            summary.payoffYear,
                            summary.payoffMonth,
                            language
                          ),
                        })}
                      </span>
                    )}
                  </div>
                </div>

                {summary.hasNegativeAmortization && !isPaid ? (
                  <div className="flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 dark:bg-amber-500/10 dark:border-amber-500/30 p-2.5 text-xs text-amber-900 dark:text-amber-200">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-[#F59E0B] mt-0.5" />
                    <p>
                      {t("debt.negAmortWarning", {
                        interest: formatCurrency(summary.monthlyInterest, m.currency, {
                          showDecimals: true,
                        }),
                      })}
                    </p>
                  </div>
                ) : (
                  !isPaid && (
                    <div className="rounded-xl bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--muted)] space-y-0.5 tabular-nums">
                      <p className="font-medium text-[var(--text)]">
                        {t("debt.mortgagePrincipalInterest", {
                          principal: formatCurrency(summary.monthlyPrincipal, m.currency),
                          interest: formatCurrency(summary.monthlyInterest, m.currency),
                        })}
                      </p>
                      {summary.totalInterestRemaining !== null && (
                        <p>
                          {t("debt.mortgageTotalInterest", {
                            amount: formatCurrency(summary.totalInterestRemaining, m.currency),
                          })}
                        </p>
                      )}
                    </div>
                  )
                )}

                {!isPaid && (
                  <Button
                    size="sm"
                    variant="secondary"
                    fullWidth
                    tooltip={t("btip.logDebtPayment")}
                    onClick={() => openLogPayment(m, m.minimumPayment)}
                  >
                    {t("debt.logPayment")}
                  </Button>
                )}

                {renderHistoryBlock(m)}
              </Card>
            );
          })}
        </div>
      )}
    </section>
  );

  return (
    <div className="space-y-5 pb-6">
      {/* Header / Tour Target */}
      <div data-tour="debt-section" className="space-y-3">
        <Tooltip text={t("btip.backTools")} className="lg:hidden">
          <Link
            href="/tools"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#6D28D9] dark:text-purple-300 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {t("nav.tools")}
          </Link>
        </Tooltip>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-bold text-[var(--text)] flex items-center gap-2">
              <Snowflake className="h-6 w-6 text-[#6D28D9] shrink-0" />
              {t("debt.title")}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--muted)] mt-0.5">{t("debt.subtitle")}</p>
          </div>
          <Button size="sm" tooltip={t("btip.addDebt")} onClick={() => openAddDebt("credit_card")}>
            <Plus className="h-4 w-4" />
            {t("debt.addDebt")}
          </Button>
        </div>
      </div>

      {/* Dismissible Starter Emergency Cushion Tip */}
      {!debtPlan.cushionTipDismissed && (
        <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 dark:border-emerald-500/30 dark:bg-emerald-500/10 p-3.5 text-xs">
          <Shield className="h-4 w-4 shrink-0 text-[#10B981] mt-0.5" />
          <div className="min-w-0 flex-1">
            <p className="font-display font-bold text-emerald-900 dark:text-emerald-200">
              {t("debt.cushionTitle")}
            </p>
            <p className="mt-0.5 text-emerald-800/90 dark:text-emerald-300/90 leading-relaxed">
              {t("debt.cushionBody")}
            </p>
          </div>
          <button
            type="button"
            onClick={dismissDebtCushionTip}
            aria-label={t("common.close")}
            className="text-emerald-700/70 hover:text-emerald-900 dark:text-emerald-300 cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {debts.length === 0 ? (
        <Card className="p-6 sm:p-8 text-center space-y-5">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-purple-100 to-emerald-100 dark:from-purple-500/20 dark:to-emerald-500/20 text-[#6D28D9] dark:text-purple-300">
            <Snowflake className="h-8 w-8" />
          </div>
          <div className="max-w-lg mx-auto">
            <h2 className="font-display text-xl font-bold text-[var(--text)]">
              {t("debt.emptyTitle")}
            </h2>
            <p className="mt-1.5 text-sm text-[var(--muted)] leading-relaxed">
              {t("debt.emptyDesc")}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left max-w-2xl mx-auto">
            {[
              { title: t("debt.emptyStep1"), desc: t("debt.emptyStep1Desc") },
              { title: t("debt.emptyStep2"), desc: t("debt.emptyStep2Desc") },
              { title: t("debt.emptyStep3"), desc: t("debt.emptyStep3Desc") },
            ].map((step) => (
              <div
                key={step.title}
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)]/70 p-3.5"
              >
                <p className="font-display text-xs font-bold text-[#6D28D9] dark:text-purple-300">
                  {step.title}
                </p>
                <p className="mt-1 text-xs text-[var(--muted)] leading-relaxed">{step.desc}</p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <Button tooltip={t("btip.addDebt")} onClick={() => openAddDebt("credit_card")}>
              <Plus className="h-4 w-4" />
              {t("debt.addFirstDebt")}
            </Button>
            <Button
              variant="outline"
              tooltip={t("debt.addMortgage")}
              onClick={() => openAddDebt("mortgage")}
            >
              <Home className="h-4 w-4" />
              {t("debt.addMortgage")}
            </Button>
          </div>
        </Card>
      ) : (
        <>
          {/* Hero Debt-Free Summary Card */}
          <Card padding="none" className="overflow-hidden">
            <div className="bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] px-5 sm:px-6 py-4 text-white flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-purple-100">{t("debt.heroLabel")}</p>
                <p className="font-display text-2xl sm:text-3xl font-bold mt-0.5">
                  {snowball.consumerDebtsCount === 0
                    ? t("debt.heroMortgageOnly")
                    : snowball.totalDebtBase <= 0.005
                      ? t("debt.heroAllFree")
                      : snowball.stalled
                        ? t("debt.heroStalled")
                        : snowball.debtFreeYear && snowball.debtFreeMonth
                          ? formatMonthLabel(
                              snowball.debtFreeYear,
                              snowball.debtFreeMonth,
                              language
                            )
                          : "—"}
                </p>
                {snowball.consumerDebtsCount === 0 && (
                  <p className="text-xs text-purple-100 mt-1">{t("debt.heroMortgageOnlyDesc")}</p>
                )}
                {snowball.consumerDebtsCount > 0 && snowball.totalDebtBase <= 0.005 && (
                  <p className="text-xs text-purple-100 mt-1 flex items-center gap-1.5">
                    <PartyPopper className="h-4 w-4" />
                    {t("debt.heroAllFreeDesc")}
                  </p>
                )}
                {snowball.stalled && (
                  <p className="text-xs text-amber-200 mt-1 flex items-center gap-1.5">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    {t("debt.heroStalledDesc")}
                  </p>
                )}
              </div>

              {snowball.monthsToDebtFree !== null &&
                snowball.monthsToDebtFree > 0 &&
                !snowball.stalled && (
                  <div className="flex flex-wrap gap-2">
                    <Badge className="bg-white/20 text-white border-0">
                      {t("debt.monthsAway", { count: snowball.monthsToDebtFree })}
                    </Badge>
                    {snowball.monthsSaved > 0 && (
                      <Badge className="bg-[#10B981] text-white border-0">
                        {t("debt.monthsSaved", { count: snowball.monthsSaved })}
                      </Badge>
                    )}
                  </div>
                )}
            </div>

            {snowball.consumerDebtsCount > 0 && (
              <div className="p-5 sm:p-6 space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-xs font-medium text-[var(--muted)]">{t("debt.totalDebt")}</p>
                    <p className="mt-1 font-display text-2xl font-bold text-[var(--text)] tabular-nums">
                      {formatCurrency(snowball.totalDebtBase, baseCurrency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-[var(--muted)]">
                      {t("debt.interestSaved")}
                    </p>
                    <p className="mt-1 font-display text-2xl font-bold text-[#10B981] tabular-nums">
                      {formatCurrency(snowball.interestSavedBase, baseCurrency)}
                    </p>
                    <p className="text-[11px] text-[var(--muted)]">{t("debt.vsMinimumsOnly")}</p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="h-3 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                    <div
                      className="h-full rounded-full bg-[#10B981] transition-all duration-500"
                      style={{ width: `${Math.min(100, Math.max(0, snowball.progressPct))}%` }}
                    />
                  </div>
                  <p className="text-xs font-semibold text-[var(--muted)] tabular-nums">
                    {t("debt.paidOffPct", { pct: Math.round(snowball.progressPct) })}
                  </p>
                </div>
              </div>
            )}
          </Card>

          {snowball.consumerDebtsCount > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Left Column: Focus Target #1 + Snowball Queue + Paid-Off */}
              <div className="lg:col-span-7 space-y-4">
                {snowball.focusTarget && (
                  <Card className="border-l-4 border-l-[#6D28D9] space-y-3.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <Badge variant="purple">
                          {t("debt.focusBadge", { rank: snowball.focusTarget.rank })}
                        </Badge>
                        <h2 className="font-display text-lg font-bold text-[var(--text)] mt-2 truncate">
                          {snowball.focusTarget.debt.name}
                        </h2>
                        <p className="text-xs text-[var(--muted)] tabular-nums mt-0.5">
                          {t("debt.balance")}{" "}
                          {formatCurrency(
                            snowball.focusTarget.debt.currentBalance,
                            snowball.focusTarget.debt.currency,
                            { showDecimals: true }
                          )}{" "}
                          ·{" "}
                          {snowball.focusTarget.debt.apr === 0
                            ? t("debt.zeroInterest")
                            : t("debt.aprShort", { apr: snowball.focusTarget.debt.apr })}
                        </p>
                      </div>
                      <CategoryIcon
                        icon={DEBT_TYPE_META[snowball.focusTarget.debt.type].icon}
                        color={DEBT_TYPE_META[snowball.focusTarget.debt.type].color}
                        size="lg"
                      />
                    </div>

                    <div className="rounded-2xl bg-[var(--surface-subtle)] p-3.5 space-y-1">
                      <p className="font-display text-sm sm:text-base font-bold text-[var(--text)] tabular-nums">
                        {t("debt.payThisMonth", {
                          amount: formatCurrency(
                            snowball.focusTarget.recommendedPaymentNative,
                            snowball.focusTarget.debt.currency
                          ),
                        })}
                      </p>
                      <p className="text-xs text-[var(--muted)] tabular-nums">
                        {snowball.focusTarget.extraAppliedBase > 0
                          ? t("debt.payBreakdown", {
                              min: formatCurrency(
                                snowball.focusTarget.debt.minimumPayment,
                                snowball.focusTarget.debt.currency
                              ),
                              extra: formatCurrency(
                                convertCurrency(
                                  snowball.focusTarget.extraAppliedBase,
                                  baseCurrency,
                                  snowball.focusTarget.debt.currency,
                                  activeRate
                                ),
                                snowball.focusTarget.debt.currency
                              ),
                            })
                          : t("debt.payMinOnly")}
                      </p>
                    </div>

                    {snowball.focusTarget.hasNegativeAmortization && (
                      <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10 p-2.5 text-xs text-amber-900 dark:text-amber-200">
                        <AlertTriangle className="h-4 w-4 shrink-0 text-[#F59E0B] mt-0.5" />
                        <p>
                          {t("debt.negAmortWarning", {
                            interest: formatCurrency(
                              snowball.focusTarget.monthlyInterestNative,
                              snowball.focusTarget.debt.currency,
                              { showDecimals: true }
                            ),
                          })}
                        </p>
                      </div>
                    )}

                    <Button
                      fullWidth
                      tooltip={t("btip.logDebtPayment")}
                      onClick={() =>
                        openLogPayment(
                          snowball.focusTarget!.debt,
                          snowball.focusTarget!.recommendedPaymentNative
                        )
                      }
                    >
                      {t("debt.logPayment")}
                    </Button>
                  </Card>
                )}

                {snowball.orderedDebts.length > 0 && (
                  <div className="space-y-3">
                    <div>
                      <h2 className="font-display text-base font-bold text-[var(--text)]">
                        {t("debt.queueTitle")}
                      </h2>
                      <p className="text-xs text-[var(--muted)]">{t("debt.queueSubtitle")}</p>
                    </div>

                    {snowball.orderedDebts.map((item) => {
                      const d = item.debt;
                      const meta = DEBT_TYPE_META[d.type];
                      return (
                        <Card key={d.id} className="space-y-3">
                          <div className="flex items-start gap-3">
                            <div className="relative">
                              <CategoryIcon icon={meta.icon} color={meta.color} size="md" />
                              <span className="absolute -left-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#6D28D9] text-[10px] font-bold text-white ring-2 ring-[var(--card)]">
                                {item.rank}
                              </span>
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <h3 className="font-display text-sm sm:text-base font-bold text-[var(--text)] truncate">
                                  {d.name}
                                </h3>
                                {d.currency !== baseCurrency && (
                                  <Badge variant="blue" className="text-[10px] py-0.5 px-2">
                                    {d.currency}
                                  </Badge>
                                )}
                                {d.dueDay && (
                                  <Badge variant="neutral" className="text-[10px] py-0.5 px-2">
                                    {t("debt.dueDayBadge", { day: d.dueDay })}
                                  </Badge>
                                )}
                              </div>
                              <p className="text-xs text-[var(--muted)] tabular-nums mt-0.5">
                                {formatCurrency(d.currentBalance, d.currency, {
                                  showDecimals: true,
                                })}{" "}
                                ·{" "}
                                {d.apr === 0
                                  ? t("debt.zeroInterest")
                                  : t("debt.aprShort", { apr: d.apr })}
                              </p>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <Tooltip text={t("btip.editDebt")}>
                                <button
                                  type="button"
                                  onClick={() => openEditDebt(d)}
                                  aria-label={t("btip.editDebt")}
                                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)] cursor-pointer"
                                >
                                  <Edit3 className="h-4 w-4" />
                                </button>
                              </Tooltip>
                              <Tooltip text={t("btip.deleteDebt")}>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteDebt(d)}
                                  aria-label={t("btip.deleteDebt")}
                                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-red-50 hover:text-[#EF4444] dark:hover:bg-red-500/15 cursor-pointer"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </Tooltip>
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                              <div
                                className="h-full rounded-full bg-[#10B981] transition-all"
                                style={{ width: `${item.progressPct}%` }}
                              />
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--muted)] tabular-nums">
                              <span>
                                {t("debt.minimumPayment")}:{" "}
                                {formatCurrency(d.minimumPayment, d.currency)}
                              </span>
                              {item.projectedPayoffYear && item.projectedPayoffMonth && (
                                <span className="font-semibold text-[#6D28D9] dark:text-purple-300">
                                  {t("debt.payoffEta", {
                                    date: formatShortMonthLabel(
                                      item.projectedPayoffYear,
                                      item.projectedPayoffMonth,
                                      language
                                    ),
                                  })}
                                </span>
                              )}
                            </div>
                          </div>

                          {item.hasNegativeAmortization && (
                            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10 p-2.5 text-xs text-amber-900 dark:text-amber-200">
                              <AlertTriangle className="h-4 w-4 shrink-0 text-[#F59E0B] mt-0.5" />
                              <p>
                                {t("debt.negAmortWarning", {
                                  interest: formatCurrency(item.monthlyInterestNative, d.currency, {
                                    showDecimals: true,
                                  }),
                                })}
                              </p>
                            </div>
                          )}

                          <Button
                            size="sm"
                            variant={item.rank === 1 ? "primary" : "secondary"}
                            fullWidth
                            tooltip={t("btip.logDebtPayment")}
                            onClick={() => openLogPayment(d, item.recommendedPaymentNative)}
                          >
                            {t("debt.logPayment")}
                          </Button>

                          {renderHistoryBlock(d)}
                        </Card>
                      );
                    })}
                  </div>
                )}

                {paidOffConsumerDebts.length > 0 && (
                  <div className="space-y-2.5 pt-2">
                    <h2 className="font-display text-sm font-bold text-[#10B981] flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4" />
                      {t("debt.paidOffSection")} ({paidOffConsumerDebts.length})
                    </h2>
                    {paidOffConsumerDebts.map((d) => (
                      <Card key={d.id} className="space-y-2.5 opacity-90">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-100 dark:bg-emerald-500/20 text-[#10B981]">
                              <CheckCircle2 className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="font-display text-sm font-bold text-[var(--text)] line-through decoration-[#10B981]/60 truncate">
                                {d.name}
                              </p>
                              <p className="text-[11px] text-[var(--muted)] tabular-nums">
                                {formatCurrency(d.originalBalance, d.currency)}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <Badge variant="green">{t("debt.paidOffBadge")}</Badge>
                            <Tooltip text={t("btip.deleteDebt")}>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteDebt(d)}
                                aria-label={t("btip.deleteDebt")}
                                className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-red-50 hover:text-[#EF4444] dark:hover:bg-red-500/15 cursor-pointer"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </Tooltip>
                          </div>
                        </div>
                        {renderHistoryBlock(d)}
                      </Card>
                    ))}
                  </div>
                )}
              </div>

              {/* Right Column: Extra Snowball Slider + Windfall + Chart + Milestones */}
              <div className="lg:col-span-5 space-y-4">
                {snowball.orderedDebts.length > 0 && (
                  <>
                    <Card className="space-y-3.5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="font-display text-base font-bold text-[var(--text)]">
                              {t("debt.extraTitle")}
                            </h2>
                            {hasUnsavedExtra ? (
                              <Badge variant="amber">{t("debt.extraUnsavedBadge")}</Badge>
                            ) : savedExtra > 0 ? (
                              <Badge variant="green">
                                <CheckCircle2 className="h-3 w-3" />
                                {t("debt.extraSavedBadge")}
                              </Badge>
                            ) : null}
                          </div>
                          <p className="text-xs text-[var(--muted)] mt-0.5">{t("debt.extraHint")}</p>
                        </div>
                        {snowball.monthsSaved > 0 && (
                          <Badge variant="green">
                            {t("debt.monthsSaved", { count: snowball.monthsSaved })}
                          </Badge>
                        )}
                      </div>

                      <div className="space-y-2">
                        <input
                          type="range"
                          min={0}
                          max={sliderMax}
                          step={sliderStep}
                          value={Math.min(sliderMax, draftExtra)}
                          onChange={(e) => applyDraftExtra(Number(e.target.value))}
                          aria-label={t("debt.extraTitle")}
                          className="w-full accent-[#6D28D9] cursor-pointer"
                        />
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-lg font-bold text-[#6D28D9] dark:text-purple-300 tabular-nums">
                            +{formatCurrency(draftExtra, baseCurrency)}{" "}
                            <span className="text-xs font-medium text-[var(--muted)]">
                              {t("debt.perMonth")}
                            </span>
                          </span>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={draftExtraInput}
                            placeholder="0"
                            onChange={(e) => {
                              const raw = e.target.value;
                              setDraftExtraInput(raw);
                              const parsed = Number(raw);
                              setDraftExtra(
                                raw.trim() === "" || !Number.isFinite(parsed)
                                  ? 0
                                  : round2(Math.max(0, parsed))
                              );
                              setExtraSaveError(null);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                void handleSaveExtra();
                              }
                            }}
                            aria-label={t("debt.extraTitle")}
                            className="w-28 min-h-[38px] rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 text-right text-sm font-semibold text-[var(--text)] tabular-nums focus:border-[#6D28D9] focus:outline-none"
                          />
                        </div>
                      </div>

                      <p className="text-xs text-[var(--muted)] tabular-nums">
                        {t("debt.monthlyOutflow", {
                          amount: formatCurrency(snowball.totalMonthlyOutflowBase, baseCurrency),
                        })}
                      </p>

                      {extraSaveError && (
                        <div
                          role="alert"
                          className="rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-3 py-2 text-xs font-medium text-red-700 dark:text-red-300"
                        >
                          {extraSaveError}
                        </div>
                      )}

                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          variant={hasUnsavedExtra ? "primary" : "outline"}
                          fullWidth
                          disabled={savingExtra}
                          onClick={handleSaveExtra}
                        >
                          <Save className="h-4 w-4" />
                          {savingExtra ? t("debt.savingExtraBtn") : t("debt.saveExtraBtn")}
                        </Button>
                        {hasUnsavedExtra && (
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={savingExtra}
                            onClick={() => applyDraftExtra(savedExtra)}
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            {t("debt.resetExtraBtn")}
                          </Button>
                        )}
                      </div>

                      {unallocatedSurplus > 0 && (
                        <Button
                          size="sm"
                          variant="outline"
                          fullWidth
                          tooltip={t("btip.useSurplus")}
                          onClick={() => applyDraftExtra(unallocatedSurplus)}
                        >
                          <Sparkles className="h-4 w-4 text-[#6D28D9]" />
                          {t("debt.useSurplusBtn", {
                            amount: formatCurrency(unallocatedSurplus, baseCurrency),
                          })}
                        </Button>
                      )}
                    </Card>

                    {/* Optional One-Time Windfall Simulator */}
                    <Card className="space-y-3">
                      <button
                        type="button"
                        onClick={() => setWindfallOpen((v) => !v)}
                        className="flex w-full items-center justify-between gap-2 text-left cursor-pointer"
                      >
                        <div>
                          <h3 className="font-display text-sm font-bold text-[var(--text)]">
                            {t("debt.windfallTitle")}
                          </h3>
                          <p className="text-xs text-[var(--muted)]">{t("debt.windfallSubtitle")}</p>
                        </div>
                        {windfallOpen ? (
                          <ChevronUp className="h-4 w-4 shrink-0 text-[var(--muted)]" />
                        ) : (
                          <ChevronDown className="h-4 w-4 shrink-0 text-[var(--muted)]" />
                        )}
                      </button>

                      {windfallOpen && (
                        <div className="space-y-3 pt-2 border-t border-[var(--border)]">
                          <AmountMathInput
                            id="debt-windfall-input"
                            label={t("debt.windfallLabel")}
                            value={windfallAmount}
                            onChange={setWindfallAmount}
                            currency={baseCurrency}
                            size="sm"
                          />
                          {windfallAmount > 0 && windfallSim && (
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-emerald-50 border border-emerald-200 dark:bg-emerald-500/15 dark:border-emerald-500/30 p-3 text-xs text-emerald-800 dark:text-emerald-200">
                              <span className="font-semibold tabular-nums">
                                {t("debt.windfallImpact", {
                                  interest: formatCurrency(windfallInterestSaved, baseCurrency),
                                  months: windfallMonthsSaved,
                                })}
                              </span>
                              <button
                                type="button"
                                onClick={() => setWindfallAmount(0)}
                                className="font-bold underline cursor-pointer"
                              >
                                {t("debt.windfallReset")}
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </Card>

                    {/* Burn-Down Area Chart */}
                    {snowball.timeline.length >= 2 && (
                      <Card className="space-y-3">
                        <div>
                          <h3 className="font-display text-base font-bold text-[var(--text)]">
                            {t("debt.chartTitle")}
                          </h3>
                          <p className="text-xs text-[var(--muted)]">{t("debt.chartSubtitle")}</p>
                        </div>
                        <DebtPayoffChart timeline={snowball.timeline} baseCurrency={baseCurrency} />
                        <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--muted)]">
                          <span className="flex items-center gap-1.5">
                            <span className="h-2.5 w-2.5 rounded-full bg-[#6D28D9]" />
                            {t("debt.chartSnowball")}
                          </span>
                          <span className="flex items-center gap-1.5">
                            <span className="h-0.5 w-4 border-t-2 border-dashed border-slate-400" />
                            {t("debt.chartMinimums")}
                          </span>
                        </div>
                      </Card>
                    )}

                    {/* Milestone Cascade Timeline */}
                    {snowball.milestones.length > 0 && (
                      <Card className="space-y-3">
                        <div>
                          <h3 className="font-display text-base font-bold text-[var(--text)]">
                            {t("debt.milestonesTitle")}
                          </h3>
                          <p className="text-xs text-[var(--muted)]">
                            {t("debt.milestonesSubtitle")}
                          </p>
                        </div>
                        <div className="space-y-2.5">
                          {snowball.milestones.map((ms) => (
                            <div
                              key={ms.debtId}
                              className="flex items-center justify-between gap-3 rounded-xl bg-[var(--surface-subtle)] px-3 py-2.5 text-xs"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#10B981]/15 text-[#10B981] font-bold">
                                  {ms.rank}
                                </span>
                                <div className="min-w-0">
                                  <p className="font-semibold text-[var(--text)] truncate">
                                    {ms.debtName}
                                  </p>
                                  <p className="text-[11px] text-[var(--muted)] tabular-nums">
                                    {t("debt.milestoneFreed", {
                                      amount: formatCurrency(ms.freedMinimumBase, baseCurrency),
                                    })}
                                  </p>
                                </div>
                              </div>
                              <Badge variant="purple">
                                {formatShortMonthLabel(ms.year, ms.month, language)}
                              </Badge>
                            </div>
                          ))}
                        </div>
                      </Card>
                    )}
                  </>
                )}
              </div>
            </div>
          )}

          {/* Strictly Separate Long-Term Mortgage Section */}
          {renderMortgageSection()}
        </>
      )}

      {/* Modals */}
      <DebtFormModal
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditingDebt(null);
        }}
        editingDebt={editingDebt}
        defaultType={formDefaultType}
      />

      <LogDebtPaymentModal
        open={Boolean(payDebt)}
        onClose={() => {
          setPayDebt(null);
          setPaySuggestedNative(undefined);
        }}
        debt={payDebt}
        suggestedAmountNative={paySuggestedNative}
      />

      <Modal
        open={Boolean(confirmDeleteDebt)}
        onClose={() => setConfirmDeleteDebt(null)}
        size="sm"
        title={t("debt.deleteDebtTitle")}
      >
        <div className="p-5 space-y-4">
          <p className="text-sm text-[var(--muted)] leading-relaxed">
            {t("debt.deleteDebtDesc", { name: confirmDeleteDebt?.name ?? "" })}
          </p>
          <div className="flex justify-end gap-2.5">
            <Button
              variant="secondary"
              tooltip={t("common.cancel")}
              onClick={() => setConfirmDeleteDebt(null)}
            >
              {t("common.cancel")}
            </Button>
            <Button
              variant="danger"
              tooltip={t("common.delete")}
              onClick={async () => {
                if (!confirmDeleteDebt) return;
                await deleteDebt(confirmDeleteDebt.id);
                setConfirmDeleteDebt(null);
              }}
            >
              {t("common.delete")}
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(confirmDeletePayment)}
        onClose={() => setConfirmDeletePayment(null)}
        size="sm"
        title={t("debt.deletePaymentTitle")}
      >
        <div className="p-5 space-y-4">
          <p className="text-sm text-[var(--muted)] leading-relaxed">
            {t("debt.deletePaymentDesc", {
              amount: confirmDeletePayment
                ? formatCurrency(
                    confirmDeletePayment.payment.amountOriginal,
                    confirmDeletePayment.payment.currency,
                    { showDecimals: true }
                  )
                : "",
              name: confirmDeletePayment?.debtName ?? "",
            })}
          </p>
          <div className="flex justify-end gap-2.5">
            <Button
              variant="secondary"
              tooltip={t("common.cancel")}
              onClick={() => setConfirmDeletePayment(null)}
            >
              {t("common.cancel")}
            </Button>
            <Button
              variant="danger"
              tooltip={t("btip.deleteDebtPayment")}
              onClick={async () => {
                if (!confirmDeletePayment) return;
                await deleteDebtPayment(confirmDeletePayment.payment.id);
                setConfirmDeletePayment(null);
              }}
            >
              {t("common.confirm")}
            </Button>
          </div>
        </div>
      </Modal>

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
    </div>
  );
}
