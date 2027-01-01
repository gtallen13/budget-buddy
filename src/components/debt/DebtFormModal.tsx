"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Info } from "lucide-react";
import type { Currency, Debt, DebtType } from "@/types/models";
import { useBudgetStore } from "@/store/useBudgetStore";
import { useTranslation } from "@/lib/i18n/useTranslation";
import {
  aprToMonthlyRatePct,
  computeMonthlyInterest,
  CONSUMER_DEBT_TYPES,
  monthlyRateToApr,
} from "@/lib/engines/debtEngine";
import { formatCurrency } from "@/lib/engines/currency";
import { cn } from "@/lib/utils";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Input, Select, Textarea } from "@/components/ui/FormFields";
import { AmountMathInput } from "@/components/ui/AmountMathInput";

interface DebtFormModalProps {
  open: boolean;
  onClose: () => void;
  editingDebt?: Debt | null;
  defaultType?: DebtType;
}

export function DebtFormModal({
  open,
  onClose,
  editingDebt,
  defaultType = "credit_card",
}: DebtFormModalProps) {
  const workspace = useBudgetStore((s) => s.workspace);
  const addDebt = useBudgetStore((s) => s.addDebt);
  const updateDebt = useBudgetStore((s) => s.updateDebt);
  const { t } = useTranslation();

  const baseCurrency = workspace?.user.baseCurrency ?? "HNL";

  const [name, setName] = useState("");
  const [type, setType] = useState<DebtType>(defaultType);
  const [currency, setCurrency] = useState<Currency>(baseCurrency);
  const [currentBalance, setCurrentBalance] = useState(0);
  const [originalBalance, setOriginalBalance] = useState(0);
  const [originalTouched, setOriginalTouched] = useState(false);
  const [rateMode, setRateMode] = useState<"annual" | "monthly">("annual");
  const [rateInput, setRateInput] = useState("0");
  const [minimumPayment, setMinimumPayment] = useState(0);
  const [dueDay, setDueDay] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingDebt) {
      setName(editingDebt.name);
      setType(editingDebt.type);
      setCurrency(editingDebt.currency);
      setCurrentBalance(editingDebt.currentBalance);
      setOriginalBalance(editingDebt.originalBalance);
      setOriginalTouched(true);
      setRateMode("annual");
      setRateInput(String(editingDebt.apr));
      setMinimumPayment(editingDebt.minimumPayment);
      setDueDay(editingDebt.dueDay ? String(editingDebt.dueDay) : "");
      setNotes(editingDebt.notes ?? "");
    } else {
      setName("");
      setType(defaultType);
      setCurrency(baseCurrency);
      setCurrentBalance(0);
      setOriginalBalance(0);
      setOriginalTouched(false);
      setRateMode("annual");
      setRateInput("0");
      setMinimumPayment(0);
      setDueDay("");
      setNotes("");
    }
  }, [open, editingDebt, defaultType, baseCurrency]);

  const parsedRate = Number(rateInput);
  const safeRate = Number.isFinite(parsedRate) && parsedRate > 0 ? parsedRate : 0;
  const effectiveApr = rateMode === "annual" ? Math.min(200, safeRate) : monthlyRateToApr(safeRate);
  const previewMonthlyPct = aprToMonthlyRatePct(effectiveApr);
  const monthlyInterest = computeMonthlyInterest(currentBalance, effectiveApr);
  const showNegAmortWarning =
    currentBalance > 0 &&
    ((effectiveApr > 0 && minimumPayment > 0 && minimumPayment <= monthlyInterest) ||
      minimumPayment <= 0);

  const handleCurrentBalanceChange = (next: number) => {
    setCurrentBalance(next);
    if (!originalTouched && !editingDebt) {
      setOriginalBalance(next);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || saving) return;
    setSaving(true);
    try {
      const dueNum = dueDay.trim() ? Math.min(31, Math.max(1, Math.round(Number(dueDay)))) : undefined;
      const payload = {
        name: name.trim(),
        type,
        currency,
        currentBalance,
        originalBalance: originalBalance > 0 ? Math.max(originalBalance, currentBalance) : currentBalance,
        apr: effectiveApr,
        minimumPayment,
        dueDay: dueNum && Number.isFinite(dueNum) ? dueNum : undefined,
        notes: notes.trim() || undefined,
      };
      if (editingDebt) {
        await updateDebt(editingDebt.id, payload);
      } else {
        await addDebt(payload);
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const typeLabel = (dt: DebtType) => t(`debt.type_${dt}` as Parameters<typeof t>[0]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      title={editingDebt ? t("debt.editDebt") : t("debt.addDebt")}
      subtitle={type === "mortgage" ? t("debt.groupLongTerm") : t("debt.groupConsumer")}
    >
      <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4">
        <Input
          id="debt-name"
          label={t("debt.formName")}
          placeholder={t("debt.formNamePlaceholder")}
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <Select
            id="debt-type"
            label={t("debt.formType")}
            value={type}
            onChange={(e) => setType(e.target.value as DebtType)}
          >
            <optgroup label={t("debt.groupConsumer")}>
              {CONSUMER_DEBT_TYPES.map((dt) => (
                <option key={dt} value={dt}>
                  {typeLabel(dt)}
                </option>
              ))}
            </optgroup>
            <optgroup label={t("debt.groupLongTerm")}>
              <option value="mortgage">{typeLabel("mortgage")}</option>
            </optgroup>
          </Select>

          <div>
            <p className="mb-1.5 text-sm font-medium text-[var(--text)]">{t("common.currency")}</p>
            <div className="grid grid-cols-2 gap-1 rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] p-1 min-h-[44px]">
              {(["HNL", "USD"] as Currency[]).map((cur) => (
                <button
                  key={cur}
                  type="button"
                  onClick={() => setCurrency(cur)}
                  className={cn(
                    "rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer",
                    currency === cur
                      ? "bg-[#6D28D9] text-white shadow-sm"
                      : "text-[var(--muted)] hover:text-[var(--text)]"
                  )}
                >
                  {cur === "HNL" ? "L. HNL" : "$ USD"}
                </button>
              ))}
            </div>
          </div>
        </div>

        {type === "mortgage" && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/60 p-3 text-xs text-[var(--muted)]">
            <Info className="h-4 w-4 shrink-0 text-[#6D28D9] mt-0.5" />
            <p className="leading-relaxed">{t("debt.mortgageBanner")}</p>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <AmountMathInput
            id="debt-current-bal"
            label={t("debt.balance")}
            tooltip={t("tip.debtBalance")}
            value={currentBalance}
            onChange={handleCurrentBalanceChange}
            currency={currency}
            size="md"
          />
          <AmountMathInput
            id="debt-orig-bal"
            label={t("debt.originalBalance")}
            tooltip={t("tip.debtOriginalBalance")}
            value={originalBalance}
            onChange={(next) => {
              setOriginalTouched(true);
              setOriginalBalance(next);
            }}
            currency={currency}
            size="md"
          />
        </div>

        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)]/60 p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="debt-rate" className="text-sm font-medium text-[var(--text)]">
              {t("debt.aprLabel")}
            </label>
            <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--card)] p-0.5">
              {(["annual", "monthly"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    if (m === rateMode) return;
                    if (m === "monthly") {
                      setRateInput(String(aprToMonthlyRatePct(safeRate)));
                    } else {
                      setRateInput(String(monthlyRateToApr(safeRate)));
                    }
                    setRateMode(m);
                  }}
                  className={cn(
                    "rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer",
                    rateMode === m
                      ? "bg-[#6D28D9] text-white"
                      : "text-[var(--muted)] hover:text-[var(--text)]"
                  )}
                >
                  {m === "annual" ? t("debt.aprAnnual") : t("debt.aprMonthly")}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              id="debt-rate"
              type="number"
              inputMode="decimal"
              min="0"
              max={rateMode === "annual" ? 200 : 16.67}
              step="0.01"
              value={rateInput}
              onChange={(e) => setRateInput(e.target.value)}
              className="w-full min-h-[44px] rounded-2xl border border-[var(--border)] bg-[var(--card)] px-4 text-sm text-[var(--text)] tabular-nums focus:border-[#6D28D9] focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/20"
            />
            <span className="text-sm font-bold text-[var(--muted)] shrink-0 pr-1">%</span>
          </div>

          <p className="text-xs text-[var(--muted)] tabular-nums">
            {effectiveApr === 0
              ? t("debt.zeroInterest")
              : rateMode === "monthly"
                ? `${t("debt.convertedAprHint", { apr: effectiveApr })} · ${t("debt.estMonthlyInterest", { amount: formatCurrency(monthlyInterest, currency, { showDecimals: true }) })}`
                : `${t("debt.convertedMonthlyHint", { monthly: previewMonthlyPct })} · ${t("debt.estMonthlyInterest", { amount: formatCurrency(monthlyInterest, currency, { showDecimals: true }) })}`}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <AmountMathInput
            id="debt-min-payment"
            label={t("debt.minimumPayment")}
            value={minimumPayment}
            onChange={setMinimumPayment}
            currency={currency}
            size="md"
          />
          <Input
            id="debt-due-day"
            type="number"
            min="1"
            max="31"
            step="1"
            label={t("debt.dueDay")}
            placeholder="1–31"
            value={dueDay}
            onChange={(e) => setDueDay(e.target.value)}
          />
        </div>

        {showNegAmortWarning && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[#F59E0B] mt-0.5" />
            <p className="leading-relaxed">
              {t("debt.negAmortWarning", {
                interest: formatCurrency(monthlyInterest, currency, { showDecimals: true }),
              })}
            </p>
          </div>
        )}

        <Textarea
          id="debt-notes"
          label={t("common.notesOptional")}
          placeholder={t("debt.formNotesPlaceholder")}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-[var(--border)]">
          <Button type="button" variant="secondary" tooltip={t("common.cancel")} onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button
            type="submit"
            disabled={!name.trim() || saving}
            tooltip={t("common.saveChanges")}
          >
            {editingDebt ? t("common.saveChanges") : t("debt.addDebt")}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
