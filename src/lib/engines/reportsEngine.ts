import type {
  Budget,
  Category,
  Language,
  PaymentMethod,
  Transaction,
} from "@/types/models";
import { round2 } from "@/lib/utils";
import { translatePaymentMethodName } from "@/lib/i18n/translations";
import {
  computeBudgetTotals,
  getEffectiveTransactionType,
  getMonthTransactions,
} from "./budgetEngine";
import { formatShortMonthLabel, getWeeksInMonth, shiftMonth } from "./currency";

export interface CategoryReportItem {
  categoryId: string;
  name: string;
  color: string;
  icon: string;
  archived: boolean;
  planned: number;
  actual: number;
  remaining: number;
  percentOfSpending: number;
  percentOfBudget: number;
  weeklyTarget: number;
  isOverBudget: boolean;
  isGoalExceeded?: boolean;
}

export interface PaymentMethodReportItem {
  paymentMethodId: string;
  name: string;
  type: "cash" | "debit" | "credit" | "other";
  color: string;
  total: number;
  percent: number;
  count: number;
}

export interface WeeklyTrendPoint {
  label: string;
  spent: number;
  target: number;
}

export interface MonthlyTrendPoint {
  monthKey: string;
  label: string;
  income: number;
  spent: number;
  saved: number;
  explicitSaved: number;
}

export interface MonthlyReportData {
  totalIncome: number;
  totalSpent: number; // True expenses only
  totalSaved: number; // Explicit logged Savings & Goal deposits
  explicitSavingsRatePct: number; // totalSaved / totalIncome * 100
  unspentCash: number; // totalIncome - totalSpent - totalSaved
  netSaved: number; // totalIncome - totalSpent (= totalSaved + unspentCash)
  savingsRatePct: number; // netSaved / totalIncome * 100
  lastMonthSpent: number;
  momDeltaPct: number | null;
  categoryBreakdown: CategoryReportItem[]; // Expense categories only
  savingsBreakdown: CategoryReportItem[]; // Savings & Investments categories
  topCategory: CategoryReportItem | null;
  paymentMethods: PaymentMethodReportItem[];
  topPaymentMethod: PaymentMethodReportItem | null;
  paymentInsight: string;
  weeklyTrend: WeeklyTrendPoint[];
  monthlyTrend: MonthlyTrendPoint[];
  largestTransactions: Transaction[];
}

const PM_COLOR_MAP: Record<string, string> = {
  credit: "#6D28D9",
  debit: "#3B82F6",
  cash: "#F97316",
  other: "#1E293B",
};

export function buildMonthlyReport(params: {
  budget: Budget | null;
  budgets: Budget[];
  transactions: Transaction[];
  allTransactions: Transaction[];
  categories: Category[];
  paymentMethods: PaymentMethod[];
  year: number;
  month: number;
  lang?: Language;
}): MonthlyReportData {
  const {
    budget,
    budgets,
    transactions,
    allTransactions,
    categories,
    paymentMethods,
    year,
    month,
    lang = "en",
  } = params;
  const isEs = lang === "es";

  const totals = computeBudgetTotals(budget, transactions, categories);
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const pmMap = new Map(paymentMethods.map((p) => [p.id, p]));

  const totalSaved = totals.totalSaved;
  const explicitSavingsRatePct =
    totals.totalIncome > 0 ? round2((totalSaved / totals.totalIncome) * 100) : 0;
  const unspentCash = round2(totals.totalIncome - totals.totalSpent - totalSaved);
  const netSaved = round2(totals.totalIncome - totals.totalSpent);
  const savingsRatePct =
    totals.totalIncome > 0 ? round2((netSaved / totals.totalIncome) * 100) : 0;

  // Previous month comparison (true expenses only)
  const prev = shiftMonth(year, month, -1);
  const prevBudget = budgets.find((b) => b.year === prev.year && b.month === prev.month) ?? null;
  const prevTxs = getMonthTransactions(allTransactions, prevBudget?.id ?? "", prev.year, prev.month);
  const lastMonthSpent = round2(
    prevTxs
      .filter((t) => getEffectiveTransactionType(t, catMap) === "expense")
      .reduce((a, t) => a + t.amountBaseCurrency, 0)
  );
  const momDeltaPct =
    lastMonthSpent > 0
      ? round2(((totals.totalSpent - lastMonthSpent) / lastMonthSpent) * 100)
      : null;

  // Expense Category Breakdown (excludes Savings categories)
  const categoryBreakdown: CategoryReportItem[] = totals.categorySummaries
    .filter((s) => s.kind === "expense")
    .map((s) => {
      const cat = catMap.get(s.categoryId);
      return {
        categoryId: s.categoryId,
        name: cat?.name ?? "Category",
        color: cat?.color ?? "#64748B",
        icon: cat?.icon ?? "tag",
        archived: Boolean(cat?.archived),
        planned: s.allocated,
        actual: s.spent,
        remaining: s.remaining,
        percentOfSpending:
          totals.totalSpent > 0 ? round2((s.spent / totals.totalSpent) * 100) : 0,
        percentOfBudget: s.percentUsed,
        weeklyTarget: s.weeklyTarget,
        isOverBudget: s.isOverBudget,
      };
    })
    .filter((item) => item.actual > 0 || item.planned > 0)
    .sort((a, b) => b.actual - a.actual);

  // Savings & Investments Breakdown
  const savingsBreakdown: CategoryReportItem[] = totals.categorySummaries
    .filter((s) => s.kind === "savings")
    .map((s) => {
      const cat = catMap.get(s.categoryId);
      return {
        categoryId: s.categoryId,
        name: cat?.name ?? "Savings",
        color: cat?.color ?? "#10B981",
        icon: cat?.icon ?? "piggy-bank",
        archived: Boolean(cat?.archived),
        planned: s.allocated,
        actual: s.spent,
        remaining: s.remaining,
        percentOfSpending:
          totalSaved > 0 ? round2((s.spent / totalSaved) * 100) : 0,
        percentOfBudget: s.percentUsed,
        weeklyTarget: s.weeklyTarget,
        isOverBudget: false,
        isGoalExceeded: s.isGoalExceeded,
      };
    })
    .filter((item) => item.actual > 0 || item.planned > 0)
    .sort((a, b) => b.actual - a.actual);

  const topCategory = categoryBreakdown.find((c) => c.actual > 0) ?? null;

  // Payment Method Breakdown (true expenses only)
  const pmAgg = new Map<string, { name: string; type: PaymentMethodReportItem["type"]; total: number; count: number }>();
  for (const tx of transactions) {
    if (getEffectiveTransactionType(tx, catMap) !== "expense") continue;
    const pm = tx.paymentMethodId ? pmMap.get(tx.paymentMethodId) : undefined;
    const key = pm ? pm.id : "pm_other_fallback";
    const existing = pmAgg.get(key);
    const pmType: PaymentMethodReportItem["type"] = pm
      ? pm.name.toLowerCase().includes("other")
        ? "other"
        : pm.type
      : "other";
    if (existing) {
      existing.total = round2(existing.total + tx.amountBaseCurrency);
      existing.count += 1;
    } else {
      pmAgg.set(key, {
        name: pm?.name ?? "Other",
        type: pmType,
        total: tx.amountBaseCurrency,
        count: 1,
      });
    }
  }

  const paymentMethodList: PaymentMethodReportItem[] = [...pmAgg.entries()]
    .map(([paymentMethodId, v]) => ({
      paymentMethodId,
      name: v.name,
      type: v.type,
      color: PM_COLOR_MAP[v.type] ?? "#64748B",
      total: v.total,
      percent: totals.totalSpent > 0 ? round2((v.total / totals.totalSpent) * 100) : 0,
      count: v.count,
    }))
    .sort((a, b) => b.total - a.total);

  const topPaymentMethod = paymentMethodList[0] ?? null;
  const creditItem = paymentMethodList.find((p) => p.type === "credit");
  const paymentInsight = creditItem
    ? isEs
      ? `Has gastado el ${Math.round(creditItem.percent)}% usando tarjetas de crédito este mes.`
      : `You've spent ${Math.round(creditItem.percent)}% using credit cards this month.`
    : topPaymentMethod
      ? isEs
        ? `${translatePaymentMethodName(topPaymentMethod.name, lang)} es tu método de pago más usado (${Math.round(topPaymentMethod.percent)}% del gasto).`
        : `${topPaymentMethod.name} is your most-used payment method (${Math.round(topPaymentMethod.percent)}% of spending).`
      : isEs
        ? "Agrega un gasto para ver el desglose de métodos de pago."
        : "Add an expense to see your payment method breakdown.";

  // Weekly Trend (W1 - W5, true expenses only)
  const weeks = getWeeksInMonth(year, month);
  const expenseTargetBase =
    totals.totalExpenseAllocated > 0 ? totals.totalExpenseAllocated : totals.totalAllocated;
  const weeklyTarget =
    expenseTargetBase > 0 ? round2(expenseTargetBase / weeks) : 0;
  const weeklyBuckets = Array.from({ length: weeks }, () => 0);
  for (const tx of transactions) {
    if (getEffectiveTransactionType(tx, catMap) !== "expense") continue;
    const day = Number(tx.date.slice(8, 10)) || 1;
    const idx = Math.min(weeks - 1, Math.max(0, Math.floor((day - 1) / 7)));
    weeklyBuckets[idx] = round2(weeklyBuckets[idx] + tx.amountBaseCurrency);
  }
  const weeklyTrend: WeeklyTrendPoint[] = weeklyBuckets.map((spent, idx) => ({
    label: `${isEs ? "S" : "W"}${idx + 1}`,
    spent,
    target: weeklyTarget,
  }));

  // Multi-month trend (last 6 months up to active month)
  const monthlyTrend: MonthlyTrendPoint[] = [];
  for (let i = -5; i <= 0; i++) {
    const { year: y, month: m } = shiftMonth(year, month, i);
    const key = `${y}-${String(m).padStart(2, "0")}`;
    const b = budgets.find((item) => item.year === y && item.month === m) ?? null;
    const mTxs = allTransactions.filter(
      (t) => (b && t.budgetId === b.id) || t.date.slice(0, 7) === key
    );
    if (mTxs.length === 0 && !b && i < -2) continue;
    let income = 0;
    let spent = 0;
    let explicitSaved = 0;
    for (const t of mTxs) {
      const eff = getEffectiveTransactionType(t, catMap);
      if (eff === "income") income = round2(income + t.amountBaseCurrency);
      else if (eff === "savings") explicitSaved = round2(explicitSaved + t.amountBaseCurrency);
      else spent = round2(spent + t.amountBaseCurrency);
    }
    monthlyTrend.push({
      monthKey: key,
      label: formatShortMonthLabel(y, m, lang).split(" ")[0],
      income,
      spent,
      saved: round2(income - spent),
      explicitSaved,
    });
  }

  // Largest Transactions (Top 5 true expenses)
  const largestTransactions = transactions
    .filter((t) => getEffectiveTransactionType(t, catMap) === "expense")
    .sort((a, b) => b.amountBaseCurrency - a.amountBaseCurrency)
    .slice(0, 5);

  return {
    totalIncome: totals.totalIncome,
    totalSpent: totals.totalSpent,
    totalSaved,
    explicitSavingsRatePct,
    unspentCash,
    netSaved,
    savingsRatePct,
    lastMonthSpent,
    momDeltaPct,
    categoryBreakdown,
    savingsBreakdown,
    topCategory,
    paymentMethods: paymentMethodList,
    topPaymentMethod,
    paymentInsight,
    weeklyTrend,
    monthlyTrend,
    largestTransactions,
  };
}
