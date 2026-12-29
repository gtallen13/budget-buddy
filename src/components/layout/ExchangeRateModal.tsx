"use client";

import { useEffect, useState } from "react";
import { ArrowLeftRight } from "lucide-react";
import { useBudgetStore } from "@/store/useBudgetStore";
import { useTranslation } from "@/lib/i18n/useTranslation";
import { formatMonthLabel, getExchangeRateForMonth } from "@/lib/engines/currency";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/FormFields";

export function ExchangeRateModal() {
  const open = useBudgetStore((s) => s.exchangeRateModalOpen);
  const setOpen = useBudgetStore((s) => s.setExchangeRateModalOpen);
  const workspace = useBudgetStore((s) => s.workspace);
  const activeYear = useBudgetStore((s) => s.activeYear);
  const activeMonth = useBudgetStore((s) => s.activeMonth);
  const setMonthlyExchangeRate = useBudgetStore((s) => s.setMonthlyExchangeRate);
  const { language, t } = useTranslation();

  const [rateStr, setRateStr] = useState("26.45");

  useEffect(() => {
    if (!open || !workspace) return;
    const current = getExchangeRateForMonth(
      workspace.monthlyExchangeRates,
      activeYear,
      activeMonth
    );
    setRateStr(current.toFixed(2));
  }, [open, workspace, activeYear, activeMonth]);

  if (!workspace || !open) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(rateStr);
    if (!Number.isFinite(num) || num <= 0) return;
    await setMonthlyExchangeRate(activeYear, activeMonth, num);
    setOpen(false);
  };

  return (
    <Modal
      open={open}
      onClose={() => setOpen(false)}
      title={t("fx.title")}
      subtitle={formatMonthLabel(activeYear, activeMonth, language)}
      size="sm"
    >
      <form onSubmit={handleSave} className="space-y-4">
        <div className="flex items-center gap-3 rounded-2xl bg-[var(--surface-subtle)] p-4 text-sm">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-100 text-[#6D28D9] dark:bg-purple-500/20 dark:text-purple-300">
            <ArrowLeftRight className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="font-semibold text-[var(--text)] break-words">{t("fx.snapshotTitle")}</p>
            <p className="text-xs text-[var(--muted)] break-words leading-snug">
              {t("fx.snapshotDesc")}
            </p>
          </div>
        </div>
        <Input
          label={t("fx.rateLabel")}
          hint={t("tip.fxInput")}
          id="fx-rate"
          type="number"
          step="0.01"
          min="0.01"
          required
          value={rateStr}
          onChange={(e) => setRateStr(e.target.value)}
        />
        <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-1">
          <Button
            variant="secondary"
            type="button"
            fullWidth
            tooltip={t("common.cancel")}
            onClick={() => setOpen(false)}
          >
            {t("common.cancel")}
          </Button>
          <Button type="submit" fullWidth tooltip={t("fx.saveRate")}>
            {t("fx.saveRate")}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
