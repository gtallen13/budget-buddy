"use client";

import { create } from "zustand";
import type {
  AuthProviderType,
  Budget,
  BudgetAllocation,
  Category,
  Currency,
  Language,
  PaymentMethod,
  PaymentMethodType,
  QuickAllocateStrategy,
  RecurringExpense,
  RecurringIncome,
  Transaction,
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
  getMonthTransactions,
  recordAllocationAdjustment,
} from "@/lib/engines/budgetEngine";
import {
  convertCurrency,
  DEFAULT_USD_TO_HNL,
  getBudgetId,
  getExchangeRateForMonth,
  getMonthKey,
} from "@/lib/engines/currency";
import { syncNotifications } from "@/lib/engines/notificationsEngine";
import { LANGUAGE_STORAGE_KEY } from "@/lib/i18n/translations";
import {
  createDemoWorkspace,
  createFreshGuestWorkspace,
} from "@/lib/engines/seedData";
import {
  firebaseRepository,
  getRepository,
  rekeyWorkspaceUserId,
} from "@/lib/storage/firebaseRepository";
import { isFirebaseConfigured } from "@/lib/storage/firebaseConfig";
import {
  firebaseReauthenticateAndDelete,
  firebaseRegisterWithEmail,
  firebaseSendPasswordReset,
  firebaseSignInGuest,
  firebaseSignInWithEmail,
  firebaseSignInWithGoogle,
  firebaseSignOut,
  firebaseUpgradeWithEmail,
  firebaseUpgradeWithGoogle,
  getFirebaseCurrentUser,
  mapFirebaseAuthError,
  waitForAuthUser,
} from "@/lib/storage/firebaseAuth";
import { localRepository } from "@/lib/storage/localRepository";

export interface QuickAddModalState {
  open: boolean;
  defaultType: "expense" | "income";
  editingTransaction: Transaction | null;
}

export type TutorialPreference = "auto" | "hint" | "none";
export type AuthActionResult = { ok: true } | { ok: false; error: string };

interface BudgetStoreState {
  hydrated: boolean;
  isAuthenticated: boolean;
  authLoading: boolean;
  syncMode: "local" | "firebase";
  language: Language;
  tutorialOpen: boolean;
  showTutorialPointer: boolean;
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

  // Hydration & Auth
  hydrate: () => Promise<void>;
  startAsGuest: (params?: {
    displayName?: string;
    baseCurrency?: Currency;
    selectedRecurring?: { name: string; amount: number; categoryName: string; dueDay?: number }[];
    tutorialPreference?: TutorialPreference;
  }) => Promise<void>;
  loadDemoData: (params?: { tutorialPreference?: TutorialPreference }) => Promise<void>;
  signInWithGoogle: (params?: {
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
  signInLocal: (params: {
    displayName: string;
    email: string;
    provider: Exclude<AuthProviderType, "guest">;
    baseCurrency?: Currency;
    tutorialPreference?: TutorialPreference;
  }) => Promise<void>;
  upgradeGuestWithGoogle: () => Promise<AuthActionResult>;
  upgradeGuestWithEmail: (params: {
    email: string;
    password: string;
    displayName?: string;
  }) => Promise<AuthActionResult>;
  upgradeGuestAccount: (params: {
    provider: Exclude<AuthProviderType, "guest">;
    email: string;
    displayName?: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
  deleteAccount: (params?: { password?: string }) => Promise<AuthActionResult>;
  updateProfile: (patch: Partial<UserProfile>) => Promise<void>;
  toggleTheme: () => Promise<void>;

  // Modals & Navigation
  setActiveMonth: (year: number, month: number) => void;
  openQuickAdd: (defaultType?: "expense" | "income", editing?: Transaction | null) => void;
  closeQuickAdd: () => void;
  setExchangeRateModalOpen: (open: boolean) => void;

  // Exchange Rate
  setMonthlyExchangeRate: (year: number, month: number, usdToHnl: number) => Promise<void>;

  // Budgets
  createMonthBudget: (params: {
    year: number;
    month: number;
    importPrevious: boolean;
    selectedIncomeIds: string[];
    selectedExpenseIds: string[];
    customAllocations?: BudgetAllocation[];
    activateImmediately: boolean;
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
    type: "expense" | "income";
    amountOriginal: number;
    currency: Currency;
    categoryId?: string;
    paymentMethodId?: string;
    sourceName?: string;
    description?: string;
    notes?: string;
    date: string;
  }) => Promise<void>;
  updateTransaction: (
    txId: string,
    patch: Partial<{
      type: "expense" | "income";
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
  addCategory: (input: { name: string; icon: string; color: string }) => Promise<void>;
  updateCategory: (id: string, patch: Partial<Pick<Category, "name" | "icon" | "color">>) => Promise<void>;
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

  // Notifications
  markNotificationRead: (id: string) => Promise<void>;
  markNotificationUnread: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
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
  const notifications = syncNotifications({
    userId: ws.user.id,
    existing: ws.notifications,
    budget: activeBudget,
    allTransactions: ws.transactions,
    categories,
    baseCurrency: ws.user.baseCurrency,
    now: refDate,
    lang,
  });

  const achievementUnlocks = evaluateAchievements({
    userId: ws.user.id,
    budgets,
    transactions: ws.transactions,
    categories,
    existingUnlocks: ws.achievementUnlocks,
  });

  return {
    ...ws,
    categories,
    budgets,
    notifications,
    achievementUnlocks,
    user: {
      ...ws.user,
      language: lang,
      updatedAt: new Date().toISOString(),
    },
  };
}

function migrateWorkspace(ws: WorkspaceSnapshot): { ws: WorkspaceSnapshot; migrated: boolean } {
  if ((ws.version ?? 1) >= 2) {
    return { ws, migrated: false };
  }
  const now = new Date().toISOString();
  const userId = ws.user.id;
  const existingNames = new Set(ws.categories.map((c) => c.name.trim().toLowerCase()));
  const additions: Category[] = [];

  if (!existingNames.has("loans")) {
    additions.push({
      id: `cat_loans_${userId}`,
      userId,
      name: "Loans",
      icon: "landmark",
      color: "#0EA5E9",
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
      archived: false,
      createdAt: now,
      updatedAt: now,
    });
  }

  return {
    ws: {
      ...ws,
      version: 2,
      categories: [...ws.categories, ...additions],
    },
    migrated: true,
  };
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
  const persist = async (nextRaw: WorkspaceSnapshot, langOverride?: Language) => {
    const { activeYear, activeMonth, language } = get();
    const effectiveLang = langOverride ?? language;
    const next = finalizeWorkspace(nextRaw, activeYear, activeMonth, effectiveLang);
    set({ workspace: next, language: effectiveLang });
    applyThemeClass(next.user.theme);
    saveStoredLanguage(effectiveLang);
    await getRepository().save(next);
  };

  return {
    hydrated: false,
    isAuthenticated: false,
    authLoading: false,
    syncMode: isFirebaseConfigured() ? "firebase" : "local",
    language: "en",
    tutorialOpen: false,
    showTutorialPointer: false,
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

    hydrate: async () => {
      const storedLang = readStoredLanguage();
      const firebaseReady = isFirebaseConfigured();
      let loaded: WorkspaceSnapshot | null = null;

      if (firebaseReady) {
        const fbUser = await waitForAuthUser();
        if (fbUser) {
          loaded = await firebaseRepository.load();
          if (!loaded) {
            const localFallback = await localRepository.load();
            if (localFallback && !localFallback.isDemoData) {
              loaded = rekeyWorkspaceUserId(localFallback, fbUser.uid, {
                email: fbUser.email ?? localFallback.user.email,
                displayName: fbUser.displayName ?? localFallback.user.displayName,
                authProvider: fbUser.isAnonymous
                  ? "guest"
                  : fbUser.providerData.some((p) => p.providerId === "google.com")
                    ? "google"
                    : "email",
              });
            } else {
              loaded = createFreshGuestWorkspace({
                displayName: fbUser.displayName ?? fbUser.email?.split("@")[0] ?? "Friend",
                email: fbUser.email ?? "",
                baseCurrency: "HNL",
                authProvider: fbUser.isAnonymous
                  ? "guest"
                  : fbUser.providerData.some((p) => p.providerId === "google.com")
                    ? "google"
                    : "email",
              });
              loaded = rekeyWorkspaceUserId(loaded, fbUser.uid);
            }
            await firebaseRepository.save(loaded);
          }
        } else {
          // Offline/local-only guest session still works even when Firebase env vars exist
          loaded = await localRepository.load();
        }
      } else {
        loaded = await localRepository.load();
      }

      if (loaded) {
        const { ws: migratedWs, migrated } = migrateWorkspace(loaded);
        const lang: Language = migratedWs.user.language === "es" ? "es" : storedLang;
        saveStoredLanguage(lang);
        const { year, month } = getDefaultMonthForWorkspace(migratedWs);
        const finalized = finalizeWorkspace(migratedWs, year, month, lang);
        applyThemeClass(finalized.user.theme);
        if (migrated) {
          await getRepository().save(finalized);
        }
        set({
          hydrated: true,
          isAuthenticated: true,
          syncMode: firebaseReady ? "firebase" : "local",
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
      let ws = createFreshGuestWorkspace({
        displayName: params.displayName,
        baseCurrency: params.baseCurrency,
        selectedRecurring: params.selectedRecurring,
        authProvider: "guest",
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
        tutorialOpen: pref === "auto",
        showTutorialPointer: pref === "hint",
      });
      applyThemeClass(finalized.user.theme);
      saveStoredLanguage(lang);
      await getRepository().save(finalized);
    },

    loadDemoData: async (params = {}) => {
      const lang = get().language;
      const pref = params.tutorialPreference ?? "hint";
      const currentTheme = get().workspace?.user.theme ?? "light";
      const ws = createDemoWorkspace();
      ws.user.theme = currentTheme;
      const finalized = finalizeWorkspace(ws, 2026, 7, lang);
      set({
        isAuthenticated: true,
        workspace: finalized,
        activeYear: 2026,
        activeMonth: 7,
        tutorialOpen: pref === "auto",
        showTutorialPointer: pref === "hint",
      });
      applyThemeClass(finalized.user.theme);
      saveStoredLanguage(lang);
      await localRepository.save(finalized);
    },

    signInWithGoogle: async (params = {}) => {
      const lang = get().language;
      const pref = params.tutorialPreference ?? "none";
      set({ authLoading: true });
      try {
        if (!isFirebaseConfigured()) {
          await get().signInLocal({
            displayName: "Google User",
            email: "google@budgetbuddy.app",
            provider: "google",
            baseCurrency: params.baseCurrency,
            tutorialPreference: pref,
          });
          set({ authLoading: false });
          return { ok: true };
        }

        const fbUser = await firebaseSignInWithGoogle();
        let ws = await firebaseRepository.load();
        if (!ws) {
          ws = createFreshGuestWorkspace({
            displayName: fbUser.displayName ?? fbUser.email?.split("@")[0] ?? "Friend",
            email: fbUser.email ?? "",
            baseCurrency: params.baseCurrency ?? "HNL",
            authProvider: "google",
          });
          ws = rekeyWorkspaceUserId(ws, fbUser.uid, {
            email: fbUser.email ?? "",
            displayName: fbUser.displayName ?? ws.user.displayName,
            authProvider: "google",
          });
        } else {
          ws = {
            ...ws,
            user: {
              ...ws.user,
              id: fbUser.uid,
              email: fbUser.email ?? ws.user.email,
              displayName: ws.user.displayName || fbUser.displayName || "Friend",
              authProvider: "google",
            },
          };
        }
        const { ws: migratedWs } = migrateWorkspace(ws);
        const { year, month } = getDefaultMonthForWorkspace(migratedWs);
        const finalized = finalizeWorkspace(migratedWs, year, month, lang);
        applyThemeClass(finalized.user.theme);
        saveStoredLanguage(lang);
        await firebaseRepository.save(finalized);
        set({
          authLoading: false,
          isAuthenticated: true,
          workspace: finalized,
          activeYear: year,
          activeMonth: month,
          tutorialOpen: pref === "auto",
          showTutorialPointer: pref === "hint",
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
          await get().signInLocal({
            displayName: email.split("@")[0] || "Friend",
            email,
            provider: "email",
            baseCurrency,
            tutorialPreference: pref,
          });
          set({ authLoading: false });
          return { ok: true };
        }

        const fbUser = await firebaseSignInWithEmail(email, password);
        let ws = await firebaseRepository.load();
        if (!ws) {
          ws = createFreshGuestWorkspace({
            displayName: fbUser.displayName ?? email.split("@")[0] ?? "Friend",
            email: fbUser.email ?? email,
            baseCurrency: baseCurrency ?? "HNL",
            authProvider: "email",
          });
          ws = rekeyWorkspaceUserId(ws, fbUser.uid, {
            email: fbUser.email ?? email,
            displayName: fbUser.displayName ?? email.split("@")[0] ?? "Friend",
            authProvider: "email",
          });
        }
        const { ws: migratedWs } = migrateWorkspace(ws);
        const { year, month } = getDefaultMonthForWorkspace(migratedWs);
        const finalized = finalizeWorkspace(migratedWs, year, month, lang);
        applyThemeClass(finalized.user.theme);
        saveStoredLanguage(lang);
        await firebaseRepository.save(finalized);
        set({
          authLoading: false,
          isAuthenticated: true,
          workspace: finalized,
          activeYear: year,
          activeMonth: month,
          tutorialOpen: pref === "auto",
          showTutorialPointer: pref === "hint",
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
          await get().signInLocal({
            displayName: displayName.trim() || email.split("@")[0] || "Friend",
            email,
            provider: "email",
            baseCurrency,
            tutorialPreference: pref,
          });
          set({ authLoading: false });
          return { ok: true };
        }

        const fbUser = await firebaseRegisterWithEmail(email, password, displayName);
        let ws = createFreshGuestWorkspace({
          displayName: displayName.trim() || email.split("@")[0] || "Friend",
          email: fbUser.email ?? email,
          baseCurrency: baseCurrency ?? "HNL",
          authProvider: "email",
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
        await firebaseRepository.save(finalized);
        set({
          authLoading: false,
          isAuthenticated: true,
          workspace: finalized,
          activeYear: year,
          activeMonth: month,
          tutorialOpen: pref === "auto",
          showTutorialPointer: pref === "hint",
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
        return { ok: true };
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
          await get().upgradeGuestAccount({
            provider: "google",
            email: ws.user.email || "google@budgetbuddy.app",
            displayName: ws.user.displayName,
          });
          set({ authLoading: false });
          return { ok: true };
        }
        const fbUser = await firebaseUpgradeWithGoogle();
        const rekeyed = rekeyWorkspaceUserId(ws, fbUser.uid, {
          email: fbUser.email ?? ws.user.email,
          displayName: ws.user.displayName || fbUser.displayName || "Friend",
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

    upgradeGuestWithEmail: async ({ email, password, displayName }) => {
      const lang = get().language;
      const ws = get().workspace;
      if (!ws) return { ok: false, error: "No active session." };
      set({ authLoading: true });
      try {
        if (!isFirebaseConfigured()) {
          await get().upgradeGuestAccount({
            provider: "email",
            email,
            displayName: displayName || ws.user.displayName,
          });
          set({ authLoading: false });
          return { ok: true };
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

    signInLocal: async ({ displayName, email, provider, baseCurrency, tutorialPreference }) => {
      const lang = get().language;
      const pref = tutorialPreference ?? "none";
      const existing = get().workspace;
      if (existing) {
        await get().upgradeGuestAccount({ provider, email, displayName });
        return;
      }
      const ws = createFreshGuestWorkspace({
        displayName,
        email,
        baseCurrency: baseCurrency ?? "HNL",
        authProvider: provider,
      });
      const now = new Date();
      const year = now.getFullYear();
      const month = now.getMonth() + 1;
      const finalized = finalizeWorkspace(ws, year, month, lang);
      set({
        isAuthenticated: true,
        workspace: finalized,
        activeYear: year,
        activeMonth: month,
        tutorialOpen: pref === "auto",
        showTutorialPointer: pref === "hint",
      });
      applyThemeClass(finalized.user.theme);
      saveStoredLanguage(lang);
      await getRepository().save(finalized);
    },

    upgradeGuestAccount: async ({ provider, email, displayName }) => {
      const ws = get().workspace;
      if (!ws) return;
      await persist({
        ...ws,
        user: {
          ...ws.user,
          authProvider: provider,
          email: email.trim(),
          displayName: displayName?.trim() || ws.user.displayName,
        },
      });
    },

    logout: async () => {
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
        tutorialOpen: false,
        showTutorialPointer: false,
        activeYear: now.getFullYear(),
        activeMonth: now.getMonth() + 1,
        quickAddModal: { open: false, defaultType: "expense", editingTransaction: null },
      });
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

      if (currencyChanged && patch.baseCurrency) {
        const nextCur = patch.baseCurrency;
        transactions = ws.transactions.map((t) => ({
          ...t,
          amountBaseCurrency: convertCurrency(
            t.amountOriginal,
            t.currency,
            nextCur,
            t.exchangeRate || DEFAULT_USD_TO_HNL
          ),
        }));
      }

      await persist(
        {
          ...ws,
          transactions,
          user: {
            ...ws.user,
            ...patch,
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

    openQuickAdd: (defaultType = "expense", editingTransaction = null) => {
      set({
        quickAddModal: {
          open: true,
          defaultType: editingTransaction ? editingTransaction.type : defaultType,
          editingTransaction,
        },
      });
    },

    closeQuickAdd: () => {
      set({
        quickAddModal: { open: false, defaultType: "expense", editingTransaction: null },
      });
    },

    setExchangeRateModalOpen: (open) => {
      set({ exchangeRateModalOpen: open });
    },

    setMonthlyExchangeRate: async (year, month, usdToHnl) => {
      const ws = get().workspace;
      if (!ws || usdToHnl <= 0) return;
      const id = getMonthKey(year, month);
      const exists = ws.monthlyExchangeRates.some((r) => r.id === id);
      const nextRates = exists
        ? ws.monthlyExchangeRates.map((r) =>
            r.id === id ? { ...r, usdToHnl: round2(usdToHnl), source: "manual" } : r
          )
        : [
            ...ws.monthlyExchangeRates,
            {
              id,
              year,
              month,
              usdToHnl: round2(usdToHnl),
              source: "manual",
              createdAt: new Date().toISOString(),
            },
          ];
      await persist({ ...ws, monthlyExchangeRates: nextRates });
    },

    createMonthBudget: async ({
      year,
      month,
      importPrevious,
      selectedIncomeIds,
      selectedExpenseIds,
      customAllocations,
      activateImmediately,
    }) => {
      const ws = get().workspace;
      if (!ws) return null;
      const existing = ws.budgets.find((b) => b.year === year && b.month === month);
      if (existing) {
        set({ activeYear: year, activeMonth: month });
        return existing;
      }

      const sortedPrev = [...ws.budgets].sort((a, b) =>
        `${b.year}-${String(b.month).padStart(2, "0")}`.localeCompare(
          `${a.year}-${String(a.month).padStart(2, "0")}`
        )
      );
      const previousBudget = importPrevious ? sortedPrev[0] ?? null : null;
      const rate = getExchangeRateForMonth(ws.monthlyExchangeRates, year, month);
      const defaultPm = ws.paymentMethods.find((p) => !p.archived)?.id;

      const { budget, generatedTransactions } = buildDraftBudgetFromPrevious({
        userId: ws.user.id,
        year,
        month,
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
      });

      const updatedBudgets = activateImmediately
        ? ws.budgets.map((b) =>
            b.status === "active"
              ? { ...b, status: "archived" as const, archivedAt: new Date().toISOString() }
              : b
          )
        : ws.budgets;

      set({ activeYear: year, activeMonth: month });
      await persist({
        ...ws,
        budgets: [budget, ...updatedBudgets],
        transactions: [...generatedTransactions, ...ws.transactions],
      });
      return budget;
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

      const newTx: Transaction = {
        id: generateId("tx"),
        userId: ws.user.id,
        budgetId: targetBudget.id,
        type: input.type,
        categoryId: input.type === "expense" ? input.categoryId : undefined,
        paymentMethodId: input.type === "expense" ? input.paymentMethodId : undefined,
        sourceName: input.type === "income" ? input.sourceName || input.description : undefined,
        amountOriginal: round2(input.amountOriginal),
        currency: input.currency,
        exchangeRate: rate,
        amountBaseCurrency: amountBase,
        description: input.description?.trim() || input.sourceName?.trim() || (input.type === "income" ? "Income" : "Expense"),
        notes: input.notes?.trim() || undefined,
        date: cleanDate,
        createdAt: new Date().toISOString(),
      };

      set({ activeYear: year, activeMonth: month });
      await persist({
        ...ws,
        budgets,
        transactions: [newTx, ...ws.transactions],
      });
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
      await persist({
        ...ws,
        transactions: ws.transactions.filter((tx) => tx.id !== txId),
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

    addCategory: async ({ name, icon, color }) => {
      const ws = get().workspace;
      if (!ws) return;
      const now = new Date().toISOString();
      const next: Category = {
        id: generateId("cat"),
        userId: ws.user.id,
        name: name.trim(),
        icon,
        color,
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
  };
});
