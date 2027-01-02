"use client";

import type { ReactNode } from "react";
import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeftRight,
  BarChart3,
  Bell,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  Home,
  LayoutGrid,
  List,
  Moon,
  PieChart,
  Plus,
  RefreshCw,
  Snowflake,
  Sun,
  Target,
  User,
  X,
} from "lucide-react";
import { useBudgetStore } from "@/store/useBudgetStore";
import { useTranslation } from "@/lib/i18n/useTranslation";
import type { TranslationKey } from "@/lib/i18n/translations";
import {
  formatMonthLabel,
  getExchangeRateForMonth,
  shiftMonth,
} from "@/lib/engines/currency";
import { cn } from "@/lib/utils";
import { OnboardingFlow } from "@/components/onboarding/OnboardingFlow";
import { FirstRunSetupWizard } from "@/components/onboarding/FirstRunSetupWizard";
import { TransactionFormModal } from "@/components/transactions/TransactionFormModal";
import { ExchangeRateModal } from "@/components/layout/ExchangeRateModal";
import { BudgetTutorialModal } from "@/components/tutorial/BudgetTutorialModal";
import { LanguageToggle } from "@/components/ui/LanguageToggle";
import { Button } from "@/components/ui/Button";
import { Tooltip } from "@/components/ui/Tooltip";
import { NativeShellBridge } from "@/components/layout/NativeShellBridge";
import { hapticSelection, hapticTap } from "@/lib/mobile/capacitor";

const DESKTOP_NAV_ITEMS: {
  href: string;
  labelKey: TranslationKey;
  icon: typeof Home;
}[] = [
  { href: "/", labelKey: "nav.dashboard", icon: Home },
  { href: "/transactions", labelKey: "nav.transactions", icon: List },
  { href: "/budget", labelKey: "nav.budget", icon: PieChart },
  { href: "/goals", labelKey: "nav.goals", icon: Target },
  { href: "/debt", labelKey: "nav.debtSnowball", icon: Snowflake },
  { href: "/reports", labelKey: "nav.reports", icon: BarChart3 },
];

const MOBILE_NAV_ITEMS: {
  href: string;
  labelKey: TranslationKey;
  icon: typeof Home;
  matchPrefixes?: string[];
}[] = [
  { href: "/", labelKey: "nav.home", icon: Home },
  { href: "/transactions", labelKey: "nav.transactions", icon: List },
  { href: "/budget", labelKey: "nav.budget", icon: PieChart },
  {
    href: "/tools",
    labelKey: "nav.tools",
    icon: LayoutGrid,
    matchPrefixes: ["/tools", "/goals", "/debt", "/reports"],
  },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const hydrated = useBudgetStore((s) => s.hydrated);
  const isAuthenticated = useBudgetStore((s) => s.isAuthenticated);
  const workspace = useBudgetStore((s) => s.workspace);
  const syncStatus = useBudgetStore((s) => s.syncStatus);
  const retryCloudSync = useBudgetStore((s) => s.retryCloudSync);
  const activeYear = useBudgetStore((s) => s.activeYear);
  const activeMonth = useBudgetStore((s) => s.activeMonth);
  const hydrate = useBudgetStore((s) => s.hydrate);
  const setActiveMonth = useBudgetStore((s) => s.setActiveMonth);
  const openQuickAdd = useBudgetStore((s) => s.openQuickAdd);
  const setExchangeRateModalOpen = useBudgetStore((s) => s.setExchangeRateModalOpen);
  const syncBchExchangeRate = useBudgetStore((s) => s.syncBchExchangeRate);
  const toggleTheme = useBudgetStore((s) => s.toggleTheme);
  const openTutorial = useBudgetStore((s) => s.openTutorial);
  const showTutorialPointer = useBudgetStore((s) => s.showTutorialPointer);
  const dismissTutorialPointer = useBudgetStore((s) => s.dismissTutorialPointer);
  const { language, t } = useTranslation();
  const syncedBchKeysRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (!hydrated || !isAuthenticated || !workspace || workspace.isDemoData) return;
    if (workspace.user.onboardingCompleted === false) return;
    const key = `${workspace.user.id}:${activeYear}-${String(activeMonth).padStart(2, "0")}`;
    if (syncedBchKeysRef.current.has(key)) return;
    syncedBchKeysRef.current.add(key);
    void syncBchExchangeRate({ year: activeYear, month: activeMonth });
  }, [hydrated, isAuthenticated, workspace, activeYear, activeMonth, syncBchExchangeRate]);

  if (!hydrated) {
    return (
      <>
        <NativeShellBridge />
        <div className="flex min-h-screen items-center justify-center bg-[var(--bg)]">
          <div className="flex flex-col items-center gap-3">
            <div className="h-14 w-14 rounded-2xl bg-purple-100 dark:bg-purple-500/20 animate-pulse flex items-center justify-center">
              <PieChart className="h-7 w-7 text-[#6D28D9]" />
            </div>
            <p className="font-display text-sm font-semibold text-[var(--muted)]">
              {t("app.loading")}
            </p>
          </div>
        </div>
      </>
    );
  }

  // Public legal pages required for Google OAuth verification
  if (pathname === "/privacy" || pathname === "/terms") {
    return (
      <>
        <NativeShellBridge />
        <main className="min-h-screen bg-[var(--bg)] text-[var(--text)] px-4 pt-[calc(2rem+var(--safe-top))] pb-[calc(2rem+var(--safe-bottom))]">
          {children}
        </main>
      </>
    );
  }

  if (!isAuthenticated || !workspace) {
    return (
      <>
        <NativeShellBridge />
        <OnboardingFlow />
      </>
    );
  }

  if (workspace.user.onboardingCompleted === false) {
    return (
      <>
        <NativeShellBridge />
        <FirstRunSetupWizard />
      </>
    );
  }

  const unreadCount = workspace.notifications.filter((n) => !n.isRead).length;
  const activeRate = getExchangeRateForMonth(
    workspace.monthlyExchangeRates,
    activeYear,
    activeMonth
  );
  const monthLabel = formatMonthLabel(activeYear, activeMonth, language);
  const initials = (workspace.user.displayName || "A")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const isRouteActive = (href: string, matchPrefixes?: string[]) => {
    if (matchPrefixes?.length) {
      return matchPrefixes.some((p) => pathname.startsWith(p));
    }
    return href === "/" ? pathname === "/" : pathname.startsWith(href);
  };

  const prevMonth = () => {
    void hapticSelection();
    const p = shiftMonth(activeYear, activeMonth, -1);
    setActiveMonth(p.year, p.month);
  };
  const nextMonth = () => {
    void hapticSelection();
    const n = shiftMonth(activeYear, activeMonth, 1);
    setActiveMonth(n.year, n.month);
  };

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] flex">
      <NativeShellBridge />
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 border-r border-[var(--border)] bg-[var(--card)] z-30">
        <div className="flex items-center gap-3 px-6 py-5 border-b border-[var(--border)]">
          <div className="h-11 w-11 overflow-hidden rounded-2xl bg-white border border-slate-100 shadow-sm shrink-0 p-0.5">
            <img
              src="/images/buddy-mascot.jpg"
              alt="Budget Buddy"
              className="h-full w-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <p className="font-display text-base font-bold leading-tight text-[var(--text)]">
              Budget <span className="text-[#10B981]">Buddy</span>
            </p>
            <p className="text-[11px] text-[var(--muted)] truncate">
              {t("app.friendlyBudgeting")}
            </p>
          </div>
        </div>

        <div className="px-4 pt-5">
          <Tooltip text={t("btip.addTx")} className="w-full">
            <button
              type="button"
              data-tour="add-button"
              onClick={() => openQuickAdd("expense")}
              className="flex w-full min-h-[46px] items-center justify-center gap-2 rounded-2xl bg-[#6D28D9] text-sm font-semibold text-white shadow-md shadow-purple-500/25 hover:bg-[#5B21B6] transition-all cursor-pointer"
            >
              <Plus className="h-5 w-5" />
              {t("nav.addTransaction")}
            </button>
          </Tooltip>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-5 overflow-y-auto">
          {DESKTOP_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isRouteActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold transition-all",
                  active
                    ? "bg-purple-50 text-[#6D28D9] dark:bg-purple-500/15 dark:text-purple-300"
                    : "text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
                )}
              >
                <Icon className="h-5 w-5 shrink-0" />
                {t(item.labelKey)}
              </Link>
            );
          })}

          <Link
            href="/notifications"
            className={cn(
              "flex items-center justify-between gap-3 rounded-2xl px-4 py-3 text-sm font-semibold transition-all",
              isRouteActive("/notifications")
                ? "bg-purple-50 text-[#6D28D9] dark:bg-purple-500/15 dark:text-purple-300"
                : "text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
            )}
          >
            <span className="flex items-center gap-3">
              <Bell className="h-5 w-5 shrink-0" />
              {t("nav.alerts")}
            </span>
            {unreadCount > 0 && (
              <span className="rounded-full bg-[#EF4444] px-2 py-0.5 text-[11px] font-bold text-white">
                {unreadCount}
              </span>
            )}
          </Link>

          <Link
            href="/profile"
            className={cn(
              "flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold transition-all",
              isRouteActive("/profile")
                ? "bg-purple-50 text-[#6D28D9] dark:bg-purple-500/15 dark:text-purple-300"
                : "text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
            )}
          >
            <User className="h-5 w-5 shrink-0" />
            {t("nav.profileSettings")}
          </Link>
        </nav>

        <div className="border-t border-[var(--border)] p-4 space-y-2.5">
          <Tooltip text={t("btip.themeToggle")} className="w-full">
            <button
              type="button"
              onClick={toggleTheme}
              className="flex w-full items-center justify-between rounded-2xl bg-[var(--surface-subtle)] px-3.5 py-2.5 text-xs font-semibold text-[var(--text)] hover:opacity-90 cursor-pointer"
            >
              <span className="flex items-center gap-2">
                {workspace.user.theme === "dark" ? (
                  <Sun className="h-4 w-4 text-amber-400" />
                ) : (
                  <Moon className="h-4 w-4 text-[#6D28D9]" />
                )}
                {workspace.user.theme === "dark" ? t("nav.lightMode") : t("nav.darkMode")}
              </span>
            </button>
          </Tooltip>

          <Link
            href="/profile"
            className="flex items-center gap-3 rounded-2xl px-2 py-1.5 hover:bg-[var(--surface-subtle)] transition-colors"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#6D28D9] text-xs font-bold text-white">
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-[var(--text)]">
                {workspace.user.displayName}
              </p>
              <p className="truncate text-[11px] text-[var(--muted)]">
                {workspace.user.authProvider === "guest"
                  ? t("nav.guestAccount")
                  : workspace.user.authProvider}
              </p>
            </div>
          </Link>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Global Top Header */}
        <header className="sticky top-0 z-20 pt-[var(--safe-top)] border-b border-[var(--border)] bg-[var(--card)]/90 backdrop-blur-md">
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 sm:gap-3 px-3 sm:px-6">
            {/* Mobile Avatar + Greeting / Desktop Title */}
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <Link
                href="/profile"
                className="lg:hidden flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-full bg-[#6D28D9] text-xs font-bold text-white shadow-sm"
                aria-label="Open profile"
              >
                {initials}
              </Link>
              <div className="min-w-0">
                <p className="text-[10px] sm:text-[11px] font-medium text-[var(--muted)] truncate">
                  {t("nav.goodMorning")}
                </p>
                <p className="font-display text-xs sm:text-base font-bold text-[var(--text)] truncate">
                  {workspace.user.displayName} 👋
                </p>
              </div>
            </div>

            {/* Month Switcher */}
            <div className="hidden md:flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] p-1 shrink-0">
              <Tooltip text={t("btip.prevMonth")}>
                <button
                  type="button"
                  onClick={prevMonth}
                  aria-label={t("btip.prevMonth")}
                  className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--muted)] hover:bg-[var(--card)] hover:text-[var(--text)] cursor-pointer transition-colors"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
              </Tooltip>
              <span className="px-2 text-xs sm:text-sm font-semibold text-[var(--text)] whitespace-nowrap">
                {monthLabel}
              </span>
              <Tooltip text={t("btip.nextMonth")}>
                <button
                  type="button"
                  onClick={nextMonth}
                  aria-label={t("btip.nextMonth")}
                  className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--muted)] hover:bg-[var(--card)] hover:text-[var(--text)] cursor-pointer transition-colors"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </Tooltip>
            </div>

            {/* Right Controls */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <Tooltip text={t("tip.languagePill")} className="hidden sm:inline-flex">
                <LanguageToggle size="sm" />
              </Tooltip>

              <Tooltip text={t("tip.exchangeRatePill")} className="hidden xl:inline-flex">
                <button
                  type="button"
                  onClick={() => setExchangeRateModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] hover:bg-[var(--surface-subtle)] cursor-pointer tabular-nums"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5 text-[#10B981]" />
                  1 USD = {activeRate.toFixed(2)}
                </button>
              </Tooltip>

              {/* Always-Accessible Tutorial Button + optional Pointer Callout */}
              <div className="relative">
                <Tooltip text={t("btip.tutorial")}>
                  <button
                    type="button"
                    onClick={openTutorial}
                    aria-label={t("common.tutorial")}
                    className={cn(
                      "inline-flex h-9 sm:h-10 items-center justify-center gap-1.5 rounded-full border px-2.5 sm:px-3.5 text-xs font-semibold transition-all cursor-pointer",
                      showTutorialPointer
                        ? "border-[#6D28D9] bg-purple-50 text-[#6D28D9] dark:bg-purple-500/20 dark:text-purple-200 ring-4 ring-purple-500/25 animate-pulse"
                        : "border-[var(--border)] bg-[var(--card)] text-[#6D28D9] dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-500/15"
                    )}
                  >
                    <HelpCircle className="h-4 w-4 shrink-0" />
                    <span className="hidden sm:inline">{t("common.tutorial")}</span>
                  </button>
                </Tooltip>

                {showTutorialPointer && (
                  <div
                    role="status"
                    className="absolute right-0 top-12 z-40 w-[260px] max-w-[calc(100vw-24px)] rounded-2xl border border-[#6D28D9]/40 bg-[var(--card)] p-4 shadow-2xl break-words"
                  >
                    <div className="absolute -top-2 right-5 h-3.5 w-3.5 rotate-45 border-l border-t border-[#6D28D9]/40 bg-[var(--card)]" />
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-display text-xs font-bold text-[#6D28D9] dark:text-purple-300 break-words">
                        {t("nav.tutorialPointerTitle")}
                      </p>
                      <button
                        type="button"
                        onClick={dismissTutorialPointer}
                        aria-label={t("common.close")}
                        className="text-[var(--muted)] hover:text-[var(--text)] cursor-pointer shrink-0"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <p className="mt-1 text-xs text-[var(--muted)] leading-relaxed break-words">
                      {t("nav.tutorialPointerBody")}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <Button size="sm" fullWidth tooltip={t("btip.tutorial")} onClick={openTutorial}>
                        {t("nav.openTutorial")}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        tooltip={t("common.close")}
                        onClick={dismissTutorialPointer}
                      >
                        {t("common.gotIt")}
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              <Tooltip text={t("btip.themeToggle")} className="lg:hidden">
                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label={t("btip.themeToggle")}
                  className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--card)] text-[var(--text)] cursor-pointer"
                >
                  {workspace.user.theme === "dark" ? (
                    <Sun className="h-4 w-4 text-amber-400" />
                  ) : (
                    <Moon className="h-4 w-4 text-[#6D28D9]" />
                  )}
                </button>
              </Tooltip>

              <Tooltip text={t("btip.alerts")}>
                <Link
                  href="/notifications"
                  aria-label={t("nav.alerts")}
                  className="relative flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--card)] text-[var(--text)] hover:bg-[var(--surface-subtle)] transition-colors"
                >
                  <Bell className="h-4 w-4 sm:h-5 sm:w-5" />
                  {unreadCount > 0 && (
                    <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#EF4444] px-1 text-[10px] font-bold text-white ring-2 ring-[var(--card)]">
                      {unreadCount}
                    </span>
                  )}
                </Link>
              </Tooltip>
            </div>
          </div>

          {/* Mobile Compact Sub-Bar: Month Switcher + Language Toggle */}
          <div className="md:hidden flex items-center justify-between gap-2 border-t border-[var(--border)]/60 px-3 py-1.5">
            <div className="flex items-center gap-0.5 rounded-full bg-[var(--surface-subtle)] p-0.5">
              <button
                type="button"
                onClick={prevMonth}
                aria-label="Previous month"
                className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--muted)] cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="px-2 text-xs font-semibold text-[var(--text)] whitespace-nowrap">
                {monthLabel}
              </span>
              <button
                type="button"
                onClick={nextMonth}
                aria-label="Next month"
                className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--muted)] cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            <div className="sm:hidden">
              <LanguageToggle size="sm" />
            </div>
          </div>
        </header>

        <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 pt-5 pb-[calc(6.5rem+var(--safe-bottom))] lg:pb-10 min-w-0">
          {syncStatus === "error" && workspace.user.authProvider !== "guest" && (
            <div
              role="alert"
              className="mb-4 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/10 px-4 py-3 text-xs text-amber-900 dark:text-amber-200"
            >
              <span className="flex items-center gap-2 font-medium min-w-0">
                <AlertTriangle className="h-4 w-4 shrink-0 text-[#F59E0B]" />
                <span>{t("prof.syncErrorBanner")}</span>
              </span>
              <button
                type="button"
                onClick={() => void retryCloudSync()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 dark:border-amber-500/40 bg-[var(--card)] px-3 py-1.5 text-[11px] font-semibold text-amber-900 dark:text-amber-200 hover:bg-amber-100/60 dark:hover:bg-amber-500/20 cursor-pointer shrink-0"
              >
                <RefreshCw className="h-3 w-3" />
                {t("prof.retrySync")}
              </button>
            </div>
          )}
          <div key={pathname} className="bb-page-enter">
            {children}
          </div>
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Primary navigation"
        className="lg:hidden fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border)] bg-[var(--card)]/95 backdrop-blur-md pb-[var(--safe-bottom)]"
      >
        <div className="mx-auto grid max-w-md grid-cols-5 items-center h-[68px] px-2">
          {MOBILE_NAV_ITEMS.slice(0, 2).map((item) => {
            const Icon = item.icon;
            const active = isRouteActive(item.href, item.matchPrefixes);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => void hapticSelection()}
                className={cn(
                  "flex flex-col items-center justify-center gap-1 py-1 text-[10px] sm:text-[11px] font-semibold transition-colors active:scale-95",
                  active ? "text-[#6D28D9] dark:text-purple-400" : "text-[var(--muted)]"
                )}
              >
                <Icon className="h-5 w-5" />
                <span className="truncate max-w-full">{t(item.labelKey)}</span>
              </Link>
            );
          })}

          <div className="flex items-center justify-center">
            <button
              type="button"
              data-tour="add-button"
              onClick={() => {
                void hapticTap("medium");
                openQuickAdd("expense");
              }}
              aria-label={t("nav.addTransaction")}
              className="-mt-6 flex h-14 w-14 items-center justify-center rounded-full bg-[#6D28D9] text-white shadow-lg shadow-purple-500/40 ring-4 ring-[var(--card)] hover:bg-[#5B21B6] active:scale-95 transition-all cursor-pointer"
            >
              <Plus className="h-7 w-7" />
            </button>
          </div>

          {MOBILE_NAV_ITEMS.slice(2, 4).map((item) => {
            const Icon = item.icon;
            const active = isRouteActive(item.href, item.matchPrefixes);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => void hapticSelection()}
                className={cn(
                  "flex flex-col items-center justify-center gap-1 py-1 text-[10px] sm:text-[11px] font-semibold transition-colors active:scale-95",
                  active ? "text-[#6D28D9] dark:text-purple-400" : "text-[var(--muted)]"
                )}
              >
                <Icon className="h-5 w-5" />
                <span className="truncate max-w-full">{t(item.labelKey)}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Global Modals */}
      <TransactionFormModal />
      <ExchangeRateModal />
      <BudgetTutorialModal />
    </div>
  );
}
