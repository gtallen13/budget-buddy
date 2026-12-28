"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Currency } from "@/types/models";
import type { SnowballTimelinePoint } from "@/lib/engines/debtEngine";
import { formatCurrency, formatShortMonthLabel } from "@/lib/engines/currency";
import { useTranslation } from "@/lib/i18n/useTranslation";

interface DebtPayoffChartProps {
  timeline: SnowballTimelinePoint[];
  baseCurrency: Currency;
}

export function DebtPayoffChart({ timeline, baseCurrency }: DebtPayoffChartProps) {
  const { language, t } = useTranslation();

  if (timeline.length < 2) return null;

  const data = timeline.map((pt) => ({
    ...pt,
    label: formatShortMonthLabel(pt.year, pt.month, language),
  }));

  return (
    <div className="w-full h-60">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="snowballAreaFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#6D28D9" stopOpacity={0.28} />
              <stop offset="95%" stopColor="#6D28D9" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11, fill: "var(--muted)" }}
            axisLine={false}
            tickLine={false}
            minTickGap={28}
          />
          <YAxis
            tickFormatter={(v) => formatCurrency(Number(v), baseCurrency, { compact: true })}
            tick={{ fontSize: 11, fill: "var(--muted)" }}
            axisLine={false}
            tickLine={false}
            width={62}
          />
          <RechartsTooltip
            content={({ active, payload, label }) => {
              if (!active || !payload?.length) return null;
              const snow = payload.find((p) => p.dataKey === "snowballBalance")?.value as number | undefined;
              const minOnly = payload.find((p) => p.dataKey === "minimumsOnlyBalance")?.value as number | undefined;
              return (
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] px-3.5 py-2.5 shadow-xl text-xs space-y-1">
                  <p className="font-display font-bold text-[var(--text)]">{label}</p>
                  {snow !== undefined && (
                    <p className="flex items-center justify-between gap-4 tabular-nums">
                      <span className="flex items-center gap-1.5 text-[var(--muted)]">
                        <span className="h-2 w-2 rounded-full bg-[#6D28D9]" />
                        {t("debt.chartSnowball")}
                      </span>
                      <span className="font-bold text-[#6D28D9] dark:text-purple-300">
                        {formatCurrency(snow, baseCurrency)}
                      </span>
                    </p>
                  )}
                  {minOnly !== undefined && (
                    <p className="flex items-center justify-between gap-4 tabular-nums">
                      <span className="flex items-center gap-1.5 text-[var(--muted)]">
                        <span className="h-2 w-2 rounded-full bg-slate-400" />
                        {t("debt.chartMinimums")}
                      </span>
                      <span className="font-semibold text-[var(--text)]">
                        {formatCurrency(minOnly, baseCurrency)}
                      </span>
                    </p>
                  )}
                </div>
              );
            }}
          />
          <Area
            type="monotone"
            dataKey="minimumsOnlyBalance"
            name={t("debt.chartMinimums")}
            stroke="#94A3B8"
            strokeWidth={2}
            strokeDasharray="5 5"
            fill="transparent"
            isAnimationActive={false}
          />
          <Area
            type="monotone"
            dataKey="snowballBalance"
            name={t("debt.chartSnowball")}
            stroke="#6D28D9"
            strokeWidth={2.5}
            fill="url(#snowballAreaFill)"
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
