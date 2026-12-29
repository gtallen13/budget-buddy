"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import type { Currency } from "@/types/models";
import { formatCurrency } from "@/lib/engines/currency";

export interface WheelSlice {
  id: string;
  name: string;
  value: number;
  color: string;
  percent: number;
}

interface BudgetWheelChartProps {
  slices: WheelSlice[];
  centerLabel: string;
  centerValue: number;
  currency: Currency;
  emptyText?: string;
  showLegend?: boolean;
}

export function BudgetWheelChart({
  slices,
  centerLabel,
  centerValue,
  currency,
  emptyText = "Add allocations or spending to see your wheel.",
  showLegend = true,
}: BudgetWheelChartProps) {
  const activeSlices = slices.filter((s) => s.value > 0);

  if (activeSlices.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-8 text-center">
        <div className="flex h-40 w-40 items-center justify-center rounded-full border-[14px] border-[var(--surface-subtle)]">
          <div>
            <p className="text-[11px] font-medium text-[var(--muted)]">{centerLabel}</p>
            <p className="font-display text-lg font-bold text-[var(--text)] tabular-nums">
              {formatCurrency(0, currency)}
            </p>
          </div>
        </div>
        <p className="mt-4 text-sm text-[var(--muted)] max-w-xs">{emptyText}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="relative h-[230px] w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={activeSlices}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={64}
              outerRadius={98}
              paddingAngle={2.5}
              cornerRadius={6}
              stroke="none"
              isAnimationActive={false}
            >
              {activeSlices.map((entry) => (
                <Cell key={entry.id} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip
              formatter={(value: number, name: string) => [
                formatCurrency(value, currency),
                name,
              ]}
              contentStyle={{
                borderRadius: "14px",
                border: "1px solid var(--border)",
                backgroundColor: "var(--card)",
                color: "var(--text)",
                fontSize: "12px",
                fontWeight: 600,
                boxShadow: "0 10px 25px -5px rgba(15,23,42,0.15)",
              }}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-[11px] font-medium text-[var(--muted)]">{centerLabel}</span>
          <span className="font-display text-lg font-bold text-[var(--text)] tabular-nums mt-0.5">
            {formatCurrency(centerValue, currency)}
          </span>
        </div>
      </div>

      {showLegend && (
        <div className="space-y-2.5">
          {activeSlices.map((slice) => (
            <div key={slice.id} className="flex items-center justify-between gap-3 text-sm">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="h-3 w-3 shrink-0 rounded-full"
                  style={{ backgroundColor: slice.color }}
                />
                <span className="truncate font-medium text-[var(--text)]">{slice.name}</span>
              </div>
              <div className="flex items-center gap-3 shrink-0 tabular-nums">
                <span className="font-semibold text-[var(--text)]">
                  {formatCurrency(slice.value, currency)}
                </span>
                <span className="w-10 text-right text-xs font-medium text-[var(--muted)]">
                  {Math.round(slice.percent)}%
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
