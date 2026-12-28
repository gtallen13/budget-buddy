"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Info, Link2 } from "lucide-react";
import type { Currency, Debt } from "@/types/models";
import { useBudgetStore } from "@/store/useBudgetStore";
import { useTranslation } from "@/lib/i18n/useTranslation";
import {
  sortCategoriesWithOtherLast,
} from "@/lib/engines/budgetEngine";
import { translateCategoryName, translatePaymentMethodName } from "@/lib/i18n/translations";
import { convertCurrency, formatCurrency, getExchangeRateForMonth } from "@/lib/engines/currency";
import { getDefaultCategoryIdForDebtType } from "@/lib/engines/debtEngine";
import { cn, getTodayDateOnly, round2 } from "@/lib/utils";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Input, Select, Textarea } from "@/components/ui/FormFields";
import { AmountMathInput } from "@/components/ui/AmountMathInput";

interface LogDebtPaymentModalProps {
  open: boolean;
  onClose: () => void;
  debt: Debt | null;
  suggestedAmountNative?: number;
}

export function LogDebtPaymentModal({
  open,
  onClose,
  debt,
  suggestedAmountNative,
}: LogDebtPaymentModalProps) {
  const workspace = useBudgetStore((s) => s.workspace);
  const activeYear = useBudgetStore((s) => s.activeYear);
  const activeMonth = useBudgetStore((s) => s.activeMonth);
  const logDebtPayment = useBudgetStore((s) => s.logDebtPayment);
  const { language, t } = useTranslation();

  const [amount, setAmount] = useState(0);
  const [currency, setCurrency] = useState<Currency>("HNL");
  const [date, setDate] = useState(getTodayDateOnly());
  const [linkToBudget, setLinkToBudget] = useState(true);
  const [categoryId, setCategoryId] = useState("");
  const [paymentMethodId, setPaymentMethodId] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !debt || !workspace) return;
    const defaultSuggested =
      suggestedAmountNative && suggestedAmountNative > 0
        ? suggestedAmountNative
        : debt.minimumPayment > 0
          ? Math.min(debt.currentBalance, debt.minimumPayment)
          : debt.currentBalance;
    setAmount(round2(defaultSuggested));
    setCurrency(debt.currency);
    setDate(getTodayDateOnly());
    setLinkToBudget(true);
    setCategoryId(getDefaultCategoryIdForDebtType(debt.type, workspace.categories) ?? "");
    const activePms = workspace.paymentMethods.filter((p) => !p.archived);
    const debitPm = activePms.find((p) => p.type === "debit");
    setPaymentMethodId(debitPm?.id ?? activePms[0]?.id ?? "");
    setNotes("");
  }, [open, debt, suggestedAmountNative, workspace]);

  if (!workspace || !debt) return null;

  const activeCategories = sortCategoriesWithOtherLast(
    workspace.categories.filter((c) => !c.archived && !c.isSystem)
  );
  const activePms = workspace.paymentMethods.filter((p) => !p.archived);

  const [yStr, mStr] = date.split("-");
  const rate = getExchangeRateForMonth(
    workspace.monthlyExchangeRates,
    Number(yStr) || activeYear,
    Number(mStr) || activeMonth
  );
  const appliedInDebtCurrency = convertCurrency(amount, currency, debt.currency, rate);
  const balanceAfter = round2(Math.max(0, debt.currentBalance - appliedInDebtCurrency));
  const willPayOff = amount > 0 && balanceAfter <= 0.005;

  const quickChips = [
    ...(suggestedAmountNative && suggestedAmountNative > 0
      ? [
          {
            label: `${t("debt.payChipSuggested")} (${formatCurrency(suggestedAmountNative, debt.currency)})`,
            amount: convertCurrency(suggestedAmountNative, debt.currency, currency, rate),
          },
        ]
      : []),
    ...(debt.minimumPayment > 0 && Math.abs(debt.minimumPayment - (suggestedAmountNative ?? 0)) > 0.5
      ? [
          {
            label: `${t("debt.payChipMin")} (${formatCurrency(debt.minimumPayment, debt.currency)})`,
            amount: convertCurrency(debt.minimumPayment, debt.currency, currency, rate),
          },
        ]
      : []),
    {
      label: `${t("debt.payChipFull")} (${formatCurrency(debt.currentBalance, debt.currency)})`,
      amount: convertCurrency(debt.currentBalance, debt.currency, currency, rate),
    },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (amount <= 0 || saving) return;
    setSaving(true);
    try {
      await logDebtPayment({
        debtId: debt.id,
        amountOriginal: amount,
        currency,
        date,
        linkToBudget,
        categoryId: linkToBudget ? categoryId || undefined : undefined,
        paymentMethodId: linkToBudget ? paymentMethodId || undefined : undefined,
        notes: notes.trim() || undefined,
        descriptionPrefix: t("debt.txPrefix"),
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
      size="md"
      title={t("debt.payTitle")}
      subtitle={t("debt.paySubtitle", {
        name: debt.name,
        balance: formatCurrency(debt.currentBalance, debt.currency, { showDecimals: true }),
      })}
    >
      <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-medium text-[var(--text)]">{t("common.currency")}</p>
          <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5">
            {(["HNL", "USD"] as Currency[]).map((cur) => (
              <button
                key={cur}
                type="button"
                onClick={() => {
                  if (cur === currency) return;
                  setAmount(convertCurrency(amount, currency, cur, rate));
                  setCurrency(cur);
                }}
                className={cn(
                  "rounded-lg px-3 py-1 text-xs font-semibold transition-colors cursor-pointer",
                  currency === cur
                    ? "bg-[#6D28D9] text-white"
                    : "text-[var(--muted)] hover:text-[var(--text)]"
                )}
              >
                {cur === "HNL" ? "L. HNL" : "$ USD"}
              </button>
            ))}
          </div>
        </div>

        <AmountMathInput
          id="debt-pay-amount"
          label={t("common.amount")}
          value={amount}
          onChange={setAmount}
          currency={currency}
          size="hero"
          quickChips={quickChips}
        />

        <div
          className={cn(
            "flex items-center gap-2 rounded-2xl px-3.5 py-2.5 text-xs font-semibold tabular-nums",
            willPayOff
              ? "bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30"
              : "bg-[var(--surface-subtle)] text-[var(--text)] border border-[var(--border)]"
          )}
        >
          {willPayOff ? (
            <>
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#10B981]" />
              <span>{t("debt.payZeroPreview", { name: debt.name })}</span>
            </>
          ) : (
            <span>
              {t("debt.payAfterPreview", {
                amount: formatCurrency(balanceAfter, debt.currency, { showDecimals: true }),
              })}
            </span>
          )}
        </div>

        <Input
          id="debt-pay-date"
          type="date"
          label={t("common.date")}
          value={date}
          onChange={(e) => setDate(e.target.value)}
          required
        />

        {/* Linked Budget Transaction section */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)]/60 p-3.5 space-y-3">
          <label className="flex items-start gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={linkToBudget}
              onChange={(e) => setLinkToBudget(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#6D28D9] accent-[#6D28D9] cursor-pointer"
            />
            <span className="min-w-0">
              <span className="flex items-center gap-1.5 text-sm font-semibold text-[var(--text)]">
                <Link2 className="h-3.5 w-3.5 text-[#6D28D9] shrink-0" />
                {t("debt.payLinkLabel")}
              </span>
              <span className="mt-0.5 flex items-start gap-1 text-[11px] text-[var(--muted)] leading-relaxed">
                <Info className="h-3 w-3 shrink-0 mt-0.5" />
                {t("debt.payLinkHint")}
              </span>
            </span>
          </label>

          {linkToBudget && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <Select
                id="debt-pay-category"
                label={t("common.category")}
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
              >
                {activeCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {translateCategoryName(cat.name, language)}
                  </option>
                ))}
              </Select>
              <Select
                id="debt-pay-pm"
                label={t("common.paymentMethod")}
                value={paymentMethodId}
                onChange={(e) => setPaymentMethodId(e.target.value)}
              >
                {activePms.map((pm) => (
                  <option key={pm.id} value={pm.id}>
                    {translatePaymentMethodName(pm.name, language)}
                  </option>
                ))}
              </Select>
            </div>
          )}
        </div>

        <Textarea
          id="debt-pay-notes"
          label={t("common.notesOptional")}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-[var(--border)]">
          <Button type="button" variant="secondary" tooltip={t("common.cancel")} onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button
            type="submit"
            variant={willPayOff ? "success" : "primary"}
            disabled={amount <= 0 || saving}
            tooltip={t("btip.logDebtPayment")}
          >
            {t("debt.payConfirm")}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
