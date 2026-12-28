"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Currency } from "@/types/models";
import { formatCurrency } from "@/lib/engines/currency";

export interface TrendPoint {
  label: string;
  spent: number;
  target?: number;
  income?: number;
}

export function SpendingTrendChart({
  data,
  currency,
  showIncome = false,
}: {
  data: TrendPoint[];
  currency: Currency;
  showIncome?: boolean;
}) {
  if (data.length === 0) {
    return (
      <div className="flex h-[220px] items-center justify-center text-sm text-[var(--muted)]">
        No trend data yet.
      </div>
    );
  }

  return (
    <div className="h-[230px] w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="bbPurpleFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#6D28D9" stopOpacity={0.28} />
              <stop offset="95%" stopColor="#6D28D9" stopOpacity={0.02} />
            </linearGradient>
            <linearGradient id="bbGreenFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#10B981" stopOpacity={0.22} />
              <stop offset="95%" stopColor="#10B981" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
          <XAxis
            dataKey="label"
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 12, fill: "var(--muted)" }}
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            width={52}
            tickFormatter={(v: number) => formatCurrency(v, currency, { compact: true })}
            tick={{ fontSize: 11, fill: "var(--muted)" }}
          />
          <Tooltip
            formatter={(val: number, name: string) => [
              formatCurrency(val, currency),
              name === "spent" ? "Spent" : name === "income" ? "Income" : "Target",
            ]}
            contentStyle={{
              borderRadius: "14px",
              border: "1px solid var(--border)",
              backgroundColor: "var(--card)",
              color: "var(--text)",
              fontSize: "12px",
            }}
          />
          {showIncome && (
            <Area
              type="monotone"
              dataKey="income"
              stroke="#10B981"
              strokeWidth={2.5}
              fillOpacity={1}
              fill="url(#bbGreenFill)"
              dot={{ r: 3.5, fill: "#10B981" }}
            />
          )}
          <Area
            type="monotone"
            dataKey="spent"
            stroke="#6D28D9"
            strokeWidth={2.5}
            fillOpacity={1}
            fill="url(#bbPurpleFill)"
            dot={{ r: 4, fill: "#6D28D9", stroke: "#FFFFFF", strokeWidth: 1.5 }}
            activeDot={{ r: 6 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
