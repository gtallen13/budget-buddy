"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowLeftRight, CheckCircle2, RefreshCw } from "lucide-react";
import { useBudgetStore } from "@/store/useBudgetStore";
import { useTranslation } from "@/lib/i18n/useTranslation";
import {
  formatMonthLabel,
  getExchangeRateForMonth,
  getMonthKey,
} from "@/lib/engines/currency";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Input } from "@/components/ui/FormFields";

interface LiveRateInfo {
  usdToHnl: number;
  buyRate: number;
  sellRate: number;
  rateDate: string | null;
  matchedRequestedMonth: boolean;
  source: "bch" | "auto" | "fallback";
  sourceName: string;
}

export function ExchangeRateModal() {
  const open = useBudgetStore((s) => s.exchangeRateModalOpen);
  const setOpen = useBudgetStore((s) => s.setExchangeRateModalOpen);
  const workspace = useBudgetStore((s) => s.workspace);
  const activeYear = useBudgetStore((s) => s.activeYear);
  const activeMonth = useBudgetStore((s) => s.activeMonth);
  const setMonthlyExchangeRate = useBudgetStore((s) => s.setMonthlyExchangeRate);
  const { language, t } = useTranslation();

  const [rateStr, setRateStr] = useState("26.9700");
  const [liveInfo, setLiveInfo] = useState<LiveRateInfo | null>(null);
  const [loadingLive, setLoadingLive] = useState(false);

  const fetchLive = useCallback(async (year: number, month: number) => {
    setLoadingLive(true);
    try {
      const res = await fetch(`/api/exchange-rate?year=${year}&month=${month}`);
      if (res.ok) {
        const data = (await res.json()) as LiveRateInfo;
        setLiveInfo(data);
      }
    } catch {
      setLiveInfo(null);
    } finally {
      setLoadingLive(false);
    }
  }, []);

  useEffect(() => {
    if (!open || !workspace) return;
    const current = getExchangeRateForMonth(
      workspace.monthlyExchangeRates,
      activeYear,
      activeMonth
    );
    setRateStr(current.toFixed(4));
    void fetchLive(activeYear, activeMonth);
  }, [open, workspace, activeYear, activeMonth, fetchLive]);

  if (!workspace || !open) return null;

  const monthKey = getMonthKey(activeYear, activeMonth);
  const savedEntry = workspace.monthlyExchangeRates.find((r) => r.id === monthKey);
  const sourceBadgeLabel =
    savedEntry?.source === "bch"
      ? t("fx.sourceBch")
      : savedEntry?.source === "manual"
        ? t("fx.sourceManual")
        : savedEntry?.source === "auto"
          ? t("fx.sourceAuto")
          : t("fx.sourceSnapshot");
  const sourceBadgeVariant =
    savedEntry?.source === "bch"
      ? "green"
      : savedEntry?.source === "manual"
        ? "purple"
        : "neutral";

  const applyBchRate = async (kind: "sell" | "buy") => {
    if (!liveInfo) return;
    const chosen = kind === "buy" ? liveInfo.buyRate : liveInfo.sellRate;
    if (!Number.isFinite(chosen) || chosen <= 0) return;
    await setMonthlyExchangeRate(activeYear, activeMonth, chosen, {
      source: liveInfo.source === "fallback" ? "snapshot" : liveInfo.source,
      rateDate: liveInfo.rateDate ?? undefined,
      buyRate: liveInfo.buyRate,
      sellRate: liveInfo.sellRate,
    });
    setRateStr(chosen.toFixed(4));
    setOpen(false);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(rateStr);
    if (!Number.isFinite(num) || num <= 0) return;
    await setMonthlyExchangeRate(activeYear, activeMonth, num, {
      source: "manual",
    });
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
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-[var(--surface-subtle)] p-3.5 text-sm">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-purple-100 text-[#6D28D9] dark:bg-purple-500/20 dark:text-purple-300">
              <ArrowLeftRight className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="font-semibold text-[var(--text)] break-words">{t("fx.snapshotTitle")}</p>
              <p className="text-xs text-[var(--muted)] break-words leading-snug">
                {t("fx.snapshotDesc")}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 text-xs px-1">
          <span className="text-[var(--muted)] font-medium">{t("fx.currentSourceLabel")}:</span>
          <div className="flex items-center gap-2">
            <Badge variant={sourceBadgeVariant}>{sourceBadgeLabel}</Badge>
            {savedEntry?.rateDate && (
              <span className="text-[11px] text-[var(--muted)] tabular-nums">
                {savedEntry.rateDate}
              </span>
            )}
          </div>
        </div>

        {/* Live BCH Panel */}
        <div className="rounded-2xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-500/10 p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-bold text-emerald-900 dark:text-emerald-200 truncate">
                {t("fx.bchTitle")}
              </p>
              {liveInfo?.rateDate && (
                <p className="text-[11px] text-emerald-800/80 dark:text-emerald-300/80 tabular-nums">
                  {t("fx.bchDateLabel", { date: liveInfo.rateDate })}
                </p>
              )}
            </div>
            <button
              type="button"
              disabled={loadingLive}
              onClick={() => void fetchLive(activeYear, activeMonth)}
              aria-label={t("fx.bchRefresh")}
              className="inline-flex items-center gap-1 rounded-xl border border-emerald-300 dark:border-emerald-500/40 bg-[var(--card)] px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-50 dark:hover:bg-emerald-500/20 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`h-3 w-3 ${loadingLive ? "animate-spin" : ""}`} />
              {t("fx.bchRefresh")}
            </button>
          </div>

          {loadingLive && !liveInfo ? (
            <p className="text-xs text-[var(--muted)]">{t("fx.bchLoading")}</p>
          ) : liveInfo ? (
            <>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => void applyBchRate("sell")}
                  className="rounded-xl border border-emerald-300 dark:border-emerald-500/40 bg-[var(--card)] p-2.5 text-left hover:border-[#10B981] hover:shadow-sm transition-all cursor-pointer"
                >
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-[#10B981] flex items-center gap-1">
                    <CheckCircle2 className="h-3 w-3 shrink-0" />
                    {t("fx.bchSellLabel")}
                  </p>
                  <p className="mt-1 font-display text-base font-bold text-[var(--text)] tabular-nums">
                    L. {liveInfo.sellRate.toFixed(4)}
                  </p>
                  <p className="mt-0.5 text-[11px] font-semibold text-[#10B981]">
                    {t("fx.bchUseSell")}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => void applyBchRate("buy")}
                  className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-2.5 text-left hover:border-[#6D28D9] hover:shadow-sm transition-all cursor-pointer"
                >
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--muted)]">
                    {t("fx.bchBuyLabel")}
                  </p>
                  <p className="mt-1 font-display text-base font-bold text-[var(--text)] tabular-nums">
                    L. {liveInfo.buyRate.toFixed(4)}
                  </p>
                  <p className="mt-0.5 text-[11px] font-semibold text-[#6D28D9] dark:text-purple-300">
                    {t("fx.bchUseBuy")}
                  </p>
                </button>
              </div>

              {liveInfo.source !== "bch" && (
                <p className="text-[11px] text-amber-800 dark:text-amber-300 leading-snug">
                  {t("fx.bchFallbackNote", { source: liveInfo.sourceName })}
                </p>
              )}
              {liveInfo.source === "bch" && !liveInfo.matchedRequestedMonth && (
                <p className="text-[11px] text-[var(--muted)] leading-snug">
                  {t("fx.bchLatestNote")}
                </p>
              )}
              <p className="text-[10px] text-[var(--muted)]">
                {liveInfo.source === "bch"
                  ? t("fx.bchSourceAttribution")
                  : liveInfo.sourceName}
              </p>
            </>
          ) : null}
        </div>

        <form onSubmit={handleSave} className="space-y-3 pt-1 border-t border-[var(--border)]">
          <Input
            label={t("fx.rateLabel")}
            hint={t("tip.fxInput")}
            id="fx-rate"
            type="number"
            step="0.0001"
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
      </div>
    </Modal>
  );
}
