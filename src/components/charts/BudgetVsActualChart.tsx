"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Currency } from "@/types/models";
import type { CategoryReportItem } from "@/lib/engines/reportsEngine";
import { formatCurrency } from "@/lib/engines/currency";

export function BudgetVsActualChart({
  items,
  currency,
}: {
  items: CategoryReportItem[];
  currency: Currency;
}) {
  const data = items.slice(0, 7).map((item) => ({
    name: item.name.length > 10 ? `${item.name.slice(0, 9)}…` : item.name,
    Planned: item.planned,
    Actual: item.actual,
  }));

  if (data.length === 0) {
    return (
      <div className="flex h-[240px] items-center justify-center text-sm text-[var(--muted)]">
        Add budget allocations or expenses to compare planned vs actual.
      </div>
    );
  }

  return (
    <div className="h-[260px] w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
          <XAxis
            dataKey="name"
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 11, fill: "var(--muted)" }}
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            width={52}
            tickFormatter={(v: number) => formatCurrency(v, currency, { compact: true })}
            tick={{ fontSize: 11, fill: "var(--muted)" }}
          />
          <Tooltip
            formatter={(val: number, name: string) => [formatCurrency(val, currency), name]}
            contentStyle={{
              borderRadius: "14px",
              border: "1px solid var(--border)",
              backgroundColor: "var(--card)",
              color: "var(--text)",
              fontSize: "12px",
            }}
          />
          <Legend wrapperStyle={{ fontSize: "12px" }} />
          <Bar dataKey="Planned" fill="#C4B5FD" radius={[6, 6, 0, 0]} maxBarSize={28} />
          <Bar dataKey="Actual" fill="#6D28D9" radius={[6, 6, 0, 0]} maxBarSize={28} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
