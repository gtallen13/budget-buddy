import type {
  Budget,
  Category,
  Currency,
  IncomeDeduction,
  Language,
  MonthlyExchangeRate,
  PaymentMethod,
  RecurringExpense,
  RecurringIncome,
  Transaction,
  UserProfile,
  WorkspaceSnapshot,
} from "@/types/models";
import { generateId, round2 } from "@/lib/utils";
import { evaluateAchievements } from "./achievementsEngine";
import { computeBudgetTotals, getMonthTransactions } from "./budgetEngine";
import {
  convertCurrency,
  DEFAULT_USD_TO_HNL,
  getBudgetId,
  getDaysInMonth,
  getExchangeRateForMonth,
  getMonthKey,
} from "./currency";
import {
  computeIncomeBreakdown,
  formatDeductionsNote,
  sanitizeDeductions,
} from "./incomeDeductions";
import { syncNotifications } from "./notificationsEngine";

export const COMMON_RECURRING_INCOME_PRESETS = [
  { key: "salary", name: "Salary" },
  { key: "biweekly", name: "Biweekly Pay" },
  { key: "freelance", name: "Freelance" },
  { key: "business", name: "Business" },
  { key: "remittances", name: "Remittances" },
] as const;

export const COMMON_RECURRING_PRESETS = [
  { name: "Rent", amount: 8500, categoryName: "Housing", dueDay: 1 },
  { name: "Electricity", amount: 650, categoryName: "Utilities", dueDay: 10 },
  { name: "Water", amount: 280, categoryName: "Utilities", dueDay: 12 },
  { name: "Internet", amount: 890, categoryName: "Utilities", dueDay: 15 },
  { name: "Phone", amount: 450, categoryName: "Utilities", dueDay: 18 },
  { name: "Insurance", amount: 1200, categoryName: "Other", dueDay: 20 },
  { name: "Loans", amount: 2500, categoryName: "Loans", dueDay: 25 },
  { name: "Streaming Services", amount: 350, categoryName: "Entertainment", dueDay: 22 },
];

export interface InitialSetupIncomeInput {
  sourceName: string;
  expectedAmount: number; // Net amount when deductions provided, otherwise gross == net
  grossAmount?: number;
  deductions?: IncomeDeduction[];
  currency: Currency;
}

export interface InitialSetupExpenseInput {
  name: string;
  expectedAmount: number;
  currency: Currency;
  categoryName: string;
  dueDay?: number;
}

export function createDefaultCategories(userId: string): Category[] {
  const now = new Date().toISOString();
  return [
    { id: `cat_housing_${userId}`, userId, name: "Housing", icon: "home", color: "#6D28D9", kind: "expense", archived: false, createdAt: now, updatedAt: now },
    { id: `cat_food_${userId}`, userId, name: "Food", icon: "utensils", color: "#10B981", kind: "expense", archived: false, createdAt: now, updatedAt: now },
    { id: `cat_savings_${userId}`, userId, name: "Savings", icon: "piggy-bank", color: "#EC4899", kind: "savings", archived: false, createdAt: now, updatedAt: now },
    { id: `cat_transport_${userId}`, userId, name: "Transportation", icon: "car", color: "#F97316", kind: "expense", archived: false, createdAt: now, updatedAt: now },
    { id: `cat_utilities_${userId}`, userId, name: "Utilities", icon: "zap", color: "#F59E0B", kind: "expense", archived: false, createdAt: now, updatedAt: now },
    { id: `cat_entertainment_${userId}`, userId, name: "Entertainment", icon: "gamepad", color: "#6366F1", kind: "expense", archived: false, createdAt: now, updatedAt: now },
    { id: `cat_loans_${userId}`, userId, name: "Loans", icon: "landmark", color: "#0EA5E9", kind: "expense", archived: false, createdAt: now, updatedAt: now },
    { id: `cat_credit_cards_${userId}`, userId, name: "Credit Cards", icon: "credit-card", color: "#E11D48", kind: "expense", archived: false, createdAt: now, updatedAt: now },
    { id: `cat_other_${userId}`, userId, name: "Other", icon: "more-horizontal", color: "#64748B", kind: "expense", archived: false, createdAt: now, updatedAt: now },
    { id: `cat_unallocated_${userId}`, userId, name: "Unallocated", icon: "wallet", color: "#94A3B8", isSystem: true, archived: false, createdAt: now, updatedAt: now },
  ];
}

export function createDefaultPaymentMethods(userId: string, baseCurrency: Currency): PaymentMethod[] {
  const now = new Date().toISOString();
  return [
    { id: `pm_cash_${userId}`, userId, name: "Cash", type: "cash", currency: baseCurrency, archived: false, createdAt: now },
    { id: `pm_debit_${userId}`, userId, name: "Debit Card", type: "debit", currency: baseCurrency, archived: false, createdAt: now },
    { id: `pm_credit_${userId}`, userId, name: "Credit Card", type: "credit", currency: baseCurrency, archived: false, createdAt: now },
    { id: `pm_other_${userId}`, userId, name: "Other", type: "debit", currency: baseCurrency, archived: false, createdAt: now },
  ];
}

export function createFreshGuestWorkspace(params: {
  displayName?: string;
  baseCurrency?: Currency;
  selectedRecurring?: { name: string; amount: number; categoryName: string; dueDay?: number }[];
  authProvider?: UserProfile["authProvider"];
  email?: string;
  onboardingCompleted?: boolean;
}): WorkspaceSnapshot {
  const userId = generateId("usr");
  const nowDate = new Date();
  const now = nowDate.toISOString();
  const year = nowDate.getFullYear();
  const month = nowDate.getMonth() + 1;
  const baseCurrency = params.baseCurrency ?? "HNL";
  const categories = createDefaultCategories(userId);
  const paymentMethods = createDefaultPaymentMethods(userId, baseCurrency);

  const findCatId = (name: string) =>
    categories.find((c) => c.name.toLowerCase() === name.toLowerCase())?.id ??
    categories.find((c) => c.name === "Other")?.id ??
    categories[0].id;

  const recurringExpenses: RecurringExpense[] = (params.selectedRecurring ?? []).map((item) => ({
    id: generateId("rec_exp"),
    userId,
    name: item.name,
    expectedAmount: item.amount,
    currency: baseCurrency,
    categoryId: findCatId(item.categoryName),
    paymentMethodId: paymentMethods[1]?.id,
    dueDay: item.dueDay ?? 1,
    active: true,
    createdAt: now,
  }));

  const user: UserProfile = {
    id: userId,
    email: params.email ?? "",
    displayName: params.displayName?.trim() || "Friend",
    baseCurrency,
    authProvider: params.authProvider ?? "guest",
    theme: "light",
    country: baseCurrency === "HNL" ? "Honduras" : "United States",
    timezone: "America/Tegucigalpa",
    financialGoals: ["Build an emergency fund", "Follow a zero-based monthly budget"],
    onboardingCompleted: params.onboardingCompleted ?? true,
    createdAt: now,
    updatedAt: now,
  };

  const monthId = `${year}-${String(month).padStart(2, "0")}`;
  const monthlyExchangeRates: MonthlyExchangeRate[] = [
    { id: monthId, year, month, usdToHnl: DEFAULT_USD_TO_HNL, source: "snapshot", createdAt: now },
  ];

  const budget: Budget = {
    id: getBudgetId(year, month, userId),
    userId,
    year,
    month,
    status: "draft",
    totalIncome: 0,
    totalAllocated: 0,
    totalSpent: 0,
    unallocatedAmount: 0,
    allocations: categories
      .filter((c) => !c.isSystem)
      .map((c) => ({
        categoryId: c.id,
        plannedAmount: 0,
        currentAmount: 0,
        adjustmentHistory: [],
      })),
    createdAt: now,
  };

  const transactions: Transaction[] = [];
  const notifications = syncNotifications({
    userId,
    existing: [],
    budget,
    allTransactions: transactions,
    categories,
    baseCurrency,
    now: nowDate,
  });

  const achievementUnlocks = evaluateAchievements({
    userId,
    budgets: [budget],
    transactions,
    categories,
    existingUnlocks: [],
  });

  return {
    version: 4,
    isDemoData: false,
    user,
    categories,
    paymentMethods,
    budgets: [budget],
    transactions,
    recurringExpenses,
    recurringIncome: [],
    monthlyExchangeRates,
    notifications,
    achievementUnlocks,
    debts: [],
    debtPayments: [],
    debtPlan: {
      extraMonthlyPayment: 0,
      cushionTipDismissed: false,
      updatedAt: now,
    },
    savingsGoals: [],
    savingsGoalEntries: [],
  };
}

/**
 * Sample demo workspace matching the Budget Buddy mockup:
 * Alex — July 2026 (Income: L. 45,500 | Spent: L. 18,200 | Remaining: L. 27,300 | Used: 40%)
 * Allocated: L. 43,500 (96%) | Unallocated: L. 2,000 (4%)
 * Includes June 2026 history for MoM comparison (+12% vs last month) and trends.
 */
export function createDemoWorkspace(): WorkspaceSnapshot {
  const userId = "alex_demo";
  const nowDate = new Date(2026, 6, 14, 10, 30, 0); // July 14, 2026
  const now = nowDate.toISOString();
  const baseCurrency: Currency = "HNL";
  const usdToHnl = 26.45;

  const categories = createDefaultCategories(userId);
  const paymentMethods = createDefaultPaymentMethods(userId, baseCurrency);

  const cat = (name: string) => categories.find((c) => c.name === name)!.id;
  const pm = (name: string) => paymentMethods.find((p) => p.name === name)!.id;

  const user: UserProfile = {
    id: userId,
    email: "alex@budgetbuddy.app",
    displayName: "Alex",
    baseCurrency,
    authProvider: "guest",
    theme: "light",
    country: "Honduras",
    timezone: "America/Tegucigalpa",
    financialGoals: [
      "Save L. 6,825 every month",
      "Keep credit card under 40% of spending",
      "Track every expense consistently",
    ],
    onboardingCompleted: true,
    createdAt: "2026-01-01T10:00:00.000Z",
    updatedAt: now,
  };

  const monthlyExchangeRates: MonthlyExchangeRate[] = [
    { id: "2026-05", year: 2026, month: 5, usdToHnl: 26.2, source: "snapshot", createdAt: "2026-05-01T08:00:00.000Z" },
    { id: "2026-06", year: 2026, month: 6, usdToHnl: 26.35, source: "snapshot", createdAt: "2026-06-01T08:00:00.000Z" },
    { id: "2026-07", year: 2026, month: 7, usdToHnl: 26.45, source: "snapshot", createdAt: "2026-07-01T08:00:00.000Z" },
  ];

  const recurringExpenses: RecurringExpense[] = [
    { id: "rec_rent", userId, name: "Apartment Rent", expectedAmount: 4550, currency: "HNL", categoryId: cat("Housing"), paymentMethodId: pm("Credit Card"), dueDay: 1, active: true, createdAt: "2026-01-01T10:00:00.000Z" },
    { id: "rec_internet", userId, name: "Internet Service", expectedAmount: 890, currency: "HNL", categoryId: cat("Utilities"), paymentMethodId: pm("Debit Card"), dueDay: 10, active: true, createdAt: "2026-01-01T10:00:00.000Z" },
    { id: "rec_elec", userId, name: "Electricity Bill", expectedAmount: 650, currency: "HNL", categoryId: cat("Utilities"), paymentMethodId: pm("Debit Card"), dueDay: 15, active: true, createdAt: "2026-01-01T10:00:00.000Z" },
    { id: "rec_stream", userId, name: "Streaming Bundle", expectedAmount: 450, currency: "HNL", categoryId: cat("Entertainment"), paymentMethodId: pm("Credit Card"), dueDay: 12, active: true, createdAt: "2026-01-01T10:00:00.000Z" },
  ];

  const recurringIncome: RecurringIncome[] = [
    { id: "rec_salary", userId, sourceName: "Salary", expectedAmount: 35000, currency: "HNL", active: true, createdAt: "2026-01-01T10:00:00.000Z" },
  ];

  const juneBudgetId = getBudgetId(2026, 6, userId);
  const julyBudgetId = getBudgetId(2026, 7, userId);

  const mkTx = (
    id: string,
    budgetId: string,
    date: string,
    type: "income" | "expense",
    amountOriginal: number,
    currency: Currency,
    rate: number,
    opts: Partial<Transaction> = {}
  ): Transaction => ({
    id,
    userId,
    budgetId,
    type,
    amountOriginal,
    currency,
    exchangeRate: rate,
    amountBaseCurrency: convertCurrency(amountOriginal, currency, baseCurrency, rate),
    date,
    createdAt: `${date}T12:00:00.000Z`,
    ...opts,
  });

  // July 2026 Income = 45,500 | Expenses = 18,200 (matches mockup totals exactly!)
  // Category spent: Food 6,550 | Housing 4,550 | Transport 2,730 | Utilities 1,820 | Entertainment 1,550 | Other 1,000 -> 18,200
  // Payment methods: Credit 7,800 (43%) | Debit 5,200 (29%) | Cash 4,200 (23%) | Other 1,000 (5%) -> 18,200
  const julyTransactions: Transaction[] = [
    // Income (45,500)
    mkTx("tx_j_inc1", julyBudgetId, "2026-07-01", "income", 35000, "HNL", usdToHnl, {
      sourceName: "Salary",
      description: "Salary",
      recurringIncomeId: "rec_salary",
      recurringConfirmed: true,
    }),
    mkTx("tx_j_inc2", julyBudgetId, "2026-07-10", "income", 8000, "HNL", usdToHnl, {
      sourceName: "Freelance Project",
      description: "Freelance Project",
      notes: "Client landing page milestone",
    }),
    mkTx("tx_j_inc3", julyBudgetId, "2026-07-14", "income", 2500, "HNL", usdToHnl, {
      sourceName: "Music Gig",
      description: "Music Gig",
    }),

    // Housing (4,550) — Credit
    mkTx("tx_j_e1", julyBudgetId, "2026-07-01", "expense", 4550, "HNL", usdToHnl, {
      categoryId: cat("Housing"),
      paymentMethodId: pm("Credit Card"),
      description: "Apartment Rent",
      recurringExpenseId: "rec_rent",
      recurringConfirmed: true,
    }),

    // Food (6,550) — Cash 2,820 + Debit 2,030 + Credit 1,700
    mkTx("tx_j_e2", julyBudgetId, "2026-07-03", "expense", 2030, "HNL", usdToHnl, {
      categoryId: cat("Food"),
      paymentMethodId: pm("Debit Card"),
      description: "Monthly Groceries",
    }),
    mkTx("tx_j_e3", julyBudgetId, "2026-07-06", "expense", 1700, "HNL", usdToHnl, {
      categoryId: cat("Food"),
      paymentMethodId: pm("Credit Card"),
      description: "Family Dinner Out",
    }),
    mkTx("tx_j_e4", julyBudgetId, "2026-07-09", "expense", 1400, "HNL", usdToHnl, {
      categoryId: cat("Food"),
      paymentMethodId: pm("Cash"),
      description: "Fresh Market Run",
    }),
    mkTx("tx_j_e5", julyBudgetId, "2026-07-13", "expense", 450, "HNL", usdToHnl, {
      categoryId: cat("Food"),
      paymentMethodId: pm("Cash"),
      description: "Lunch",
    }),
    mkTx("tx_j_e6", julyBudgetId, "2026-07-14", "expense", 850, "HNL", usdToHnl, {
      categoryId: cat("Food"),
      paymentMethodId: pm("Cash"),
      description: "Supermarket",
      notes: "Lunch and snacks at supermarket",
    }),
    mkTx("tx_j_e7", julyBudgetId, "2026-07-14", "expense", 120, "HNL", usdToHnl, {
      categoryId: cat("Food"),
      paymentMethodId: pm("Cash"),
      description: "Coffee",
    }),

    // Transportation (2,730) — Debit 1,350 + Cash 1,380
    mkTx("tx_j_e8", julyBudgetId, "2026-07-04", "expense", 750, "HNL", usdToHnl, {
      categoryId: cat("Transportation"),
      paymentMethodId: pm("Debit Card"),
      description: "Highway Fuel",
    }),
    mkTx("tx_j_e9", julyBudgetId, "2026-07-08", "expense", 1380, "HNL", usdToHnl, {
      categoryId: cat("Transportation"),
      paymentMethodId: pm("Cash"),
      description: "Car Wash & Oil",
    }),
    mkTx("tx_j_e10", julyBudgetId, "2026-07-13", "expense", 600, "HNL", usdToHnl, {
      categoryId: cat("Transportation"),
      paymentMethodId: pm("Debit Card"),
      description: "Gas Station",
    }),

    // Utilities (1,820) — Debit 1,820
    mkTx("tx_j_e11", julyBudgetId, "2026-07-05", "expense", 280, "HNL", usdToHnl, {
      categoryId: cat("Utilities"),
      paymentMethodId: pm("Debit Card"),
      description: "Water Service",
    }),
    mkTx("tx_j_e12", julyBudgetId, "2026-07-10", "expense", 890, "HNL", usdToHnl, {
      categoryId: cat("Utilities"),
      paymentMethodId: pm("Debit Card"),
      description: "Internet Service",
      recurringExpenseId: "rec_internet",
      recurringConfirmed: true,
    }),
    mkTx("tx_j_e13", julyBudgetId, "2026-07-11", "expense", 650, "HNL", usdToHnl, {
      categoryId: cat("Utilities"),
      paymentMethodId: pm("Debit Card"),
      description: "Electricity Bill",
      recurringExpenseId: "rec_elec",
      recurringConfirmed: false, // Unconfirmed bill to demonstrate Health Score #4 check-in
    }),

    // Entertainment (1,550) — Credit 1,550
    mkTx("tx_j_e14", julyBudgetId, "2026-07-07", "expense", 400, "HNL", usdToHnl, {
      categoryId: cat("Entertainment"),
      paymentMethodId: pm("Credit Card"),
      description: "Concert Ticket",
    }),
    mkTx("tx_j_e15", julyBudgetId, "2026-07-12", "expense", 450, "HNL", usdToHnl, {
      categoryId: cat("Entertainment"),
      paymentMethodId: pm("Credit Card"),
      description: "Streaming Bundle",
      recurringExpenseId: "rec_stream",
      recurringConfirmed: true,
    }),
    mkTx("tx_j_e16", julyBudgetId, "2026-07-12", "expense", 700, "HNL", usdToHnl, {
      categoryId: cat("Entertainment"),
      paymentMethodId: pm("Credit Card"),
      description: "Movie Night",
    }),

    // Other (1,000) — Other 1,000
    mkTx("tx_j_e17", julyBudgetId, "2026-07-02", "expense", 1000, "HNL", usdToHnl, {
      categoryId: cat("Other"),
      paymentMethodId: pm("Other"),
      description: "Pharmacy & Essentials",
    }),
  ];

  // June 2026 historical transactions (~16,250 spent so July is ~+12% vs June)
  const juneTransactions: Transaction[] = [
    mkTx("tx_jn_inc1", juneBudgetId, "2026-06-01", "income", 35000, "HNL", 26.35, {
      sourceName: "Salary",
      description: "Salary",
      recurringIncomeId: "rec_salary",
      recurringConfirmed: true,
    }),
    mkTx("tx_jn_inc2", juneBudgetId, "2026-06-18", "income", 200, "USD", 26.35, {
      sourceName: "Freelance Consulting",
      description: "Freelance Consulting (USD)",
    }),
    mkTx("tx_jn_e1", juneBudgetId, "2026-06-01", "expense", 4550, "HNL", 26.35, {
      categoryId: cat("Housing"),
      paymentMethodId: pm("Credit Card"),
      description: "Apartment Rent",
    }),
    mkTx("tx_jn_e2", juneBudgetId, "2026-06-07", "expense", 5400, "HNL", 26.35, {
      categoryId: cat("Food"),
      paymentMethodId: pm("Debit Card"),
      description: "Groceries & Dining",
    }),
    mkTx("tx_jn_e3", juneBudgetId, "2026-06-12", "expense", 2400, "HNL", 26.35, {
      categoryId: cat("Transportation"),
      paymentMethodId: pm("Cash"),
      description: "Fuel & Transit",
    }),
    mkTx("tx_jn_e4", juneBudgetId, "2026-06-15", "expense", 1700, "HNL", 26.35, {
      categoryId: cat("Utilities"),
      paymentMethodId: pm("Debit Card"),
      description: "Electricity & Internet",
    }),
    mkTx("tx_jn_e5", juneBudgetId, "2026-06-20", "expense", 1400, "HNL", 26.35, {
      categoryId: cat("Entertainment"),
      paymentMethodId: pm("Credit Card"),
      description: "Weekend Outing",
    }),
    mkTx("tx_jn_e6", juneBudgetId, "2026-06-24", "expense", 800, "HNL", 26.35, {
      categoryId: cat("Other"),
      paymentMethodId: pm("Other"),
      description: "Household Supplies",
    }),
  ];

  // May 2026 light historical data for trend line richness
  const mayBudgetId = getBudgetId(2026, 5, userId);
  const mayTransactions: Transaction[] = [
    mkTx("tx_my_inc1", mayBudgetId, "2026-05-01", "income", 35000, "HNL", 26.2, {
      sourceName: "Salary",
      description: "Salary",
    }),
    mkTx("tx_my_e1", mayBudgetId, "2026-05-03", "expense", 4550, "HNL", 26.2, {
      categoryId: cat("Housing"),
      paymentMethodId: pm("Credit Card"),
      description: "Apartment Rent",
    }),
    mkTx("tx_my_e2", mayBudgetId, "2026-05-10", "expense", 6100, "HNL", 26.2, {
      categoryId: cat("Food"),
      paymentMethodId: pm("Debit Card"),
      description: "Groceries",
    }),
    mkTx("tx_my_e3", mayBudgetId, "2026-05-19", "expense", 4200, "HNL", 26.2, {
      categoryId: cat("Utilities"),
      paymentMethodId: pm("Debit Card"),
      description: "Bills & Fuel",
    }),
  ];

  const allTransactions = [...julyTransactions, ...juneTransactions, ...mayTransactions];

  // July 2026 allocations matching mockup: 43,500 allocated (96%), 2,000 unallocated (4%)
  const julyBudget: Budget = {
    id: julyBudgetId,
    userId,
    year: 2026,
    month: 7,
    status: "active",
    totalIncome: 45500,
    totalAllocated: 43500,
    totalSpent: 18200,
    unallocatedAmount: 2000,
    allocations: [
      { categoryId: cat("Housing"), plannedAmount: 11375, currentAmount: 11375, adjustmentHistory: [] },
      { categoryId: cat("Food"), plannedAmount: 9100, currentAmount: 9100, adjustmentHistory: [] },
      { categoryId: cat("Savings"), plannedAmount: 6825, currentAmount: 6825, adjustmentHistory: [] },
      { categoryId: cat("Transportation"), plannedAmount: 4550, currentAmount: 4550, adjustmentHistory: [] },
      { categoryId: cat("Utilities"), plannedAmount: 4550, currentAmount: 4550, adjustmentHistory: [] },
      {
        categoryId: cat("Entertainment"),
        plannedAmount: 4000,
        currentAmount: 4550,
        adjustmentHistory: [
          {
            previousAmount: 4000,
            newAmount: 4550,
            reason: "Added extra room for concert night",
            modifiedAt: "2026-07-06T14:00:00.000Z",
          },
        ],
      },
      { categoryId: cat("Loans"), plannedAmount: 0, currentAmount: 0, adjustmentHistory: [] },
      { categoryId: cat("Credit Cards"), plannedAmount: 0, currentAmount: 0, adjustmentHistory: [] },
      { categoryId: cat("Other"), plannedAmount: 2550, currentAmount: 2550, adjustmentHistory: [] },
    ],
    activatedAt: "2026-07-01T09:00:00.000Z",
    createdAt: "2026-06-29T18:00:00.000Z",
  };

  const juneBudget: Budget = {
    id: juneBudgetId,
    userId,
    year: 2026,
    month: 6,
    status: "archived",
    totalIncome: 40270,
    totalAllocated: 38000,
    totalSpent: 16250,
    unallocatedAmount: 2270,
    allocations: [
      { categoryId: cat("Housing"), plannedAmount: 10000, currentAmount: 10000, adjustmentHistory: [] },
      { categoryId: cat("Food"), plannedAmount: 8500, currentAmount: 8500, adjustmentHistory: [] },
      { categoryId: cat("Savings"), plannedAmount: 6000, currentAmount: 6000, adjustmentHistory: [] },
      { categoryId: cat("Transportation"), plannedAmount: 4500, currentAmount: 4500, adjustmentHistory: [] },
      { categoryId: cat("Utilities"), plannedAmount: 4000, currentAmount: 4000, adjustmentHistory: [] },
      { categoryId: cat("Entertainment"), plannedAmount: 3000, currentAmount: 3000, adjustmentHistory: [] },
      { categoryId: cat("Other"), plannedAmount: 2000, currentAmount: 2000, adjustmentHistory: [] },
    ],
    activatedAt: "2026-06-01T09:00:00.000Z",
    archivedAt: "2026-07-01T08:00:00.000Z",
    createdAt: "2026-05-30T10:00:00.000Z",
  };

  const mayBudget: Budget = {
    id: mayBudgetId,
    userId,
    year: 2026,
    month: 5,
    status: "archived",
    totalIncome: 35000,
    totalAllocated: 35000,
    totalSpent: 14850,
    unallocatedAmount: 0,
    allocations: [
      { categoryId: cat("Housing"), plannedAmount: 10000, currentAmount: 10000, adjustmentHistory: [] },
      { categoryId: cat("Food"), plannedAmount: 8000, currentAmount: 8000, adjustmentHistory: [] },
      { categoryId: cat("Savings"), plannedAmount: 5500, currentAmount: 5500, adjustmentHistory: [] },
      { categoryId: cat("Transportation"), plannedAmount: 4000, currentAmount: 4000, adjustmentHistory: [] },
      { categoryId: cat("Utilities"), plannedAmount: 4500, currentAmount: 4500, adjustmentHistory: [] },
      { categoryId: cat("Entertainment"), plannedAmount: 2000, currentAmount: 2000, adjustmentHistory: [] },
      { categoryId: cat("Other"), plannedAmount: 1000, currentAmount: 1000, adjustmentHistory: [] },
    ],
    activatedAt: "2026-05-01T09:00:00.000Z",
    archivedAt: "2026-06-01T08:00:00.000Z",
    createdAt: "2026-04-29T10:00:00.000Z",
  };

  // Recompute totals accurately
  for (const b of [julyBudget, juneBudget, mayBudget]) {
    const mTxs = getMonthTransactions(allTransactions, b.id, b.year, b.month);
    const t = computeBudgetTotals(b, mTxs, categories);
    b.totalIncome = t.totalIncome;
    b.totalAllocated = t.totalAllocated;
    b.totalSpent = t.totalSpent;
    b.unallocatedAmount = t.unallocatedAmount;
  }

  const budgets = [julyBudget, juneBudget, mayBudget];
  const notifications = syncNotifications({
    userId,
    existing: [],
    budget: julyBudget,
    allTransactions,
    categories,
    baseCurrency,
    now: nowDate,
  });

  const savingsGoals = [
    {
      id: `goal_emergency_${userId}`,
      userId,
      name: "Emergency Fund",
      template: "emergency_fund" as const,
      icon: "shield-check",
      color: "#10B981",
      currency: "HNL" as const,
      targetAmount: 60000,
      currentBalance: 24500,
      targetDate: "2027-06-30",
      contributionAmount: 3500,
      frequency: "monthly" as const,
      annualInterestRate: 4,
      categoryId: cat("Savings"),
      status: "active" as const,
      notes: "3-month essential cushion (Cuenta Objetivo HNL)",
      createdAt: "2026-03-01T10:00:00.000Z",
      updatedAt: now,
    },
    {
      id: `goal_vacation_${userId}`,
      userId,
      name: "Roatán Vacation",
      template: "vacation" as const,
      icon: "plane",
      color: "#3B82F6",
      currency: "USD" as const,
      targetAmount: 1200,
      currentBalance: 650,
      targetDate: "2026-12-15",
      contributionAmount: 120,
      frequency: "monthly" as const,
      annualInterestRate: 0.5,
      categoryId: cat("Savings"),
      status: "active" as const,
      notes: "Flights + hotel for family getaway",
      createdAt: "2026-04-01T10:00:00.000Z",
      updatedAt: now,
    },
  ];

  const savingsGoalEntries = [
    {
      id: `ge_demo_1_${userId}`,
      userId,
      goalId: `goal_emergency_${userId}`,
      type: "deposit" as const,
      amountOriginal: 3500,
      currency: "HNL" as const,
      exchangeRate: 26.35,
      amountBaseCurrency: 3500,
      amountAppliedToGoal: 3500,
      balanceBefore: 21000,
      balanceAfter: 24500,
      date: "2026-06-15",
      notes: "June automatic transfer",
      createdAt: "2026-06-15T12:00:00.000Z",
    },
    {
      id: `ge_demo_2_${userId}`,
      userId,
      goalId: `goal_vacation_${userId}`,
      type: "deposit" as const,
      amountOriginal: 120,
      currency: "USD" as const,
      exchangeRate: 26.35,
      amountBaseCurrency: convertCurrency(120, "USD", "HNL", 26.35),
      amountAppliedToGoal: 120,
      balanceBefore: 530,
      balanceAfter: 650,
      date: "2026-06-20",
      notes: "June vacation deposit",
      createdAt: "2026-06-20T12:00:00.000Z",
    },
  ];

  const achievementUnlocks = evaluateAchievements({
    userId,
    budgets,
    transactions: allTransactions,
    categories,
    existingUnlocks: [],
    savingsGoals,
    savingsGoalEntries,
  });

  return {
    version: 4,
    isDemoData: true,
    user,
    categories,
    paymentMethods,
    budgets,
    transactions: allTransactions,
    recurringExpenses,
    recurringIncome,
    monthlyExchangeRates,
    notifications,
    achievementUnlocks,
    debts: [],
    debtPayments: [],
    debtPlan: {
      extraMonthlyPayment: 0,
      cushionTipDismissed: false,
      updatedAt: now,
    },
    savingsGoals,
    savingsGoalEntries,
  };
}

/**
 * Applies the unified 3-step Income-First Setup Wizard choices to a workspace:
 * - Saves real recurring income and recurring expenses entered by the user
 * - Optionally logs them into the current month's budget, pre-allocates expense
 *   categories, and activates the budget when income > 0
 * - Marks user.onboardingCompleted = true so returning users never repeat setup
 */
export function applyInitialSetupToWorkspace(params: {
  ws: WorkspaceSnapshot;
  displayName?: string;
  baseCurrency: Currency;
  recurringIncomeItems: InitialSetupIncomeInput[];
  recurringExpenseItems: InitialSetupExpenseInput[];
  applyToCurrentMonth: boolean;
  year: number;
  month: number;
  lang?: Language;
}): WorkspaceSnapshot {
  const {
    ws,
    displayName,
    baseCurrency,
    recurringIncomeItems,
    recurringExpenseItems,
    applyToCurrentMonth,
    year,
    month,
    lang = "en",
  } = params;

  const now = new Date().toISOString();
  const userId = ws.user.id;
  const monthKey = getMonthKey(year, month);
  const daysInMonth = getDaysInMonth(year, month);
  const rate = getExchangeRateForMonth(ws.monthlyExchangeRates, year, month);

  const findCatId = (categoryName: string) => {
    const clean = categoryName.trim().toLowerCase();
    return (
      ws.categories.find((c) => !c.archived && c.name.trim().toLowerCase() === clean)?.id ??
      ws.categories.find((c) => !c.archived && c.name.trim().toLowerCase() === "other")?.id ??
      ws.categories.find((c) => !c.archived && !c.isSystem)?.id ??
      ws.categories[0]?.id ??
      ""
    );
  };

  const paymentMethods =
    ws.transactions.length === 0
      ? ws.paymentMethods.map((pm) => ({ ...pm, currency: baseCurrency }))
      : ws.paymentMethods;
  const defaultPmId =
    paymentMethods.find((p) => !p.archived && p.type === "debit")?.id ??
    paymentMethods.find((p) => !p.archived)?.id;

  const preparedIncome = recurringIncomeItems
    .filter((item) => {
      const gross = item.grossAmount ?? item.expectedAmount;
      return item.sourceName.trim().length > 0 && Number.isFinite(gross) && gross > 0;
    })
    .map((item) => {
      const cleanDeductions = sanitizeDeductions(item.deductions);
      const rawGross = item.grossAmount ?? item.expectedAmount;
      const breakdown = computeIncomeBreakdown(rawGross, cleanDeductions);
      const hasDeductions = cleanDeductions.length > 0;
      const record: RecurringIncome = {
        id: generateId("rec_inc"),
        userId,
        sourceName: item.sourceName.trim(),
        expectedAmount: breakdown.netAmount,
        ...(hasDeductions
          ? { grossAmount: round2(rawGross), deductions: cleanDeductions }
          : {}),
        currency: item.currency,
        active: true,
        createdAt: now,
      };
      return {
        record,
        breakdown,
        notes: formatDeductionsNote(breakdown, item.currency, lang),
      };
    });

  const newRecurringIncome: RecurringIncome[] = preparedIncome.map((p) => p.record);

  const newRecurringExpenses: RecurringExpense[] = recurringExpenseItems
    .filter((item) => item.name.trim().length > 0 && Number.isFinite(item.expectedAmount) && item.expectedAmount > 0)
    .map((item) => ({
      id: generateId("rec_exp"),
      userId,
      name: item.name.trim(),
      expectedAmount: round2(item.expectedAmount),
      currency: item.currency,
      categoryId: findCatId(item.categoryName),
      paymentMethodId: defaultPmId,
      dueDay: Math.min(31, Math.max(1, Math.round(item.dueDay ?? 1))),
      active: true,
      createdAt: now,
    }));

  let budgets = [...ws.budgets];
  let transactions = [...ws.transactions];

  const shouldApply =
    applyToCurrentMonth && (newRecurringIncome.length > 0 || newRecurringExpenses.length > 0);

  if (shouldApply) {
    const budgetId = getBudgetId(year, month, userId);
    let targetBudget = budgets.find((b) => b.year === year && b.month === month);
    if (!targetBudget) {
      targetBudget = {
        id: budgetId,
        userId,
        year,
        month,
        status: "draft",
        totalIncome: 0,
        totalAllocated: 0,
        totalSpent: 0,
        unallocatedAmount: 0,
        allocations: ws.categories
          .filter((c) => !c.archived && !c.isSystem)
          .map((c) => ({
            categoryId: c.id,
            plannedAmount: 0,
            currentAmount: 0,
            adjustmentHistory: [],
          })),
        createdAt: now,
      };
      budgets = [targetBudget, ...budgets];
    }

    const generatedTxs: Transaction[] = [];
    let generatedIncomeBase = 0;
    const expenseByCategoryBase = new Map<string, number>();

    for (const entry of preparedIncome) {
      const ri = entry.record;
      const baseAmt = convertCurrency(ri.expectedAmount, ri.currency, baseCurrency, rate);
      generatedIncomeBase = round2(generatedIncomeBase + baseAmt);
      generatedTxs.push({
        id: generateId("tx"),
        userId,
        budgetId: targetBudget.id,
        type: "income",
        sourceName: ri.sourceName,
        description: ri.sourceName,
        amountOriginal: ri.expectedAmount,
        currency: ri.currency,
        exchangeRate: rate,
        amountBaseCurrency: baseAmt,
        notes: entry.notes,
        date: `${monthKey}-01`,
        recurringIncomeId: ri.id,
        recurringConfirmed: true,
        createdAt: now,
      });
    }

    for (const re of newRecurringExpenses) {
      const baseAmt = convertCurrency(re.expectedAmount, re.currency, baseCurrency, rate);
      expenseByCategoryBase.set(
        re.categoryId,
        round2((expenseByCategoryBase.get(re.categoryId) ?? 0) + baseAmt)
      );
      const clampedDue = Math.min(daysInMonth, Math.max(1, re.dueDay ?? 1));
      generatedTxs.push({
        id: generateId("tx"),
        userId,
        budgetId: targetBudget.id,
        type: "expense",
        categoryId: re.categoryId,
        paymentMethodId: re.paymentMethodId ?? defaultPmId,
        description: re.name,
        amountOriginal: re.expectedAmount,
        currency: re.currency,
        exchangeRate: rate,
        amountBaseCurrency: baseAmt,
        date: `${monthKey}-${String(clampedDue).padStart(2, "0")}`,
        recurringExpenseId: re.id,
        recurringConfirmed: false,
        createdAt: now,
      });
    }

    transactions = [...generatedTxs, ...transactions];

    const updatedAllocs = [...targetBudget.allocations];
    for (const [catId, requiredBase] of expenseByCategoryBase.entries()) {
      const idx = updatedAllocs.findIndex((a) => a.categoryId === catId);
      if (idx >= 0) {
        const current = updatedAllocs[idx];
        const nextAmount = round2(Math.max(current.currentAmount, requiredBase));
        updatedAllocs[idx] = {
          ...current,
          plannedAmount: round2(Math.max(current.plannedAmount, nextAmount)),
          currentAmount: nextAmount,
        };
      } else {
        updatedAllocs.push({
          categoryId: catId,
          plannedAmount: requiredBase,
          currentAmount: requiredBase,
          adjustmentHistory: [],
        });
      }
    }

    const monthTxs = getMonthTransactions(transactions, targetBudget.id, year, month);
    const updatedDraft: Budget = {
      ...targetBudget,
      allocations: updatedAllocs,
      status: generatedIncomeBase > 0 ? "active" : targetBudget.status,
      activatedAt: generatedIncomeBase > 0 ? targetBudget.activatedAt ?? now : targetBudget.activatedAt,
    };
    const totals = computeBudgetTotals(updatedDraft, monthTxs, ws.categories);
    const finalBudget: Budget = {
      ...updatedDraft,
      totalIncome: totals.totalIncome,
      totalAllocated: totals.totalAllocated,
      totalSpent: totals.totalSpent,
      unallocatedAmount: totals.unallocatedAmount,
    };

    budgets = budgets.map((b) => (b.id === finalBudget.id ? finalBudget : b));
  }

  return {
    ...ws,
    paymentMethods,
    budgets,
    transactions,
    recurringIncome: [...ws.recurringIncome, ...newRecurringIncome],
    recurringExpenses: [...ws.recurringExpenses, ...newRecurringExpenses],
    user: {
      ...ws.user,
      displayName: displayName?.trim() || ws.user.displayName,
      baseCurrency,
      country: baseCurrency === "HNL" ? "Honduras" : "United States",
      onboardingCompleted: true,
      updatedAt: now,
    },
  };
}
