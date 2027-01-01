import type {
  Achievement,
  AchievementUnlock,
  Budget,
  Category,
  Debt,
  DebtPayment,
  RecurringExpense,
  SavingsGoal,
  SavingsGoalEntry,
  Transaction,
} from "@/types/models";
import { generateId } from "@/lib/utils";
import { computeBudgetTotals, getMonthTransactions } from "./budgetEngine";
import { getMonthKey, shiftMonth } from "./currency";
import { isMortgageDebt } from "./debtEngine";

export const ACHIEVEMENT_DEFINITIONS: Achievement[] = [
  {
    id: "first_budget",
    name: "First Budget Created",
    description: "Build and save your very first monthly budget plan.",
    icon: "target",
    color: "#6D28D9",
    repeatable: false,
  },
  {
    id: "zero_based_pro",
    name: "Zero-Based Pro",
    description: "Allocate 100% of your monthly income with zero left unallocated.",
    icon: "pie-chart",
    color: "#10B981",
    repeatable: true,
  },
  {
    id: "under_budget",
    name: "Stayed Under Budget",
    description: "Keep total monthly spending under your monthly income.",
    icon: "shield-check",
    color: "#3B82F6",
    repeatable: true,
  },
  {
    id: "streak_7_days",
    name: "7-Day Tracking Streak",
    description: "Log income or expenses across 7 different days in a month.",
    icon: "flame",
    color: "#F97316",
    repeatable: true,
  },
  {
    id: "saved_more",
    name: "Saved More Than Last Month",
    description: "Save more this month compared to the previous month.",
    icon: "trending-up",
    color: "#10B981",
    repeatable: true,
  },
  {
    id: "recurring_master",
    name: "Recurring Master",
    description: "Plan your recurring expenses in your monthly budget and stay on top of fixed bills.",
    icon: "repeat",
    color: "#8B5CF6",
    repeatable: true,
  },
  {
    id: "budget_review_champ",
    name: "Budget Review Champion",
    description: "Make thoughtful mid-month adjustments to keep your plan realistic.",
    icon: "award",
    color: "#F59E0B",
    repeatable: true,
  },
  {
    id: "six_months_streak",
    name: "6 Consecutive Budgets",
    description: "Create 6 monthly budgets to build a lasting money habit.",
    icon: "trophy",
    color: "#EC4899",
    repeatable: false,
  },
  {
    id: "debt_plan_started",
    name: "Snowball Started",
    description: "Add your first debt and build your personalized payoff snowball.",
    icon: "snowflake",
    color: "#6D28D9",
    repeatable: false,
  },
  {
    id: "first_debt_crushed",
    name: "First Debt Crushed",
    description: "Completely pay off your first debt and roll its payment forward.",
    icon: "zap",
    color: "#10B981",
    repeatable: false,
  },
  {
    id: "debt_free_champion",
    name: "Consumer Debt-Free",
    description: "Pay off every single consumer debt in your Debt Snowball plan.",
    icon: "trophy",
    color: "#10B981",
    repeatable: false,
  },
  {
    id: "first_savings_goal",
    name: "Goal Setter",
    description: "Create your first Savings Goal and start building toward a target.",
    icon: "target",
    color: "#10B981",
    repeatable: false,
  },
  {
    id: "goal_reached",
    name: "Goal Reached!",
    description: "Hit 100% of your target on a Savings Goal.",
    icon: "trophy",
    color: "#10B981",
    repeatable: false,
  },
];

export function evaluateAchievements(params: {
  userId: string;
  budgets: Budget[];
  transactions: Transaction[];
  categories: Category[];
  existingUnlocks: AchievementUnlock[];
  debts?: Debt[];
  debtPayments?: DebtPayment[];
  savingsGoals?: SavingsGoal[];
  savingsGoalEntries?: SavingsGoalEntry[];
  recurringExpenses?: RecurringExpense[];
}): AchievementUnlock[] {
  const {
    userId,
    budgets,
    transactions,
    categories,
    existingUnlocks,
    debts = [],
    debtPayments = [],
    savingsGoals = [],
    savingsGoalEntries = [],
    recurringExpenses = [],
  } = params;
  const nowIso = new Date().toISOString();
  const unlocks = [...existingUnlocks];

  const hasUnlock = (achievementId: string, month?: string) =>
    unlocks.some(
      (u) =>
        u.achievementId === achievementId &&
        (month ? u.month === month : true)
    );

  const unlock = (achievementId: string, month?: string) => {
    if (hasUnlock(achievementId, month)) return;
    unlocks.push({
      id: generateId("ach"),
      userId,
      achievementId,
      month,
      earnedAt: nowIso,
    });
  };

  if (budgets.length >= 1) {
    unlock("first_budget");
  }

  if (budgets.length >= 6) {
    unlock("six_months_streak");
  }

  if (debts.length >= 1) {
    unlock("debt_plan_started");
  }

  const paidOffDebts = debts.filter((d) => d.status === "paid_off" || d.currentBalance <= 0.005);
  if (paidOffDebts.length >= 1 || debtPayments.some((p) => p.balanceAfter <= 0.005)) {
    unlock("first_debt_crushed");
  }

  const consumerDebts = debts.filter((d) => !isMortgageDebt(d));
  if (
    consumerDebts.length >= 1 &&
    consumerDebts.every((d) => d.status === "paid_off" || d.currentBalance <= 0.005)
  ) {
    unlock("debt_free_champion");
  }

  if (savingsGoals.length >= 1 || savingsGoalEntries.length >= 1) {
    unlock("first_savings_goal");
  }

  if (
    savingsGoals.some(
      (g) => g.status === "completed" || (g.targetAmount > 0 && g.currentBalance >= g.targetAmount - 0.005)
    )
  ) {
    unlock("goal_reached");
  }

  for (const budget of budgets) {
    const monthKey = getMonthKey(budget.year, budget.month);
    const monthTxs = getMonthTransactions(transactions, budget.id, budget.year, budget.month);
    const totals = computeBudgetTotals(budget, monthTxs, categories);

    if (totals.totalIncome > 0 && totals.unallocatedAmount === 0) {
      unlock("zero_based_pro", monthKey);
    }

    if (
      totals.totalIncome > 0 &&
      totals.totalOutflow > 0 &&
      totals.totalOutflow <= totals.totalIncome
    ) {
      unlock("under_budget", monthKey);
    }

    const activeDays = new Set(monthTxs.map((t) => (t.date ?? "").slice(0, 10)).filter(Boolean)).size;
    if (activeDays >= 7) {
      unlock("streak_7_days", monthKey);
    }

    const recurring = monthTxs.filter((t) => t.type === "expense" && Boolean(t.recurringExpenseId));
    if (
      (recurringExpenses.some((r) => r.active) && totals.totalAllocated > 0) ||
      (recurring.length > 0 && recurring.every((t) => Boolean(t.recurringConfirmed)))
    ) {
      unlock("recurring_master", monthKey);
    }

    const hasAdjustments = budget.allocations.some((a) => (a.adjustmentHistory ?? []).length > 0);
    if (hasAdjustments) {
      unlock("budget_review_champ", monthKey);
    }

    // Compare total retained savings (explicit Savings + unspent cash) against previous month
    const prev = shiftMonth(budget.year, budget.month, -1);
    const prevBudget = budgets.find((b) => b.year === prev.year && b.month === prev.month);
    if (prevBudget) {
      const prevTxs = getMonthTransactions(transactions, prevBudget.id, prev.year, prev.month);
      const prevTotals = computeBudgetTotals(prevBudget, prevTxs, categories);
      const thisSaved = totals.totalIncome - totals.totalSpent;
      const prevSaved = prevTotals.totalIncome - prevTotals.totalSpent;
      if (totals.totalIncome > 0 && prevTotals.totalIncome > 0 && thisSaved > prevSaved) {
        unlock("saved_more", monthKey);
      }
    }
  }

  return unlocks;
}
