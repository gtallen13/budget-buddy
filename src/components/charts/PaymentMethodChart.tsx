"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Currency } from "@/types/models";
import type { PaymentMethodReportItem } from "@/lib/engines/reportsEngine";
import { formatCurrency } from "@/lib/engines/currency";

export function PaymentMethodChart({
  items,
  currency,
}: {
  items: PaymentMethodReportItem[];
  currency: Currency;
}) {
  if (items.length === 0) {
    return (
      <div className="flex h-[240px] items-center justify-center text-sm text-[var(--muted)]">
        No expenses recorded for this month yet.
      </div>
    );
  }

  return (
    <div className="h-[250px] w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={items} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
          <XAxis
            dataKey="name"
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
            formatter={(val: number) => [formatCurrency(val, currency), "Spent"]}
            contentStyle={{
              borderRadius: "14px",
              border: "1px solid var(--border)",
              backgroundColor: "var(--card)",
              color: "var(--text)",
              fontSize: "12px",
            }}
          />
          <Bar dataKey="total" radius={[12, 12, 4, 4]} maxBarSize={64}>
            {items.map((item) => (
              <Cell key={item.paymentMethodId} fill={item.color} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
