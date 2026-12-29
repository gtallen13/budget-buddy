"use client";

import { useEffect, useState } from "react";
import { ArrowLeftRight, Calendar, FileText, Trash2 } from "lucide-react";
import type { Currency, TransactionType } from "@/types/models";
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
  isSavingsCategory,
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

  const [type, setType] = useState<TransactionType>("expense");
  const [amountStr, setAmountStr] = useState("");
  const [currency, setCurrency] = useState<Currency>("HNL");
  const [categoryId, setCategoryId] = useState("");
  const [paymentMethodId, setPaymentMethodId] = useState("");
  const [goalId, setGoalId] = useState("");
  const [sourceName, setSourceName] = useState("");
  const [date, setDate] = useState("");
  const [description, setDescription] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!quickAddModal.open || !workspace) return;
    setError(null);
    const allActive = sortCategoriesWithOtherLast(
      workspace.categories.filter((c) => !c.archived && !isUnallocatedCategory(c))
    );
    const expenseCats = allActive.filter((c) => !isSavingsCategory(c));
    const savingsCats = allActive.filter((c) => isSavingsCategory(c));

    if (editing) {
      const catMap = new Map(workspace.categories.map((c) => [c.id, c]));
      const effType: TransactionType =
        editing.type === "income"
          ? "income"
          : editing.type === "savings" ||
              (editing.categoryId && isSavingsCategory(catMap.get(editing.categoryId)))
            ? "savings"
            : "expense";
      setType(effType);
      setAmountStr(String(editing.amountOriginal));
      setCurrency(editing.currency);
      setCategoryId(editing.categoryId ?? "");
      setPaymentMethodId(editing.paymentMethodId ?? "");
      setGoalId(editing.goalId ?? "");
      setSourceName(editing.sourceName ?? "");
      setDate(editing.date.slice(0, 10));
      setDescription(editing.description ?? "");
      setNotes(editing.notes ?? "");
    } else {
      const initType = quickAddModal.defaultType;
      const defaultCat =
        initType === "savings"
          ? savingsCats[0] ?? allActive[0]
          : expenseCats[0] ?? allActive[0];
      const defaultPm = workspace.paymentMethods.find((p) => !p.archived);
      setType(initType);
      setAmountStr("");
      setCurrency(workspace.user.baseCurrency);
      setCategoryId(defaultCat?.id ?? "");
      setPaymentMethodId(defaultPm?.id ?? "");
      setGoalId(quickAddModal.defaultGoalId ?? "");
      setSourceName("");
      const defaultDate = workspace.isDemoData
        ? `${activeYear}-${String(activeMonth).padStart(2, "0")}-14`
        : getTodayDateOnly();
      setDate(defaultDate);
      setDescription("");
      setNotes("");
    }
  }, [
    quickAddModal.open,
    quickAddModal.defaultType,
    quickAddModal.defaultGoalId,
    editing,
    workspace,
    activeYear,
    activeMonth,
  ]);

  if (!workspace || !quickAddModal.open) return null;

  const allActiveCategories = sortCategoriesWithOtherLast(
    workspace.categories.filter((c) => !c.archived && !isUnallocatedCategory(c))
  );
  const expenseCategories = allActiveCategories.filter((c) => !isSavingsCategory(c));
  const savingsCategories = allActiveCategories.filter((c) => isSavingsCategory(c));
  const visibleCategories =
    type === "savings"
      ? savingsCategories.length > 0
        ? savingsCategories
        : allActiveCategories
      : expenseCategories.length > 0
        ? expenseCategories
        : allActiveCategories;

  const activeGoals = (workspace.savingsGoals ?? []).filter((g) => g.status === "active");
  const activePaymentMethods = workspace.paymentMethods.filter((p) => !p.archived);
  const activeRate = getExchangeRateForMonth(
    workspace.monthlyExchangeRates,
    Number(date.slice(0, 4)) || activeYear,
    Number(date.slice(5, 7)) || activeMonth
  );

  const amountNum = Number(amountStr) || 0;
  const otherCurrency: Currency = currency === "HNL" ? "USD" : "HNL";
  const convertedPreview = convertCurrency(amountNum, currency, otherCurrency, activeRate);

  const handleTypeSwitch = (nextType: TransactionType) => {
    setType(nextType);
    if (nextType === "expense") {
      if (!expenseCategories.some((c) => c.id === categoryId)) {
        setCategoryId(expenseCategories[0]?.id ?? allActiveCategories[0]?.id ?? "");
      }
      setGoalId("");
    } else if (nextType === "savings") {
      if (!savingsCategories.some((c) => c.id === categoryId)) {
        setCategoryId(savingsCategories[0]?.id ?? allActiveCategories[0]?.id ?? "");
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      setError(t("txm.errAmount"));
      return;
    }
    if ((type === "expense" || type === "savings") && !categoryId) {
      setError(t("txm.errCategory"));
      return;
    }
    const selectedGoal =
      type === "savings" && goalId ? activeGoals.find((g) => g.id === goalId) : undefined;
    const fallbackDesc =
      type === "income"
        ? t("common.income")
        : type === "savings"
          ? selectedGoal
            ? `${t("goals.txPrefix")}: ${selectedGoal.name}`
            : t("common.savings")
          : t("common.expense");

    if (editing) {
      await updateTransaction(editing.id, {
        type,
        amountOriginal: amountNum,
        currency,
        categoryId: type === "income" ? undefined : categoryId,
        paymentMethodId: type === "income" ? undefined : paymentMethodId,
        sourceName: type === "income" ? sourceName || description || t("common.income") : undefined,
        description: description.trim() || sourceName.trim() || fallbackDesc,
        notes: notes.trim(),
        date,
      });
    } else {
      await addTransaction({
        type,
        amountOriginal: amountNum,
        currency,
        categoryId: type === "income" ? undefined : categoryId,
        paymentMethodId: type === "income" ? undefined : paymentMethodId,
        sourceName: type === "income" ? sourceName || description || t("common.income") : undefined,
        description: description.trim() || sourceName.trim() || (selectedGoal ? `${t("goals.txPrefix")}: ${selectedGoal.name}` : undefined),
        notes: notes.trim(),
        date,
        goalId: type === "savings" && goalId ? goalId : undefined,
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
        <div className="grid grid-cols-3 rounded-2xl bg-[var(--surface-subtle)] p-1 gap-1">
          <Tooltip text={t("btip.txTypeExpense")} className="w-full">
            <button
              type="button"
              onClick={() => handleTypeSwitch("expense")}
              className={cn(
                "w-full min-h-[40px] rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer",
                type === "expense"
                  ? "bg-[#6D28D9] text-white shadow-sm"
                  : "text-[var(--muted)] hover:text-[var(--text)]"
              )}
            >
              {t("common.expense")}
            </button>
          </Tooltip>
          <Tooltip text={t("btip.txTypeSavings")} className="w-full">
            <button
              type="button"
              onClick={() => handleTypeSwitch("savings")}
              className={cn(
                "w-full min-h-[40px] rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer",
                type === "savings"
                  ? "bg-teal-600 text-white shadow-sm"
                  : "text-[var(--muted)] hover:text-[var(--text)]"
              )}
            >
              {t("common.savings")}
            </button>
          </Tooltip>
          <Tooltip text={t("btip.txTypeIncome")} className="w-full">
            <button
              type="button"
              onClick={() => handleTypeSwitch("income")}
              className={cn(
                "w-full min-h-[40px] rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer",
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

        {type === "expense" || type === "savings" ? (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Select
                label={type === "savings" ? t("goals.savingsCategoryLabel") : t("common.category")}
                tooltip={t("tip.txCategory")}
                id="tx-category"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
              >
                {visibleCategories.map((c) => (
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

            {type === "savings" && !editing && activeGoals.length > 0 && (
              <Select
                label={t("txm.linkGoalLabel")}
                id="tx-goal"
                value={goalId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setGoalId(nextId);
                  const chosen = activeGoals.find((g) => g.id === nextId);
                  if (chosen) {
                    if (chosen.categoryId && savingsCategories.some((c) => c.id === chosen.categoryId)) {
                      setCategoryId(chosen.categoryId);
                    }
                    if (!amountStr && chosen.contributionAmount && chosen.contributionAmount > 0) {
                      setAmountStr(String(chosen.contributionAmount));
                      setCurrency(chosen.currency);
                    }
                  }
                }}
              >
                <option value="">{t("txm.noGoalOption")}</option>
                {activeGoals.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} ({formatCurrency(g.currentBalance, g.currency)} /{" "}
                    {formatCurrency(g.targetAmount, g.currency)})
                  </option>
                ))}
              </Select>
            )}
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
                : type === "savings"
                  ? t("txm.descSavingsPlaceholder")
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
            variant={type === "income" || type === "savings" ? "success" : "primary"}
          >
            {editing
              ? t("common.saveChanges")
              : type === "income"
                ? t("txm.addIncomeBtn")
                : type === "savings"
                  ? t("txm.addSavingsBtn")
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
