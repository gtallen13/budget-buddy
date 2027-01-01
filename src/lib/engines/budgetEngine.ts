import type {
  Budget,
  BudgetAllocation,
  Category,
  CategoryKind,
  Language,
  QuickAllocateStrategy,
  RecurringExpense,
  RecurringIncome,
  Transaction,
  TransactionType,
} from "@/types/models";
import { generateId, round2 } from "@/lib/utils";
import {
  convertCurrency,
  getBudgetId,
  getDaysInMonth,
  getMonthKey,
  getWeeksInMonth,
} from "./currency";
import {
  formatDeductionsNote,
  getRecurringIncomeBreakdown,
} from "./incomeDeductions";

export interface CategorySpentSummary {
  categoryId: string;
  kind: CategoryKind;
  allocated: number;
  planned: number;
  spent: number;
  remaining: number;
  percentUsed: number;
  weeklyTarget: number;
  isOverBudget: boolean;
  isGoalExceeded: boolean;
  exceededBy: number;
}

export interface ComputedBudgetTotals {
  totalIncome: number;
  totalAllocated: number;
  totalExpenseAllocated: number;
  totalSavingsAllocated: number;
  totalSpent: number; // True expenses only
  totalSaved: number; // Logged savings & linked goal deposits
  totalOutflow: number; // totalSpent + totalSaved
  remainingCash: number; // totalIncome - totalSpent - totalSaved
  unallocatedAmount: number; // max(0, totalIncome - nonSystemAllocated)
  budgetUsedPct: number; // (totalSpent + totalSaved) / totalIncome * 100
  spentPct: number; // totalSpent / totalIncome * 100
  savedPct: number; // totalSaved / totalIncome * 100
  allocatedPct: number;
  unallocatedPct: number;
  spentByCategory: Record<string, number>;
  categorySummaries: CategorySpentSummary[];
}

export function isUnallocatedCategory(cat?: Category | null): boolean {
  if (!cat) return false;
  return Boolean(cat.isSystem) || (cat.name ?? "").trim().toLowerCase() === "unallocated";
}

export function isSavingsCategory(cat?: Category | null): boolean {
  if (!cat || isUnallocatedCategory(cat)) return false;
  if (cat.kind === "savings") return true;
  if (cat.kind === "expense") return false;
  const n = (cat.name ?? "").trim().toLowerCase();
  return n === "savings" || n === "ahorro";
}

export function getCategoryKind(cat?: Category | null): CategoryKind {
  return isSavingsCategory(cat) ? "savings" : "expense";
}

export function getEffectiveTransactionType(
  tx: Pick<Transaction, "type" | "categoryId">,
  catMap: Map<string, Category>
): TransactionType {
  if (tx.type === "income") return "income";
  if (tx.type === "savings") return "savings";
  if (tx.categoryId && isSavingsCategory(catMap.get(tx.categoryId))) {
    return "savings";
  }
  return "expense";
}

export function isOtherCategory(cat?: Category | null): boolean {
  if (!cat) return false;
  const n = (cat.name ?? "").trim().toLowerCase();
  return n === "other" || n === "otros";
}

export function sortCategoriesWithOtherLast(categories: Category[]): Category[] {
  const regular: Category[] = [];
  const others: Category[] = [];
  for (const cat of categories) {
    if (isOtherCategory(cat)) others.push(cat);
    else regular.push(cat);
  }
  return [...regular, ...others];
}

export function ensureUnallocatedCategory(
  categories: Category[],
  userId: string
): Category[] {
  if (categories.some((c) => isUnallocatedCategory(c))) {
    return categories;
  }
  const now = new Date().toISOString();
  return [
    ...categories,
    {
      id: `cat_unallocated_${userId}`,
      userId,
      name: "Unallocated",
      icon: "wallet",
      color: "#94A3B8",
      isSystem: true,
      archived: false,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export function getMonthTransactions(
  transactions: Transaction[],
  budgetId: string,
  year: number,
  month: number
): Transaction[] {
  const prefix = getMonthKey(year, month);
  return transactions.filter(
    (t) => t.budgetId === budgetId || (t.date ?? "").slice(0, 7) === prefix
  );
}

export function stripMonthIncomeTransactions(
  transactions: Transaction[],
  budgetIds: string[],
  year: number,
  month: number
): Transaction[] {
  const idSet = new Set(budgetIds.filter(Boolean));
  const prefix = getMonthKey(year, month);
  return transactions.filter((tx) => {
    if (tx.type !== "income") return true;
    const isTargetMonth =
      (tx.budgetId ? idSet.has(tx.budgetId) : false) ||
      (tx.date ?? "").slice(0, 7) === prefix;
    return !isTargetMonth;
  });
}

export function computeBudgetTotals(
  budget: Budget | null,
  transactions: Transaction[],
  categories: Category[]
): ComputedBudgetTotals {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const spentByCategory: Record<string, number> = {};
  let totalIncome = 0;
  let totalSpent = 0;
  let totalSaved = 0;

  for (const tx of transactions) {
    const effectiveType = getEffectiveTransactionType(tx, catMap);
    if (effectiveType === "income") {
      totalIncome = round2(totalIncome + tx.amountBaseCurrency);
    } else if (effectiveType === "savings") {
      totalSaved = round2(totalSaved + tx.amountBaseCurrency);
      if (tx.categoryId) {
        spentByCategory[tx.categoryId] = round2(
          (spentByCategory[tx.categoryId] ?? 0) + tx.amountBaseCurrency
        );
      }
    } else {
      totalSpent = round2(totalSpent + tx.amountBaseCurrency);
      if (tx.categoryId) {
        spentByCategory[tx.categoryId] = round2(
          (spentByCategory[tx.categoryId] ?? 0) + tx.amountBaseCurrency
        );
      }
    }
  }

  // Fallback to budget.totalIncome when a draft budget has no logged income transactions yet
  if (totalIncome === 0 && budget && budget.totalIncome > 0) {
    totalIncome = budget.totalIncome;
  }

  const weeks = budget ? getWeeksInMonth(budget.year, budget.month) : 4;

  let nonSystemAllocated = 0;
  let totalExpenseAllocated = 0;
  let totalSavingsAllocated = 0;
  const allocations = budget?.allocations ?? [];
  for (const alloc of allocations) {
    const cat = catMap.get(alloc.categoryId);
    if (!isUnallocatedCategory(cat)) {
      const amt = Math.max(0, alloc.currentAmount);
      nonSystemAllocated = round2(nonSystemAllocated + amt);
      if (isSavingsCategory(cat)) {
        totalSavingsAllocated = round2(totalSavingsAllocated + amt);
      } else {
        totalExpenseAllocated = round2(totalExpenseAllocated + amt);
      }
    }
  }

  const totalOutflow = round2(totalSpent + totalSaved);
  const unallocatedAmount = round2(Math.max(0, totalIncome - nonSystemAllocated));
  const remainingCash = round2(totalIncome - totalOutflow);
  const budgetUsedPct =
    totalIncome > 0 ? round2((totalOutflow / totalIncome) * 100) : 0;
  const spentPct =
    totalIncome > 0 ? round2((totalSpent / totalIncome) * 100) : 0;
  const savedPct =
    totalIncome > 0 ? round2((totalSaved / totalIncome) * 100) : 0;
  const allocatedPct =
    totalIncome > 0 ? round2(Math.min(100, (nonSystemAllocated / totalIncome) * 100)) : 0;
  const unallocatedPct =
    totalIncome > 0 ? round2(Math.max(0, (unallocatedAmount / totalIncome) * 100)) : 0;

  const seenCats = new Set<string>();
  const categorySummaries: CategorySpentSummary[] = [];

  for (const alloc of allocations) {
    const cat = catMap.get(alloc.categoryId);
    if (isUnallocatedCategory(cat)) continue;
    seenCats.add(alloc.categoryId);
    const kind = getCategoryKind(cat);
    const spent = spentByCategory[alloc.categoryId] ?? 0;
    const allocated = round2(alloc.currentAmount);
    const remaining = round2(allocated - spent);
    const percentUsed =
      allocated > 0 ? round2((spent / allocated) * 100) : spent > 0 ? 100 : 0;
    const isOverBudget = kind === "expense" && spent > allocated;
    const isGoalExceeded = kind === "savings" && spent > allocated && spent > 0;
    categorySummaries.push({
      categoryId: alloc.categoryId,
      kind,
      allocated,
      planned: round2(alloc.plannedAmount),
      spent,
      remaining,
      percentUsed,
      weeklyTarget: round2(allocated / weeks),
      isOverBudget,
      isGoalExceeded,
      exceededBy: isOverBudget ? round2(spent - allocated) : 0,
    });
  }

  // Include any category that has activity even if not explicitly allocated
  for (const [catId, spent] of Object.entries(spentByCategory)) {
    if (seenCats.has(catId)) continue;
    const cat = catMap.get(catId);
    if (isUnallocatedCategory(cat)) continue;
    const kind = getCategoryKind(cat);
    const isOverBudget = kind === "expense" && spent > 0;
    const isGoalExceeded = kind === "savings" && spent > 0;
    categorySummaries.push({
      categoryId: catId,
      kind,
      allocated: 0,
      planned: 0,
      spent,
      remaining: round2(-spent),
      percentUsed: spent > 0 ? 100 : 0,
      weeklyTarget: 0,
      isOverBudget,
      isGoalExceeded,
      exceededBy: isOverBudget ? spent : 0,
    });
  }

  categorySummaries.sort((a, b) => {
    const aOther = isOtherCategory(catMap.get(a.categoryId)) ? 1 : 0;
    const bOther = isOtherCategory(catMap.get(b.categoryId)) ? 1 : 0;
    return aOther - bOther;
  });

  return {
    totalIncome,
    totalAllocated: nonSystemAllocated,
    totalExpenseAllocated,
    totalSavingsAllocated,
    totalSpent,
    totalSaved,
    totalOutflow,
    remainingCash,
    unallocatedAmount,
    budgetUsedPct,
    spentPct,
    savedPct,
    allocatedPct,
    unallocatedPct,
    spentByCategory,
    categorySummaries,
  };
}

export interface DailyPacingResult {
  daysInMonth: number;
  currentDay: number;
  remainingDays: number;
  monthProgressPct: number;
  budgetUsedPct: number;
  paceDeltaPct: number; // monthProgressPct - budgetUsedPct (positive = ahead / under pace)
  remainingBudget: number;
  safeToSpendToday: number;
  paceStatus: "ahead" | "on_track" | "watch" | "over";
  paceLabel: string;
  paceMessage: string;
}

export function getReferenceDayForMonth(
  year: number,
  month: number,
  referenceDate?: Date
): number {
  const daysInMonth = getDaysInMonth(year, month);
  const ref = referenceDate ?? new Date();
  const refYear = ref.getFullYear();
  const refMonth = ref.getMonth() + 1;

  if (year < refYear || (year === refYear && month < refMonth)) {
    return daysInMonth;
  }
  if (year > refYear || (year === refYear && month > refMonth)) {
    return 1;
  }
  return Math.min(daysInMonth, Math.max(1, ref.getDate()));
}

export function computeDailyPacing(
  budget: Budget | null,
  totals: ComputedBudgetTotals,
  year: number,
  month: number,
  referenceDate?: Date,
  lang: Language = "en"
): DailyPacingResult {
  const daysInMonth = getDaysInMonth(year, month);
  const currentDay = getReferenceDayForMonth(year, month, referenceDate);
  const remainingDays = Math.max(1, daysInMonth - currentDay + 1);
  const monthProgressPct = round2((currentDay / daysInMonth) * 100);
  const planBase = totals.totalIncome > 0 ? totals.totalIncome : budget?.totalIncome ?? 0;
  const budgetUsedPct =
    planBase > 0 ? round2((totals.totalOutflow / planBase) * 100) : 0;
  const remainingBudget = round2(planBase - totals.totalOutflow);
  const safeToSpendToday =
    remainingBudget > 0 ? round2(remainingBudget / remainingDays) : 0;
  const paceDeltaPct = round2(monthProgressPct - budgetUsedPct);

  const isEs = lang === "es";
  let paceStatus: DailyPacingResult["paceStatus"] = "on_track";
  let paceLabel = isEs ? "A buen ritmo" : "Right on pace";
  let paceMessage = isEs
    ? `Día ${currentDay} de ${daysInMonth} — tu gasto va acorde al ritmo del mes.`
    : `Day ${currentDay} of ${daysInMonth} — your spending matches the month's pace.`;

  if (planBase <= 0) {
    paceStatus = "on_track";
    paceLabel = isEs ? "Listo para planificar" : "Ready to plan";
    paceMessage = isEs
      ? "Agrega tus ingresos de este mes para activar tu disponible diario."
      : "Add your income for this month to unlock daily safe-to-spend pacing.";
  } else if (remainingBudget < 0) {
    paceStatus = "over";
    paceLabel = isEs ? "Sobre el límite" : "Over budget";
    paceMessage = isEs
      ? `Has gastado el ${budgetUsedPct}% de tu plan mensual. Revisemos y reajustemos.`
      : `You've spent ${budgetUsedPct}% of your monthly plan. Let's review and rebalance.`;
  } else if (paceDeltaPct >= 8) {
    paceStatus = "ahead";
    paceLabel = isEs ? "Vas adelantado" : "Ahead of pace";
    paceMessage = isEs
      ? `¡Buen ritmo! Llevas ${monthProgressPct}% del mes y solo has gastado ${budgetUsedPct}%.`
      : `Nice pacing! ${monthProgressPct}% through the month and only ${budgetUsedPct}% spent.`;
  } else if (paceDeltaPct < -8) {
    paceStatus = "watch";
    paceLabel = isEs ? "Gastando rápido" : "Spending fast";
    paceMessage = isEs
      ? `${budgetUsedPct}% gastado con ${monthProgressPct}% del mes transcurrido. Baja un poco el ritmo.`
      : `${budgetUsedPct}% spent at ${monthProgressPct}% through the month. Ease up slightly to stay balanced.`;
  }

  return {
    daysInMonth,
    currentDay,
    remainingDays,
    monthProgressPct,
    budgetUsedPct,
    paceDeltaPct,
    remainingBudget,
    safeToSpendToday,
    paceStatus,
    paceLabel,
    paceMessage,
  };
}

export interface OverspendingSuggestion {
  overCategoryId: string;
  overCategoryName: string;
  exceededAmount: number;
  suggestedFromCategoryId: string | null; // null means from Unallocated
  suggestedFromCategoryName: string;
  availableFromSource: number;
  recommendedMoveAmount: number;
}

export function detectOverspendingSuggestions(
  budget: Budget | null,
  totals: ComputedBudgetTotals,
  categories: Category[]
): OverspendingSuggestion[] {
  if (!budget) return [];
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const suggestions: OverspendingSuggestion[] = [];

  const overCats = totals.categorySummaries
    .filter((s) => s.isOverBudget && s.exceededBy > 0)
    .sort((a, b) => b.exceededBy - a.exceededBy);

  if (overCats.length === 0) return [];

  // Surplus candidates (non-over categories with remaining > 0)
  const surplusPool = totals.categorySummaries
    .filter((s) => !s.isOverBudget && s.remaining > 0)
    .map((s) => {
      const name = catMap.get(s.categoryId)?.name ?? "Category";
      return { categoryId: s.categoryId, name, available: s.remaining };
    })
    .sort((a, b) => {
      // Prefer discretionary categories (Entertainment, Other) first
      const score = (n: string) => {
        const l = n.toLowerCase();
        if (l.includes("entertainment") || l.includes("dining") || l.includes("shopping")) return 3;
        if (l.includes("other")) return 2;
        if (l.includes("savings")) return 0;
        return 1;
      };
      const diff = score(b.name) - score(a.name);
      return diff !== 0 ? diff : b.available - a.available;
    });

  let remainingUnallocated = totals.unallocatedAmount;

  for (const over of overCats) {
    const overName = catMap.get(over.categoryId)?.name ?? "Category";
    if (remainingUnallocated >= 1) {
      const move = round2(Math.min(over.exceededBy, remainingUnallocated));
      remainingUnallocated = round2(remainingUnallocated - move);
      suggestions.push({
        overCategoryId: over.categoryId,
        overCategoryName: overName,
        exceededAmount: over.exceededBy,
        suggestedFromCategoryId: null,
        suggestedFromCategoryName: "Unallocated",
        availableFromSource: move,
        recommendedMoveAmount: move,
      });
      continue;
    }

    const donor = surplusPool.find((d) => d.available > 0 && d.categoryId !== over.categoryId);
    if (donor) {
      const move = round2(Math.min(over.exceededBy, donor.available));
      donor.available = round2(donor.available - move);
      suggestions.push({
        overCategoryId: over.categoryId,
        overCategoryName: overName,
        exceededAmount: over.exceededBy,
        suggestedFromCategoryId: donor.categoryId,
        suggestedFromCategoryName: donor.name,
        availableFromSource: move,
        recommendedMoveAmount: move,
      });
    } else {
      suggestions.push({
        overCategoryId: over.categoryId,
        overCategoryName: overName,
        exceededAmount: over.exceededBy,
        suggestedFromCategoryId: null,
        suggestedFromCategoryName: "Unallocated",
        availableFromSource: 0,
        recommendedMoveAmount: over.exceededBy,
      });
    }
  }

  return suggestions;
}

export function applyQuickAllocate(
  strategy: QuickAllocateStrategy,
  totalIncome: number,
  allocations: BudgetAllocation[],
  categories: Category[],
  reasonTimestamp = new Date().toISOString()
): BudgetAllocation[] {
  const activeCats = categories.filter((c) => !c.archived && !isUnallocatedCategory(c));
  const activeIds = activeCats.map((c) => c.id);
  const allocMap = new Map(allocations.map((a) => [a.categoryId, a]));

  const baseList: BudgetAllocation[] = activeIds.map((categoryId) => {
    const existing = allocMap.get(categoryId);
    return existing
      ? { ...existing, adjustmentHistory: [...existing.adjustmentHistory] }
      : { categoryId, plannedAmount: 0, currentAmount: 0, adjustmentHistory: [] };
  });

  if (baseList.length === 0 || totalIncome <= 0) {
    return baseList;
  }

  const setWithHistory = (alloc: BudgetAllocation, next: number, reason: string) => {
    const rounded = round2(Math.max(0, next));
    if (rounded === alloc.currentAmount) return alloc;
    return {
      ...alloc,
      currentAmount: rounded,
      adjustmentHistory: [
        ...alloc.adjustmentHistory,
        {
          previousAmount: alloc.currentAmount,
          newAmount: rounded,
          reason,
          modifiedAt: reasonTimestamp,
        },
      ].slice(-50),
    };
  };

  if (strategy === "match_planned") {
    return baseList.map((a) => setWithHistory(a, a.plannedAmount, "Reset to planned allocation"));
  }

  if (strategy === "autofill_savings") {
    const allocatedSum = baseList.reduce((acc, a) => acc + a.currentAmount, 0);
    const remaining = round2(Math.max(0, totalIncome - allocatedSum));
    if (remaining <= 0) return baseList;
    const catMap = new Map(categories.map((c) => [c.id, c]));
    let targetIdx = baseList.findIndex((a) => isSavingsCategory(catMap.get(a.categoryId)));
    if (targetIdx === -1) {
      targetIdx = baseList.findIndex((a) =>
        (catMap.get(a.categoryId)?.name ?? "").toLowerCase().includes("saving")
      );
    }
    if (targetIdx === -1) targetIdx = baseList.length - 1;
    return baseList.map((a, idx) =>
      idx === targetIdx
        ? setWithHistory(a, a.currentAmount + remaining, "Auto-filled remaining to Savings")
        : a
    );
  }

  if (strategy === "distribute_even") {
    const allocatedSum = baseList.reduce((acc, a) => acc + a.currentAmount, 0);
    const remaining = round2(Math.max(0, totalIncome - allocatedSum));
    const pool = remaining > 0 ? remaining : totalIncome;
    const addMode = remaining > 0;
    const share = round2(Math.floor((pool / baseList.length) * 100) / 100);
    let distributed = 0;
    return baseList.map((a, idx) => {
      const addAmt =
        idx === baseList.length - 1 ? round2(pool - distributed) : share;
      distributed = round2(distributed + addAmt);
      const next = addMode ? a.currentAmount + addAmt : addAmt;
      return setWithHistory(a, next, "Distributed evenly across categories");
    });
  }

  // 50 / 30 / 20 Starter Split
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const bucketOf = (cat?: Category): "needs" | "wants" | "savings" => {
    if (isSavingsCategory(cat)) return "savings";
    const n = (cat?.name ?? "").toLowerCase();
    if (n.includes("saving") || n.includes("invest") || n.includes("emergency") || n.includes("debt")) {
      return "savings";
    }
    if (
      n.includes("housing") ||
      n.includes("rent") ||
      n.includes("food") ||
      n.includes("grocer") ||
      n.includes("utilit") ||
      n.includes("transport") ||
      n.includes("health") ||
      n.includes("insurance") ||
      n.includes("phone") ||
      n.includes("internet") ||
      n.includes("loan") ||
      n.includes("credit card") ||
      n.includes("préstamo") ||
      n.includes("tarjeta")
    ) {
      return "needs";
    }
    return "wants";
  };

  const groups: Record<"needs" | "wants" | "savings", BudgetAllocation[]> = {
    needs: [],
    wants: [],
    savings: [],
  };

  for (const a of baseList) {
    groups[bucketOf(catMap.get(a.categoryId))].push(a);
  }

  const bucketTargets: Record<"needs" | "wants" | "savings", number> = {
    needs: round2(totalIncome * 0.5),
    wants: round2(totalIncome * 0.3),
    savings: round2(totalIncome * 0.2),
  };

  // Redistribute empty buckets so 100% is always assigned
  const activeBuckets = (["needs", "wants", "savings"] as const).filter(
    (k) => groups[k].length > 0
  );
  const missingSum = (["needs", "wants", "savings"] as const)
    .filter((k) => groups[k].length === 0)
    .reduce((acc, k) => acc + bucketTargets[k], 0);
  if (missingSum > 0 && activeBuckets.length > 0) {
    const extraEach = missingSum / activeBuckets.length;
    for (const k of activeBuckets) {
      bucketTargets[k] = round2(bucketTargets[k] + extraEach);
    }
  }

  const nextAmounts = new Map<string, number>();
  for (const k of activeBuckets) {
    const items = groups[k];
    const target = bucketTargets[k];
    const share = round2(Math.floor((target / items.length) * 100) / 100);
    let assigned = 0;
    items.forEach((item, idx) => {
      const amt = idx === items.length - 1 ? round2(target - assigned) : share;
      assigned = round2(assigned + amt);
      nextAmounts.set(item.categoryId, amt);
    });
  }

  return baseList.map((a) =>
    setWithHistory(
      a,
      nextAmounts.get(a.categoryId) ?? 0,
      "Applied 50/30/20 starter split"
    )
  );
}

export function recordAllocationAdjustment(
  allocations: BudgetAllocation[],
  categoryId: string,
  newAmount: number,
  reason?: string
): BudgetAllocation[] {
  const rounded = round2(Math.max(0, newAmount));
  const now = new Date().toISOString();
  const exists = allocations.some((a) => a.categoryId === categoryId);

  if (!exists) {
    return [
      ...allocations,
      {
        categoryId,
        plannedAmount: rounded,
        currentAmount: rounded,
        adjustmentHistory: [
          {
            previousAmount: 0,
            newAmount: rounded,
            reason: reason || "Initial allocation",
            modifiedAt: now,
          },
        ],
      },
    ];
  }

  return allocations.map((a) => {
    if (a.categoryId !== categoryId) return a;
    if (a.currentAmount === rounded) return a;
    return {
      ...a,
      currentAmount: rounded,
      adjustmentHistory: [
        ...a.adjustmentHistory,
        {
          previousAmount: a.currentAmount,
          newAmount: rounded,
          reason: reason || "Manual adjustment",
          modifiedAt: now,
        },
      ].slice(-50),
    };
  });
}

export interface WizardSnowballAllocationItem {
  debtId: string;
  categoryId: string;
  amountBase: number;
}

export interface WizardSeedAllocationsResult {
  allocations: BudgetAllocation[];
  recurringByCategory: Record<string, number>;
  snowballByCategory: Record<string, number>;
}

/**
 * Computes planned Step-4 allocations for the Create Monthly Budget wizard.
 * - Sums selected recurring expenses and selected Debt Snowball monthly payments per category.
 * - When `previousBudget` is provided ("Copy from previous month" ON), uses
 *   `max(previousAmount, recurringSum + snowballSum)` so fixed bills & snowball payments are
 *   always covered without wiping out prior variable buffers.
 * - When `previousBudget` is null ("Copy from previous month" OFF), starts from the exact
 *   `recurringSum + snowballSum` per category.
 */
export function computeWizardSeedAllocations(params: {
  categories: Category[];
  previousBudget: Budget | null;
  selectedRecurringExpenses: RecurringExpense[];
  selectedSnowballItems?: WizardSnowballAllocationItem[];
  baseCurrency: "HNL" | "USD";
  usdToHnl: number;
}): WizardSeedAllocationsResult {
  const {
    categories,
    previousBudget,
    selectedRecurringExpenses,
    selectedSnowballItems = [],
    baseCurrency,
    usdToHnl,
  } = params;

  const recurringByCategory: Record<string, number> = {};
  for (const re of selectedRecurringExpenses) {
    if (!re.categoryId) continue;
    const baseAmt = convertCurrency(re.expectedAmount, re.currency, baseCurrency, usdToHnl);
    recurringByCategory[re.categoryId] = round2((recurringByCategory[re.categoryId] ?? 0) + baseAmt);
  }

  const snowballByCategory: Record<string, number> = {};
  for (const item of selectedSnowballItems) {
    if (!item.categoryId || !Number.isFinite(item.amountBase) || item.amountBase <= 0) continue;
    snowballByCategory[item.categoryId] = round2(
      (snowballByCategory[item.categoryId] ?? 0) + item.amountBase
    );
  }

  const activeCats = sortCategoriesWithOtherLast(
    categories.filter((c) => !c.archived && !isUnallocatedCategory(c))
  );

  const allocations: BudgetAllocation[] = activeCats.map((c) => {
    const recSum = recurringByCategory[c.id] ?? 0;
    const snowSum = snowballByCategory[c.id] ?? 0;
    const plannedFloor = round2(recSum + snowSum);
    const prevAmt = previousBudget?.allocations.find((a) => a.categoryId === c.id)?.currentAmount ?? 0;
    const seeded = previousBudget ? round2(Math.max(prevAmt, plannedFloor)) : plannedFloor;
    return {
      categoryId: c.id,
      plannedAmount: seeded,
      currentAmount: seeded,
      adjustmentHistory: [],
    };
  });

  return {
    allocations,
    recurringByCategory,
    snowballByCategory,
  };
}

export function buildDraftBudgetFromPrevious(params: {
  userId: string;
  year: number;
  month: number;
  previousBudget: Budget | null;
  categories: Category[];
  recurringExpenses: RecurringExpense[];
  recurringIncome: RecurringIncome[];
  baseCurrency: "HNL" | "USD";
  usdToHnl: number;
  defaultPaymentMethodId?: string;
  selectedIncomeIds?: string[];
  selectedExpenseIds?: string[];
  customAllocations?: BudgetAllocation[];
  activateImmediately?: boolean;
  plannedOnly?: boolean;
  lang?: Language;
}): {
  budget: Budget;
  generatedTransactions: Transaction[];
} {
  const {
    userId,
    year,
    month,
    previousBudget,
    categories,
    recurringExpenses,
    recurringIncome,
    baseCurrency,
    usdToHnl,
    selectedIncomeIds,
    selectedExpenseIds,
    customAllocations,
    activateImmediately = false,
    plannedOnly = false,
    lang = "en",
  } = params;

  const now = new Date().toISOString();
  const budgetId = getBudgetId(year, month, userId);
  const monthKey = getMonthKey(year, month);

  const generatedTransactions: Transaction[] = [];

  const chosenIncome = recurringIncome.filter(
    (ri) => ri.active && (!selectedIncomeIds || selectedIncomeIds.includes(ri.id))
  );
  let totalIncome = 0;
  for (const ri of chosenIncome) {
    const breakdown = getRecurringIncomeBreakdown(ri);
    const netOriginal = breakdown.netAmount;
    const baseAmt = convertCurrency(netOriginal, ri.currency, baseCurrency, usdToHnl);
    totalIncome = round2(totalIncome + baseAmt);
    if (!plannedOnly) {
      const notes = formatDeductionsNote(breakdown, ri.currency, lang);
      generatedTransactions.push({
        id: generateId("tx"),
        userId,
        budgetId,
        type: "income",
        sourceName: ri.sourceName,
        description: ri.sourceName,
        amountOriginal: netOriginal,
        currency: ri.currency,
        exchangeRate: usdToHnl,
        amountBaseCurrency: baseAmt,
        notes,
        date: `${monthKey}-01`,
        recurringIncomeId: ri.id,
        recurringConfirmed: true,
        createdAt: now,
      });
    }
  }

  // Keep recurring expenses in planned budget allocations without auto-creating
  // expense transactions that distort spending or require manual review.
  const chosenExpenses = recurringExpenses.filter(
    (re) => re.active && (!selectedExpenseIds || selectedExpenseIds.includes(re.id))
  );
  const totalSpent = 0;
  const expenseByCategoryBase = new Map<string, number>();
  for (const re of chosenExpenses) {
    const baseAmt = convertCurrency(re.expectedAmount, re.currency, baseCurrency, usdToHnl);
    expenseByCategoryBase.set(
      re.categoryId,
      round2((expenseByCategoryBase.get(re.categoryId) ?? 0) + baseAmt)
    );
  }

  let allocations: BudgetAllocation[];
  if (customAllocations && customAllocations.length > 0) {
    allocations = customAllocations.map((a) => {
      const safeAmt = round2(Math.max(0, Number(a.currentAmount) || 0));
      return {
        ...a,
        currentAmount: safeAmt,
        plannedAmount: safeAmt,
        adjustmentHistory: Array.isArray(a.adjustmentHistory)
          ? a.adjustmentHistory.slice(-50)
          : [],
      };
    });
  } else {
    if (previousBudget && previousBudget.allocations.length > 0) {
      allocations = previousBudget.allocations.map((a) => ({
        categoryId: a.categoryId,
        plannedAmount: a.currentAmount,
        currentAmount: a.currentAmount,
        adjustmentHistory: [],
      }));
    } else {
      allocations = categories
        .filter((c) => !c.archived && !isUnallocatedCategory(c))
        .map((c) => ({
          categoryId: c.id,
          plannedAmount: 0,
          currentAmount: 0,
          adjustmentHistory: [],
        }));
    }

    for (const [catId, requiredBase] of expenseByCategoryBase.entries()) {
      const idx = allocations.findIndex((a) => a.categoryId === catId);
      if (idx >= 0) {
        const current = allocations[idx];
        const nextAmount = round2(Math.max(current.currentAmount, requiredBase));
        allocations[idx] = {
          ...current,
          plannedAmount: round2(Math.max(current.plannedAmount, nextAmount)),
          currentAmount: nextAmount,
        };
      } else {
        allocations.push({
          categoryId: catId,
          plannedAmount: requiredBase,
          currentAmount: requiredBase,
          adjustmentHistory: [],
        });
      }
    }
  }

  const effectiveIncome =
    totalIncome > 0 ? totalIncome : previousBudget?.totalIncome ?? 0;
  const totalAllocated = round2(
    allocations.reduce((acc, a) => acc + Math.max(0, a.currentAmount), 0)
  );
  const unallocatedAmount = round2(Math.max(0, effectiveIncome - totalAllocated));

  const budget: Budget = {
    id: budgetId,
    userId,
    year,
    month,
    status: activateImmediately ? "active" : "draft",
    totalIncome: effectiveIncome,
    totalAllocated,
    totalSpent,
    unallocatedAmount,
    allocations,
    activatedAt: activateImmediately ? now : undefined,
    createdAt: now,
  };

  return { budget, generatedTransactions };
}
