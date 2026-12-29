"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CalendarPlus, CheckCircle2, Edit3, Plus, Power, Trash2 } from "lucide-react";
import type { Currency, RecurringIncome } from "@/types/models";
import { useBudgetStore } from "@/store/useBudgetStore";
import { useTranslation } from "@/lib/i18n/useTranslation";
import {
  convertCurrency,
  formatCurrency,
  formatMonthLabel,
  getExchangeRateForMonth,
} from "@/lib/engines/currency";
import {
  computeIncomeBreakdown,
  getRecurringIncomeBreakdown,
} from "@/lib/engines/incomeDeductions";
import { round2 } from "@/lib/utils";
import {
  IncomeDeductionsEditor,
  deductionDraftsToModels,
  modelsToDeductionDrafts,
  type DeductionDraft,
} from "@/components/income/IncomeDeductionsEditor";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Input, Select } from "@/components/ui/FormFields";
import { AmountMathInput } from "@/components/ui/AmountMathInput";
import { Modal } from "@/components/ui/Modal";
import { EmptyState } from "@/components/ui/EmptyState";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { Tooltip } from "@/components/ui/Tooltip";

export default function RecurringIncomePage() {
  const workspace = useBudgetStore((s) => s.workspace);
  const activeYear = useBudgetStore((s) => s.activeYear);
  const activeMonth = useBudgetStore((s) => s.activeMonth);
  const addRecurringIncome = useBudgetStore((s) => s.addRecurringIncome);
  const updateRecurringIncome = useBudgetStore((s) => s.updateRecurringIncome);
  const deleteRecurringIncome = useBudgetStore((s) => s.deleteRecurringIncome);
  const toggleRecurringIncome = useBudgetStore((s) => s.toggleRecurringIncome);
  const logRecurringIncomeForMonth = useBudgetStore((s) => s.logRecurringIncomeForMonth);
  const { language, t } = useTranslation();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RecurringIncome | null>(null);
  const [sourceName, setSourceName] = useState("");
  const [grossAmount, setGrossAmount] = useState("");
  const [currency, setCurrency] = useState<Currency>("HNL");
  const [deductionDrafts, setDeductionDrafts] = useState<DeductionDraft[]>([]);

  if (!workspace) return null;

  const baseCurrency = workspace.user.baseCurrency;
  const activeRate = getExchangeRateForMonth(
    workspace.monthlyExchangeRates,
    activeYear,
    activeMonth
  );
  const monthPrefix = `${activeYear}-${String(activeMonth).padStart(2, "0")}`;
  const monthLabel = formatMonthLabel(activeYear, activeMonth, language);

  const loggedIdsThisMonth = new Set(
    workspace.transactions
      .filter((tx) => tx.type === "income" && Boolean(tx.recurringIncomeId) && tx.date.startsWith(monthPrefix))
      .map((tx) => tx.recurringIncomeId)
      .filter(Boolean)
  );
  const activeSources = workspace.recurringIncome.filter((r) => r.active);
  const activeCount = activeSources.length;
  const pausedCount = workspace.recurringIncome.length - activeCount;

  const expectedNetMonthlyTotal = round2(
    activeSources.reduce((sum, r) => {
      const breakdown = getRecurringIncomeBreakdown(r);
      return sum + convertCurrency(breakdown.netAmount, r.currency, baseCurrency, activeRate);
    }, 0)
  );
  const expectedGrossMonthlyTotal = round2(
    activeSources.reduce((sum, r) => {
      const breakdown = getRecurringIncomeBreakdown(r);
      return sum + convertCurrency(breakdown.grossAmount, r.currency, baseCurrency, activeRate);
    }, 0)
  );
  const expectedDeductionsMonthlyTotal = round2(
    activeSources.reduce((sum, r) => {
      const breakdown = getRecurringIncomeBreakdown(r);
      return sum + convertCurrency(breakdown.totalDeductions, r.currency, baseCurrency, activeRate);
    }, 0)
  );

  const openCreate = () => {
    setEditing(null);
    setSourceName("");
    setGrossAmount("");
    setCurrency(baseCurrency);
    setDeductionDrafts([]);
    setModalOpen(true);
  };

  const openEdit = (rec: RecurringIncome) => {
    setEditing(rec);
    setSourceName(rec.sourceName);
    const breakdown = getRecurringIncomeBreakdown(rec);
    setGrossAmount(String(breakdown.grossAmount));
    setCurrency(rec.currency);
    setDeductionDrafts(modelsToDeductionDrafts(rec.deductions));
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const grossNum = Number(grossAmount);
    if (!sourceName.trim() || !Number.isFinite(grossNum) || grossNum <= 0) return;

    const cleanDeductions = deductionDraftsToModels(deductionDrafts);
    const hasDeductions = cleanDeductions.length > 0;
    const breakdown = computeIncomeBreakdown(grossNum, cleanDeductions);

    if (editing) {
      await updateRecurringIncome(editing.id, {
        sourceName: sourceName.trim(),
        expectedAmount: breakdown.netAmount,
        grossAmount: hasDeductions ? round2(grossNum) : undefined,
        deductions: hasDeductions ? cleanDeductions : undefined,
        currency,
      });
    } else {
      await addRecurringIncome({
        sourceName: sourceName.trim(),
        expectedAmount: breakdown.netAmount,
        ...(hasDeductions ? { grossAmount: round2(grossNum), deductions: cleanDeductions } : {}),
        currency,
        active: true,
      });
    }
    setModalOpen(false);
  };

  const parsedGross = Number(grossAmount);
  const modalGrossNum = Number.isFinite(parsedGross) && parsedGross > 0 ? parsedGross : 0;

  return (
    <div className="space-y-5 max-w-3xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Tooltip text={t("btip.backProfile")}>
            <Link
              href="/profile"
              aria-label={t("btip.backProfile")}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--surface-subtle)]"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Tooltip>
          <div>
            <h1 className="font-display text-2xl font-bold text-[var(--text)]">
              {t("ri.title")}
            </h1>
            <p className="text-xs text-[var(--muted)]">{t("ri.subtitle")}</p>
          </div>
        </div>
        <Button size="sm" variant="success" tooltip={t("btip.addRecInc")} onClick={openCreate}>
          <Plus className="h-4 w-4" />
          {t("ri.addBtn")}
        </Button>
      </div>

      {workspace.recurringIncome.length > 0 && (
        <Card className="border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/60 dark:bg-emerald-500/10 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-200">
              {t("ri.expectedNetTotal")}
            </p>
            <p className="font-display text-2xl font-bold text-[#10B981] tabular-nums mt-0.5">
              {formatCurrency(expectedNetMonthlyTotal, baseCurrency)}
            </p>
            {expectedDeductionsMonthlyTotal > 0 && (
              <p className="text-[11px] font-medium text-emerald-900/80 dark:text-emerald-200/80 tabular-nums mt-0.5">
                {t("ri.summaryGrossDed", {
                  gross: formatCurrency(expectedGrossMonthlyTotal, baseCurrency),
                  deductions: formatCurrency(expectedDeductionsMonthlyTotal, baseCurrency),
                })}
              </p>
            )}
            <p className="text-[11px] text-[var(--muted)] mt-0.5">
              {t("ri.summaryActivePaused", {
                active: activeCount,
                paused: pausedCount,
                logged: loggedIdsThisMonth.size,
                month: monthLabel,
              })}
            </p>
          </div>
        </Card>
      )}

      {workspace.recurringIncome.length === 0 ? (
        <EmptyState
          title={t("ri.emptyTitle")}
          description={t("ri.emptyDesc")}
          action={
            <Button variant="success" tooltip={t("btip.addRecInc")} onClick={openCreate}>
              {t("ri.emptyBtn")}
            </Button>
          }
        />
      ) : (
        <Card padding="none" className="divide-y divide-[var(--border)] overflow-hidden">
          {workspace.recurringIncome.map((rec) => {
            const isLogged = loggedIdsThisMonth.has(rec.id);
            const breakdown = getRecurringIncomeBreakdown(rec);
            const hasDeductions = breakdown.items.length > 0;
            return (
              <div
                key={rec.id}
                className={`flex flex-wrap items-center justify-between gap-3 px-5 py-4 ${
                  !rec.active ? "opacity-60" : ""
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <CategoryIcon icon="trending-up" color="#10B981" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-semibold text-[var(--text)]">
                        {rec.sourceName}
                      </p>
                      <Badge variant={rec.active ? "green" : "neutral"}>
                        {rec.active ? t("common.active") : t("common.paused")}
                      </Badge>
                      {hasDeductions && (
                        <Badge variant="purple">
                          {t("ri.deductionCount", { count: breakdown.items.length })}
                        </Badge>
                      )}
                      {isLogged && (
                        <Badge variant="blue">
                          <CheckCircle2 className="h-3 w-3" />
                          {t("ri.loggedForMonth")}
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-[var(--muted)] tabular-nums">
                      {formatCurrency(breakdown.netAmount, rec.currency)} {t("ri.perMonth")}
                      {hasDeductions ? ` (${t("ri.netTag")})` : ""}
                    </p>
                    {hasDeductions && (
                      <p className="text-[11px] text-[var(--muted)] tabular-nums">
                        {t("ri.deductionSummaryLine", {
                          gross: formatCurrency(breakdown.grossAmount, rec.currency),
                          deductions: formatCurrency(breakdown.totalDeductions, rec.currency),
                          count: breakdown.items.length,
                        })}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {rec.active && !isLogged && (
                    <Button
                      size="sm"
                      variant="secondary"
                      tooltip={t("btip.logIncomeNow")}
                      onClick={() => logRecurringIncomeForMonth(rec.id, activeYear, activeMonth)}
                    >
                      <CalendarPlus className="h-4 w-4 text-[#10B981]" />
                      <span className="hidden sm:inline">{t("ri.logForMonth", { month: monthLabel })}</span>
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    tooltip={t("btip.toggleActive")}
                    aria-label={t("btip.toggleActive")}
                    onClick={() => toggleRecurringIncome(rec.id)}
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
                    onClick={() => deleteRecurringIncome(rec.id)}
                  >
                    <Trash2 className="h-4 w-4 text-[#EF4444]" />
                  </Button>
                </div>
              </div>
            );
          })}
        </Card>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? t("ri.editTitle") : t("ri.addTitle")}
        size="md"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Input
            label={t("ri.sourceLabel")}
            id="ri-name"
            required
            placeholder={t("ri.sourcePlaceholder")}
            value={sourceName}
            onChange={(e) => setSourceName(e.target.value)}
          />
          <AmountMathInput
            label={t("ri.grossAmountLabel")}
            tooltip={t("ri.grossAmountHint")}
            id="ri-amt"
            size="md"
            currency={currency}
            value={modalGrossNum}
            onChange={(val) => setGrossAmount(val > 0 ? String(val) : "")}
          />
          <Select
            label={t("common.currency")}
            id="ri-cur"
            value={currency}
            onChange={(e) => setCurrency(e.target.value as Currency)}
          >
            <option value="HNL">HNL</option>
            <option value="USD">USD</option>
          </Select>

          <IncomeDeductionsEditor
            grossAmount={modalGrossNum}
            currency={currency}
            drafts={deductionDrafts}
            onChange={setDeductionDrafts}
          />

          <Button fullWidth variant="success" type="submit" tooltip={t("common.save")}>
            {editing ? t("common.saveChanges") : t("ri.addSourceBtn")}
          </Button>
        </form>
      </Modal>
    </div>
  );
}
