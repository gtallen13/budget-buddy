"use client";

import { useEffect, useState } from "react";
import { ArrowLeftRight, Calendar, FileText, Trash2 } from "lucide-react";
import type { Currency } from "@/types/models";
import { useBudgetStore } from "@/store/useBudgetStore";
import { useTranslation } from "@/lib/i18n/useTranslation";
import {
  translateCategoryName,
  translatePaymentMethodName,
} from "@/lib/i18n/translations";
import {
  convertCurrency,
  formatCurrency,
  getExchangeRateForMonth,
} from "@/lib/engines/currency";
import {
  isUnallocatedCategory,
  sortCategoriesWithOtherLast,
} from "@/lib/engines/budgetEngine";
import { getTodayDateOnly, cn } from "@/lib/utils";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Input, Select, Textarea } from "@/components/ui/FormFields";
import { AmountMathInput } from "@/components/ui/AmountMathInput";
import { HelpTip } from "@/components/ui/HelpTip";
import { Tooltip } from "@/components/ui/Tooltip";

export function TransactionFormModal() {
  const workspace = useBudgetStore((s) => s.workspace);
  const activeYear = useBudgetStore((s) => s.activeYear);
  const activeMonth = useBudgetStore((s) => s.activeMonth);
  const quickAddModal = useBudgetStore((s) => s.quickAddModal);
  const closeQuickAdd = useBudgetStore((s) => s.closeQuickAdd);
  const addTransaction = useBudgetStore((s) => s.addTransaction);
  const updateTransaction = useBudgetStore((s) => s.updateTransaction);
  const deleteTransaction = useBudgetStore((s) => s.deleteTransaction);
  const { language, t } = useTranslation();

  const editing = quickAddModal.editingTransaction;

  const [type, setType] = useState<"expense" | "income">("expense");
  const [amountStr, setAmountStr] = useState("");
  const [currency, setCurrency] = useState<Currency>("HNL");
  const [categoryId, setCategoryId] = useState("");
  const [paymentMethodId, setPaymentMethodId] = useState("");
  const [sourceName, setSourceName] = useState("");
  const [date, setDate] = useState("");
  const [description, setDescription] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!quickAddModal.open || !workspace) return;
    setError(null);
    if (editing) {
      setType(editing.type);
      setAmountStr(String(editing.amountOriginal));
      setCurrency(editing.currency);
      setCategoryId(editing.categoryId ?? "");
      setPaymentMethodId(editing.paymentMethodId ?? "");
      setSourceName(editing.sourceName ?? "");
      setDate(editing.date.slice(0, 10));
      setDescription(editing.description ?? "");
      setNotes(editing.notes ?? "");
    } else {
      const defaultCat = workspace.categories.find(
        (c) => !c.archived && !isUnallocatedCategory(c)
      );
      const defaultPm = workspace.paymentMethods.find((p) => !p.archived);
      setType(quickAddModal.defaultType);
      setAmountStr("");
      setCurrency(workspace.user.baseCurrency);
      setCategoryId(defaultCat?.id ?? "");
      setPaymentMethodId(defaultPm?.id ?? "");
      setSourceName("");
      const defaultDate = workspace.isDemoData
        ? `${activeYear}-${String(activeMonth).padStart(2, "0")}-14`
        : getTodayDateOnly();
      setDate(defaultDate);
      setDescription("");
      setNotes("");
    }
  }, [quickAddModal.open, quickAddModal.defaultType, editing, workspace, activeYear, activeMonth]);

  if (!workspace || !quickAddModal.open) return null;

  const activeCategories = sortCategoriesWithOtherLast(
    workspace.categories.filter((c) => !c.archived && !isUnallocatedCategory(c))
  );
  const activePaymentMethods = workspace.paymentMethods.filter((p) => !p.archived);
  const activeRate = getExchangeRateForMonth(
    workspace.monthlyExchangeRates,
    Number(date.slice(0, 4)) || activeYear,
    Number(date.slice(5, 7)) || activeMonth
  );

  const amountNum = Number(amountStr) || 0;
  const otherCurrency: Currency = currency === "HNL" ? "USD" : "HNL";
  const convertedPreview = convertCurrency(amountNum, currency, otherCurrency, activeRate);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      setError(t("txm.errAmount"));
      return;
    }
    if (type === "expense" && !categoryId) {
      setError(t("txm.errCategory"));
      return;
    }
    if (editing) {
      await updateTransaction(editing.id, {
        type,
        amountOriginal: amountNum,
        currency,
        categoryId: type === "expense" ? categoryId : undefined,
        paymentMethodId: type === "expense" ? paymentMethodId : undefined,
        sourceName: type === "income" ? sourceName || description || t("common.income") : undefined,
        description:
          description.trim() ||
          sourceName.trim() ||
          (type === "income" ? t("common.income") : t("common.expense")),
        notes: notes.trim(),
        date,
      });
    } else {
      await addTransaction({
        type,
        amountOriginal: amountNum,
        currency,
        categoryId: type === "expense" ? categoryId : undefined,
        paymentMethodId: type === "expense" ? paymentMethodId : undefined,
        sourceName: type === "income" ? sourceName || description || t("common.income") : undefined,
        description: description.trim() || sourceName.trim(),
        notes: notes.trim(),
        date,
      });
    }
    closeQuickAdd();
  };

  const handleDelete = async () => {
    if (!editing) return;
    await deleteTransaction(editing.id);
    closeQuickAdd();
  };

  return (
    <Modal
      open={quickAddModal.open}
      onClose={closeQuickAdd}
      title={editing ? t("txm.editTitle") : t("txm.addTitle")}
      subtitle={t("txm.rateSubtitle", { rate: activeRate.toFixed(2) })}
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 rounded-2xl bg-[var(--surface-subtle)] p-1">
          <Tooltip text={t("btip.txTypeExpense")} className="w-full">
            <button
              type="button"
              onClick={() => setType("expense")}
              className={cn(
                "w-full min-h-[40px] rounded-xl text-sm font-semibold transition-all cursor-pointer",
                type === "expense"
                  ? "bg-[#6D28D9] text-white shadow-sm"
                  : "text-[var(--muted)] hover:text-[var(--text)]"
              )}
            >
              {t("common.expense")}
            </button>
          </Tooltip>
          <Tooltip text={t("btip.txTypeIncome")} className="w-full">
            <button
              type="button"
              onClick={() => setType("income")}
              className={cn(
                "w-full min-h-[40px] rounded-xl text-sm font-semibold transition-all cursor-pointer",
                type === "income"
                  ? "bg-[#10B981] text-white shadow-sm"
                  : "text-[var(--muted)] hover:text-[var(--text)]"
              )}
            >
              {t("common.income")}
            </button>
          </Tooltip>
        </div>

        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)]/50 p-4 text-center space-y-2">
          <label htmlFor="tx-amount" className="block text-xs font-medium text-[var(--muted)]">
            {t("txm.enterAmount")}
          </label>
          <AmountMathInput
            id="tx-amount"
            size="hero"
            autoFocus
            currency={currency}
            value={Number(amountStr) || 0}
            onChange={(val) => {
              setAmountStr(val > 0 ? String(val) : "");
              setError(null);
            }}
          />

          <div className="pt-1 flex flex-wrap items-center justify-center gap-2">
            <Tooltip text={t("btip.currencyBtn")}>
              <div className="inline-flex rounded-full border border-[var(--border)] bg-[var(--card)] p-0.5">
                {(["HNL", "USD"] as Currency[]).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCurrency(c)}
                    className={cn(
                      "rounded-full px-3 py-1 text-xs font-semibold transition-colors cursor-pointer",
                      currency === c
                        ? c === "HNL"
                          ? "bg-[#10B981] text-white"
                          : "bg-[#6D28D9] text-white"
                        : "text-[var(--muted)]"
                    )}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </Tooltip>
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--card)] border border-[var(--border)] px-3 py-1 text-xs font-medium text-[var(--muted)] tabular-nums">
              <ArrowLeftRight className="h-3 w-3 shrink-0" />
              {formatCurrency(convertedPreview, otherCurrency, { showDecimals: true })}
            </span>
            <HelpTip text={t("tip.currencyConvert")} align="right" />
          </div>
          <p className="text-[11px] leading-snug text-[var(--muted)] pt-0.5 break-words">
            {t("tip.currencyConvert")}
          </p>
        </div>

        {type === "expense" ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Select
              label={t("common.category")}
              tooltip={t("tip.txCategory")}
              id="tx-category"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              {activeCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {translateCategoryName(c.name, language)}
                </option>
              ))}
            </Select>
            <Select
              label={t("common.paymentMethod")}
              tooltip={t("tip.txPayment")}
              id="tx-pm"
              value={paymentMethodId}
              onChange={(e) => setPaymentMethodId(e.target.value)}
            >
              {activePaymentMethods.map((p) => (
                <option key={p.id} value={p.id}>
                  {translatePaymentMethodName(p.name, language)}
                </option>
              ))}
            </Select>
          </div>
        ) : (
          <div className="space-y-2">
            <Input
              label={t("txm.incomeSource")}
              tooltip={t("tip.txSource")}
              id="tx-source"
              placeholder={t("txm.incomeSourcePlaceholder")}
              value={sourceName}
              onChange={(e) => setSourceName(e.target.value)}
            />
            {workspace.recurringIncome.filter((r) => r.active).length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {workspace.recurringIncome
                  .filter((r) => r.active)
                  .map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        setSourceName(r.sourceName);
                        setAmountStr(String(r.expectedAmount));
                        setCurrency(r.currency);
                      }}
                      className="rounded-full bg-emerald-100 dark:bg-emerald-500/20 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 cursor-pointer"
                    >
                      + {r.sourceName} ({formatCurrency(r.expectedAmount, r.currency)})
                    </button>
                  ))}
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <Input
            label={t("common.date")}
            tooltip={t("tip.txDate")}
            id="tx-date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
          />
          <Input
            label={t("common.description")}
            id="tx-desc"
            placeholder={
              type === "expense"
                ? t("txm.descExpensePlaceholder")
                : t("txm.descIncomePlaceholder")
            }
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <Textarea
          label={t("common.notesOptional")}
          hint={t("tip.txNotes")}
          id="tx-notes"
          placeholder={t("txm.notesPlaceholder")}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />

        {error && (
          <p className="rounded-xl bg-red-50 dark:bg-red-500/10 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400">
            {error}
          </p>
        )}

        <div className="flex items-center gap-3 pt-2">
          {editing && (
            <Button
              type="button"
              variant="danger"
              tooltip={t("btip.deleteTx")}
              onClick={handleDelete}
              aria-label={t("common.delete")}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          )}
          <Button
            type="submit"
            fullWidth
            size="lg"
            tooltip={editing ? t("common.saveChanges") : t("btip.addTx")}
            variant={type === "income" ? "success" : "primary"}
          >
            {editing
              ? t("common.saveChanges")
              : type === "income"
                ? t("txm.addIncomeBtn")
                : t("txm.addExpenseBtn")}
          </Button>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] text-[var(--muted)] pt-1 text-center">
          <span className="inline-flex items-center gap-1">
            <Calendar className="h-3 w-3" />{" "}
            {t("txm.storedIn", { currency: workspace.user.baseCurrency })}
          </span>
          <span className="inline-flex items-center gap-1">
            <FileText className="h-3 w-3" /> {t("txm.rateLocked")}
          </span>
        </div>
      </form>
    </Modal>
  );
}
