export type Currency = "HNL" | "USD";
export type Language = "en" | "es";
export type AuthProviderType = "guest" | "email" | "google" | "apple" | "facebook";
export type ThemeMode = "light" | "dark";
export type PaymentMethodType = "cash" | "debit" | "credit";
export type BudgetStatus = "draft" | "active" | "archived";
export type TransactionType = "income" | "expense" | "savings";
export type CategoryKind = "expense" | "savings";
export type NotificationSeverity = "info" | "reminder" | "warning" | "critical";

export type SavingsGoalFrequency = "weekly" | "biweekly" | "monthly";
export type SavingsGoalStatus = "active" | "completed" | "archived";
export type SavingsGoalEntryType = "deposit" | "withdrawal";
export type SavingsGoalTemplate =
  | "emergency_fund"
  | "vacation"
  | "car_moto"
  | "home_repairs"
  | "education"
  | "health"
  | "celebrations"
  | "retirement"
  | "custom";

export interface SavingsGoal {
  id: string;
  userId: string;
  name: string;
  template?: SavingsGoalTemplate;
  icon: string;
  color: string;
  currency: Currency;
  targetAmount: number;
  currentBalance: number;
  targetDate?: string; // YYYY-MM-DD optional target completion date
  contributionAmount?: number; // Planned contribution per period in goal.currency
  frequency?: SavingsGoalFrequency; // weekly | biweekly | monthly
  annualInterestRate: number; // Optional annual interest rate % (0..100, e.g. 4% HNL / 0.5% USD)
  categoryId?: string; // Optional default Savings category when linking deposits to budget
  status: SavingsGoalStatus;
  notes?: string;
  completedAt?: string;
  archivedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SavingsGoalEntry {
  id: string;
  userId: string;
  goalId: string;
  type: SavingsGoalEntryType; // "deposit" | "withdrawal"
  amountOriginal: number;
  currency: Currency;
  exchangeRate: number; // usdToHnl snapshot
  amountBaseCurrency: number;
  amountAppliedToGoal: number; // Converted to goal.currency
  balanceBefore: number;
  balanceAfter: number;
  date: string; // YYYY-MM-DD
  linkedTransactionId?: string;
  notes?: string;
  createdAt: string;
}

export type DebtType =
  | "credit_card"
  | "personal_loan"
  | "auto_loan"
  | "student_loan"
  | "medical"
  | "mortgage"
  | "other";
export type DebtStatus = "active" | "paid_off";

export interface DebtPlanSettings {
  extraMonthlyPayment: number; // In user's baseCurrency
  cushionTipDismissed?: boolean;
  updatedAt: string;
}

export interface Debt {
  id: string;
  userId: string;
  name: string;
  type: DebtType;
  currency: Currency;
  originalBalance: number;
  currentBalance: number;
  apr: number; // Annual percentage rate (0-200)
  minimumPayment: number;
  dueDay?: number; // 1-31
  status: DebtStatus;
  notes?: string;
  paidOffAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DebtPayment {
  id: string;
  userId: string;
  debtId: string;
  amountOriginal: number;
  currency: Currency;
  exchangeRate: number; // usdToHnl snapshot
  amountBaseCurrency: number;
  amountAppliedToDebt: number; // Converted to debt.currency
  balanceBefore: number;
  balanceAfter: number;
  date: string; // YYYY-MM-DD
  linkedTransactionId?: string;
  notes?: string;
  createdAt: string;
}

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  baseCurrency: Currency;
  language?: Language;
  authProvider: AuthProviderType;
  theme: ThemeMode;
  country?: string;
  timezone?: string;
  financialGoals?: string[];
  onboardingCompleted?: boolean;
  debtPlan?: DebtPlanSettings;
  createdAt: string; // ISO string
  updatedAt: string; // ISO string
}

export interface Category {
  id: string;
  userId: string;
  name: string;
  icon: string;
  color: string;
  kind?: CategoryKind; // "expense" (default) | "savings"
  isSystem?: boolean; // e.g., Unallocated
  archived: boolean;
  archivedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentMethod {
  id: string;
  userId: string;
  name: string;
  type: PaymentMethodType;
  currency: Currency;
  archived: boolean;
  archivedAt?: string;
  createdAt: string;
}

export interface BudgetAdjustment {
  previousAmount: number;
  newAmount: number;
  reason?: string;
  modifiedAt: string;
}

export interface BudgetAllocation {
  categoryId: string;
  plannedAmount: number;
  currentAmount: number;
  adjustmentHistory: BudgetAdjustment[];
}

export interface Budget {
  id: string; // YYYY-MM-userId
  userId: string;
  year: number;
  month: number; // 1-12
  status: BudgetStatus;
  totalIncome: number;
  totalAllocated: number;
  totalSpent: number;
  unallocatedAmount: number;
  allocations: BudgetAllocation[];
  activatedAt?: string;
  archivedAt?: string;
  createdAt: string;
}

export interface Transaction {
  id: string;
  userId: string;
  budgetId: string;
  type: TransactionType;
  categoryId?: string;
  paymentMethodId?: string;
  sourceName?: string;
  amountOriginal: number;
  currency: Currency;
  exchangeRate: number; // usdToHnl snapshot stored on every transaction
  amountBaseCurrency: number;
  description?: string;
  notes?: string;
  date: string; // YYYY-MM-DD or ISO string
  recurringExpenseId?: string;
  recurringIncomeId?: string;
  recurringConfirmed?: boolean;
  debtId?: string;
  debtPaymentId?: string;
  goalId?: string;
  goalEntryId?: string;
  createdAt: string;
}

export interface RecurringExpense {
  id: string;
  userId: string;
  name: string;
  expectedAmount: number;
  currency: Currency;
  categoryId: string;
  paymentMethodId?: string;
  dueDay?: number; // 1-31
  active: boolean;
  createdAt: string;
}

export type DeductionMode = "percentage" | "fixed";

export interface IncomeDeduction {
  id: string;
  name: string;
  mode: DeductionMode; // "percentage" (0..100 of gross) | "fixed" (amount in income currency)
  value: number;
}

export interface RecurringIncome {
  id: string;
  userId: string;
  sourceName: string;
  expectedAmount: number; // Net (post-deduction) take-home monthly amount
  grossAmount?: number; // Optional pre-tax/gross amount when deductions exist
  deductions?: IncomeDeduction[]; // Optional automatic payroll deductions (max 20)
  currency: Currency;
  active: boolean;
  createdAt: string;
}

export interface MonthlyExchangeRate {
  id: string; // YYYY-MM
  year: number;
  month: number;
  usdToHnl: number;
  source: string; // "manual" | "snapshot" | "auto" | "bch"
  rateDate?: string; // YYYY-MM-DD official BCH rate date
  buyRate?: number; // BCH Compra (TCR)
  sellRate?: number; // BCH Venta
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  key?: string; // Stable key for syncing system alerts without overwriting isRead
  title: string;
  message: string;
  severity: NotificationSeverity;
  isRead: boolean;
  actionType?: "reallocate" | "budget" | "recurring" | "transactions" | "debt" | "goals";
  actionPayload?: {
    fromCategoryId?: string;
    toCategoryId?: string;
    amount?: number;
    monthKey?: string;
  };
  expiresAt: string; // 14-day retention
  createdAt: string;
}

export interface Achievement {
  id: string;
  name: string;
  description: string;
  icon: string;
  color: string;
  repeatable: boolean;
}

export interface AchievementUnlock {
  id: string;
  userId: string;
  achievementId: string;
  month?: string; // YYYY-MM for repeatable monthly achievements
  earnedAt: string;
}

export interface WorkspaceSnapshot {
  version: number;
  isDemoData: boolean;
  user: UserProfile;
  categories: Category[];
  paymentMethods: PaymentMethod[];
  budgets: Budget[];
  transactions: Transaction[];
  recurringExpenses: RecurringExpense[];
  recurringIncome: RecurringIncome[];
  monthlyExchangeRates: MonthlyExchangeRate[];
  notifications: NotificationItem[];
  achievementUnlocks: AchievementUnlock[];
  debts: Debt[];
  debtPayments: DebtPayment[];
  debtPlan: DebtPlanSettings;
  savingsGoals?: SavingsGoal[];
  savingsGoalEntries?: SavingsGoalEntry[];
}

export type QuickAllocateStrategy =
  | "autofill_savings"
  | "split_50_30_20"
  | "distribute_even"
  | "match_planned";
