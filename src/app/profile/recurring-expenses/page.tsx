"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarPlus,
  CheckCircle2,
  Edit3,
  Plus,
  Power,
  Trash2,
} from "lucide-react";
import type { Currency, RecurringExpense, Transaction } from "@/types/models";
import { useBudgetStore } from "@/store/useBudgetStore";
import { useTranslation } from "@/lib/i18n/useTranslation";
import {
  translateCategoryName,
  translatePaymentMethodName,
} from "@/lib/i18n/translations";
import {
  isUnallocatedCategory,
  sortCategoriesWithOtherLast,
} from "@/lib/engines/budgetEngine";
import {
  convertCurrency,
  formatCurrency,
  formatMonthLabel,
  getExchangeRateForMonth,
} from "@/lib/engines/currency";
import { formatShortDate, round2 } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Input, Select } from "@/components/ui/FormFields";
import { AmountMathInput } from "@/components/ui/AmountMathInput";
import { Modal } from "@/components/ui/Modal";
import { EmptyState } from "@/components/ui/EmptyState";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { Tooltip } from "@/components/ui/Tooltip";

export default function RecurringExpensesPage() {
  const workspace = useBudgetStore((s) => s.workspace);
  const activeYear = useBudgetStore((s) => s.activeYear);
  const activeMonth = useBudgetStore((s) => s.activeMonth);
  const addRecurringExpense = useBudgetStore((s) => s.addRecurringExpense);
  const updateRecurringExpense = useBudgetStore((s) => s.updateRecurringExpense);
  const deleteRecurringExpense = useBudgetStore((s) => s.deleteRecurringExpense);
  const toggleRecurringExpense = useBudgetStore((s) => s.toggleRecurringExpense);
  const confirmRecurringTransaction = useBudgetStore((s) => s.confirmRecurringTransaction);
  const logRecurringExpenseForMonth = useBudgetStore((s) => s.logRecurringExpenseForMonth);
  const { language, t } = useTranslation();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RecurringExpense | null>(null);
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState<Currency>("HNL");
  const [categoryId, setCategoryId] = useState("");
  const [paymentMethodId, setPaymentMethodId] = useState("");
  const [dueDay, setDueDay] = useState("1");

  // Confirm actual amount modal for fluctuating bills
  const [confirmingTx, setConfirmingTx] = useState<Transaction | null>(null);
  const [actualAmount, setActualAmount] = useState<number>(0);

  if (!workspace) return null;

  const baseCurrency = workspace.user.baseCurrency;
  const activeRate = getExchangeRateForMonth(
    workspace.monthlyExchangeRates,
    activeYear,
    activeMonth
  );
  const activeCats = sortCategoriesWithOtherLast(
    workspace.categories.filter((c) => !c.archived && !isUnallocatedCategory(c))
  );
  const activePaymentMethods = workspace.paymentMethods.filter((p) => !p.archived);
  const catMap = new Map(workspace.categories.map((c) => [c.id, c]));
  const pmMap = new Map(workspace.paymentMethods.map((p) => [p.id, p]));
  const monthPrefix = `${activeYear}-${String(activeMonth).padStart(2, "0")}`;
  const monthLabel = formatMonthLabel(activeYear, activeMonth, language);

  const monthRecurringTxs = workspace.transactions.filter(
    (tx) =>
      tx.type === "expense" &&
      Boolean(tx.recurringExpenseId) &&
      tx.date.startsWith(monthPrefix)
  );
  const loggedIdsThisMonth = new Set(
    monthRecurringTxs.map((tx) => tx.recurringExpenseId).filter(Boolean)
  );

  const activeCount = workspace.recurringExpenses.filter((r) => r.active).length;
  const pausedCount = workspace.recurringExpenses.length - activeCount;
  const expectedMonthlyTotal = round2(
    workspace.recurringExpenses
      .filter((r) => r.active)
      .reduce(
        (sum, r) =>
          sum + convertCurrency(r.expectedAmount, r.currency, baseCurrency, activeRate),
        0
      )
  );

  const openCreate = () => {
    setEditing(null);
    setName("");
    setAmount("");
    setCurrency(baseCurrency);
    setCategoryId(activeCats[0]?.id ?? "");
    setPaymentMethodId(activePaymentMethods[0]?.id ?? "");
    setDueDay("1");
    setModalOpen(true);
  };

  const openEdit = (rec: RecurringExpense) => {
    setEditing(rec);
    setName(rec.name);
    setAmount(String(rec.expectedAmount));
    setCurrency(rec.currency);
    setCategoryId(rec.categoryId);
    setPaymentMethodId(rec.paymentMethodId ?? activePaymentMethods[0]?.id ?? "");
    setDueDay(String(rec.dueDay ?? 1));
    setModalOpen(true);
  };

  const openConfirmActual = (tx: Transaction) => {
    setConfirmingTx(tx);
    setActualAmount(tx.amountOriginal);
  };

  const handleConfirmActualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmingTx || actualAmount <= 0) return;
    await confirmRecurringTransaction(confirmingTx.id, actualAmount);
    setConfirmingTx(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    if (!name.trim() || !Number.isFinite(num) || num <= 0) return;
    const payload = {
      name: name.trim(),
      expectedAmount: num,
      currency,
      categoryId: categoryId || activeCats[0]?.id || "",
      paymentMethodId: paymentMethodId || undefined,
      dueDay: Math.min(31, Math.max(1, Number(dueDay) || 1)),
      active: editing ? editing.active : true,
    };
    if (editing) {
      await updateRecurringExpense(editing.id, payload);
    } else {
      await addRecurringExpense(payload);
    }
    setModalOpen(false);
  };

  return (
    <div className="space-y-5 max-w-3xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Tooltip text={t("btip.backProfile")}>
            <Link
              href="/profile"
              aria-label={t("btip.backProfile")}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--surface-subtle)]"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Tooltip>
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-bold text-[var(--text)]">
              {t("re.title")}
            </h1>
            <p className="text-xs text-[var(--muted)]">{t("re.subtitle")}</p>
          </div>
        </div>
        <Button size="sm" tooltip={t("btip.addRecExp")} onClick={openCreate}>
          <Plus className="h-4 w-4" />
          {t("re.addBtn")}
        </Button>
      </div>

      {/* Summary Banner */}
      {workspace.recurringExpenses.length > 0 && (
        <Card className="flex flex-wrap items-center justify-between gap-4 bg-gradient-to-r from-purple-50 to-white dark:from-purple-500/15 dark:to-[var(--card)] border-purple-200 dark:border-purple-500/30">
          <div>
            <p className="text-xs font-medium text-[var(--muted)]">{t("re.monthlyTotal")}</p>
            <p className="mt-0.5 font-display text-2xl font-bold text-[var(--text)] tabular-nums">
              {formatCurrency(expectedMonthlyTotal, baseCurrency)}
            </p>
          </div>
          <Badge variant="purple">
            {t("re.activeCount", { active: activeCount, paused: pausedCount })}
          </Badge>
        </Card>
      )}

      {/* Generated Bills for Selected Month */}
      {monthRecurringTxs.length > 0 && (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 className="font-display text-sm font-bold text-[var(--text)]">
              {t("re.generatedHeading")} · {monthLabel}
            </h2>
          </div>
          <div className="space-y-2.5">
            {monthRecurringTxs.map((tx) => {
              const cat = tx.categoryId ? catMap.get(tx.categoryId) : undefined;
              return (
                <div
                  key={tx.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)]/50 px-4 py-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <CategoryIcon
                      icon={cat?.icon ?? "repeat"}
                      color={cat?.color ?? "#6D28D9"}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--text)] truncate">
                        {tx.description}
                      </p>
                      <p className="text-xs text-[var(--muted)] tabular-nums">
                        {formatCurrency(tx.amountOriginal, tx.currency)} ·{" "}
                        {formatShortDate(tx.date, language)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      size="sm"
                      variant="outline"
                      tooltip={t("btip.editActualBill")}
                      onClick={() => openConfirmActual(tx)}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      {t("re.editActual")}
                    </Button>
                    {tx.recurringConfirmed ? (
                      <Badge variant="green">
                        <CheckCircle2 className="h-3 w-3" /> {t("common.confirmed")}
                      </Badge>
                    ) : (
                      <Button
                        size="sm"
                        variant="success"
                        tooltip={t("btip.confirmBill")}
                        onClick={() => confirmRecurringTransaction(tx.id)}
                      >
                        {t("common.confirm")}
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* Templates List */}
      {workspace.recurringExpenses.length === 0 ? (
        <EmptyState
          title={t("re.emptyTitle")}
          description={t("re.emptyDesc")}
          action={
            <Button tooltip={t("btip.addRecExp")} onClick={openCreate}>
              {t("re.emptyBtn")}
            </Button>
          }
        />
      ) : (
        <Card padding="none" className="divide-y divide-[var(--border)] overflow-hidden">
          {workspace.recurringExpenses.map((rec) => {
            const cat = catMap.get(rec.categoryId);
            const pm = rec.paymentMethodId ? pmMap.get(rec.paymentMethodId) : undefined;
            const isLogged = loggedIdsThisMonth.has(rec.id);
            return (
              <div
                key={rec.id}
                className={`flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-4 ${
                  !rec.active ? "opacity-60" : ""
                }`}
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <CategoryIcon icon={cat?.icon ?? "repeat"} color={cat?.color ?? "#6D28D9"} />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-semibold text-[var(--text)]">
                        {rec.name}
                      </p>
                      <Badge variant={rec.active ? "green" : "neutral"}>
                        {rec.active ? t("common.active") : t("common.paused")}
                      </Badge>
                      {rec.active && isLogged && (
                        <Badge variant="blue">{t("re.loggedThisMonth")}</Badge>
                      )}
                    </div>
                    <p className="text-xs text-[var(--muted)] tabular-nums mt-0.5 break-words">
                      {formatCurrency(rec.expectedAmount, rec.currency)} ·{" "}
                      {translateCategoryName(cat?.name ?? "Category", language)}
                      {pm ? ` · ${translatePaymentMethodName(pm.name, language)}` : ""} ·{" "}
                      {t("bud.wizDueDay", { day: rec.dueDay ?? 1 })}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {rec.active && !isLogged && (
                    <Button
                      size="sm"
                      variant="outline"
                      tooltip={t("btip.logBillNow")}
                      onClick={() => logRecurringExpenseForMonth(rec.id, activeYear, activeMonth)}
                    >
                      <CalendarPlus className="h-3.5 w-3.5 text-[#6D28D9]" />
                      <span className="hidden sm:inline">
                        {t("re.addToMonth", { month: monthLabel.split(" ")[0] })}
                      </span>
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    tooltip={t("btip.toggleActive")}
                    aria-label={t("btip.toggleActive")}
                    onClick={() => toggleRecurringExpense(rec.id)}
                  >
                    <Power className="h-4 w-4" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    tooltip={t("btip.editItem")}
                    aria-label={t("btip.editItem")}
                    onClick={() => openEdit(rec)}
                  >
                    <Edit3 className="h-4 w-4" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    tooltip={t("btip.deleteItem")}
                    aria-label={t("btip.deleteItem")}
                    onClick={() => deleteRecurringExpense(rec.id)}
                  >
                    <Trash2 className="h-4 w-4 text-[#EF4444]" />
                  </Button>
                </div>
              </div>
            );
          })}
        </Card>
      )}

      {/* Add / Edit Recurring Expense Modal (full-width calculator layout) */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? t("re.editTitle") : t("re.addTitle")}
        size="md"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Input
            label={t("re.nameLabel")}
            id="re-name"
            required
            placeholder={t("re.namePlaceholder")}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <AmountMathInput
            label={t("re.expectedAmount")}
            tooltip={t("tip.reAmount")}
            id="re-amt"
            size="md"
            currency={currency}
            value={Number(amount) || 0}
            onChange={(val) => setAmount(val > 0 ? String(val) : "")}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label={t("common.currency")}
              id="re-cur"
              value={currency}
              onChange={(e) => setCurrency(e.target.value as Currency)}
            >
              <option value="HNL">HNL</option>
              <option value="USD">USD</option>
            </Select>
            <Input
              label={t("re.dueDayLabel")}
              tooltip={t("tip.reDueDay")}
              id="re-day"
              type="number"
              min="1"
              max="31"
              value={dueDay}
              onChange={(e) => setDueDay(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label={t("common.category")}
              tooltip={t("tip.txCategory")}
              id="re-cat"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              {activeCats.map((c) => (
                <option key={c.id} value={c.id}>
                  {translateCategoryName(c.name, language)}
                </option>
              ))}
            </Select>
            <Select
              label={t("common.paymentMethod")}
              tooltip={t("tip.txPayment")}
              id="re-pm"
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
          <Button fullWidth type="submit" tooltip={t("common.save")}>
            {editing ? t("common.saveChanges") : t("re.createBtn")}
          </Button>
        </form>
      </Modal>

      {/* Edit Actual & Confirm Recurring Bill Modal */}
      <Modal
        open={Boolean(confirmingTx)}
        onClose={() => setConfirmingTx(null)}
        title={t("re.actualPromptTitle")}
        subtitle={
          confirmingTx
            ? `${confirmingTx.description ?? ""} · ${t("re.actualPromptSub")}`
            : undefined
        }
        size="md"
      >
        {confirmingTx && (
          <form onSubmit={handleConfirmActualSubmit} className="space-y-4">
            <AmountMathInput
              label={t("common.amount")}
              tooltip={t("tip.reAmount")}
              id="re-actual-amt"
              size="md"
              autoFocus
              currency={confirmingTx.currency}
              value={actualAmount}
              onChange={(val) => setActualAmount(val)}
            />
            <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-1">
              <Button
                type="button"
                variant="secondary"
                fullWidth
                tooltip={t("common.cancel")}
                onClick={() => setConfirmingTx(null)}
              >
                {t("common.cancel")}
              </Button>
              <Button
                type="submit"
                variant="success"
                fullWidth
                tooltip={t("btip.confirmBill")}
              >
                <CheckCircle2 className="h-4 w-4" />
                {t("common.confirm")}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
