import type { Budget, Category, Language, Transaction } from "@/types/models";
import { round2 } from "@/lib/utils";
import { translateCategoryName } from "@/lib/i18n/translations";
import {
  computeBudgetTotals,
  getEffectiveTransactionType,
  getReferenceDayForMonth,
} from "./budgetEngine";
import { getDaysInMonth, getWeeksInMonth } from "./currency";

export type HealthLevel =
  | "Excellent"
  | "Good"
  | "Fair"
  | "Needs Attention"
  | "At Risk";

export interface HealthComponentScore {
  key:
    | "adherence"
    | "categoryHealth"
    | "weeklyProgress"
    | "planning"
    | "consistency";
  label: string;
  score: number;
  maxScore: number;
  percent: number;
  summary: string;
}

export interface BudgetHealthResult {
  score: number;
  level: HealthLevel;
  color: string;
  components: HealthComponentScore[];
  positives: string[];
  improvements: string[];
}

export function getHealthLevel(score: number): { level: HealthLevel; color: string } {
  if (score >= 90) return { level: "Excellent", color: "#10B981" };
  if (score >= 80) return { level: "Good", color: "#3B82F6" };
  if (score >= 70) return { level: "Fair", color: "#F59E0B" };
  if (score >= 60) return { level: "Needs Attention", color: "#F97316" };
  return { level: "At Risk", color: "#EF4444" };
}

/**
 * Budget Adherence (40 pts)
 * Matches the V1 spec examples:
 * - Budget 40,000 / Spent 38,000 (<= 100%) -> 40 / 40
 * - Budget 40,000 / Spent 44,000 (10% over) -> 28 / 40
 * - Budget 40,000 / Spent 55,000 (37.5% over) -> 10 / 40
 * Note: Mild under-spending stays at 40/40 (or gentle slight penalty only if budget isn't used at all).
 */
export function calculateAdherenceScore(totalBudget: number, totalSpent: number): number {
  if (totalBudget <= 0) {
    return totalSpent === 0 ? 30 : 10;
  }
  const ratio = totalSpent / totalBudget;
  if (ratio <= 1) {
    return 40;
  }
  const overPct = ratio - 1;
  if (overPct <= 0.1) {
    // 0% over -> 40, 10% over -> 28
    return round2(40 - (overPct / 0.1) * 12);
  }
  if (overPct <= 0.375) {
    // 10% over -> 28, 37.5% over -> 10
    return round2(28 - ((overPct - 0.1) / 0.275) * 18);
  }
  if (overPct <= 0.55) {
    // 37.5% over -> 10, 55% over -> 0
    return round2(Math.max(0, 10 - ((overPct - 0.375) / 0.175) * 10));
  }
  return 0;
}

export function calculateBudgetHealthScore(
  budget: Budget | null,
  transactions: Transaction[],
  categories: Category[],
  referenceDate?: Date,
  lang: Language = "en"
): BudgetHealthResult {
  const isEs = lang === "es";
  const totals = computeBudgetTotals(budget, transactions, categories);
  const catMap = new Map(categories.map((c) => [c.id, c]));

  const year = budget?.year ?? new Date().getFullYear();
  const month = budget?.month ?? new Date().getMonth() + 1;
  const daysInMonth = getDaysInMonth(year, month);
  const weeksInMonth = getWeeksInMonth(year, month);
  const elapsedDays = getReferenceDayForMonth(year, month, referenceDate);

  const positives: string[] = [];
  const improvements: string[] = [];

  // 1. Budget Adherence (40 pts) — checks total outflow (Expenses + Savings) against Income
  const planBase = totals.totalIncome > 0 ? totals.totalIncome : budget?.totalIncome ?? 0;
  const adherence = calculateAdherenceScore(planBase, totals.totalOutflow);
  if (planBase > 0 && totals.totalOutflow <= planBase) {
    positives.push(
      isEs
        ? "Te mantuviste dentro de tu presupuesto mensual"
        : "Stayed within overall monthly budget"
    );
  } else if (planBase > 0) {
    improvements.push(
      isEs
        ? "El total de gastos y ahorros superó tus ingresos del mes"
        : "Overall spending and savings exceeded monthly income"
    );
  } else {
    improvements.push(
      isEs
        ? "Agrega ingresos del mes para activar tu puntaje completo"
        : "Add monthly income to activate full budget scoring"
    );
  }

  // 2. Category Health (25 pts) — exceeding a Savings target is celebrated, never penalized
  const allocatedSummaries = totals.categorySummaries.filter((s) => s.allocated > 0 || s.spent > 0);
  const totalCats = allocatedSummaries.length;
  const healthyCats = allocatedSummaries.filter((s) => !s.isOverBudget).length;
  const overCats = allocatedSummaries.filter((s) => s.isOverBudget);
  const exceededSavingsCats = allocatedSummaries.filter((s) => s.isGoalExceeded);
  const categoryHealth =
    totalCats > 0 ? round2((healthyCats / totalCats) * 25) : 25;

  if (exceededSavingsCats.length > 0) {
    const firstSavingsName = translateCategoryName(
      catMap.get(exceededSavingsCats[0].categoryId)?.name ?? "Savings",
      lang
    );
    positives.push(
      isEs
        ? `Superaste tu meta de ahorro en ${firstSavingsName}`
        : `Exceeded your savings plan in ${firstSavingsName}`
    );
  }

  if (overCats.length === 0 && totalCats > 0) {
    positives.push(
      isEs
        ? `Las ${totalCats} categorías están dentro de su límite`
        : `All ${totalCats} budget categories are within limits`
    );
  } else {
    for (const over of overCats.slice(0, 2)) {
      const rawName = catMap.get(over.categoryId)?.name ?? "Category";
      const name = translateCategoryName(rawName, lang);
      improvements.push(
        isEs ? `Se excedió el presupuesto de ${name}` : `${name} budget exceeded`
      );
    }
  }

  // 3. Weekly Progress (15 pts) — true expenses only, so lump-sum savings deposits never penalize pace
  const monthlyExpenseBudget =
    totals.totalExpenseAllocated > 0
      ? totals.totalExpenseAllocated
      : totals.totalAllocated > 0
        ? totals.totalAllocated
        : planBase;
  const weeklyTarget = monthlyExpenseBudget > 0 ? monthlyExpenseBudget / weeksInMonth : 0;
  const currentWeek = Math.min(weeksInMonth, Math.ceil(elapsedDays / 7));
  const weeklyTotals = Array.from({ length: currentWeek }, () => 0);
  for (const tx of transactions) {
    if (getEffectiveTransactionType(tx, catMap) !== "expense") continue;
    const day = Number(tx.date.slice(8, 10)) || 1;
    const wIdx = Math.min(currentWeek - 1, Math.max(0, Math.floor((day - 1) / 7)));
    weeklyTotals[wIdx] = round2(weeklyTotals[wIdx] + tx.amountBaseCurrency);
  }
  let weeklyProgress = 15;
  if (weeklyTarget > 0) {
    const weeksWithin = weeklyTotals.filter((w) => w <= weeklyTarget * 1.1).length;
    const withinRatio = currentWeek > 0 ? weeksWithin / currentWeek : 1;
    const maxSpikeRatio =
      weeklyTotals.length > 0 ? Math.max(...weeklyTotals) / weeklyTarget : 0;
    const spikePenalty = maxSpikeRatio > 1.35 ? Math.min(4, (maxSpikeRatio - 1.35) * 4) : 0;
    weeklyProgress = round2(Math.max(0, Math.min(15, withinRatio * 15 - spikePenalty)));
    if (weeklyProgress >= 12) {
      positives.push(
        isEs
          ? "Tu ritmo de gasto semanal es estable y equilibrado"
          : "Weekly spending pace is steady and balanced"
      );
    } else {
      improvements.push(
        isEs
          ? "Una o más semanas superaron la meta semanal"
          : "One or more weeks exceeded the weekly spending target"
      );
    }
  }

  // 4. Budget Planning (10 pts)
  let planningScore = 0;
  if (planBase > 0) {
    const overAllocRatio =
      totals.totalAllocated > planBase
        ? (totals.totalAllocated - planBase) / planBase
        : 0;
    planningScore =
      totals.totalAllocated <= planBase
        ? round2(Math.min(10, (totals.totalAllocated / planBase) * 10))
        : round2(Math.max(4, 10 - overAllocRatio * 20));

    if (totals.totalAllocated > planBase) {
      improvements.push(
        isEs
          ? "Tus categorías planificadas superan tus ingresos del mes"
          : "Planned categories exceed your monthly income"
      );
    } else if (totals.allocatedPct >= 90) {
      positives.push(
        isEs
          ? `Tu plan cubre el ${Math.round(totals.allocatedPct)}% de tus ingresos del mes`
          : `Budget plan covers ${Math.round(totals.allocatedPct)}% of monthly income`
      );
    } else {
      improvements.push(
        isEs
          ? "Asigna los ingresos sin asignar a categorías de tu presupuesto"
          : "Assign remaining unallocated income to budget categories"
      );
    }
  } else {
    planningScore = totals.totalAllocated > 0 ? 5 : 0;
  }

  // 5. Transaction Consistency (10 pts)
  const uniqueDays = new Set(
    transactions.map((t) => t.date.slice(0, 10)).filter(Boolean)
  ).size;
  const targetDays = Math.min(10, Math.max(3, Math.round((elapsedDays / daysInMonth) * 12)));
  const consistencyScore =
    transactions.length === 0
      ? 0
      : round2(Math.min(10, (uniqueDays / targetDays) * 10));

  if (consistencyScore >= 8) {
    positives.push(
      isEs
        ? `Registro constante durante ${uniqueDays} días activos`
        : `Consistent tracking across ${uniqueDays} active days`
    );
  } else if (transactions.length > 0) {
    improvements.push(
      isEs
        ? "Registra tus movimientos con más frecuencia para mejorar"
        : "Log transactions more regularly to boost consistency"
    );
  } else {
    improvements.push(
      isEs
        ? "Empieza a registrar gastos para crear tu racha"
        : "Start logging expenses to build your tracking streak"
    );
  }

  const totalScore = Math.round(
    Math.min(
      100,
      Math.max(
        0,
        adherence + categoryHealth + weeklyProgress + planningScore + consistencyScore
      )
    )
  );
  const { level, color } = getHealthLevel(totalScore);

  const components: HealthComponentScore[] = [
    {
      key: "adherence",
      label: isEs ? "Cumplimiento del presupuesto" : "Budget Adherence",
      score: adherence,
      maxScore: 40,
      percent: round2((adherence / 40) * 100),
      summary:
        planBase > 0
          ? isEs
            ? `${Math.round((totals.totalSpent / planBase) * 100)}% de tus ingresos usados`
            : `${Math.round((totals.totalSpent / planBase) * 100)}% of monthly income used`
          : isEs
            ? "Sin ingresos registrados aún"
            : "No income recorded yet",
    },
    {
      key: "categoryHealth",
      label: isEs ? "Salud por categorías" : "Category Health",
      score: categoryHealth,
      maxScore: 25,
      percent: round2((categoryHealth / 25) * 100),
      summary: isEs
        ? `${healthyCats} de ${Math.max(totalCats, 1)} categorías dentro del límite`
        : `${healthyCats} of ${Math.max(totalCats, 1)} categories within limit`,
    },
    {
      key: "weeklyProgress",
      label: isEs ? "Progreso semanal" : "Weekly Progress",
      score: weeklyProgress,
      maxScore: 15,
      percent: round2((weeklyProgress / 15) * 100),
      summary:
        weeklyTarget > 0
          ? isEs
            ? `Seguimiento en ${currentWeek} semana${currentWeek === 1 ? "" : "s"}`
            : `Tracked across ${currentWeek} week${currentWeek === 1 ? "" : "s"}`
          : isEs
            ? "Agrega asignaciones para metas semanales"
            : "Add budget allocations for weekly targets",
    },
    {
      key: "planning",
      label: isEs ? "Planificación del presupuesto" : "Budget Planning",
      score: planningScore,
      maxScore: 10,
      percent: round2((planningScore / 10) * 100),
      summary:
        planBase > 0
          ? isEs
            ? `${Math.round(totals.allocatedPct)}% de tus ingresos planificados`
            : `${Math.round(totals.allocatedPct)}% of income planned`
          : isEs
            ? "Agrega ingresos para completar tu plan mensual"
            : "Add income to complete your monthly plan",
    },
    {
      key: "consistency",
      label: isEs ? "Constancia de registro" : "Tracking Consistency",
      score: consistencyScore,
      maxScore: 10,
      percent: round2((consistencyScore / 10) * 100),
      summary: isEs
        ? `${uniqueDays} día${uniqueDays === 1 ? "" : "s"} activo${uniqueDays === 1 ? "" : "s"} registrado${uniqueDays === 1 ? "" : "s"}`
        : `${uniqueDays} active day${uniqueDays === 1 ? "" : "s"} logged`,
    },
  ];

  return {
    score: totalScore,
    level,
    color,
    components,
    positives,
    improvements,
  };
}
