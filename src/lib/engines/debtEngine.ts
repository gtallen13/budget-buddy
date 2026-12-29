import type { Category, Currency, Debt, DebtType } from "@/types/models";
import { round2 } from "@/lib/utils";
import { convertCurrency, shiftMonth } from "./currency";

export interface DebtTypeMeta {
  type: DebtType;
  icon: string;
  color: string;
  isLongTerm: boolean;
  defaultCategoryName: string;
}

export const DEBT_TYPE_META: Record<DebtType, DebtTypeMeta> = {
  credit_card: {
    type: "credit_card",
    icon: "credit-card",
    color: "#E11D48",
    isLongTerm: false,
    defaultCategoryName: "Credit Cards",
  },
  personal_loan: {
    type: "personal_loan",
    icon: "landmark",
    color: "#0EA5E9",
    isLongTerm: false,
    defaultCategoryName: "Loans",
  },
  auto_loan: {
    type: "auto_loan",
    icon: "car",
    color: "#F97316",
    isLongTerm: false,
    defaultCategoryName: "Loans",
  },
  student_loan: {
    type: "student_loan",
    icon: "graduation-cap",
    color: "#6366F1",
    isLongTerm: false,
    defaultCategoryName: "Loans",
  },
  medical: {
    type: "medical",
    icon: "heart",
    color: "#EC4899",
    isLongTerm: false,
    defaultCategoryName: "Other",
  },
  mortgage: {
    type: "mortgage",
    icon: "home",
    color: "#64748B",
    isLongTerm: true,
    defaultCategoryName: "Housing",
  },
  other: {
    type: "other",
    icon: "tag",
    color: "#64748B",
    isLongTerm: false,
    defaultCategoryName: "Loans",
  },
};

export const CONSUMER_DEBT_TYPES: DebtType[] = [
  "credit_card",
  "personal_loan",
  "auto_loan",
  "student_loan",
  "medical",
  "other",
];

export function isMortgageDebt(debt: Pick<Debt, "type">): boolean {
  return debt.type === "mortgage";
}

export function monthlyRateToApr(monthlyPct: number): number {
  if (!Number.isFinite(monthlyPct) || monthlyPct <= 0) return 0;
  return round2(Math.min(200, monthlyPct * 12));
}

export function aprToMonthlyRatePct(aprPct: number): number {
  if (!Number.isFinite(aprPct) || aprPct <= 0) return 0;
  return round2(aprPct / 12);
}

export function computeMonthlyInterest(balance: number, aprPct: number): number {
  if (!Number.isFinite(balance) || balance <= 0) return 0;
  if (!Number.isFinite(aprPct) || aprPct <= 0) return 0;
  return round2(balance * (aprPct / 100 / 12));
}

export function hasNegativeAmortization(
  debt: Pick<Debt, "status" | "currentBalance" | "minimumPayment" | "apr">
): boolean {
  if (debt.status !== "active" || debt.currentBalance <= 0.005) return false;
  if (debt.minimumPayment <= 0) return true;
  if (debt.apr <= 0) return false;
  const monthlyInterest = computeMonthlyInterest(debt.currentBalance, debt.apr);
  return debt.minimumPayment <= monthlyInterest;
}

export function getDefaultCategoryIdForDebtType(
  type: DebtType,
  categories: Category[]
): string | undefined {
  const active = categories.filter((c) => !c.archived && !c.isSystem);
  const meta = DEBT_TYPE_META[type];
  const exact = active.find(
    (c) => (c.name ?? "").trim().toLowerCase() === meta.defaultCategoryName.toLowerCase()
  );
  if (exact) return exact.id;
  const other = active.find((c) => {
    const n = (c.name ?? "").trim().toLowerCase();
    return n === "other" || n === "otros";
  });
  return other?.id ?? active[0]?.id;
}

export function sortDebtsForSnowball(
  debts: Debt[],
  baseCurrency: Currency,
  usdToHnl: number
): Debt[] {
  return debts
    .filter((d) => !isMortgageDebt(d) && d.status === "active" && d.currentBalance > 0.005)
    .sort((a, b) => {
      const balA = convertCurrency(a.currentBalance, a.currency, baseCurrency, usdToHnl);
      const balB = convertCurrency(b.currentBalance, b.currency, baseCurrency, usdToHnl);
      if (Math.abs(balA - balB) > 0.01) return balA - balB;
      if (Math.abs(b.apr - a.apr) > 0.01) return b.apr - a.apr;
      return (a.createdAt ?? "").localeCompare(b.createdAt ?? "");
    });
}

export interface SnowballDebtItem {
  debt: Debt;
  rank: number; // 1-indexed Snowball order
  balanceBase: number;
  originalBalanceBase: number;
  minimumBase: number;
  monthlyInterestNative: number;
  monthlyInterestBase: number;
  recommendedPaymentBase: number;
  recommendedPaymentNative: number;
  extraAppliedBase: number;
  progressPct: number;
  projectedPayoffYear: number | null;
  projectedPayoffMonth: number | null;
  projectedMonthsRemaining: number | null;
  hasNegativeAmortization: boolean;
  stalled: boolean;
}

export interface SnowballMilestone {
  debtId: string;
  debtName: string;
  rank: number;
  monthIndex: number; // 1-indexed
  year: number;
  month: number;
  freedMinimumBase: number;
}

export interface SnowballTimelinePoint {
  monthIndex: number;
  year: number;
  month: number;
  snowballBalance: number;
  minimumsOnlyBalance: number;
}

export interface SnowballSimulationResult {
  orderedDebts: SnowballDebtItem[];
  focusTarget: SnowballDebtItem | null;
  consumerDebtsCount: number;
  paidOffConsumerDebtsCount: number;
  totalDebtBase: number;
  totalOriginalBase: number;
  totalPaidOffBase: number;
  progressPct: number;
  totalMinimumsBase: number;
  totalMonthlyOutflowBase: number;
  monthsToDebtFree: number | null;
  debtFreeYear: number | null;
  debtFreeMonth: number | null;
  totalInterestSnowballBase: number;
  totalInterestMinimumsOnlyBase: number;
  interestSavedBase: number;
  monthsSaved: number;
  stalled: boolean;
  minimumsOnlyStalled: boolean;
  stalledDebtIds: string[];
  timeline: SnowballTimelinePoint[];
  milestones: SnowballMilestone[];
}

export interface SimulateSnowballInput {
  debts: Debt[];
  extraMonthlyPayment: number;
  oneTimeWindfall?: number;
  baseCurrency: Currency;
  usdToHnl: number;
  startYear: number;
  startMonth: number; // 1-12
  maxMonths?: number;
}

function downsampleTimeline(
  points: SnowballTimelinePoint[],
  maxPoints: number
): SnowballTimelinePoint[] {
  if (points.length <= maxPoints) return points;
  const result: SnowballTimelinePoint[] = [points[0]];
  const step = (points.length - 1) / (maxPoints - 1);
  for (let i = 1; i < maxPoints - 1; i++) {
    const idx = Math.round(i * step);
    if (idx > result[result.length - 1].monthIndex) {
      result.push(points[idx]);
    }
  }
  result.push(points[points.length - 1]);
  return result;
}

export function simulateSnowballPlan(input: SimulateSnowballInput): SnowballSimulationResult {
  const {
    debts,
    baseCurrency,
    usdToHnl,
    startYear,
    startMonth,
    maxMonths = 600,
  } = input;

  const extraMonthly = Math.max(0, Number.isFinite(input.extraMonthlyPayment) ? input.extraMonthlyPayment : 0);
  const windfall = Math.max(0, Number.isFinite(input.oneTimeWindfall ?? 0) ? (input.oneTimeWindfall ?? 0) : 0);

  // Strictly exclude mortgages from Snowball calculation
  const allConsumerDebts = debts.filter((d) => !isMortgageDebt(d));
  const paidOffConsumerDebts = allConsumerDebts.filter(
    (d) => d.status === "paid_off" || d.currentBalance <= 0.005
  );
  const activeOrdered = sortDebtsForSnowball(allConsumerDebts, baseCurrency, usdToHnl);

  let totalOriginalBase = 0;
  let totalDebtBase = 0;
  for (const d of allConsumerDebts) {
    const orig = Math.max(d.originalBalance, d.currentBalance, 0);
    totalOriginalBase = round2(totalOriginalBase + convertCurrency(orig, d.currency, baseCurrency, usdToHnl));
    if (d.status === "active" && d.currentBalance > 0.005) {
      totalDebtBase = round2(totalDebtBase + convertCurrency(d.currentBalance, d.currency, baseCurrency, usdToHnl));
    }
  }

  const totalPaidOffBase = round2(Math.max(0, totalOriginalBase - totalDebtBase));
  const progressPct =
    totalOriginalBase > 0
      ? round2(Math.min(100, (totalPaidOffBase / totalOriginalBase) * 100))
      : 0;

  if (activeOrdered.length === 0) {
    return {
      orderedDebts: [],
      focusTarget: null,
      consumerDebtsCount: allConsumerDebts.length,
      paidOffConsumerDebtsCount: paidOffConsumerDebts.length,
      totalDebtBase: 0,
      totalOriginalBase,
      totalPaidOffBase,
      progressPct: allConsumerDebts.length > 0 ? 100 : 0,
      totalMinimumsBase: 0,
      totalMonthlyOutflowBase: 0,
      monthsToDebtFree: allConsumerDebts.length > 0 ? 0 : null,
      debtFreeYear: null,
      debtFreeMonth: null,
      totalInterestSnowballBase: 0,
      totalInterestMinimumsOnlyBase: 0,
      interestSavedBase: 0,
      monthsSaved: 0,
      stalled: false,
      minimumsOnlyStalled: false,
      stalledDebtIds: [],
      timeline: [],
      milestones: [],
    };
  }

  interface SimDebt {
    debt: Debt;
    rank: number;
    bal: number;
    min: number;
    monthlyRate: number;
    paidOffMonthIndex: number | null;
  }

  const snowStates: SimDebt[] = activeOrdered.map((d, idx) => ({
    debt: d,
    rank: idx + 1,
    bal: convertCurrency(d.currentBalance, d.currency, baseCurrency, usdToHnl),
    min: convertCurrency(Math.max(0, d.minimumPayment), d.currency, baseCurrency, usdToHnl),
    monthlyRate: Math.max(0, d.apr) / 100 / 12,
    paidOffMonthIndex: null,
  }));

  const minStates: SimDebt[] = activeOrdered.map((d, idx) => ({
    debt: d,
    rank: idx + 1,
    bal: convertCurrency(d.currentBalance, d.currency, baseCurrency, usdToHnl),
    min: convertCurrency(Math.max(0, d.minimumPayment), d.currency, baseCurrency, usdToHnl),
    monthlyRate: Math.max(0, d.apr) / 100 / 12,
    paidOffMonthIndex: null,
  }));

  const totalMinimumsBase = round2(snowStates.reduce((acc, s) => acc + s.min, 0));
  const totalMonthlyOutflowBase = round2(totalMinimumsBase + extraMonthly);

  const rawTimeline: SnowballTimelinePoint[] = [
    {
      monthIndex: 0,
      year: startYear,
      month: startMonth,
      snowballBalance: round2(totalDebtBase),
      minimumsOnlyBalance: round2(totalDebtBase),
    },
  ];
  const milestones: SnowballMilestone[] = [];

  let totalInterestSnowball = 0;
  let totalInterestMinimumsOnly = 0;
  let snowballFinishMonth: number | null = null;
  let minimumsOnlyFinishMonth: number | null = null;

  // Regular month-1 recommended payment map (uses extraMonthly, excludes one-time windfall simulation)
  const month1RecommendedBase = new Map<string, number>();
  const month1ExtraAppliedBase = new Map<string, number>();
  {
    let remainingExtra = extraMonthly;
    const afterInterest = snowStates.map((s) => ({
      s,
      owed: s.bal + s.bal * s.monthlyRate,
    }));
    for (const item of afterInterest) {
      const minPay = Math.min(item.owed, item.s.min);
      if (item.s.min > item.owed) {
        remainingExtra += item.s.min - item.owed;
      }
      month1RecommendedBase.set(item.s.debt.id, minPay);
      month1ExtraAppliedBase.set(item.s.debt.id, 0);
    }
    for (const item of afterInterest) {
      if (remainingExtra <= 0.005) break;
      const already = month1RecommendedBase.get(item.s.debt.id) ?? 0;
      const left = Math.max(0, item.owed - already);
      if (left <= 0.005) continue;
      const extraToApply = Math.min(left, remainingExtra);
      month1RecommendedBase.set(item.s.debt.id, already + extraToApply);
      month1ExtraAppliedBase.set(item.s.debt.id, extraToApply);
      remainingExtra -= extraToApply;
    }
  }

  for (let m = 1; m <= maxMonths; m++) {
    const dt = shiftMonth(startYear, startMonth, m - 1);

    // 1. Snowball step (minimums + freed minimums rollover + extraMonthly + month-1 windfall)
    let snowStillOpen = snowStates.some((s) => s.bal > 0.005);
    if (snowStillOpen) {
      let extraPool = extraMonthly + (m === 1 ? windfall : 0);

      for (const s of snowStates) {
        if (s.bal <= 0.005) {
          extraPool += s.min; // Roll freed minimum into snowball pool
          continue;
        }
        const interest = s.bal * s.monthlyRate;
        s.bal += interest;
        totalInterestSnowball += interest;

        const minPay = Math.min(s.bal, s.min);
        s.bal -= minPay;
        if (s.min > minPay) {
          extraPool += s.min - minPay; // Roll leftover from final min payment
        }
      }

      // Apply snowball extra pool in smallest-balance-first order
      for (const s of snowStates) {
        if (extraPool <= 0.005) break;
        if (s.bal <= 0.005) continue;
        const applied = Math.min(s.bal, extraPool);
        s.bal -= applied;
        extraPool -= applied;
      }

      // Mark newly paid-off debts
      for (const s of snowStates) {
        if (s.paidOffMonthIndex === null && s.bal <= 0.005) {
          s.bal = 0;
          s.paidOffMonthIndex = m;
          milestones.push({
            debtId: s.debt.id,
            debtName: s.debt.name,
            rank: s.rank,
            monthIndex: m,
            year: dt.year,
            month: dt.month,
            freedMinimumBase: round2(s.min),
          });
        }
      }

      snowStillOpen = snowStates.some((s) => s.bal > 0.005);
      if (!snowStillOpen && snowballFinishMonth === null) {
        snowballFinishMonth = m;
      }
    }

    // 2. Minimums-only baseline (NO rollover, NO extra payment, NO windfall)
    let minStillOpen = minStates.some((s) => s.bal > 0.005);
    if (minStillOpen) {
      for (const s of minStates) {
        if (s.bal <= 0.005) continue;
        const interest = s.bal * s.monthlyRate;
        s.bal += interest;
        totalInterestMinimumsOnly += interest;
        const minPay = Math.min(s.bal, s.min);
        s.bal -= minPay;
        if (s.bal <= 0.005) {
          s.bal = 0;
          s.paidOffMonthIndex = m;
        }
      }
      minStillOpen = minStates.some((s) => s.bal > 0.005);
      if (!minStillOpen && minimumsOnlyFinishMonth === null) {
        minimumsOnlyFinishMonth = m;
      }
    }

    const snowRem = round2(snowStates.reduce((acc, s) => acc + Math.max(0, s.bal), 0));
    const minRem = round2(minStates.reduce((acc, s) => acc + Math.max(0, s.bal), 0));
    rawTimeline.push({
      monthIndex: m,
      year: dt.year,
      month: dt.month,
      snowballBalance: snowRem,
      minimumsOnlyBalance: minRem,
    });

    // Stop once snowball finishes and minimums-only finishes (or reaches horizon)
    if (!snowStillOpen && !minStillOpen) {
      break;
    }
    // If minimums-only is clearly stalled (never decreasing), stop chart once snowball finishes + 24 months
    if (!snowStillOpen && minimumsOnlyFinishMonth === null && m >= (snowballFinishMonth ?? m) + 24) {
      break;
    }
  }

  const stalledDebtIds = snowStates.filter((s) => s.bal > 0.005).map((s) => s.debt.id);
  const stalled = stalledDebtIds.length > 0;
  const minimumsOnlyStalled = minimumsOnlyFinishMonth === null;

  const debtFreeDate =
    snowballFinishMonth !== null
      ? shiftMonth(startYear, startMonth, snowballFinishMonth - 1)
      : null;

  // For timeline visual clarity, trim trailing flat 0s beyond snowball finish unless showing savings
  const maxChartMonth =
    snowballFinishMonth !== null
      ? Math.min(rawTimeline.length - 1, Math.max(snowballFinishMonth, Math.min(rawTimeline.length - 1, snowballFinishMonth + 18)))
      : Math.min(rawTimeline.length - 1, 120);
  const timeline = downsampleTimeline(rawTimeline.slice(0, maxChartMonth + 1), 72);

  const orderedDebts: SnowballDebtItem[] = snowStates.map((s) => {
    const d = s.debt;
    const orig = Math.max(d.originalBalance, d.currentBalance, 0);
    const balBase = convertCurrency(d.currentBalance, d.currency, baseCurrency, usdToHnl);
    const origBase = convertCurrency(orig, d.currency, baseCurrency, usdToHnl);
    const minBase = convertCurrency(d.minimumPayment, d.currency, baseCurrency, usdToHnl);
    const monthlyInterestNative = computeMonthlyInterest(d.currentBalance, d.apr);
    const monthlyInterestBase = convertCurrency(monthlyInterestNative, d.currency, baseCurrency, usdToHnl);
    const recBase = round2(month1RecommendedBase.get(d.id) ?? minBase);
    const recNative = convertCurrency(recBase, baseCurrency, d.currency, usdToHnl);
    const extraAppliedBase = round2(month1ExtraAppliedBase.get(d.id) ?? 0);
    const progress =
      orig > 0 ? round2(Math.min(100, (Math.max(0, orig - d.currentBalance) / orig) * 100)) : 0;
    const payoffDt =
      s.paidOffMonthIndex !== null
        ? shiftMonth(startYear, startMonth, s.paidOffMonthIndex - 1)
        : null;

    return {
      debt: d,
      rank: s.rank,
      balanceBase: balBase,
      originalBalanceBase: origBase,
      minimumBase: minBase,
      monthlyInterestNative,
      monthlyInterestBase,
      recommendedPaymentBase: recBase,
      recommendedPaymentNative: recNative,
      extraAppliedBase,
      progressPct: progress,
      projectedPayoffYear: payoffDt?.year ?? null,
      projectedPayoffMonth: payoffDt?.month ?? null,
      projectedMonthsRemaining: s.paidOffMonthIndex,
      hasNegativeAmortization: hasNegativeAmortization(d),
      stalled: s.bal > 0.005,
    };
  });

  const totalInterestSnowballBase = round2(totalInterestSnowball);
  const totalInterestMinimumsOnlyBase = round2(totalInterestMinimumsOnly);
  const interestSavedBase = round2(
    Math.max(0, totalInterestMinimumsOnlyBase - totalInterestSnowballBase)
  );
  const monthsSaved =
    snowballFinishMonth !== null && minimumsOnlyFinishMonth !== null
      ? Math.max(0, minimumsOnlyFinishMonth - snowballFinishMonth)
      : 0;

  return {
    orderedDebts,
    focusTarget: orderedDebts[0] ?? null,
    consumerDebtsCount: allConsumerDebts.length,
    paidOffConsumerDebtsCount: paidOffConsumerDebts.length,
    totalDebtBase,
    totalOriginalBase,
    totalPaidOffBase,
    progressPct,
    totalMinimumsBase,
    totalMonthlyOutflowBase,
    monthsToDebtFree: snowballFinishMonth,
    debtFreeYear: debtFreeDate?.year ?? null,
    debtFreeMonth: debtFreeDate?.month ?? null,
    totalInterestSnowballBase,
    totalInterestMinimumsOnlyBase,
    interestSavedBase,
    monthsSaved,
    stalled,
    minimumsOnlyStalled,
    stalledDebtIds,
    timeline,
    milestones,
  };
}

export interface MortgageSummaryResult {
  monthlyInterest: number;
  monthlyPrincipal: number;
  monthsRemaining: number | null;
  payoffYear: number | null;
  payoffMonth: number | null;
  totalInterestRemaining: number | null;
  progressPct: number;
  hasNegativeAmortization: boolean;
}

export function simulateMortgageSummary(
  debt: Debt,
  startYear: number,
  startMonth: number,
  maxMonths = 600
): MortgageSummaryResult {
  const orig = Math.max(debt.originalBalance, debt.currentBalance, 0);
  const progressPct =
    orig > 0 ? round2(Math.min(100, (Math.max(0, orig - debt.currentBalance) / orig) * 100)) : 0;

  if (debt.status === "paid_off" || debt.currentBalance <= 0.005) {
    return {
      monthlyInterest: 0,
      monthlyPrincipal: 0,
      monthsRemaining: 0,
      payoffYear: null,
      payoffMonth: null,
      totalInterestRemaining: 0,
      progressPct: orig > 0 ? 100 : 0,
      hasNegativeAmortization: false,
    };
  }

  const monthlyInterest = computeMonthlyInterest(debt.currentBalance, debt.apr);
  const negAmort = hasNegativeAmortization(debt);
  const monthlyPrincipal = negAmort
    ? 0
    : round2(Math.max(0, Math.min(debt.currentBalance, debt.minimumPayment - monthlyInterest)));

  if (negAmort) {
    return {
      monthlyInterest,
      monthlyPrincipal: 0,
      monthsRemaining: null,
      payoffYear: null,
      payoffMonth: null,
      totalInterestRemaining: null,
      progressPct,
      hasNegativeAmortization: true,
    };
  }

  const rate = Math.max(0, debt.apr) / 100 / 12;
  let bal = debt.currentBalance;
  let totalInterest = 0;
  let months = 0;

  for (let m = 1; m <= maxMonths; m++) {
    const interest = bal * rate;
    bal += interest;
    totalInterest += interest;
    const pay = Math.min(bal, debt.minimumPayment);
    bal -= pay;
    if (bal <= 0.005) {
      months = m;
      break;
    }
  }

  if (months === 0) {
    return {
      monthlyInterest,
      monthlyPrincipal,
      monthsRemaining: null,
      payoffYear: null,
      payoffMonth: null,
      totalInterestRemaining: null,
      progressPct,
      hasNegativeAmortization: false,
    };
  }

  const dt = shiftMonth(startYear, startMonth, months - 1);
  return {
    monthlyInterest,
    monthlyPrincipal,
    monthsRemaining: months,
    payoffYear: dt.year,
    payoffMonth: dt.month,
    totalInterestRemaining: round2(totalInterest),
    progressPct,
    hasNegativeAmortization: false,
  };
}
