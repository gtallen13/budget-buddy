import type {
  Category,
  Currency,
  SavingsGoal,
  SavingsGoalFrequency,
  SavingsGoalTemplate,
} from "@/types/models";
import { round2 } from "@/lib/utils";
import { convertCurrency, shiftMonth } from "./currency";
import { isSavingsCategory, isUnallocatedCategory } from "./budgetEngine";

export interface GoalTemplateConfig {
  key: SavingsGoalTemplate;
  nameEn: string;
  nameEs: string;
  icon: string;
  color: string;
}

export const SAVINGS_GOAL_TEMPLATES: GoalTemplateConfig[] = [
  {
    key: "emergency_fund",
    nameEn: "Emergency Fund",
    nameEs: "Fondo de Emergencia",
    icon: "shield-check",
    color: "#10B981",
  },
  {
    key: "vacation",
    nameEn: "Vacation",
    nameEs: "Vacaciones",
    icon: "plane",
    color: "#3B82F6",
  },
  {
    key: "car_moto",
    nameEn: "Car / Moto",
    nameEs: "Carro o Moto",
    icon: "car",
    color: "#F97316",
  },
  {
    key: "home_repairs",
    nameEn: "Home Repairs",
    nameEs: "Reparaciones del Hogar",
    icon: "home",
    color: "#6D28D9",
  },
  {
    key: "education",
    nameEn: "Education",
    nameEs: "Estudios",
    icon: "graduation-cap",
    color: "#6366F1",
  },
  {
    key: "health",
    nameEn: "Health & Wellness",
    nameEs: "Salud y Bienestar",
    icon: "heart",
    color: "#EC4899",
  },
  {
    key: "celebrations",
    nameEn: "Celebrations",
    nameEs: "Celebraciones",
    icon: "gift",
    color: "#F59E0B",
  },
  {
    key: "retirement",
    nameEn: "Retirement / 401k",
    nameEs: "Retiro / Inversiones",
    icon: "trending-up",
    color: "#14B8A6",
  },
  {
    key: "custom",
    nameEn: "Custom Goal",
    nameEs: "Meta Personalizada",
    icon: "target",
    color: "#6D28D9",
  },
];

export interface SavingsCategoryPreset {
  key: string;
  name: string;
  icon: string;
  color: string;
}

export const SAVINGS_CATEGORY_PRESETS: SavingsCategoryPreset[] = [
  { key: "emergency_fund", name: "Emergency Fund", icon: "shield-check", color: "#10B981" },
  { key: "retirement", name: "Retirement / 401k", icon: "trending-up", color: "#14B8A6" },
  { key: "investments", name: "Investments", icon: "landmark", color: "#3B82F6" },
  { key: "education", name: "Education", icon: "graduation-cap", color: "#6366F1" },
  { key: "vacation", name: "Vacation", icon: "plane", color: "#F59E0B" },
];

export function periodsPerMonthForFrequency(frequency: SavingsGoalFrequency): number {
  if (frequency === "weekly") return 52 / 12;
  if (frequency === "biweekly") return 26 / 12;
  return 1;
}

export function monthlyEquivalentContribution(
  contributionAmount: number | undefined,
  frequency: SavingsGoalFrequency | undefined
): number {
  if (!contributionAmount || !Number.isFinite(contributionAmount) || contributionAmount <= 0) {
    return 0;
  }
  const mult = periodsPerMonthForFrequency(frequency ?? "monthly");
  return round2(contributionAmount * mult);
}

export function monthsBetweenDateAndTarget(
  referenceDate: Date,
  targetDateIso?: string
): number | null {
  if (!targetDateIso || !/^\d{4}-\d{2}-\d{2}$/.test(targetDateIso)) return null;
  const [yStr, mStr, dStr] = targetDateIso.split("-");
  const ty = Number(yStr);
  const tm = Number(mStr);
  const td = Number(dStr);
  if (!ty || !tm || !td) return null;

  const refYear = referenceDate.getFullYear();
  const refMonth = referenceDate.getMonth() + 1;
  const refDay = referenceDate.getDate();

  let months = (ty - refYear) * 12 + (tm - refMonth);
  if (td > refDay) {
    months += (td - refDay) / 30;
  } else if (td < refDay) {
    months -= (refDay - td) / 30;
  }
  return Math.max(0, Math.ceil(months));
}

export function calculateRecommendedContribution(params: {
  targetAmount: number;
  currentBalance: number;
  monthsUntilTarget: number;
  frequency: SavingsGoalFrequency;
  annualInterestRate?: number;
}): number {
  const { targetAmount, currentBalance, monthsUntilTarget, frequency, annualInterestRate = 0 } =
    params;
  const remaining = Math.max(0, targetAmount - currentBalance);
  if (remaining <= 0.005) return 0;

  const safeMonths = Math.max(1, monthsUntilTarget);
  const r = Math.max(0, annualInterestRate) / 100 / 12;

  let monthlyNeeded: number;
  if (r <= 0.0000001) {
    monthlyNeeded = remaining / safeMonths;
  } else {
    const growth = Math.pow(1 + r, safeMonths);
    const futureCurrent = currentBalance * growth;
    const shortfall = Math.max(0, targetAmount - futureCurrent);
    if (shortfall <= 0.005) return 0;
    const annuityFactor = (growth - 1) / r;
    monthlyNeeded = shortfall / annuityFactor;
  }

  const periodsPerMonth = periodsPerMonthForFrequency(frequency);
  return round2(monthlyNeeded / periodsPerMonth);
}

export interface SavingsGoalProjection {
  remainingAmount: number;
  progressPct: number;
  isReached: boolean;
  monthlyContribution: number;
  monthsUntilTarget: number | null;
  recommendedPerPeriod: number | null;
  recommendedMonthly: number | null;
  isOnTrack: boolean | null;
  monthsToGoal: number | null;
  projectedYear: number | null;
  projectedMonth: number | null;
  estimatedInterestEarned: number;
  projectedBalanceAtTargetDate: number | null;
}

export function projectSavingsGoal(
  goal: Pick<
    SavingsGoal,
    | "targetAmount"
    | "currentBalance"
    | "targetDate"
    | "contributionAmount"
    | "frequency"
    | "annualInterestRate"
  >,
  referenceDate: Date = new Date()
): SavingsGoalProjection {
  const target = Math.max(0, goal.targetAmount);
  const current = Math.max(0, goal.currentBalance);
  const remainingAmount = round2(Math.max(0, target - current));
  const progressPct = target > 0 ? round2((current / target) * 100) : current > 0 ? 100 : 0;
  const isReached = target > 0 && current >= target - 0.005;

  const frequency: SavingsGoalFrequency = goal.frequency ?? "monthly";
  const monthlyContribution = monthlyEquivalentContribution(goal.contributionAmount, frequency);
  const monthlyRate = Math.max(0, Math.min(100, goal.annualInterestRate || 0)) / 100 / 12;

  const monthsUntilTarget = monthsBetweenDateAndTarget(referenceDate, goal.targetDate);
  let recommendedPerPeriod: number | null = null;
  let recommendedMonthly: number | null = null;
  let isOnTrack: boolean | null = null;

  if (monthsUntilTarget !== null) {
    if (isReached) {
      recommendedPerPeriod = 0;
      recommendedMonthly = 0;
      isOnTrack = true;
    } else if (monthsUntilTarget === 0) {
      recommendedPerPeriod = remainingAmount;
      recommendedMonthly = remainingAmount;
      isOnTrack = monthlyContribution >= remainingAmount - 0.01;
    } else {
      recommendedPerPeriod = calculateRecommendedContribution({
        targetAmount: target,
        currentBalance: current,
        monthsUntilTarget,
        frequency,
        annualInterestRate: goal.annualInterestRate,
      });
      recommendedMonthly = monthlyEquivalentContribution(recommendedPerPeriod, frequency);
      if (goal.contributionAmount && goal.contributionAmount > 0) {
        isOnTrack = goal.contributionAmount + 0.01 >= recommendedPerPeriod;
      }
    }
  }

  let projectedBalanceAtTargetDate: number | null = null;
  let interestByTargetDate = 0;
  if (monthsUntilTarget !== null) {
    let bal = current;
    let totalInterest = 0;
    for (let m = 0; m < monthsUntilTarget; m += 1) {
      const interest = bal * monthlyRate;
      totalInterest += interest;
      bal = bal + interest + monthlyContribution;
    }
    projectedBalanceAtTargetDate = round2(bal);
    interestByTargetDate = round2(totalInterest);
  }

  let monthsToGoal: number | null = null;
  let projectedYear: number | null = null;
  let projectedMonth: number | null = null;
  let estimatedInterestEarned = interestByTargetDate;

  if (isReached) {
    monthsToGoal = 0;
    projectedYear = referenceDate.getFullYear();
    projectedMonth = referenceDate.getMonth() + 1;
    estimatedInterestEarned = 0;
  } else if (monthlyContribution > 0 || (monthlyRate > 0 && current > 0)) {
    let bal = current;
    let totalInterest = 0;
    const MAX_MONTHS = 600;
    for (let m = 1; m <= MAX_MONTHS; m += 1) {
      const interest = bal * monthlyRate;
      totalInterest += interest;
      bal = bal + interest + monthlyContribution;
      if (bal >= target - 0.005) {
        monthsToGoal = m;
        const shifted = shiftMonth(
          referenceDate.getFullYear(),
          referenceDate.getMonth() + 1,
          m
        );
        projectedYear = shifted.year;
        projectedMonth = shifted.month;
        estimatedInterestEarned = round2(totalInterest);
        break;
      }
    }
  }

  return {
    remainingAmount,
    progressPct,
    isReached,
    monthlyContribution,
    monthsUntilTarget,
    recommendedPerPeriod,
    recommendedMonthly,
    isOnTrack,
    monthsToGoal,
    projectedYear,
    projectedMonth,
    estimatedInterestEarned,
    projectedBalanceAtTargetDate,
  };
}

export interface GoalsPortfolioSummary {
  activeCount: number;
  completedCount: number;
  totalSavedBase: number;
  totalTargetBase: number;
  overallProgressPct: number;
  topActiveGoal: SavingsGoal | null;
}

export function summarizeSavingsGoals(params: {
  goals: SavingsGoal[];
  baseCurrency: Currency;
  usdToHnl: number;
}): GoalsPortfolioSummary {
  const { goals, baseCurrency, usdToHnl } = params;
  const active = goals.filter((g) => g.status === "active");
  const completedCount = goals.filter((g) => g.status === "completed").length;

  let totalSavedBase = 0;
  let totalTargetBase = 0;
  for (const g of active) {
    totalSavedBase = round2(
      totalSavedBase + convertCurrency(g.currentBalance, g.currency, baseCurrency, usdToHnl)
    );
    totalTargetBase = round2(
      totalTargetBase + convertCurrency(g.targetAmount, g.currency, baseCurrency, usdToHnl)
    );
  }

  const overallProgressPct =
    totalTargetBase > 0
      ? round2(Math.min(100, (totalSavedBase / totalTargetBase) * 100))
      : totalSavedBase > 0
        ? 100
        : 0;

  // Pick highest-progress active goal (or first active goal) as spotlight
  const sortedActive = [...active].sort((a, b) => {
    const pctA = a.targetAmount > 0 ? a.currentBalance / a.targetAmount : 0;
    const pctB = b.targetAmount > 0 ? b.currentBalance / b.targetAmount : 0;
    return pctB - pctA;
  });

  return {
    activeCount: active.length,
    completedCount,
    totalSavedBase,
    totalTargetBase,
    overallProgressPct,
    topActiveGoal: sortedActive[0] ?? null,
  };
}

export function getDefaultSavingsCategoryId(categories: Category[]): string | undefined {
  const active = categories.filter((c) => !c.archived && !isUnallocatedCategory(c));
  const exactSavings = active.find(
    (c) =>
      isSavingsCategory(c) &&
      (c.name.trim().toLowerCase() === "savings" || c.name.trim().toLowerCase() === "ahorro")
  );
  if (exactSavings) return exactSavings.id;
  const anySavings = active.find((c) => isSavingsCategory(c));
  return anySavings?.id;
}
