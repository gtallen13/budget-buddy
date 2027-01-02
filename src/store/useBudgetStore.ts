"use client";

import { create } from "zustand";
import type {
  Budget,
  BudgetAllocation,
  Category,
  CategoryKind,
  Currency,
  Debt,
  DebtType,
  Language,
  PaymentMethod,
  PaymentMethodType,
  QuickAllocateStrategy,
  RecurringExpense,
  RecurringIncome,
  SavingsGoal,
  SavingsGoalEntry,
  SavingsGoalEntryType,
  SavingsGoalFrequency,
  SavingsGoalStatus,
  SavingsGoalTemplate,
  Transaction,
  TransactionType,
  UserProfile,
  WorkspaceSnapshot,
} from "@/types/models";
import { generateId, getTodayDateOnly, round2 } from "@/lib/utils";
import { evaluateAchievements } from "@/lib/engines/achievementsEngine";
import {
  applyQuickAllocate,
  buildDraftBudgetFromPrevious,
  computeBudgetTotals,
  ensureUnallocatedCategory,
  getCategoryKind,
  getMonthTransactions,
  recordAllocationAdjustment,
  stripMonthIncomeTransactions,
} from "@/lib/engines/budgetEngine";
import { getDefaultSavingsCategoryId } from "@/lib/engines/goalsEngine";
import {
  convertCurrency,
  DEFAULT_USD_TO_HNL,
  getBudgetId,
  getExchangeRateForMonth,
  getMonthKey,
  round4,
} from "@/lib/engines/currency";
import {
  formatDeductionsNote,
  getRecurringIncomeBreakdown,
} from "@/lib/engines/incomeDeductions";
import { syncNotifications } from "@/lib/engines/notificationsEngine";
import { LANGUAGE_STORAGE_KEY, translate } from "@/lib/i18n/translations";
import {
  applyInitialSetupToWorkspace,
  createFreshGuestWorkspace,
  type InitialSetupExpenseInput,
  type InitialSetupIncomeInput,
} from "@/lib/engines/seedData";
import {
  firebaseRepository,
  getRepository,
  rekeyWorkspaceUserId,
  shouldCreateFreshWorkspaceOnLoad,
} from "@/lib/storage/firebaseRepository";
import { isFirebaseConfigured } from "@/lib/storage/firebaseConfig";
import { fetchLiveExchangeRate } from "@/lib/engines/exchangeRateClient";
import { hapticSuccess, syncNativeSystemBars } from "@/lib/mobile/capacitor";
import {
  firebaseReauthenticateAndDelete,
  firebaseRegisterWithEmail,
  firebaseSendPasswordReset,
  firebaseSignInGuest,
  firebaseSignInWithApple,
  firebaseSignInWithEmail,
  firebaseSignInWithGoogle,
  firebaseSignOut,
  firebaseUpgradeWithApple,
  firebaseUpgradeWithEmail,
  firebaseUpgradeWithGoogle,
  getFirebaseCurrentUser,
  mapFirebaseAuthError,
  waitForAuthUser,
} from "@/lib/storage/firebaseAuth";
import { localRepository } from "@/lib/storage/localRepository";

export interface QuickAddModalState {
  open: boolean;
  defaultType: TransactionType;
  editingTransaction: Transaction | null;
  defaultGoalId?: string | null;
}

export type TutorialPreference = "auto" | "hint" | "none";
export type AuthActionResult = { ok: true } | { ok: false; error: string };
export type SyncStatus = "idle" | "saving" | "synced" | "error";

export interface ExchangeRateMeta {
  source?: string;
  rateDate?: string;
  buyRate?: number;
  sellRate?: number;
}

export interface SyncBchResult {
  ok: boolean;
  rate?: number;
  buyRate?: number;
  sellRate?: number;
  rateDate?: string | null;
  source?: "bch" | "auto" | "fallback";
  sourceName?: string;
  matchedRequestedMonth?: boolean;
}

interface BudgetStoreState {
  hydrated: boolean;
  isAuthenticated: boolean;
  authLoading: boolean;
  syncMode: "local" | "firebase";
  syncStatus: SyncStatus;
  syncError: string | null;
  language: Language;
  tutorialOpen: boolean;
  showTutorialPointer: boolean;
  pendingTutorialPref: TutorialPreference;
  workspace: WorkspaceSnapshot | null;
  activeYear: number;
  activeMonth: number;
  quickAddModal: QuickAddModalState;
  exchangeRateModalOpen: boolean;

  // Language & Tutorial
  setLanguage: (lang: Language) => Promise<void>;
  toggleLanguage: () => Promise<void>;
  openTutorial: () => void;
  closeTutorial: () => void;
  dismissTutorialPointer: () => void;
  retryCloudSync: () => Promise<{ ok: boolean; error?: string }>;

  // Hydration & Auth
  hydrate: () => Promise<void>;
  startAsGuest: (params?: {
    displayName?: string;
    baseCurrency?: Currency;
    selectedRecurring?: { name: string; amount: number; categoryName: string; dueDay?: number }[];
    tutorialPreference?: TutorialPreference;
    skipSetup?: boolean;
  }) => Promise<void>;
  completeInitialSetup: (params: {
    displayName?: string;
    baseCurrency: Currency;
    recurringIncome: InitialSetupIncomeInput[];
    recurringExpenses: InitialSetupExpenseInput[];
    applyToCurrentMonth: boolean;
  }) => Promise<void>;
  signInWithGoogle: (params?: {
    baseCurrency?: Currency;
    tutorialPreference?: TutorialPreference;
  }) => Promise<AuthActionResult>;
  signInWithApple: (params?: {
    baseCurrency?: Currency;
    tutorialPreference?: TutorialPreference;
  }) => Promise<AuthActionResult>;
  signInWithEmail: (params: {
    email: string;
    password: string;
    baseCurrency?: Currency;
    tutorialPreference?: TutorialPreference;
  }) => Promise<AuthActionResult>;
  registerWithEmail: (params: {
    displayName: string;
    email: string;
    password: string;
    baseCurrency?: Currency;
    tutorialPreference?: TutorialPreference;
  }) => Promise<AuthActionResult>;
  sendPasswordReset: (email: string) => Promise<AuthActionResult>;
  upgradeGuestWithGoogle: () => Promise<AuthActionResult>;
  upgradeGuestWithApple: () => Promise<AuthActionResult>;
  upgradeGuestWithEmail: (params: {
    email: string;
    password: string;
    displayName?: string;
  }) => Promise<AuthActionResult>;
  logout: (options?: { force?: boolean }) => Promise<{ ok: boolean; error?: string }>;
  deleteAccount: (params?: { password?: string }) => Promise<AuthActionResult>;
  updateProfile: (patch: Partial<UserProfile>) => Promise<void>;
  toggleTheme: () => Promise<void>;

  // Modals & Navigation
  setActiveMonth: (year: number, month: number) => void;
  openQuickAdd: (
    defaultType?: TransactionType,
    editing?: Transaction | null,
    defaultGoalId?: string | null
  ) => void;
  closeQuickAdd: () => void;
  setExchangeRateModalOpen: (open: boolean) => void;

  // Exchange Rate
  setMonthlyExchangeRate: (
    year: number,
    month: number,
    usdToHnl: number,
    meta?: ExchangeRateMeta
  ) => Promise<void>;
  syncBchExchangeRate: (options?: {
    year?: number;
    month?: number;
    force?: boolean;
    rateType?: "sell" | "buy";
  }) => Promise<SyncBchResult>;

  // Budgets
  createMonthBudget: (params: {
    year: number;
    month: number;
    importPrevious: boolean;
    selectedIncomeIds: string[];
    selectedExpenseIds: string[];
    customAllocations?: BudgetAllocation[];
    activateImmediately: boolean;
    plannedOnly?: boolean;
    overwriteExisting?: boolean;
    replaceExistingIncome?: boolean;
  }) => Promise<Budget | null>;
  activateBudget: (budgetId: string) => Promise<void>;
  archiveBudget: (budgetId: string) => Promise<void>;
  updateCategoryAllocation: (
    budgetId: string,
    categoryId: string,
    newAmount: number,
    reason?: string
  ) => Promise<void>;
  applyQuickAllocationStrategy: (
    budgetId: string,
    strategy: QuickAllocateStrategy
  ) => Promise<void>;
  saveBudgetAllocationsBatch: (
    budgetId: string,
    nextAllocations: BudgetAllocation[],
    reason?: string
  ) => Promise<void>;
  reallocateBetweenCategories: (params: {
    budgetId: string;
    fromCategoryId?: string | null; // null/undefined = from Unallocated
    toCategoryId: string;
    amount: number;
    reason?: string;
  }) => Promise<void>;

  // Transactions
  addTransaction: (input: {
    type: TransactionType;
    amountOriginal: number;
    currency: Currency;
    categoryId?: string;
    paymentMethodId?: string;
    sourceName?: string;
    description?: string;
    notes?: string;
    date: string;
    goalId?: string;
  }) => Promise<void>;
  updateTransaction: (
    txId: string,
    patch: Partial<{
      type: TransactionType;
      amountOriginal: number;
      currency: Currency;
      categoryId: string;
      paymentMethodId: string;
      sourceName: string;
      description: string;
      notes: string;
      date: string;
      recurringConfirmed: boolean;
    }>
  ) => Promise<void>;
  deleteTransaction: (txId: string) => Promise<void>;
  confirmRecurringTransaction: (txId: string, actualAmountOriginal?: number) => Promise<void>;

  // Categories (never hard-deleted)
  addCategory: (input: {
    name: string;
    icon: string;
    color: string;
    kind?: CategoryKind;
  }) => Promise<void>;
  updateCategory: (
    id: string,
    patch: Partial<Pick<Category, "name" | "icon" | "color" | "kind">>
  ) => Promise<void>;
  archiveCategory: (id: string) => Promise<void>;
  restoreCategory: (id: string) => Promise<void>;

  // Payment Methods (never hard-deleted)
  addPaymentMethod: (input: {
    name: string;
    type: PaymentMethodType;
    currency: Currency;
  }) => Promise<void>;
  updatePaymentMethod: (
    id: string,
    patch: Partial<Pick<PaymentMethod, "name" | "type" | "currency">>
  ) => Promise<void>;
  archivePaymentMethod: (id: string) => Promise<void>;
  restorePaymentMethod: (id: string) => Promise<void>;

  // Recurring Expenses
  addRecurringExpense: (input: Omit<RecurringExpense, "id" | "userId" | "createdAt">) => Promise<void>;
  updateRecurringExpense: (id: string, patch: Partial<RecurringExpense>) => Promise<void>;
  deleteRecurringExpense: (id: string) => Promise<void>;
  toggleRecurringExpense: (id: string) => Promise<void>;
  logRecurringExpenseForMonth: (recurringId: string, year: number, month: number) => Promise<void>;

  // Recurring Income
  addRecurringIncome: (input: Omit<RecurringIncome, "id" | "userId" | "createdAt">) => Promise<void>;
  updateRecurringIncome: (id: string, patch: Partial<RecurringIncome>) => Promise<void>;
  deleteRecurringIncome: (id: string) => Promise<void>;
  toggleRecurringIncome: (id: string) => Promise<void>;
  logRecurringIncomeForMonth: (recurringId: string, year: number, month: number) => Promise<void>;

  // Notifications
  markNotificationRead: (id: string) => Promise<void>;
  markNotificationUnread: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;

  // Debt Snowball & Mortgages
  addDebt: (input: {
    name: string;
    type: DebtType;
    currency: Currency;
    originalBalance: number;
    currentBalance: number;
    apr: number;
    minimumPayment: number;
    dueDay?: number;
    notes?: string;
  }) => Promise<Debt | null>;
  updateDebt: (
    id: string,
    patch: Partial<{
      name: string;
      type: DebtType;
      currency: Currency;
      originalBalance: number;
      currentBalance: number;
      apr: number;
      minimumPayment: number;
      dueDay?: number;
      notes?: string;
    }>
  ) => Promise<void>;
  deleteDebt: (id: string) => Promise<void>;
  logDebtPayment: (input: {
    debtId: string;
    amountOriginal: number;
    currency: Currency;
    date: string;
    linkToBudget: boolean;
    categoryId?: string;
    paymentMethodId?: string;
    notes?: string;
    descriptionPrefix?: string;
  }) => Promise<void>;
  deleteDebtPayment: (paymentId: string) => Promise<void>;
  setDebtExtraMonthlyPayment: (amount: number) => Promise<boolean>;
  dismissDebtCushionTip: () => Promise<void>;

  // Savings Goals (Cuenta Objetivo)
  addSavingsGoal: (input: {
    name: string;
    template?: SavingsGoalTemplate;
    icon: string;
    color: string;
    currency: Currency;
    targetAmount: number;
    currentBalance?: number;
    targetDate?: string;
    contributionAmount?: number;
    frequency?: SavingsGoalFrequency;
    annualInterestRate?: number;
    categoryId?: string;
    notes?: string;
  }) => Promise<SavingsGoal | null>;
  updateSavingsGoal: (
    id: string,
    patch: Partial<{
      name: string;
      template?: SavingsGoalTemplate;
      icon: string;
      color: string;
      currency: Currency;
      targetAmount: number;
      currentBalance: number;
      targetDate?: string;
      contributionAmount?: number;
      frequency?: SavingsGoalFrequency;
      annualInterestRate: number;
      categoryId?: string;
      status: SavingsGoalStatus;
      notes?: string;
    }>
  ) => Promise<void>;
  deleteSavingsGoal: (id: string) => Promise<void>;
  logGoalActivity: (input: {
    goalId: string;
    type: SavingsGoalEntryType;
    amountOriginal: number;
    currency: Currency;
    date: string;
    linkToBudget?: boolean;
    categoryId?: string;
    paymentMethodId?: string;
    notes?: string;
    descriptionPrefix?: string;
    markCompleted?: boolean;
  }) => Promise<void>;
  deleteGoalEntry: (entryId: string) => Promise<void>;
}

const GENERIC_USER_NAMES = new Set(["", "friend", "amigo", "google user"]);

function resolveFirebaseDisplayName(
  fbUser: {
    displayName?: string | null;
    email?: string | null;
    providerData?: Array<{ displayName?: string | null }>;
  },
  existingName?: string | null
): string {
  const cleanedExisting = existingName?.trim() ?? "";
  if (cleanedExisting && !GENERIC_USER_NAMES.has(cleanedExisting.toLowerCase())) {
    return cleanedExisting;
  }
  const fromUser = fbUser.displayName?.trim();
  if (fromUser) return fromUser;
  const fromProvider = fbUser.providerData
    ?.find((p) => p.displayName?.trim())
    ?.displayName?.trim();
  if (fromProvider) return fromProvider;
  const fromEmail = fbUser.email?.split("@")[0]?.trim();
  if (fromEmail) return fromEmail;
  return cleanedExisting || "Friend";
}

function isStaleFakeGoogleWorkspace(ws: WorkspaceSnapshot): boolean {
  return (
    ws.user.email === "google@budgetbuddy.app" ||
    (ws.user.authProvider === "google" && ws.user.displayName === "Google User")
  );
}

function finalizeWorkspace(
  ws: WorkspaceSnapshot,
  activeYear: number,
  activeMonth: number,
  lang: Language = "en"
): WorkspaceSnapshot {
  const categories = ensureUnallocatedCategory(ws.categories, ws.user.id);
  const budgets = ws.budgets.map((b) => {
    const mTxs = getMonthTransactions(ws.transactions, b.id, b.year, b.month);
    const totals = computeBudgetTotals(b, mTxs, categories);
    return {
      ...b,
      totalIncome: totals.totalIncome,
      totalAllocated: totals.totalAllocated,
      totalSpent: totals.totalSpent,
      unallocatedAmount: totals.unallocatedAmount,
    };
  });

  const activeBudget =
    budgets.find((b) => b.year === activeYear && b.month === activeMonth) ??
    budgets.find((b) => b.status === "active") ??
    budgets[0] ??
    null;

  const refDate = ws.isDemoData ? new Date(2026, 6, 14, 12, 0, 0) : new Date();
  const debts = ws.debts ?? [];
  const debtPayments = ws.debtPayments ?? [];
  const savingsGoals = ws.savingsGoals ?? [];
  const savingsGoalEntries = ws.savingsGoalEntries ?? [];
  const debtPlan = ws.debtPlan ?? {
    extraMonthlyPayment: 0,
    cushionTipDismissed: false,
    updatedAt: ws.user.updatedAt || new Date().toISOString(),
  };

  const notifications = syncNotifications({
    userId: ws.user.id,
    existing: ws.notifications,
    budget: activeBudget,
    allTransactions: ws.transactions,
    categories,
    baseCurrency: ws.user.baseCurrency,
    debts,
    debtPayments,
    now: refDate,
    lang,
  });

  const achievementUnlocks = evaluateAchievements({
    userId: ws.user.id,
    budgets,
    transactions: ws.transactions,
    categories,
    existingUnlocks: ws.achievementUnlocks,
    debts,
    debtPayments,
    savingsGoals,
    savingsGoalEntries,
  });

  return {
    ...ws,
    categories,
    budgets,
    notifications,
    achievementUnlocks,
    debts,
    debtPayments,
    debtPlan,
    savingsGoals,
    savingsGoalEntries,
    user: {
      ...ws.user,
      language: lang,
      debtPlan,
      updatedAt: new Date().toISOString(),
    },
  };
}

function migrateWorkspace(ws: WorkspaceSnapshot): { ws: WorkspaceSnapshot; migrated: boolean } {
  let nextWs = ws;
  let migrated = false;
  const now = new Date().toISOString();

  if ((nextWs.version ?? 1) < 2) {
    const userId = nextWs.user.id;
    const existingNames = new Set(nextWs.categories.map((c) => c.name.trim().toLowerCase()));
    const additions: Category[] = [];

    if (!existingNames.has("loans")) {
      additions.push({
        id: `cat_loans_${userId}`,
        userId,
        name: "Loans",
        icon: "landmark",
        color: "#0EA5E9",
        kind: "expense",
        archived: false,
        createdAt: now,
        updatedAt: now,
      });
    }

    if (!existingNames.has("credit cards")) {
      additions.push({
        id: `cat_credit_cards_${userId}`,
        userId,
        name: "Credit Cards",
        icon: "credit-card",
        color: "#E11D48",
        kind: "expense",
        archived: false,
        createdAt: now,
        updatedAt: now,
      });
    }

    nextWs = {
      ...nextWs,
      version: 2,
      categories: [...nextWs.categories, ...additions],
    };
    migrated = true;
  }

  if ((nextWs.version ?? 1) < 3 || !nextWs.debts || !nextWs.debtPayments || !nextWs.debtPlan) {
    nextWs = {
      ...nextWs,
      version: 3,
      debts: nextWs.debts ?? [],
      debtPayments: nextWs.debtPayments ?? [],
      debtPlan: nextWs.debtPlan ?? nextWs.user.debtPlan ?? {
        extraMonthlyPayment: 0,
        cushionTipDismissed: false,
        updatedAt: now,
      },
    };
    migrated = true;
  }

  if (
    (nextWs.version ?? 1) < 4 ||
    !nextWs.savingsGoals ||
    !nextWs.savingsGoalEntries ||
    nextWs.categories.some((c) => !c.isSystem && !c.kind)
  ) {
    nextWs = {
      ...nextWs,
      version: 4,
      categories: nextWs.categories.map((c) =>
        c.isSystem || c.kind ? c : { ...c, kind: getCategoryKind(c) }
      ),
      savingsGoals: nextWs.savingsGoals ?? [],
      savingsGoalEntries: nextWs.savingsGoalEntries ?? [],
    };
    migrated = true;
  }

  return { ws: nextWs, migrated };
}

function readStoredLanguage(): Language {
  if (typeof window === "undefined") return "en";
  try {
    const saved = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    return saved === "es" ? "es" : "en";
  } catch {
    return "en";
  }
}

function saveStoredLanguage(lang: Language) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
  } catch {
    // ignore storage errors
  }
  if (typeof document !== "undefined") {
    document.documentElement.lang = lang;
  }
}

function applyThemeClass(theme: "light" | "dark") {
  if (typeof document === "undefined") return;
  document.documentElement.classList.toggle("dark", theme === "dark");
  void syncNativeSystemBars(theme);
}

function getDefaultMonthForWorkspace(ws: WorkspaceSnapshot): { year: number; month: number } {
  if (ws.isDemoData) {
    return { year: 2026, month: 7 };
  }
  const active = ws.budgets.find((b) => b.status === "active");
  if (active) return { year: active.year, month: active.month };
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

export const useBudgetStore = create<BudgetStoreState>((set, get) => {
  const persist = async (nextRaw: WorkspaceSnapshot, langOverride?: Language): Promise<boolean> => {
    const { activeYear, activeMonth, language } = get();
    const effectiveLang = langOverride ?? language;
    const next = finalizeWorkspace(nextRaw, activeYear, activeMonth, effectiveLang);
    set({ workspace: next, language: effectiveLang });
    applyThemeClass(next.user.theme);
    saveStoredLanguage(effectiveLang);

    if (isFirebaseConfigured() && getFirebaseCurrentUser() && !next.isDemoData) {
      set({ syncStatus: "saving" });
      const res = await firebaseRepository.saveWithResult(next);
      set({
        syncStatus: res.ok ? "synced" : "error",
        syncError: res.ok ? null : res.error ?? "sync_error",
      });
      return res.ok;
    } else {
      await getRepository().save(next);
      return true;
    }
  };

  return {
    hydrated: false,
    isAuthenticated: false,
    authLoading: false,
    syncMode: isFirebaseConfigured() ? "firebase" : "local",
    syncStatus: "idle",
    syncError: null,
    language: "en",
    tutorialOpen: false,
    showTutorialPointer: false,
    pendingTutorialPref: "none",
    workspace: null,
    activeYear: 2026,
    activeMonth: 7,
    quickAddModal: { open: false, defaultType: "expense", editingTransaction: null },
    exchangeRateModalOpen: false,

    setLanguage: async (lang) => {
      saveStoredLanguage(lang);
      const ws = get().workspace;
      if (ws) {
        await persist({ ...ws, user: { ...ws.user, language: lang } }, lang);
      } else {
        set({ language: lang });
      }
    },

    toggleLanguage: async () => {
      const next: Language = get().language === "es" ? "en" : "es";
      await get().setLanguage(next);
    },

    openTutorial: () => set({ tutorialOpen: true, showTutorialPointer: false }),
    closeTutorial: () => set({ tutorialOpen: false }),
    dismissTutorialPointer: () => set({ showTutorialPointer: false }),

    retryCloudSync: async () => {
      const ws = get().workspace;
      if (!ws || ws.isDemoData || !isFirebaseConfigured() || !getFirebaseCurrentUser()) {
        return { ok: true };
      }
      set({ syncStatus: "saving" });
      const res = await firebaseRepository.flush(ws);
      set({
        syncStatus: res.ok ? "synced" : "error",
        syncError: res.ok ? null : res.error ?? "sync_error",
      });
      return res;
    },

    hydrate: async () => {
      const storedLang = readStoredLanguage();
      const firebaseReady = isFirebaseConfigured();
      let loaded: WorkspaceSnapshot | null = null;
      let loadFailed = false;
      let loadErrorMsg: string | null = null;

      if (firebaseReady) {
        const fbUser = await waitForAuthUser();
        if (fbUser) {
          const loadRes = await firebaseRepository.loadWithStatus();
          if (loadRes.status === "found") {
            loaded = loadRes.snapshot;
            if (loadRes.partialFailures.length > 0) {
              loadFailed = true;
              loadErrorMsg = `Partial load failure: ${loadRes.partialFailures.join(", ")}`;
            }
          } else if (loadRes.status === "error") {
            loadFailed = true;
            loadErrorMsg = translate(storedLang, "auth.cloudLoadFailed");
            if (loadRes.cachedFallback && loadRes.cachedFallback.user.id === fbUser.uid) {
              loaded = loadRes.cachedFallback;
            } else {
              // Never create a fresh empty workspace or overwrite cloud data on a load error
              saveStoredLanguage(storedLang);
              const now = new Date();
              set({
                hydrated: true,
                isAuthenticated: false,
                syncMode: "firebase",
                syncStatus: "error",
                syncError: loadErrorMsg,
                language: storedLang,
                workspace: null,
                activeYear: now.getFullYear(),
                activeMonth: now.getMonth() + 1,
              });
              return;
            }
          } else if (shouldCreateFreshWorkspaceOnLoad(loadRes.status)) {
            const localFallback = await localRepository.load();
            if (
              localFallback &&
              !localFallback.isDemoData &&
              localFallback.user.authProvider === "guest" &&
              !isStaleFakeGoogleWorkspace(localFallback)
            ) {
              loaded = rekeyWorkspaceUserId(localFallback, fbUser.uid, {
                email: fbUser.email ?? localFallback.user.email,
                displayName: resolveFirebaseDisplayName(fbUser, localFallback.user.displayName),
                authProvider: fbUser.isAnonymous
                  ? "guest"
                  : fbUser.providerData.some((p) => p.providerId === "google.com")
                    ? "google"
                    : fbUser.providerData.some((p) => p.providerId === "apple.com")
                      ? "apple"
                      : "email",
              });
            } else {
              loaded = createFreshGuestWorkspace({
                displayName: resolveFirebaseDisplayName(fbUser),
                email: fbUser.email ?? "",
                baseCurrency: "HNL",
                authProvider: fbUser.isAnonymous
                  ? "guest"
                  : fbUser.providerData.some((p) => p.providerId === "google.com")
                    ? "google"
                    : fbUser.providerData.some((p) => p.providerId === "apple.com")
                      ? "apple"
                      : "email",
              });
              loaded = rekeyWorkspaceUserId(loaded, fbUser.uid);
            }
            const saveRes = await firebaseRepository.saveWithResult(loaded);
            if (!saveRes.ok) {
              loadFailed = true;
              loadErrorMsg = saveRes.error ?? "sync_error";
            }
          }
        } else {
          // Offline/local-only guest session still works even when Firebase env vars exist
          const localLoaded = await localRepository.load();
          if (localLoaded && (localLoaded.isDemoData || isStaleFakeGoogleWorkspace(localLoaded))) {
            await localRepository.clear();
            loaded = null;
          } else {
            loaded = localLoaded;
          }
        }
      } else {
        const localLoaded = await localRepository.load();
        if (localLoaded && (localLoaded.isDemoData || isStaleFakeGoogleWorkspace(localLoaded))) {
          await localRepository.clear();
          loaded = null;
        } else {
          loaded = localLoaded;
        }
      }

      if (loaded) {
        const { ws: migratedWs, migrated } = migrateWorkspace(loaded);
        const lang: Language = migratedWs.user.language === "es" ? "es" : storedLang;
        saveStoredLanguage(lang);
        const { year, month } = getDefaultMonthForWorkspace(migratedWs);
        const finalized = finalizeWorkspace(migratedWs, year, month, lang);
        applyThemeClass(finalized.user.theme);
        if (migrated && !loadFailed) {
          if (firebaseReady && getFirebaseCurrentUser() && !finalized.isDemoData) {
            const saveRes = await firebaseRepository.saveWithResult(finalized);
            if (!saveRes.ok) {
              loadFailed = true;
              loadErrorMsg = saveRes.error ?? "sync_error";
            }
          } else {
            await getRepository().save(finalized);
          }
        }
        set({
          hydrated: true,
          isAuthenticated: true,
          syncMode: firebaseReady ? "firebase" : "local",
          syncStatus: loadFailed ? "error" : firebaseReady && getFirebaseCurrentUser() ? "synced" : "idle",
          syncError: loadFailed ? loadErrorMsg : null,
          language: lang,
          workspace: finalized,
          activeYear: year,
          activeMonth: month,
        });
      } else {
        saveStoredLanguage(storedLang);
        const now = new Date();
        set({
          hydrated: true,
          isAuthenticated: false,
          syncMode: firebaseReady ? "firebase" : "local",
          syncStatus: "idle",
          syncError: null,
          language: storedLang,
          workspace: null,
          activeYear: now.getFullYear(),
          activeMonth: now.getMonth() + 1,
        });
      }
    },

    startAsGuest: async (params = {}) => {
      const lang = get().language;
      const pref = params.tutorialPreference ?? "none";
      const skipSetup = Boolean(params.skipSetup);
      let ws = createFreshGuestWorkspace({
        displayName: params.displayName,
        baseCurrency: params.baseCurrency,
        selectedRecurring: params.selectedRecurring,
        authProvider: "guest",
        onboardingCompleted: skipSetup,
      });

      if (isFirebaseConfigured()) {
        try {
          const fbUser = getFirebaseCurrentUser() ?? (await firebaseSignInGuest());
          ws = rekeyWorkspaceUserId(ws, fbUser.uid, { authProvider: "guest" });
        } catch {
          // Stay in private local-only guest mode if anonymous auth is disabled/offline
        }
      }

      const now = new Date();
      const year = now.getFullYear();
      const month = now.getMonth() + 1;
      const finalized = finalizeWorkspace(ws, year, month, lang);
      set({
        isAuthenticated: true,
        workspace: finalized,
        activeYear: year,
        activeMonth: month,
        tutorialOpen: skipSetup ? pref === "auto" : false,
        showTutorialPointer: skipSetup ? pref === "hint" : false,
        pendingTutorialPref: skipSetup ? "none" : pref,
        syncStatus: "idle",
        syncError: null,
      });
      applyThemeClass(finalized.user.theme);
      saveStoredLanguage(lang);
      await getRepository().save(finalized);
    },

    completeInitialSetup: async (params) => {
      const ws = get().workspace;
      if (!ws) return;
      const { activeYear, activeMonth, pendingTutorialPref, language } = get();
      const updated = applyInitialSetupToWorkspace({
        ws,
        displayName: params.displayName,
        baseCurrency: params.baseCurrency,
        recurringIncomeItems: params.recurringIncome,
        recurringExpenseItems: params.recurringExpenses,
        applyToCurrentMonth: params.applyToCurrentMonth,
        year: activeYear,
        month: activeMonth,
        lang: language,
      });
      await persist(updated, language);
      set({
        tutorialOpen: pendingTutorialPref === "auto",
        showTutorialPointer: pendingTutorialPref === "hint",
        pendingTutorialPref: "none",
      });
    },

    signInWithGoogle: async (params = {}) => {
      const lang = get().language;
      const pref = params.tutorialPreference ?? "none";
      set({ authLoading: true });
      try {
        if (!isFirebaseConfigured()) {
          set({ authLoading: false });
          return { ok: false, error: translate(lang, "auth.notConfigured") };
        }

        const fbUser = await firebaseSignInWithGoogle();
        const loadRes = await firebaseRepository.loadWithStatus();

        if (loadRes.status === "error") {
          if (loadRes.cachedFallback && loadRes.cachedFallback.user.id === fbUser.uid) {
            const { ws: migratedWs } = migrateWorkspace(loadRes.cachedFallback);
            const { year, month } = getDefaultMonthForWorkspace(migratedWs);
            const finalized = finalizeWorkspace(migratedWs, year, month, lang);
            applyThemeClass(finalized.user.theme);
            saveStoredLanguage(lang);
            set({
              authLoading: false,
              isAuthenticated: true,
              syncStatus: "error",
              syncError: translate(lang, "auth.cloudLoadFailed"),
              workspace: finalized,
              activeYear: year,
              activeMonth: month,
              tutorialOpen: pref === "auto",
              showTutorialPointer: pref === "hint",
              pendingTutorialPref: "none",
            });
            return { ok: true };
          }
          try {
            await firebaseSignOut();
          } catch {
            // ignore sign-out error on failed load
          }
          set({ authLoading: false, syncStatus: "error", syncError: translate(lang, "auth.cloudLoadFailed") });
          return { ok: false, error: translate(lang, "auth.cloudLoadFailed") };
        }

        let ws: WorkspaceSnapshot;
        const isBrandNew = shouldCreateFreshWorkspaceOnLoad(loadRes.status);
        let hasPartialFailure = false;

        if (loadRes.status === "not_found") {
          ws = createFreshGuestWorkspace({
            displayName: resolveFirebaseDisplayName(fbUser),
            email: fbUser.email ?? "",
            baseCurrency: params.baseCurrency ?? "HNL",
            authProvider: "google",
            onboardingCompleted: false,
          });
          ws = rekeyWorkspaceUserId(ws, fbUser.uid, {
            email: fbUser.email ?? "",
            displayName: resolveFirebaseDisplayName(fbUser),
            authProvider: "google",
          });
        } else {
          hasPartialFailure = loadRes.partialFailures.length > 0;
          ws = loadRes.snapshot;
          const cleanEmail =
            fbUser.email ||
            (ws.user.email === "google@budgetbuddy.app" ? "" : ws.user.email);
          ws = {
            ...ws,
            user: {
              ...ws.user,
              id: fbUser.uid,
              email: cleanEmail,
              displayName: resolveFirebaseDisplayName(fbUser, ws.user.displayName),
              authProvider: "google",
            },
          };
        }

        const { ws: migratedWs } = migrateWorkspace(ws);
        const { year, month } = getDefaultMonthForWorkspace(migratedWs);
        const finalized = finalizeWorkspace(migratedWs, year, month, lang);
        applyThemeClass(finalized.user.theme);
        saveStoredLanguage(lang);

        let syncStatus: SyncStatus = "synced";
        let syncError: string | null = null;
        if (hasPartialFailure) {
          syncStatus = "error";
          syncError = translate(lang, "auth.cloudLoadFailed");
        } else {
          const saveRes = await firebaseRepository.saveWithResult(finalized);
          if (!saveRes.ok) {
            syncStatus = "error";
            syncError = saveRes.error ?? "sync_error";
          }
        }

        set({
          authLoading: false,
          isAuthenticated: true,
          syncStatus,
          syncError,
          workspace: finalized,
          activeYear: year,
          activeMonth: month,
          tutorialOpen: isBrandNew ? false : pref === "auto",
          showTutorialPointer: isBrandNew ? false : pref === "hint",
          pendingTutorialPref: isBrandNew ? pref : "none",
        });
        return { ok: true };
      } catch (err) {
        set({ authLoading: false });
        return { ok: false, error: mapFirebaseAuthError(err, lang) };
      }
    },

    signInWithApple: async (params = {}) => {
      const lang = get().language;
      const pref = params.tutorialPreference ?? "none";
      set({ authLoading: true });
      try {
        if (!isFirebaseConfigured()) {
          set({ authLoading: false });
          return { ok: false, error: translate(lang, "auth.notConfigured") };
        }

        const fbUser = await firebaseSignInWithApple();
        const loadRes = await firebaseRepository.loadWithStatus();

        if (loadRes.status === "error") {
          if (loadRes.cachedFallback && loadRes.cachedFallback.user.id === fbUser.uid) {
            const { ws: migratedWs } = migrateWorkspace(loadRes.cachedFallback);
            const { year, month } = getDefaultMonthForWorkspace(migratedWs);
            const finalized = finalizeWorkspace(migratedWs, year, month, lang);
            applyThemeClass(finalized.user.theme);
            saveStoredLanguage(lang);
            set({
              authLoading: false,
              isAuthenticated: true,
              syncStatus: "error",
              syncError: translate(lang, "auth.cloudLoadFailed"),
              workspace: finalized,
              activeYear: year,
              activeMonth: month,
              tutorialOpen: pref === "auto",
              showTutorialPointer: pref === "hint",
              pendingTutorialPref: "none",
            });
            return { ok: true };
          }
          try {
            await firebaseSignOut();
          } catch {
            // ignore sign-out error on failed load
          }
          set({ authLoading: false, syncStatus: "error", syncError: translate(lang, "auth.cloudLoadFailed") });
          return { ok: false, error: translate(lang, "auth.cloudLoadFailed") };
        }

        let ws: WorkspaceSnapshot;
        const isBrandNew = shouldCreateFreshWorkspaceOnLoad(loadRes.status);
        let hasPartialFailure = false;

        if (loadRes.status === "not_found") {
          ws = createFreshGuestWorkspace({
            displayName: resolveFirebaseDisplayName(fbUser),
            email: fbUser.email ?? "",
            baseCurrency: params.baseCurrency ?? "HNL",
            authProvider: "apple",
            onboardingCompleted: false,
          });
          ws = rekeyWorkspaceUserId(ws, fbUser.uid, {
            email: fbUser.email ?? "",
            displayName: resolveFirebaseDisplayName(fbUser),
            authProvider: "apple",
          });
        } else {
          hasPartialFailure = loadRes.partialFailures.length > 0;
          ws = loadRes.snapshot;
          ws = {
            ...ws,
            user: {
              ...ws.user,
              id: fbUser.uid,
              email: fbUser.email || ws.user.email,
              displayName: resolveFirebaseDisplayName(fbUser, ws.user.displayName),
              authProvider: "apple",
            },
          };
        }

        const { ws: migratedWs } = migrateWorkspace(ws);
        const { year, month } = getDefaultMonthForWorkspace(migratedWs);
        const finalized = finalizeWorkspace(migratedWs, year, month, lang);
        applyThemeClass(finalized.user.theme);
        saveStoredLanguage(lang);

        let syncStatus: SyncStatus = "synced";
        let syncError: string | null = null;
        if (hasPartialFailure) {
          syncStatus = "error";
          syncError = translate(lang, "auth.cloudLoadFailed");
        } else {
          const saveRes = await firebaseRepository.saveWithResult(finalized);
          if (!saveRes.ok) {
            syncStatus = "error";
            syncError = saveRes.error ?? "sync_error";
          }
        }

        set({
          authLoading: false,
          isAuthenticated: true,
          syncStatus,
          syncError,
          workspace: finalized,
          activeYear: year,
          activeMonth: month,
          tutorialOpen: isBrandNew ? false : pref === "auto",
          showTutorialPointer: isBrandNew ? false : pref === "hint",
          pendingTutorialPref: isBrandNew ? pref : "none",
        });
        return { ok: true };
      } catch (err) {
        set({ authLoading: false });
        return { ok: false, error: mapFirebaseAuthError(err, lang) };
      }
    },

    signInWithEmail: async ({ email, password, baseCurrency, tutorialPreference }) => {
      const lang = get().language;
      const pref = tutorialPreference ?? "none";
      set({ authLoading: true });
      try {
        if (!isFirebaseConfigured()) {
          set({ authLoading: false });
          return { ok: false, error: translate(lang, "auth.notConfigured") };
        }

        const fbUser = await firebaseSignInWithEmail(email, password);
        const loadRes = await firebaseRepository.loadWithStatus();

        if (loadRes.status === "error") {
          if (loadRes.cachedFallback && loadRes.cachedFallback.user.id === fbUser.uid) {
            const { ws: migratedWs } = migrateWorkspace(loadRes.cachedFallback);
            const { year, month } = getDefaultMonthForWorkspace(migratedWs);
            const finalized = finalizeWorkspace(migratedWs, year, month, lang);
            applyThemeClass(finalized.user.theme);
            saveStoredLanguage(lang);
            set({
              authLoading: false,
              isAuthenticated: true,
              syncStatus: "error",
              syncError: translate(lang, "auth.cloudLoadFailed"),
              workspace: finalized,
              activeYear: year,
              activeMonth: month,
              tutorialOpen: pref === "auto",
              showTutorialPointer: pref === "hint",
              pendingTutorialPref: "none",
            });
            return { ok: true };
          }
          try {
            await firebaseSignOut();
          } catch {
            // ignore sign-out error on failed load
          }
          set({ authLoading: false, syncStatus: "error", syncError: translate(lang, "auth.cloudLoadFailed") });
          return { ok: false, error: translate(lang, "auth.cloudLoadFailed") };
        }

        let ws: WorkspaceSnapshot;
        const isBrandNew = shouldCreateFreshWorkspaceOnLoad(loadRes.status);
        let hasPartialFailure = false;

        if (loadRes.status === "not_found") {
          ws = createFreshGuestWorkspace({
            displayName: resolveFirebaseDisplayName(fbUser),
            email: fbUser.email ?? email,
            baseCurrency: baseCurrency ?? "HNL",
            authProvider: "email",
            onboardingCompleted: false,
          });
          ws = rekeyWorkspaceUserId(ws, fbUser.uid, {
            email: fbUser.email ?? email,
            displayName: resolveFirebaseDisplayName(fbUser),
            authProvider: "email",
          });
        } else {
          hasPartialFailure = loadRes.partialFailures.length > 0;
          ws = loadRes.snapshot;
          ws = {
            ...ws,
            user: {
              ...ws.user,
              id: fbUser.uid,
              email: fbUser.email ?? ws.user.email,
              displayName: resolveFirebaseDisplayName(fbUser, ws.user.displayName),
              authProvider: "email",
            },
          };
        }

        const { ws: migratedWs } = migrateWorkspace(ws);
        const { year, month } = getDefaultMonthForWorkspace(migratedWs);
        const finalized = finalizeWorkspace(migratedWs, year, month, lang);
        applyThemeClass(finalized.user.theme);
        saveStoredLanguage(lang);

        let syncStatus: SyncStatus = "synced";
        let syncError: string | null = null;
        if (hasPartialFailure) {
          syncStatus = "error";
          syncError = translate(lang, "auth.cloudLoadFailed");
        } else {
          const saveRes = await firebaseRepository.saveWithResult(finalized);
          if (!saveRes.ok) {
            syncStatus = "error";
            syncError = saveRes.error ?? "sync_error";
          }
        }

        set({
          authLoading: false,
          isAuthenticated: true,
          syncStatus,
          syncError,
          workspace: finalized,
          activeYear: year,
          activeMonth: month,
          tutorialOpen: isBrandNew ? false : pref === "auto",
          showTutorialPointer: isBrandNew ? false : pref === "hint",
          pendingTutorialPref: isBrandNew ? pref : "none",
        });
        return { ok: true };
      } catch (err) {
        set({ authLoading: false });
        return { ok: false, error: mapFirebaseAuthError(err, lang) };
      }
    },

    registerWithEmail: async ({ displayName, email, password, baseCurrency, tutorialPreference }) => {
      const lang = get().language;
      const pref = tutorialPreference ?? "none";
      set({ authLoading: true });
      try {
        if (!isFirebaseConfigured()) {
          set({ authLoading: false });
          return { ok: false, error: translate(lang, "auth.notConfigured") };
        }

        const fbUser = await firebaseRegisterWithEmail(email, password, displayName);
        let ws = createFreshGuestWorkspace({
          displayName: displayName.trim() || email.split("@")[0] || "Friend",
          email: fbUser.email ?? email,
          baseCurrency: baseCurrency ?? "HNL",
          authProvider: "email",
          onboardingCompleted: false,
        });
        ws = rekeyWorkspaceUserId(ws, fbUser.uid, {
          email: fbUser.email ?? email,
          displayName: displayName.trim() || email.split("@")[0] || "Friend",
          authProvider: "email",
        });
        const now = new Date();
        const year = now.getFullYear();
        const month = now.getMonth() + 1;
        const finalized = finalizeWorkspace(ws, year, month, lang);
        applyThemeClass(finalized.user.theme);
        saveStoredLanguage(lang);
        const saveRes = await firebaseRepository.saveWithResult(finalized);
        set({
          authLoading: false,
          isAuthenticated: true,
          syncStatus: saveRes.ok ? "synced" : "error",
          syncError: saveRes.ok ? null : saveRes.error ?? "sync_error",
          workspace: finalized,
          activeYear: year,
          activeMonth: month,
          tutorialOpen: false,
          showTutorialPointer: false,
          pendingTutorialPref: pref,
        });
        return { ok: true };
      } catch (err) {
        set({ authLoading: false });
        return { ok: false, error: mapFirebaseAuthError(err, lang) };
      }
    },

    sendPasswordReset: async (email) => {
      const lang = get().language;
      if (!isFirebaseConfigured()) {
        return { ok: false, error: translate(lang, "auth.notConfigured") };
      }
      try {
        await firebaseSendPasswordReset(email);
        return { ok: true };
      } catch (err) {
        return { ok: false, error: mapFirebaseAuthError(err, lang) };
      }
    },

    upgradeGuestWithGoogle: async () => {
      const lang = get().language;
      const ws = get().workspace;
      if (!ws) return { ok: false, error: "No active session." };
      set({ authLoading: true });
      try {
        if (!isFirebaseConfigured()) {
          set({ authLoading: false });
          return { ok: false, error: translate(lang, "auth.notConfigured") };
        }
        const fbUser = await firebaseUpgradeWithGoogle();
        const cleanEmail =
          fbUser.email ||
          (ws.user.email === "google@budgetbuddy.app" ? "" : ws.user.email);
        const rekeyed = rekeyWorkspaceUserId(ws, fbUser.uid, {
          email: cleanEmail,
          displayName: resolveFirebaseDisplayName(fbUser, ws.user.displayName),
          authProvider: "google",
        });
        await persist(rekeyed, lang);
        set({ authLoading: false });
        return { ok: true };
      } catch (err) {
        set({ authLoading: false });
        return { ok: false, error: mapFirebaseAuthError(err, lang) };
      }
    },

    upgradeGuestWithApple: async () => {
      const lang = get().language;
      const ws = get().workspace;
      if (!ws) return { ok: false, error: "No active session." };
      set({ authLoading: true });
      try {
        if (!isFirebaseConfigured()) {
          set({ authLoading: false });
          return { ok: false, error: translate(lang, "auth.notConfigured") };
        }
        const fbUser = await firebaseUpgradeWithApple();
        const rekeyed = rekeyWorkspaceUserId(ws, fbUser.uid, {
          email: fbUser.email || ws.user.email,
          displayName: resolveFirebaseDisplayName(fbUser, ws.user.displayName),
          authProvider: "apple",
        });
        await persist(rekeyed, lang);
        set({ authLoading: false });
        return { ok: true };
      } catch (err) {
        set({ authLoading: false });
        return { ok: false, error: mapFirebaseAuthError(err, lang) };
      }
    },

    upgradeGuestWithEmail: async ({ email, password, displayName }) => {
      const lang = get().language;
      const ws = get().workspace;
      if (!ws) return { ok: false, error: "No active session." };
      set({ authLoading: true });
      try {
        if (!isFirebaseConfigured()) {
          set({ authLoading: false });
          return { ok: false, error: translate(lang, "auth.notConfigured") };
        }
        const fbUser = await firebaseUpgradeWithEmail(email, password, displayName);
        const rekeyed = rekeyWorkspaceUserId(ws, fbUser.uid, {
          email: fbUser.email ?? email,
          displayName: displayName?.trim() || ws.user.displayName,
          authProvider: "email",
        });
        await persist(rekeyed, lang);
        set({ authLoading: false });
        return { ok: true };
      } catch (err) {
        set({ authLoading: false });
        return { ok: false, error: mapFirebaseAuthError(err, lang) };
      }
    },

    logout: async (options = {}) => {
      const ws = get().workspace;
      const lang = get().language;
      if (
        isFirebaseConfigured() &&
        getFirebaseCurrentUser() &&
        ws &&
        !ws.isDemoData &&
        ws.user.authProvider !== "guest" &&
        !options.force
      ) {
        const flushed = await firebaseRepository.flush(ws);
        if (!flushed.ok) {
          set({
            syncStatus: "error",
            syncError: flushed.error ?? "sync_failed",
          });
          return { ok: false, error: translate(lang, "prof.signOutSyncFailed") };
        }
      }
      if (isFirebaseConfigured() && getFirebaseCurrentUser()) {
        try {
          await firebaseSignOut();
        } catch {
          // Ignore sign-out errors and clear local session
        }
      }
      await getRepository().clear();
      applyThemeClass("light");
      const now = new Date();
      set({
        isAuthenticated: false,
        workspace: null,
        syncStatus: "idle",
        syncError: null,
        tutorialOpen: false,
        showTutorialPointer: false,
        pendingTutorialPref: "none",
        activeYear: now.getFullYear(),
        activeMonth: now.getMonth() + 1,
        quickAddModal: { open: false, defaultType: "expense", editingTransaction: null },
      });
      return { ok: true };
    },

    deleteAccount: async (params = {}) => {
      const lang = get().language;
      set({ authLoading: true });
      try {
        if (isFirebaseConfigured() && getFirebaseCurrentUser()) {
          await firebaseReauthenticateAndDelete({ password: params.password });
        }
        await getRepository().clear();
        applyThemeClass("light");
        const now = new Date();
        set({
          authLoading: false,
          isAuthenticated: false,
          workspace: null,
          tutorialOpen: false,
          showTutorialPointer: false,
          pendingTutorialPref: "none",
          activeYear: now.getFullYear(),
          activeMonth: now.getMonth() + 1,
          quickAddModal: { open: false, defaultType: "expense", editingTransaction: null },
        });
        return { ok: true };
      } catch (err) {
        set({ authLoading: false });
        return { ok: false, error: mapFirebaseAuthError(err, lang) };
      }
    },

    updateProfile: async (patch) => {
      const ws = get().workspace;
      if (!ws) return;
      const currencyChanged =
        patch.baseCurrency && patch.baseCurrency !== ws.user.baseCurrency;
      let transactions = ws.transactions;
      let debtPayments = ws.debtPayments ?? [];
      let savingsGoalEntries = ws.savingsGoalEntries ?? [];
      let debtPlan = ws.debtPlan ?? {
        extraMonthlyPayment: 0,
        cushionTipDismissed: false,
        updatedAt: new Date().toISOString(),
      };

      if (currencyChanged && patch.baseCurrency) {
        const nextCur = patch.baseCurrency;
        const activeRate = getExchangeRateForMonth(
          ws.monthlyExchangeRates,
          get().activeYear,
          get().activeMonth
        );
        transactions = ws.transactions.map((t) => ({
          ...t,
          amountBaseCurrency: convertCurrency(
            t.amountOriginal,
            t.currency,
            nextCur,
            t.exchangeRate || DEFAULT_USD_TO_HNL
          ),
        }));
        debtPayments = debtPayments.map((p) => ({
          ...p,
          amountBaseCurrency: convertCurrency(
            p.amountOriginal,
            p.currency,
            nextCur,
            p.exchangeRate || DEFAULT_USD_TO_HNL
          ),
        }));
        savingsGoalEntries = savingsGoalEntries.map((e) => ({
          ...e,
          amountBaseCurrency: convertCurrency(
            e.amountOriginal,
            e.currency,
            nextCur,
            e.exchangeRate || DEFAULT_USD_TO_HNL
          ),
        }));
        debtPlan = {
          ...debtPlan,
          extraMonthlyPayment: convertCurrency(
            debtPlan.extraMonthlyPayment,
            ws.user.baseCurrency,
            nextCur,
            activeRate
          ),
          updatedAt: new Date().toISOString(),
        };
      }

      await persist(
        {
          ...ws,
          transactions,
          debtPayments,
          savingsGoalEntries,
          debtPlan,
          user: {
            ...ws.user,
            ...patch,
            debtPlan,
          },
        },
        patch.language ?? get().language
      );
    },

    toggleTheme: async () => {
      const ws = get().workspace;
      if (!ws) {
        const isDark = document.documentElement.classList.contains("dark");
        applyThemeClass(isDark ? "light" : "dark");
        return;
      }
      const nextTheme = ws.user.theme === "dark" ? "light" : "dark";
      applyThemeClass(nextTheme);
      await persist({
        ...ws,
        user: { ...ws.user, theme: nextTheme },
      });
    },

    setActiveMonth: (year, month) => {
      const ws = get().workspace;
      set({ activeYear: year, activeMonth: month });
      if (ws) {
        const finalized = finalizeWorkspace(ws, year, month, get().language);
        set({ workspace: finalized });
      }
    },

    openQuickAdd: (defaultType = "expense", editingTransaction = null, defaultGoalId = null) => {
      set({
        quickAddModal: {
          open: true,
          defaultType: editingTransaction ? editingTransaction.type : defaultType,
          editingTransaction,
          defaultGoalId: editingTransaction ? editingTransaction.goalId ?? null : defaultGoalId,
        },
      });
    },

    closeQuickAdd: () => {
      set({
        quickAddModal: {
          open: false,
          defaultType: "expense",
          editingTransaction: null,
          defaultGoalId: null,
        },
      });
    },

    setExchangeRateModalOpen: (open) => {
      set({ exchangeRateModalOpen: open });
    },

    setMonthlyExchangeRate: async (year, month, usdToHnl, meta) => {
      const ws = get().workspace;
      if (!ws || !Number.isFinite(usdToHnl) || usdToHnl <= 0) return;
      const id = getMonthKey(year, month);
      const source = meta?.source ?? "manual";
      const rounded = round4(usdToHnl);
      const existing = ws.monthlyExchangeRates.find((r) => r.id === id);
      const safeBuy =
        meta?.buyRate !== undefined && Number.isFinite(meta.buyRate) && meta.buyRate > 0
          ? round4(meta.buyRate)
          : undefined;
      const safeSell =
        meta?.sellRate !== undefined && Number.isFinite(meta.sellRate) && meta.sellRate > 0
          ? round4(meta.sellRate)
          : undefined;
      const nextEntry = {
        id,
        year,
        month,
        usdToHnl: rounded,
        source,
        ...(meta?.rateDate ? { rateDate: meta.rateDate } : {}),
        ...(safeBuy !== undefined ? { buyRate: safeBuy } : {}),
        ...(safeSell !== undefined ? { sellRate: safeSell } : {}),
        createdAt: existing ? existing.createdAt : new Date().toISOString(),
      };
      const nextRates = existing
        ? ws.monthlyExchangeRates.map((r) => (r.id === id ? nextEntry : r))
        : [...ws.monthlyExchangeRates, nextEntry];
      await persist({ ...ws, monthlyExchangeRates: nextRates });
    },

    syncBchExchangeRate: async (options = {}) => {
      const ws = get().workspace;
      if (!ws || ws.isDemoData) return { ok: false };
      const year = options.year ?? get().activeYear;
      const month = options.month ?? get().activeMonth;
      const rateType = options.rateType ?? "sell";
      const monthKey = getMonthKey(year, month);
      const todayIso = getTodayDateOnly();
      const [nowYear, nowMonth] = todayIso.split("-").map(Number);
      const isFuture = year > nowYear || (year === nowYear && month > nowMonth);
      const isCurrentRealMonth = year === nowYear && month === nowMonth;
      const existing = ws.monthlyExchangeRates.find((r) => r.id === monthKey);

      if (!options.force) {
        if (existing?.source === "manual") return { ok: false };
        if (isFuture) return { ok: false };
        if (existing?.source === "bch") {
          if (isCurrentRealMonth && existing.rateDate === todayIso) {
            return {
              ok: true,
              rate: existing.usdToHnl,
              buyRate: existing.buyRate,
              sellRate: existing.sellRate,
              rateDate: existing.rateDate ?? null,
              source: "bch",
              sourceName: "Banco Central de Honduras",
              matchedRequestedMonth: true,
            };
          }
          if (!isCurrentRealMonth && existing.rateDate?.startsWith(monthKey)) {
            return {
              ok: true,
              rate: existing.usdToHnl,
              buyRate: existing.buyRate,
              sellRate: existing.sellRate,
              rateDate: existing.rateDate ?? null,
              source: "bch",
              sourceName: "Banco Central de Honduras",
              matchedRequestedMonth: true,
            };
          }
        }
      }

      try {
        const data = await fetchLiveExchangeRate(year, month);
        if (!data) return { ok: false };
        if (data.source === "bch" || data.source === "auto") {
          const rawChosen = rateType === "buy" ? data.buyRate : data.sellRate;
          const chosen = Number(rawChosen ?? data.usdToHnl);
          if (!Number.isFinite(chosen) || chosen <= 0) return { ok: false };
          await get().setMonthlyExchangeRate(year, month, chosen, {
            source: data.source,
            rateDate: data.rateDate ?? undefined,
            buyRate: data.buyRate,
            sellRate: data.sellRate,
          });
          return {
            ok: true,
            rate: round4(chosen),
            buyRate: data.buyRate,
            sellRate: data.sellRate,
            rateDate: data.rateDate ?? null,
            source: data.source,
            sourceName: data.sourceName,
            matchedRequestedMonth: data.matchedRequestedMonth,
          };
        }
        return {
          ok: false,
          source: data.source,
          sourceName: data.sourceName,
        };
      } catch {
        return { ok: false };
      }
    },

    createMonthBudget: async ({
      year,
      month,
      importPrevious,
      selectedIncomeIds,
      selectedExpenseIds,
      customAllocations,
      activateImmediately,
      plannedOnly = true,
      overwriteExisting = false,
      replaceExistingIncome = true,
    }) => {
      const ws = get().workspace;
      if (!ws) return null;
      const safeYear = Math.min(2200, Math.max(2000, Math.round(year) || new Date().getFullYear()));
      const safeMonth = Math.min(12, Math.max(1, Math.round(month) || new Date().getMonth() + 1));
      const existing = ws.budgets.find((b) => b.year === safeYear && b.month === safeMonth);
      if (existing && !overwriteExisting) {
        set({ activeYear: safeYear, activeMonth: safeMonth });
        return existing;
      }

      const sortedPrev = [...ws.budgets].sort((a, b) =>
        `${b.year}-${String(b.month).padStart(2, "0")}`.localeCompare(
          `${a.year}-${String(a.month).padStart(2, "0")}`
        )
      );
      const previousBudget = importPrevious ? sortedPrev[0] ?? null : null;
      const rate = getExchangeRateForMonth(ws.monthlyExchangeRates, safeYear, safeMonth);
      const defaultPm = ws.paymentMethods.find((p) => !p.archived)?.id;

      const { budget, generatedTransactions } = buildDraftBudgetFromPrevious({
        userId: ws.user.id,
        year: safeYear,
        month: safeMonth,
        previousBudget,
        categories: ws.categories,
        recurringExpenses: ws.recurringExpenses,
        recurringIncome: ws.recurringIncome,
        baseCurrency: ws.user.baseCurrency,
        usdToHnl: rate,
        defaultPaymentMethodId: defaultPm,
        selectedIncomeIds,
        selectedExpenseIds,
        customAllocations,
        activateImmediately,
        plannedOnly,
        lang: get().language,
      });

      const now = new Date().toISOString();
      const finalBudget: Budget = existing
        ? {
            ...budget,
            id: existing.id || budget.id,
            userId: ws.user.id,
            year: safeYear,
            month: safeMonth,
            createdAt: existing.createdAt || now,
            status: activateImmediately ? "active" : "draft",
            activatedAt: activateImmediately ? existing.activatedAt ?? now : undefined,
            archivedAt: undefined,
          }
        : budget;

      const baseOtherBudgets = existing
        ? ws.budgets.filter((b) => !(b.year === safeYear && b.month === safeMonth))
        : ws.budgets;

      const updatedOtherBudgets = activateImmediately
        ? baseOtherBudgets.map((b) =>
            b.status === "active"
              ? { ...b, status: "archived" as const, archivedAt: now }
              : b
          )
        : baseOtherBudgets;

      const baseTransactions =
        existing && overwriteExisting && replaceExistingIncome
          ? stripMonthIncomeTransactions(
              ws.transactions,
              [existing.id, budget.id],
              safeYear,
              safeMonth
            )
          : ws.transactions;

      set({ activeYear: safeYear, activeMonth: safeMonth });
      await persist({
        ...ws,
        budgets: [finalBudget, ...updatedOtherBudgets],
        transactions: [...generatedTransactions, ...baseTransactions],
      });
      return finalBudget;
    },

    activateBudget: async (budgetId) => {
      const ws = get().workspace;
      if (!ws) return;
      const now = new Date().toISOString();
      const budgets = ws.budgets.map((b) => {
        if (b.id === budgetId) {
          return { ...b, status: "active" as const, activatedAt: now };
        }
        if (b.status === "active") {
          return { ...b, status: "archived" as const, archivedAt: now };
        }
        return b;
      });
      await persist({ ...ws, budgets });
    },

    archiveBudget: async (budgetId) => {
      const ws = get().workspace;
      if (!ws) return;
      const budgets = ws.budgets.map((b) =>
        b.id === budgetId
          ? { ...b, status: "archived" as const, archivedAt: new Date().toISOString() }
          : b
      );
      await persist({ ...ws, budgets });
    },

    updateCategoryAllocation: async (budgetId, categoryId, newAmount, reason) => {
      const ws = get().workspace;
      if (!ws) return;
      const budgets = ws.budgets.map((b) => {
        if (b.id !== budgetId) return b;
        return {
          ...b,
          allocations: recordAllocationAdjustment(b.allocations, categoryId, newAmount, reason),
        };
      });
      await persist({ ...ws, budgets });
    },

    applyQuickAllocationStrategy: async (budgetId, strategy) => {
      const ws = get().workspace;
      if (!ws) return;
      const budgets = ws.budgets.map((b) => {
        if (b.id !== budgetId) return b;
        const mTxs = getMonthTransactions(ws.transactions, b.id, b.year, b.month);
        const totals = computeBudgetTotals(b, mTxs, ws.categories);
        const nextAllocs = applyQuickAllocate(
          strategy,
          totals.totalIncome,
          b.allocations,
          ws.categories
        );
        return { ...b, allocations: nextAllocs };
      });
      await persist({ ...ws, budgets });
    },

    saveBudgetAllocationsBatch: async (budgetId, nextAllocations, reason) => {
      const ws = get().workspace;
      if (!ws) return;
      const budgets = ws.budgets.map((b) => {
        if (b.id !== budgetId) return b;
        let updated = [...b.allocations];
        for (const item of nextAllocations) {
          updated = recordAllocationAdjustment(
            updated,
            item.categoryId,
            item.currentAmount,
            reason ?? "Updated budget allocations"
          );
        }
        return { ...b, allocations: updated };
      });
      await persist({ ...ws, budgets });
      void hapticSuccess();
    },

    reallocateBetweenCategories: async ({
      budgetId,
      fromCategoryId,
      toCategoryId,
      amount,
      reason,
    }) => {
      const ws = get().workspace;
      if (!ws || amount <= 0) return;
      const catMap = new Map(ws.categories.map((c) => [c.id, c.name]));
      const fromName = fromCategoryId ? catMap.get(fromCategoryId) ?? "category" : "Unallocated";
      const toName = catMap.get(toCategoryId) ?? "category";

      const budgets = ws.budgets.map((b) => {
        if (b.id !== budgetId) return b;
        let allocs = [...b.allocations];
        const targetExisting = allocs.find((a) => a.categoryId === toCategoryId)?.currentAmount ?? 0;

        if (fromCategoryId) {
          const sourceExisting = allocs.find((a) => a.categoryId === fromCategoryId)?.currentAmount ?? 0;
          allocs = recordAllocationAdjustment(
            allocs,
            fromCategoryId,
            Math.max(0, sourceExisting - amount),
            reason ?? `Moved to ${toName}`
          );
        }

        allocs = recordAllocationAdjustment(
          allocs,
          toCategoryId,
          targetExisting + amount,
          reason ?? `Moved from ${fromName}`
        );
        return { ...b, allocations: allocs };
      });

      await persist({ ...ws, budgets });
    },

    addTransaction: async (input) => {
      const ws = get().workspace;
      if (!ws) return;
      const now = new Date().toISOString();
      const cleanDate = input.date || getTodayDateOnly();
      const [yStr, mStr] = cleanDate.split("-");
      const year = Number(yStr) || get().activeYear;
      const month = Number(mStr) || get().activeMonth;
      const rate = getExchangeRateForMonth(ws.monthlyExchangeRates, year, month);

      let budgets = [...ws.budgets];
      let targetBudget = budgets.find((b) => b.year === year && b.month === month);
      if (!targetBudget) {
        const created = buildDraftBudgetFromPrevious({
          userId: ws.user.id,
          year,
          month,
          previousBudget: budgets[0] ?? null,
          categories: ws.categories,
          recurringExpenses: [],
          recurringIncome: [],
          baseCurrency: ws.user.baseCurrency,
          usdToHnl: rate,
          activateImmediately: budgets.length === 0,
          lang: get().language,
        });
        targetBudget = created.budget;
        budgets = [targetBudget, ...budgets];
      }

      const amountBase = convertCurrency(
        input.amountOriginal,
        input.currency,
        ws.user.baseCurrency,
        rate
      );

      const txId = generateId("tx");
      const linkedGoal =
        input.type === "savings" && input.goalId
          ? (ws.savingsGoals ?? []).find((g) => g.id === input.goalId)
          : undefined;
      const goalEntryId = linkedGoal ? generateId("ge") : undefined;

      const resolvedCategoryId =
        input.type === "income"
          ? undefined
          : input.categoryId ??
            (input.type === "savings"
              ? linkedGoal?.categoryId ?? getDefaultSavingsCategoryId(ws.categories)
              : undefined);

      const fallbackDesc =
        input.type === "income"
          ? "Income"
          : input.type === "savings"
            ? linkedGoal
              ? linkedGoal.name
              : "Savings"
            : "Expense";

      const newTx: Transaction = {
        id: txId,
        userId: ws.user.id,
        budgetId: targetBudget.id,
        type: input.type,
        categoryId: resolvedCategoryId,
        paymentMethodId: input.type === "income" ? undefined : input.paymentMethodId,
        sourceName: input.type === "income" ? input.sourceName || input.description : undefined,
        amountOriginal: round2(input.amountOriginal),
        currency: input.currency,
        exchangeRate: rate,
        amountBaseCurrency: amountBase,
        description: input.description?.trim() || input.sourceName?.trim() || fallbackDesc,
        notes: input.notes?.trim() || undefined,
        date: cleanDate,
        goalId: linkedGoal?.id,
        goalEntryId,
        createdAt: now,
      };

      let savingsGoals = ws.savingsGoals ?? [];
      let savingsGoalEntries = ws.savingsGoalEntries ?? [];

      if (linkedGoal && goalEntryId) {
        const appliedToGoal = convertCurrency(
          input.amountOriginal,
          input.currency,
          linkedGoal.currency,
          rate
        );
        const balanceBefore = linkedGoal.currentBalance;
        const balanceAfter = round2(balanceBefore + appliedToGoal);
        const reachedNow =
          linkedGoal.targetAmount > 0 && balanceAfter >= linkedGoal.targetAmount - 0.005;

        const newEntry: SavingsGoalEntry = {
          id: goalEntryId,
          userId: ws.user.id,
          goalId: linkedGoal.id,
          type: "deposit",
          amountOriginal: round2(input.amountOriginal),
          currency: input.currency,
          exchangeRate: rate,
          amountBaseCurrency: amountBase,
          amountAppliedToGoal: appliedToGoal,
          balanceBefore,
          balanceAfter,
          date: cleanDate,
          linkedTransactionId: txId,
          notes: input.notes?.trim() || undefined,
          createdAt: now,
        };

        savingsGoals = savingsGoals.map((g) => {
          if (g.id !== linkedGoal.id) return g;
          const nextStatus: SavingsGoalStatus =
            g.status === "archived" ? "archived" : reachedNow ? "completed" : "active";
          return {
            ...g,
            currentBalance: balanceAfter,
            status: nextStatus,
            completedAt: nextStatus === "completed" ? g.completedAt ?? now : undefined,
            archivedAt: nextStatus === "archived" ? g.archivedAt ?? now : undefined,
            updatedAt: now,
          };
        });
        savingsGoalEntries = [newEntry, ...savingsGoalEntries];
      }

      set({ activeYear: year, activeMonth: month });
      await persist({
        ...ws,
        budgets,
        transactions: [newTx, ...ws.transactions],
        savingsGoals,
        savingsGoalEntries,
      });
      void hapticSuccess();
    },

    updateTransaction: async (txId, patch) => {
      const ws = get().workspace;
      if (!ws) return;
      const transactions = ws.transactions.map((tx) => {
        if (tx.id !== txId) return tx;
        const nextCurrency = patch.currency ?? tx.currency;
        const nextOriginal =
          patch.amountOriginal !== undefined ? round2(patch.amountOriginal) : tx.amountOriginal;
        const nextDate = patch.date ?? tx.date;
        const [yStr, mStr] = nextDate.split("-");
        const year = Number(yStr) || get().activeYear;
        const month = Number(mStr) || get().activeMonth;
        const rate = tx.exchangeRate || getExchangeRateForMonth(ws.monthlyExchangeRates, year, month);
        const amountBaseCurrency = convertCurrency(
          nextOriginal,
          nextCurrency,
          ws.user.baseCurrency,
          rate
        );
        const targetBudget = ws.budgets.find((b) => b.year === year && b.month === month);
        return {
          ...tx,
          ...patch,
          budgetId: targetBudget ? targetBudget.id : getBudgetId(year, month, ws.user.id),
          currency: nextCurrency,
          amountOriginal: nextOriginal,
          exchangeRate: rate,
          amountBaseCurrency,
          date: nextDate,
        };
      });
      await persist({ ...ws, transactions });
    },

    deleteTransaction: async (txId) => {
      const ws = get().workspace;
      if (!ws) return;
      const target = ws.transactions.find((tx) => tx.id === txId);
      const debtPayments = target?.debtPaymentId
        ? (ws.debtPayments ?? []).map((p) =>
            p.id === target.debtPaymentId ? { ...p, linkedTransactionId: undefined } : p
          )
        : ws.debtPayments ?? [];
      const savingsGoalEntries = target?.goalEntryId
        ? (ws.savingsGoalEntries ?? []).map((e) =>
            e.id === target.goalEntryId ? { ...e, linkedTransactionId: undefined } : e
          )
        : ws.savingsGoalEntries ?? [];
      await persist({
        ...ws,
        transactions: ws.transactions.filter((tx) => tx.id !== txId),
        debtPayments,
        savingsGoalEntries,
      });
    },

    confirmRecurringTransaction: async (txId, actualAmountOriginal) => {
      const ws = get().workspace;
      if (!ws) return;
      const existing = ws.transactions.find((t) => t.id === txId);
      if (!existing) return;
      await get().updateTransaction(txId, {
        amountOriginal: actualAmountOriginal ?? existing.amountOriginal,
        recurringConfirmed: true,
      });
    },

    addCategory: async ({ name, icon, color, kind }) => {
      const ws = get().workspace;
      if (!ws) return;
      const now = new Date().toISOString();
      const next: Category = {
        id: generateId("cat"),
        userId: ws.user.id,
        name: name.trim(),
        icon,
        color,
        kind: kind ?? "expense",
        archived: false,
        createdAt: now,
        updatedAt: now,
      };
      await persist({ ...ws, categories: [...ws.categories, next] });
    },

    updateCategory: async (id, patch) => {
      const ws = get().workspace;
      if (!ws) return;
      const now = new Date().toISOString();
      const categories = ws.categories.map((c) =>
        c.id === id ? { ...c, ...patch, updatedAt: now } : c
      );
      await persist({ ...ws, categories });
    },

    archiveCategory: async (id) => {
      const ws = get().workspace;
      if (!ws) return;
      const now = new Date().toISOString();
      const categories = ws.categories.map((c) =>
        c.id === id && !c.isSystem ? { ...c, archived: true, archivedAt: now, updatedAt: now } : c
      );
      await persist({ ...ws, categories });
    },

    restoreCategory: async (id) => {
      const ws = get().workspace;
      if (!ws) return;
      const now = new Date().toISOString();
      const categories = ws.categories.map((c) =>
        c.id === id ? { ...c, archived: false, archivedAt: undefined, updatedAt: now } : c
      );
      await persist({ ...ws, categories });
    },

    addPaymentMethod: async ({ name, type, currency }) => {
      const ws = get().workspace;
      if (!ws) return;
      const next: PaymentMethod = {
        id: generateId("pm"),
        userId: ws.user.id,
        name: name.trim(),
        type,
        currency,
        archived: false,
        createdAt: new Date().toISOString(),
      };
      await persist({ ...ws, paymentMethods: [...ws.paymentMethods, next] });
    },

    updatePaymentMethod: async (id, patch) => {
      const ws = get().workspace;
      if (!ws) return;
      const paymentMethods = ws.paymentMethods.map((p) =>
        p.id === id ? { ...p, ...patch } : p
      );
      await persist({ ...ws, paymentMethods });
    },

    archivePaymentMethod: async (id) => {
      const ws = get().workspace;
      if (!ws) return;
      const paymentMethods = ws.paymentMethods.map((p) =>
        p.id === id ? { ...p, archived: true, archivedAt: new Date().toISOString() } : p
      );
      await persist({ ...ws, paymentMethods });
    },

    restorePaymentMethod: async (id) => {
      const ws = get().workspace;
      if (!ws) return;
      const paymentMethods = ws.paymentMethods.map((p) =>
        p.id === id ? { ...p, archived: false, archivedAt: undefined } : p
      );
      await persist({ ...ws, paymentMethods });
    },

    addRecurringExpense: async (input) => {
      const ws = get().workspace;
      if (!ws) return;
      const next: RecurringExpense = {
        ...input,
        id: generateId("rec_exp"),
        userId: ws.user.id,
        createdAt: new Date().toISOString(),
      };
      await persist({ ...ws, recurringExpenses: [...ws.recurringExpenses, next] });
    },

    updateRecurringExpense: async (id, patch) => {
      const ws = get().workspace;
      if (!ws) return;
      const recurringExpenses = ws.recurringExpenses.map((r) =>
        r.id === id ? { ...r, ...patch } : r
      );
      await persist({ ...ws, recurringExpenses });
    },

    deleteRecurringExpense: async (id) => {
      const ws = get().workspace;
      if (!ws) return;
      await persist({
        ...ws,
        recurringExpenses: ws.recurringExpenses.filter((r) => r.id !== id),
      });
    },

    toggleRecurringExpense: async (id) => {
      const ws = get().workspace;
      if (!ws) return;
      const recurringExpenses = ws.recurringExpenses.map((r) =>
        r.id === id ? { ...r, active: !r.active } : r
      );
      await persist({ ...ws, recurringExpenses });
    },

    logRecurringExpenseForMonth: async (recurringId, year, month) => {
      const ws = get().workspace;
      if (!ws) return;
      const rec = ws.recurringExpenses.find((r) => r.id === recurringId);
      if (!rec) return;
      const monthKey = getMonthKey(year, month);
      const alreadyLogged = ws.transactions.some(
        (t) =>
          t.type === "expense" &&
          t.recurringExpenseId === recurringId &&
          t.date.slice(0, 7) === monthKey
      );
      if (alreadyLogged) return;

      const rate = getExchangeRateForMonth(ws.monthlyExchangeRates, year, month);
      let budgets = [...ws.budgets];
      let targetBudget = budgets.find((b) => b.year === year && b.month === month);
      if (!targetBudget) {
        const created = buildDraftBudgetFromPrevious({
          userId: ws.user.id,
          year,
          month,
          previousBudget: budgets[0] ?? null,
          categories: ws.categories,
          recurringExpenses: [],
          recurringIncome: [],
          baseCurrency: ws.user.baseCurrency,
          usdToHnl: rate,
          activateImmediately: budgets.length === 0,
        });
        targetBudget = created.budget;
        budgets = [targetBudget, ...budgets];
      }

      const daysInMonth = new Date(year, month, 0).getDate();
      const clampedDay = Math.min(daysInMonth, Math.max(1, rec.dueDay ?? 1));
      const defaultPm = rec.paymentMethodId ?? ws.paymentMethods.find((p) => !p.archived)?.id;

      const newTx: Transaction = {
        id: generateId("tx"),
        userId: ws.user.id,
        budgetId: targetBudget.id,
        type: "expense",
        categoryId: rec.categoryId,
        paymentMethodId: defaultPm,
        amountOriginal: round2(rec.expectedAmount),
        currency: rec.currency,
        exchangeRate: rate,
        amountBaseCurrency: convertCurrency(
          rec.expectedAmount,
          rec.currency,
          ws.user.baseCurrency,
          rate
        ),
        description: rec.name,
        date: `${monthKey}-${String(clampedDay).padStart(2, "0")}`,
        recurringExpenseId: rec.id,
        recurringConfirmed: false,
        createdAt: new Date().toISOString(),
      };

      await persist({
        ...ws,
        budgets,
        transactions: [newTx, ...ws.transactions],
      });
    },

    addRecurringIncome: async (input) => {
      const ws = get().workspace;
      if (!ws) return;
      const next: RecurringIncome = {
        ...input,
        id: generateId("rec_inc"),
        userId: ws.user.id,
        createdAt: new Date().toISOString(),
      };
      await persist({ ...ws, recurringIncome: [...ws.recurringIncome, next] });
    },

    updateRecurringIncome: async (id, patch) => {
      const ws = get().workspace;
      if (!ws) return;
      const recurringIncome = ws.recurringIncome.map((r) =>
        r.id === id ? { ...r, ...patch } : r
      );
      await persist({ ...ws, recurringIncome });
    },

    deleteRecurringIncome: async (id) => {
      const ws = get().workspace;
      if (!ws) return;
      await persist({
        ...ws,
        recurringIncome: ws.recurringIncome.filter((r) => r.id !== id),
      });
    },

    toggleRecurringIncome: async (id) => {
      const ws = get().workspace;
      if (!ws) return;
      const recurringIncome = ws.recurringIncome.map((r) =>
        r.id === id ? { ...r, active: !r.active } : r
      );
      await persist({ ...ws, recurringIncome });
    },

    logRecurringIncomeForMonth: async (recurringId, year, month) => {
      const ws = get().workspace;
      if (!ws) return;
      const rec = ws.recurringIncome.find((r) => r.id === recurringId);
      if (!rec) return;
      const monthKey = getMonthKey(year, month);
      const alreadyLogged = ws.transactions.some(
        (t) =>
          t.type === "income" &&
          t.recurringIncomeId === recurringId &&
          t.date.slice(0, 7) === monthKey
      );
      if (alreadyLogged) return;

      const rate = getExchangeRateForMonth(ws.monthlyExchangeRates, year, month);
      let budgets = [...ws.budgets];
      let targetBudget = budgets.find((b) => b.year === year && b.month === month);
      if (!targetBudget) {
        const created = buildDraftBudgetFromPrevious({
          userId: ws.user.id,
          year,
          month,
          previousBudget: budgets[0] ?? null,
          categories: ws.categories,
          recurringExpenses: [],
          recurringIncome: [],
          baseCurrency: ws.user.baseCurrency,
          usdToHnl: rate,
          activateImmediately: budgets.length === 0,
        });
        targetBudget = created.budget;
        budgets = [targetBudget, ...budgets];
      }

      const breakdown = getRecurringIncomeBreakdown(rec);
      const netOriginal = breakdown.netAmount;
      const notes = formatDeductionsNote(breakdown, rec.currency, get().language);

      const newTx: Transaction = {
        id: generateId("tx"),
        userId: ws.user.id,
        budgetId: targetBudget.id,
        type: "income",
        sourceName: rec.sourceName,
        description: rec.sourceName,
        amountOriginal: netOriginal,
        currency: rec.currency,
        exchangeRate: rate,
        amountBaseCurrency: convertCurrency(
          netOriginal,
          rec.currency,
          ws.user.baseCurrency,
          rate
        ),
        notes,
        date: `${monthKey}-01`,
        recurringIncomeId: rec.id,
        recurringConfirmed: true,
        createdAt: new Date().toISOString(),
      };

      await persist({
        ...ws,
        budgets,
        transactions: [newTx, ...ws.transactions],
      });
    },

    markNotificationRead: async (id) => {
      const ws = get().workspace;
      if (!ws) return;
      const notifications = ws.notifications.map((n) =>
        n.id === id ? { ...n, isRead: true } : n
      );
      set({ workspace: { ...ws, notifications } });
      await getRepository().save({ ...ws, notifications });
    },

    markNotificationUnread: async (id) => {
      const ws = get().workspace;
      if (!ws) return;
      const notifications = ws.notifications.map((n) =>
        n.id === id ? { ...n, isRead: false } : n
      );
      set({ workspace: { ...ws, notifications } });
      await getRepository().save({ ...ws, notifications });
    },

    markAllNotificationsRead: async () => {
      const ws = get().workspace;
      if (!ws) return;
      const notifications = ws.notifications.map((n) => ({ ...n, isRead: true }));
      set({ workspace: { ...ws, notifications } });
      await getRepository().save({ ...ws, notifications });
    },

    addDebt: async (input) => {
      const ws = get().workspace;
      if (!ws) return null;
      const now = new Date().toISOString();
      const currentBalance = round2(Math.max(0, input.currentBalance));
      const originalBalance = round2(
        Math.max(currentBalance, input.originalBalance > 0 ? input.originalBalance : currentBalance)
      );
      const isPaidOff = currentBalance <= 0.005;
      const next: Debt = {
        id: generateId("debt"),
        userId: ws.user.id,
        name: input.name.trim(),
        type: input.type,
        currency: input.currency,
        originalBalance,
        currentBalance,
        apr: round2(Math.min(200, Math.max(0, input.apr))),
        minimumPayment: round2(Math.max(0, input.minimumPayment)),
        dueDay: input.dueDay ? Math.min(31, Math.max(1, Math.round(input.dueDay))) : undefined,
        status: isPaidOff ? "paid_off" : "active",
        notes: input.notes?.trim() || undefined,
        paidOffAt: isPaidOff ? now : undefined,
        createdAt: now,
        updatedAt: now,
      };
      await persist({
        ...ws,
        debts: [...(ws.debts ?? []), next],
      });
      return next;
    },

    updateDebt: async (id, patch) => {
      const ws = get().workspace;
      if (!ws) return;
      const now = new Date().toISOString();
      const debts = (ws.debts ?? []).map((d) => {
        if (d.id !== id) return d;
        const nextCurrent =
          patch.currentBalance !== undefined
            ? round2(Math.max(0, patch.currentBalance))
            : d.currentBalance;
        const nextOriginal =
          patch.originalBalance !== undefined
            ? round2(Math.max(nextCurrent, Math.max(0, patch.originalBalance)))
            : Math.max(d.originalBalance, nextCurrent);
        const isPaidOff = nextCurrent <= 0.005;
        return {
          ...d,
          ...patch,
          name: patch.name !== undefined ? patch.name.trim() : d.name,
          currentBalance: nextCurrent,
          originalBalance: nextOriginal,
          apr: patch.apr !== undefined ? round2(Math.min(200, Math.max(0, patch.apr))) : d.apr,
          minimumPayment:
            patch.minimumPayment !== undefined
              ? round2(Math.max(0, patch.minimumPayment))
              : d.minimumPayment,
          dueDay:
            "dueDay" in patch
              ? patch.dueDay
                ? Math.min(31, Math.max(1, Math.round(patch.dueDay)))
                : undefined
              : d.dueDay,
          notes: "notes" in patch ? patch.notes?.trim() || undefined : d.notes,
          status: isPaidOff ? ("paid_off" as const) : ("active" as const),
          paidOffAt: isPaidOff ? d.paidOffAt ?? now : undefined,
          updatedAt: now,
        };
      });
      await persist({ ...ws, debts });
    },

    deleteDebt: async (id) => {
      const ws = get().workspace;
      if (!ws) return;
      const transactions = ws.transactions.map((tx) =>
        tx.debtId === id ? { ...tx, debtId: undefined, debtPaymentId: undefined } : tx
      );
      await persist({
        ...ws,
        debts: (ws.debts ?? []).filter((d) => d.id !== id),
        debtPayments: (ws.debtPayments ?? []).filter((p) => p.debtId !== id),
        transactions,
      });
    },

    logDebtPayment: async (input) => {
      const ws = get().workspace;
      if (!ws) return;
      const debt = (ws.debts ?? []).find((d) => d.id === input.debtId);
      if (!debt || input.amountOriginal <= 0) return;

      const cleanDate = input.date || getTodayDateOnly();
      const [yStr, mStr] = cleanDate.split("-");
      const year = Number(yStr) || get().activeYear;
      const month = Number(mStr) || get().activeMonth;
      const rate = getExchangeRateForMonth(ws.monthlyExchangeRates, year, month);
      const now = new Date().toISOString();

      const amountBaseCurrency = convertCurrency(
        input.amountOriginal,
        input.currency,
        ws.user.baseCurrency,
        rate
      );
      const amountAppliedToDebt = convertCurrency(
        input.amountOriginal,
        input.currency,
        debt.currency,
        rate
      );
      const balanceBefore = debt.currentBalance;
      const balanceAfter = round2(Math.max(0, balanceBefore - amountAppliedToDebt));
      const paidOffNow = balanceAfter <= 0.005;

      const paymentId = generateId("dpay");
      let budgets = [...ws.budgets];
      let transactions = [...ws.transactions];
      let linkedTransactionId: string | undefined;

      if (input.linkToBudget) {
        let targetBudget = budgets.find((b) => b.year === year && b.month === month);
        if (!targetBudget) {
          const created = buildDraftBudgetFromPrevious({
            userId: ws.user.id,
            year,
            month,
            previousBudget: budgets[0] ?? null,
            categories: ws.categories,
            recurringExpenses: [],
            recurringIncome: [],
            baseCurrency: ws.user.baseCurrency,
            usdToHnl: rate,
            activateImmediately: budgets.length === 0,
          });
          targetBudget = created.budget;
          budgets = [targetBudget, ...budgets];
        }

        const txId = generateId("tx");
        linkedTransactionId = txId;
        const prefix = input.descriptionPrefix?.trim() || "Debt Payment";
        const newTx: Transaction = {
          id: txId,
          userId: ws.user.id,
          budgetId: targetBudget.id,
          type: "expense",
          categoryId: input.categoryId,
          paymentMethodId: input.paymentMethodId,
          amountOriginal: round2(input.amountOriginal),
          currency: input.currency,
          exchangeRate: rate,
          amountBaseCurrency,
          description: `${prefix}: ${debt.name}`,
          notes: input.notes?.trim() || undefined,
          date: cleanDate,
          debtId: debt.id,
          debtPaymentId: paymentId,
          createdAt: now,
        };
        transactions = [newTx, ...transactions];
      }

      const newPayment = {
        id: paymentId,
        userId: ws.user.id,
        debtId: debt.id,
        amountOriginal: round2(input.amountOriginal),
        currency: input.currency,
        exchangeRate: rate,
        amountBaseCurrency,
        amountAppliedToDebt,
        balanceBefore,
        balanceAfter: paidOffNow ? 0 : balanceAfter,
        date: cleanDate,
        linkedTransactionId,
        notes: input.notes?.trim() || undefined,
        createdAt: now,
      };

      const debts = (ws.debts ?? []).map((d) =>
        d.id === debt.id
          ? {
              ...d,
              currentBalance: paidOffNow ? 0 : balanceAfter,
              status: paidOffNow ? ("paid_off" as const) : ("active" as const),
              paidOffAt: paidOffNow ? d.paidOffAt ?? now : undefined,
              updatedAt: now,
            }
          : d
      );

      await persist({
        ...ws,
        budgets,
        transactions,
        debts,
        debtPayments: [newPayment, ...(ws.debtPayments ?? [])],
      });
    },

    deleteDebtPayment: async (paymentId) => {
      const ws = get().workspace;
      if (!ws) return;
      const payment = (ws.debtPayments ?? []).find((p) => p.id === paymentId);
      if (!payment) return;
      const now = new Date().toISOString();

      const debts = (ws.debts ?? []).map((d) => {
        if (d.id !== payment.debtId) return d;
        const restored = round2(d.currentBalance + payment.amountAppliedToDebt);
        return {
          ...d,
          currentBalance: restored,
          originalBalance: Math.max(d.originalBalance, restored),
          status: restored <= 0.005 ? ("paid_off" as const) : ("active" as const),
          paidOffAt: restored <= 0.005 ? d.paidOffAt : undefined,
          updatedAt: now,
        };
      });

      const transactions = payment.linkedTransactionId
        ? ws.transactions.filter((tx) => tx.id !== payment.linkedTransactionId)
        : ws.transactions;

      await persist({
        ...ws,
        debts,
        debtPayments: (ws.debtPayments ?? []).filter((p) => p.id !== paymentId),
        transactions,
      });
    },

    setDebtExtraMonthlyPayment: async (amount) => {
      const ws = get().workspace;
      if (!ws) return false;
      const now = new Date().toISOString();
      const safeAmount = round2(
        Math.min(100000000, Math.max(0, Number.isFinite(amount) ? amount : 0))
      );
      const debtPlan = {
        extraMonthlyPayment: safeAmount,
        cushionTipDismissed: Boolean(ws.debtPlan?.cushionTipDismissed),
        updatedAt: now,
      };
      return persist({
        ...ws,
        debtPlan,
        user: { ...ws.user, debtPlan },
      });
    },

    dismissDebtCushionTip: async () => {
      const ws = get().workspace;
      if (!ws) return;
      const now = new Date().toISOString();
      const debtPlan = {
        ...(ws.debtPlan ?? { extraMonthlyPayment: 0 }),
        cushionTipDismissed: true,
        updatedAt: now,
      };
      await persist({
        ...ws,
        debtPlan,
        user: { ...ws.user, debtPlan },
      });
    },

    addSavingsGoal: async (input) => {
      const ws = get().workspace;
      if (!ws) return null;
      const now = new Date().toISOString();
      const targetAmount = round2(Math.max(0.01, input.targetAmount));
      const currentBalance = round2(Math.max(0, input.currentBalance ?? 0));
      const reached = currentBalance >= targetAmount - 0.005;
      const contributionAmount =
        input.contributionAmount !== undefined &&
        Number.isFinite(input.contributionAmount) &&
        input.contributionAmount > 0
          ? round2(input.contributionAmount)
          : undefined;
      const annualInterestRate = round2(
        Math.max(0, Math.min(100, Number(input.annualInterestRate) || 0))
      );

      const next: SavingsGoal = {
        id: generateId("goal"),
        userId: ws.user.id,
        name: input.name.trim(),
        template: input.template ?? "custom",
        icon: input.icon || "target",
        color: input.color || "#10B981",
        currency: input.currency,
        targetAmount,
        currentBalance,
        targetDate: input.targetDate?.trim() || undefined,
        contributionAmount,
        frequency: input.frequency ?? "monthly",
        annualInterestRate,
        categoryId: input.categoryId ?? getDefaultSavingsCategoryId(ws.categories),
        status: reached ? "completed" : "active",
        notes: input.notes?.trim() || undefined,
        completedAt: reached ? now : undefined,
        createdAt: now,
        updatedAt: now,
      };

      await persist({
        ...ws,
        savingsGoals: [...(ws.savingsGoals ?? []), next],
      });
      return next;
    },

    updateSavingsGoal: async (id, patch) => {
      const ws = get().workspace;
      if (!ws) return;
      const now = new Date().toISOString();
      const savingsGoals = (ws.savingsGoals ?? []).map((g) => {
        if (g.id !== id) return g;
        const targetAmount =
          patch.targetAmount !== undefined
            ? round2(Math.max(0.01, patch.targetAmount))
            : g.targetAmount;
        const currentBalance =
          patch.currentBalance !== undefined
            ? round2(Math.max(0, patch.currentBalance))
            : g.currentBalance;
        const annualInterestRate =
          patch.annualInterestRate !== undefined
            ? round2(Math.max(0, Math.min(100, patch.annualInterestRate)))
            : g.annualInterestRate;
        const contributionAmount =
          patch.contributionAmount !== undefined
            ? patch.contributionAmount > 0
              ? round2(patch.contributionAmount)
              : undefined
            : g.contributionAmount;
        const reached = currentBalance >= targetAmount - 0.005;
        let nextStatus: SavingsGoalStatus = patch.status ?? g.status;
        if (patch.status === undefined && g.status !== "archived") {
          nextStatus = reached ? "completed" : "active";
        }
        return {
          ...g,
          ...patch,
          name: patch.name !== undefined ? patch.name.trim() : g.name,
          targetAmount,
          currentBalance,
          annualInterestRate,
          contributionAmount,
          targetDate:
            patch.targetDate !== undefined ? patch.targetDate.trim() || undefined : g.targetDate,
          notes: patch.notes !== undefined ? patch.notes.trim() || undefined : g.notes,
          status: nextStatus,
          completedAt:
            nextStatus === "completed" ? g.completedAt ?? now : undefined,
          archivedAt:
            nextStatus === "archived" ? g.archivedAt ?? now : undefined,
          updatedAt: now,
        };
      });
      await persist({ ...ws, savingsGoals });
    },

    deleteSavingsGoal: async (id) => {
      const ws = get().workspace;
      if (!ws) return;
      const transactions = ws.transactions.map((tx) =>
        tx.goalId === id ? { ...tx, goalId: undefined, goalEntryId: undefined } : tx
      );
      await persist({
        ...ws,
        savingsGoals: (ws.savingsGoals ?? []).filter((g) => g.id !== id),
        savingsGoalEntries: (ws.savingsGoalEntries ?? []).filter((e) => e.goalId !== id),
        transactions,
      });
    },

    logGoalActivity: async (input) => {
      const ws = get().workspace;
      if (!ws) return;
      const goal = (ws.savingsGoals ?? []).find((g) => g.id === input.goalId);
      if (!goal || !Number.isFinite(input.amountOriginal) || input.amountOriginal <= 0) return;

      const now = new Date().toISOString();
      const cleanDate = input.date || getTodayDateOnly();
      const [yStr, mStr] = cleanDate.split("-");
      const year = Number(yStr) || get().activeYear;
      const month = Number(mStr) || get().activeMonth;
      const rate = getExchangeRateForMonth(ws.monthlyExchangeRates, year, month);

      const amountBaseCurrency = convertCurrency(
        input.amountOriginal,
        input.currency,
        ws.user.baseCurrency,
        rate
      );
      const amountAppliedToGoal = convertCurrency(
        input.amountOriginal,
        input.currency,
        goal.currency,
        rate
      );

      const balanceBefore = goal.currentBalance;
      const balanceAfter =
        input.type === "deposit"
          ? round2(balanceBefore + amountAppliedToGoal)
          : round2(Math.max(0, balanceBefore - amountAppliedToGoal));

      const entryId = generateId("ge");
      let linkedTransactionId: string | undefined;
      let budgets = [...ws.budgets];
      let transactions = [...ws.transactions];

      // Only deposits can link to the monthly budget (creating a Savings transaction, never an Expense)
      if (input.type === "deposit" && input.linkToBudget !== false) {
        let targetBudget = budgets.find((b) => b.year === year && b.month === month);
        if (!targetBudget) {
          const created = buildDraftBudgetFromPrevious({
            userId: ws.user.id,
            year,
            month,
            previousBudget: budgets[0] ?? null,
            categories: ws.categories,
            recurringExpenses: [],
            recurringIncome: [],
            baseCurrency: ws.user.baseCurrency,
            usdToHnl: rate,
            activateImmediately: budgets.length === 0,
            lang: get().language,
          });
          targetBudget = created.budget;
          budgets = [targetBudget, ...budgets];
        }

        const catId =
          input.categoryId ?? goal.categoryId ?? getDefaultSavingsCategoryId(ws.categories);
        const defaultPm = ws.paymentMethods.find((p) => !p.archived && p.type === "debit")
          ?? ws.paymentMethods.find((p) => !p.archived);
        const prefix =
          input.descriptionPrefix ??
          (get().language === "es" ? "Aporte a meta" : "Goal deposit");
        const txId = generateId("tx");
        linkedTransactionId = txId;

        const linkedTx: Transaction = {
          id: txId,
          userId: ws.user.id,
          budgetId: targetBudget.id,
          type: "savings",
          categoryId: catId,
          paymentMethodId: input.paymentMethodId ?? defaultPm?.id,
          amountOriginal: round2(input.amountOriginal),
          currency: input.currency,
          exchangeRate: rate,
          amountBaseCurrency,
          description: `${prefix}: ${goal.name}`,
          notes: input.notes?.trim() || undefined,
          date: cleanDate,
          goalId: goal.id,
          goalEntryId: entryId,
          createdAt: now,
        };
        transactions = [linkedTx, ...transactions];
      }

      const newEntry: SavingsGoalEntry = {
        id: entryId,
        userId: ws.user.id,
        goalId: goal.id,
        type: input.type,
        amountOriginal: round2(input.amountOriginal),
        currency: input.currency,
        exchangeRate: rate,
        amountBaseCurrency,
        amountAppliedToGoal,
        balanceBefore,
        balanceAfter,
        date: cleanDate,
        linkedTransactionId,
        notes: input.notes?.trim() || undefined,
        createdAt: now,
      };

      const reachedNow =
        input.type === "deposit" &&
        goal.targetAmount > 0 &&
        balanceAfter >= goal.targetAmount - 0.005;

      const savingsGoals = (ws.savingsGoals ?? []).map((g) => {
        if (g.id !== goal.id) return g;
        let nextStatus: SavingsGoalStatus = g.status;
        if (input.markCompleted) {
          nextStatus = "completed";
        } else if (reachedNow && g.status !== "archived") {
          nextStatus = "completed";
        }
        return {
          ...g,
          currentBalance: balanceAfter,
          status: nextStatus,
          completedAt: nextStatus === "completed" ? g.completedAt ?? now : undefined,
          archivedAt: nextStatus === "archived" ? g.archivedAt ?? now : undefined,
          updatedAt: now,
        };
      });

      await persist({
        ...ws,
        budgets,
        transactions,
        savingsGoals,
        savingsGoalEntries: [newEntry, ...(ws.savingsGoalEntries ?? [])],
      });
    },

    deleteGoalEntry: async (entryId) => {
      const ws = get().workspace;
      if (!ws) return;
      const entry = (ws.savingsGoalEntries ?? []).find((e) => e.id === entryId);
      if (!entry) return;
      const now = new Date().toISOString();

      const savingsGoals = (ws.savingsGoals ?? []).map((g) => {
        if (g.id !== entry.goalId) return g;
        const nextBalance =
          entry.type === "deposit"
            ? round2(Math.max(0, g.currentBalance - entry.amountAppliedToGoal))
            : round2(g.currentBalance + entry.amountAppliedToGoal);
        const reached = g.targetAmount > 0 && nextBalance >= g.targetAmount - 0.005;
        const nextStatus: SavingsGoalStatus =
          g.status === "archived" ? "archived" : reached ? "completed" : "active";
        return {
          ...g,
          currentBalance: nextBalance,
          status: nextStatus,
          completedAt: nextStatus === "completed" ? g.completedAt ?? now : undefined,
          updatedAt: now,
        };
      });

      const transactions = entry.linkedTransactionId
        ? ws.transactions.filter((tx) => tx.id !== entry.linkedTransactionId)
        : ws.transactions;

      await persist({
        ...ws,
        savingsGoals,
        savingsGoalEntries: (ws.savingsGoalEntries ?? []).filter((e) => e.id !== entryId),
        transactions,
      });
    },
  };
});
