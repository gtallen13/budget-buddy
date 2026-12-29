"use client";

import { useEffect, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, CheckCircle2, Info, Link2 } from "lucide-react";
import type { Currency, SavingsGoal, SavingsGoalEntryType } from "@/types/models";
import { useBudgetStore } from "@/store/useBudgetStore";
import { useTranslation } from "@/lib/i18n/useTranslation";
import { isSavingsCategory, isUnallocatedCategory } from "@/lib/engines/budgetEngine";
import { getDefaultSavingsCategoryId } from "@/lib/engines/goalsEngine";
import { translateCategoryName, translatePaymentMethodName } from "@/lib/i18n/translations";
import { convertCurrency, formatCurrency, getExchangeRateForMonth } from "@/lib/engines/currency";
import { cn, getTodayDateOnly, round2 } from "@/lib/utils";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Input, Select, Textarea } from "@/components/ui/FormFields";
import { AmountMathInput } from "@/components/ui/AmountMathInput";

interface LogGoalActivityModalProps {
  open: boolean;
  onClose: () => void;
  goal: SavingsGoal | null;
  defaultType?: SavingsGoalEntryType;
}

export function LogGoalActivityModal({
  open,
  onClose,
  goal,
  defaultType = "deposit",
}: LogGoalActivityModalProps) {
  const workspace = useBudgetStore((s) => s.workspace);
  const activeYear = useBudgetStore((s) => s.activeYear);
  const activeMonth = useBudgetStore((s) => s.activeMonth);
  const logGoalActivity = useBudgetStore((s) => s.logGoalActivity);
  const { language, t } = useTranslation();

  const [entryType, setEntryType] = useState<SavingsGoalEntryType>(defaultType);
  const [amount, setAmount] = useState(0);
  const [currency, setCurrency] = useState<Currency>("HNL");
  const [date, setDate] = useState(getTodayDateOnly());
  const [linkToBudget, setLinkToBudget] = useState(true);
  const [categoryId, setCategoryId] = useState("");
  const [paymentMethodId, setPaymentMethodId] = useState("");
  const [markCompleted, setMarkCompleted] = useState(false);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !goal || !workspace) return;
    setEntryType(defaultType);
    const remaining = Math.max(0, round2(goal.targetAmount - goal.currentBalance));
    if (defaultType === "deposit") {
      const suggested =
        goal.contributionAmount && goal.contributionAmount > 0
          ? goal.contributionAmount
          : remaining > 0
            ? remaining
            : 0;
      setAmount(round2(suggested));
    } else {
      setAmount(round2(goal.currentBalance));
    }
    setCurrency(goal.currency);
    setDate(getTodayDateOnly());
    setLinkToBudget(true);
    setCategoryId(goal.categoryId ?? getDefaultSavingsCategoryId(workspace.categories) ?? "");
    const activePms = workspace.paymentMethods.filter((p) => !p.archived);
    const debitPm = activePms.find((p) => p.type === "debit");
    setPaymentMethodId(debitPm?.id ?? activePms[0]?.id ?? "");
    setMarkCompleted(false);
    setNotes("");
  }, [open, goal, defaultType, workspace]);

  if (!workspace || !goal) return null;

  const savingsCategories = workspace.categories.filter(
    (c) => !c.archived && !isUnallocatedCategory(c) && isSavingsCategory(c)
  );
  const activePms = workspace.paymentMethods.filter((p) => !p.archived);

  const [yStr, mStr] = date.split("-");
  const rate = getExchangeRateForMonth(
    workspace.monthlyExchangeRates,
    Number(yStr) || activeYear,
    Number(mStr) || activeMonth
  );
  const appliedInGoalCurrency = convertCurrency(amount, currency, goal.currency, rate);
  const remainingToTarget = round2(Math.max(0, goal.targetAmount - goal.currentBalance));
  const balanceAfter =
    entryType === "deposit"
      ? round2(goal.currentBalance + appliedInGoalCurrency)
      : round2(Math.max(0, goal.currentBalance - appliedInGoalCurrency));
  const willReachGoal =
    entryType === "deposit" &&
    amount > 0 &&
    goal.targetAmount > 0 &&
    balanceAfter >= goal.targetAmount - 0.005;

  const quickChips =
    entryType === "deposit"
      ? [
          ...(goal.contributionAmount && goal.contributionAmount > 0
            ? [
                {
                  label: `${t("goals.chipPlanned")} (${formatCurrency(goal.contributionAmount, goal.currency)})`,
                  amount: convertCurrency(goal.contributionAmount, goal.currency, currency, rate),
                },
              ]
            : []),
          ...(remainingToTarget > 0.01
            ? [
                {
                  label: `${t("goals.chipRemaining")} (${formatCurrency(remainingToTarget, goal.currency)})`,
                  amount: convertCurrency(remainingToTarget, goal.currency, currency, rate),
                },
              ]
            : []),
        ]
      : goal.currentBalance > 0
        ? [
            {
              label: `${t("goals.chipAllFunds")} (${formatCurrency(goal.currentBalance, goal.currency)})`,
              amount: convertCurrency(goal.currentBalance, goal.currency, currency, rate),
            },
          ]
        : [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (amount <= 0 || saving) return;
    setSaving(true);
    try {
      await logGoalActivity({
        goalId: goal.id,
        type: entryType,
        amountOriginal: amount,
        currency,
        date,
        linkToBudget: entryType === "deposit" ? linkToBudget : false,
        categoryId: entryType === "deposit" && linkToBudget ? categoryId || undefined : undefined,
        paymentMethodId:
          entryType === "deposit" && linkToBudget ? paymentMethodId || undefined : undefined,
        notes: notes.trim() || undefined,
        descriptionPrefix: t("goals.txPrefix"),
        markCompleted: entryType === "withdrawal" ? markCompleted : false,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={entryType === "deposit" ? t("goals.depositTitle") : t("goals.withdrawTitle")}
      subtitle={goal.name}
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Deposit / Withdraw Switch */}
        <div className="grid grid-cols-2 rounded-2xl bg-[var(--surface-subtle)] p-1">
          <button
            type="button"
            onClick={() => {
              setEntryType("deposit");
              if (goal.contributionAmount && goal.contributionAmount > 0) {
                setAmount(
                  convertCurrency(goal.contributionAmount, goal.currency, currency, rate)
                );
              }
            }}
            className={cn(
              "inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer",
              entryType === "deposit"
                ? "bg-[#10B981] text-white shadow-sm"
                : "text-[var(--muted)] hover:text-[var(--text)]"
            )}
          >
            <ArrowDownLeft className="h-3.5 w-3.5" />
            {t("goals.depositBtn")}
          </button>
          <button
            type="button"
            onClick={() => {
              setEntryType("withdrawal");
              setAmount(convertCurrency(goal.currentBalance, goal.currency, currency, rate));
            }}
            className={cn(
              "inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer",
              entryType === "withdrawal"
                ? "bg-[#6D28D9] text-white shadow-sm"
                : "text-[var(--muted)] hover:text-[var(--text)]"
            )}
          >
            <ArrowUpRight className="h-3.5 w-3.5" />
            {t("goals.withdrawBtn")}
          </button>
        </div>

        {/* Quick Amount Chips */}
        {quickChips.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {quickChips.map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={() => setAmount(round2(chip.amount))}
                className="rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-1 text-[11px] font-semibold text-[var(--text)] hover:border-[#10B981] transition-colors cursor-pointer"
              >
                {chip.label}
              </button>
            ))}
          </div>
        )}

        {/* Amount + Currency */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <AmountMathInput
              id="goal-activity-amount"
              label={t("common.amount")}
              currency={currency}
              value={amount}
              onChange={setAmount}
            />
          </div>
          <div>
            <p className="mb-1.5 text-sm font-medium text-[var(--text)]">{t("common.currency")}</p>
            <div className="grid grid-cols-2 gap-1 rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] p-1 min-h-[44px]">
              {(["HNL", "USD"] as Currency[]).map((cur) => (
                <button
                  key={cur}
                  type="button"
                  onClick={() => setCurrency(cur)}
                  className={cn(
                    "rounded-xl text-xs font-bold transition-all cursor-pointer",
                    currency === cur
                      ? "bg-[#6D28D9] text-white shadow-sm"
                      : "text-[var(--muted)] hover:text-[var(--text)]"
                  )}
                >
                  {cur}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Live Balance Preview */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)]/60 p-3.5 space-y-1.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[var(--muted)]">{t("goals.balanceBefore")}</span>
            <span className="font-semibold text-[var(--text)] tabular-nums">
              {formatCurrency(goal.currentBalance, goal.currency)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[var(--muted)]">{t("goals.balanceAfter")}</span>
            <span
              className={cn(
                "font-display text-sm font-bold tabular-nums",
                entryType === "deposit" ? "text-[#10B981]" : "text-[#6D28D9] dark:text-purple-300"
              )}
            >
              {formatCurrency(balanceAfter, goal.currency)} /{" "}
              {formatCurrency(goal.targetAmount, goal.currency)}
            </span>
          </div>
          {currency !== goal.currency && amount > 0 && (
            <p className="text-[11px] text-[var(--muted)] tabular-nums">
              {t("goals.convertedPreview", {
                amount: formatCurrency(appliedInGoalCurrency, goal.currency, { showDecimals: true }),
                rate: rate.toFixed(2),
              })}
            </p>
          )}
          {willReachGoal && (
            <p className="flex items-center gap-1.5 pt-1 font-semibold text-[#10B981]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {t("goals.willReachCelebration")}
            </p>
          )}
        </div>

        <Input
          id="goal-activity-date"
          label={t("common.date")}
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          required
        />

        {/* Deposit: Link to this month's budget (Savings transaction, never Expense) */}
        {entryType === "deposit" ? (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-3.5 space-y-3">
            <label className="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={linkToBudget}
                onChange={(e) => setLinkToBudget(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-[#10B981] cursor-pointer"
              />
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 text-sm font-semibold text-[var(--text)]">
                  <Link2 className="h-3.5 w-3.5 text-[#10B981]" />
                  {t("goals.linkToBudgetLabel")}
                </span>
                <span className="block mt-0.5 text-xs text-[var(--muted)] leading-relaxed">
                  {t("goals.linkToBudgetHint")}
                </span>
              </span>
            </label>

            {linkToBudget && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                {savingsCategories.length > 0 && (
                  <Select
                    id="goal-activity-cat"
                    label={t("goals.savingsCategoryLabel")}
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                  >
                    {savingsCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {translateCategoryName(c.name, language)}
                      </option>
                    ))}
                  </Select>
                )}
                {activePms.length > 0 && (
                  <Select
                    id="goal-activity-pm"
                    label={t("common.paymentMethod")}
                    value={paymentMethodId}
                    onChange={(e) => setPaymentMethodId(e.target.value)}
                  >
                    {activePms.map((p) => (
                      <option key={p.id} value={p.id}>
                        {translatePaymentMethodName(p.name, language)} ({p.currency})
                      </option>
                    ))}
                  </Select>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-2xl border border-purple-200 dark:border-purple-500/30 bg-purple-50/70 dark:bg-purple-500/10 p-3.5 space-y-3">
            <p className="flex items-start gap-2 text-xs text-purple-900 dark:text-purple-200 leading-relaxed">
              <Info className="h-4 w-4 shrink-0 mt-0.5 text-[#6D28D9] dark:text-purple-300" />
              <span>{t("goals.withdrawNoExpenseNote")}</span>
            </p>
            <label className="flex items-center gap-2 cursor-pointer select-none text-xs font-semibold text-[var(--text)]">
              <input
                type="checkbox"
                checked={markCompleted}
                onChange={(e) => setMarkCompleted(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 accent-[#6D28D9] cursor-pointer"
              />
              <span>{t("goals.markCompletedOnWithdraw")}</span>
            </label>
          </div>
        )}

        <Textarea
          id="goal-activity-notes"
          label={t("common.notes")}
          placeholder={t("goals.activityNotesPlaceholder")}
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />

        <div className="flex items-center gap-2.5 pt-1">
          <Button type="button" variant="secondary" fullWidth onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button
            type="submit"
            variant={entryType === "deposit" ? "success" : "primary"}
            fullWidth
            disabled={saving || amount <= 0}
          >
            {entryType === "deposit" ? t("goals.confirmDepositBtn") : t("goals.confirmWithdrawBtn")}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
