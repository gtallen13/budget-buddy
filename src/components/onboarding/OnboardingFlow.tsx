"use client";

import { useState } from "react";
import {
  ArrowRight,
  Check,
  HelpCircle,
  PieChart,
  Plus,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import Link from "next/link";
import type { Currency } from "@/types/models";
import { useBudgetStore, type TutorialPreference } from "@/store/useBudgetStore";
import { isFirebaseConfigured } from "@/lib/storage/firebaseConfig";
import { useTranslation } from "@/lib/i18n/useTranslation";
import { translateRecurringPresetName } from "@/lib/i18n/translations";
import { COMMON_RECURRING_PRESETS } from "@/lib/engines/seedData";
import { formatCurrency } from "@/lib/engines/currency";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/FormFields";
import { LanguageToggle } from "@/components/ui/LanguageToggle";
import { cn } from "@/lib/utils";

type Stage =
  | "welcome"
  | "first_time"
  | "tutorial_ask"
  | "tutorial_hint"
  | "slides"
  | "auth"
  | "setup";

export function OnboardingFlow() {
  const startAsGuest = useBudgetStore((s) => s.startAsGuest);
  const loadDemoData = useBudgetStore((s) => s.loadDemoData);
  const signInWithGoogle = useBudgetStore((s) => s.signInWithGoogle);
  const signInWithEmail = useBudgetStore((s) => s.signInWithEmail);
  const registerWithEmail = useBudgetStore((s) => s.registerWithEmail);
  const sendPasswordReset = useBudgetStore((s) => s.sendPasswordReset);
  const authLoading = useBudgetStore((s) => s.authLoading);
  const { language, t } = useTranslation();

  const [stage, setStage] = useState<Stage>("welcome");
  const [slideIdx, setSlideIdx] = useState(0);
  const [tutorialPref, setTutorialPref] = useState<TutorialPreference>("none");

  // Auth form state
  const [authMode, setAuthMode] = useState<"login" | "register" | "forgot">("login");
  const [authName, setAuthName] = useState("");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authMessage, setAuthMessage] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const firebaseReady = isFirebaseConfigured();

  // Setup state
  const [displayName, setDisplayName] = useState("");
  const [baseCurrency, setBaseCurrency] = useState<Currency>("HNL");
  const [selectedPresets, setSelectedPresets] = useState<string[]>([
    "Rent",
    "Internet",
    "Electricity",
  ]);
  const [customName, setCustomName] = useState("");
  const [customAmount, setCustomAmount] = useState("");
  const [customList, setCustomList] = useState<
    { name: string; amount: number; categoryName: string }[]
  >([]);

  const togglePreset = (name: string) => {
    setSelectedPresets((prev) =>
      prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]
    );
  };

  const addCustomRecurring = () => {
    const amt = Number(customAmount);
    if (!customName.trim() || !Number.isFinite(amt) || amt <= 0) return;
    setCustomList((prev) => [
      ...prev,
      { name: customName.trim(), amount: amt, categoryName: "Other" },
    ]);
    setCustomName("");
    setCustomAmount("");
  };

  const finishSetup = async () => {
    const chosen = [
      ...COMMON_RECURRING_PRESETS.filter((p) => selectedPresets.includes(p.name)).map(
        (p) => ({
          name: p.name,
          amount: p.amount,
          categoryName: p.categoryName,
          dueDay: p.dueDay,
        })
      ),
      ...customList.map((c) => ({ ...c, dueDay: 1 })),
    ];
    await startAsGuest({
      displayName: displayName.trim() || (language === "es" ? "Amigo" : "Friend"),
      baseCurrency,
      selectedRecurring: chosen,
      tutorialPreference: tutorialPref,
    });
  };

  const handleGoogleAuth = async () => {
    setAuthError(null);
    setAuthMessage(null);
    const res = await signInWithGoogle({
      baseCurrency,
      tutorialPreference: tutorialPref,
    });
    if (!res.ok) setAuthError(res.error);
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthMessage(null);

    if (authMode === "forgot") {
      if (!authEmail.trim()) return;
      const res = await sendPasswordReset(authEmail);
      if (res.ok) {
        setAuthMessage(firebaseReady ? t("auth.resetSent") : t("onb.authResetSim"));
      } else {
        setAuthError(res.error);
      }
      return;
    }

    if (!authEmail.trim() || !authPassword) return;
    if (authMode === "register") {
      const res = await registerWithEmail({
        displayName: authName.trim() || authEmail.split("@")[0] || "Friend",
        email: authEmail,
        password: authPassword,
        baseCurrency,
        tutorialPreference: tutorialPref,
      });
      if (!res.ok) setAuthError(res.error);
    } else {
      const res = await signInWithEmail({
        email: authEmail,
        password: authPassword,
        baseCurrency,
        tutorialPreference: tutorialPref,
      });
      if (!res.ok) setAuthError(res.error);
    }
  };

  const slides = [
    {
      title: t("onb.slide1Title"),
      message: t("onb.slide1Message"),
      accent: "#6D28D9",
      icon: Sparkles,
      visual: (
        <div className="mx-auto flex w-full max-w-[260px] flex-col gap-3 rounded-3xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-md">
          <div className="flex items-center justify-between text-xs text-[var(--muted)]">
            <span>{t("onb.slide1Job")}</span>
            <span className="font-semibold text-[#10B981]">{t("onb.slide1Balanced")}</span>
          </div>
          <div className="h-3 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)] flex">
            <div className="h-full w-[45%] bg-[#6D28D9]" />
            <div className="h-full w-[30%] bg-[#10B981]" />
            <div className="h-full w-[25%] bg-[#F59E0B]" />
          </div>
          <div className="flex justify-between text-[11px] font-medium text-[var(--muted)]">
            <span>{t("onb.slide1Needs")}</span>
            <span>{t("onb.slide1Goals")}</span>
            <span>{t("onb.slide1Fun")}</span>
          </div>
        </div>
      ),
    },
    {
      title: t("onb.slide2Title"),
      message: t("onb.slide2Message"),
      accent: "#10B981",
      icon: PieChart,
      visual: (
        <div className="mx-auto flex h-44 w-44 items-center justify-center rounded-full border-[18px] border-[#6D28D9] border-r-[#10B981] border-b-[#F59E0B] border-l-[#F97316] bg-[var(--card)] shadow-md">
          <div className="text-center">
            <p className="text-[11px] text-[var(--muted)]">{t("onb.slide2TotalIncome")}</p>
            <p className="font-display text-lg font-bold text-[var(--text)] tabular-nums">
              L. 45,500
            </p>
          </div>
        </div>
      ),
    },
    {
      title: t("onb.slide3Title"),
      message: t("onb.slide3Message"),
      accent: "#3B82F6",
      icon: TrendingUp,
      visual: (
        <div className="mx-auto w-full max-w-[270px] rounded-3xl bg-[#6D28D9] p-5 text-white shadow-lg">
          <p className="text-xs text-purple-200">{t("onb.slide3Overview")}</p>
          <div className="mt-3 grid grid-cols-2 gap-3 text-left">
            <div>
              <p className="text-[11px] text-purple-200">{t("common.income")}</p>
              <p className="font-display text-base font-bold tabular-nums">L. 45,500</p>
            </div>
            <div>
              <p className="text-[11px] text-purple-200">{t("common.spent")}</p>
              <p className="font-display text-base font-bold tabular-nums">L. 18,200</p>
            </div>
          </div>
          <div className="mt-3">
            <div className="flex justify-between text-[11px] text-purple-100 mb-1">
              <span>{t("onb.slide3BudgetUsed")}</span>
              <span className="font-semibold">40%</span>
            </div>
            <div className="h-2 w-full rounded-full bg-white/20">
              <div className="h-2 w-[40%] rounded-full bg-[#10B981]" />
            </div>
          </div>
        </div>
      ),
    },
  ];

  return (
    <div className="min-h-screen bg-[var(--bg)] flex flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-md space-y-4">
        {/* Language Toggle always visible on entry */}
        <div className="flex justify-end">
          <LanguageToggle size="md" />
        </div>

        {stage === "welcome" && (
          <Card padding="lg" className="text-center">
            <div className="mx-auto mb-5 h-44 w-44 overflow-hidden rounded-[32px] bg-white shadow-sm flex items-center justify-center p-2">
              <img
                src="/images/buddy-mascot.jpg"
                alt="Budget Buddy Mascot"
                className="h-full w-full object-contain"
              />
            </div>
            <h1 className="font-display text-3xl font-bold tracking-tight text-[var(--text)]">
              Budget <span className="text-[#10B981]">Buddy</span>
            </h1>
            <p className="mt-2 text-sm text-[var(--muted)]">{t("app.tagline")}</p>
            <p className="mt-3 text-xs text-[var(--muted)] max-w-xs mx-auto leading-relaxed">
              {t("onb.welcomeDesc")}
            </p>

            <div className="mt-7 space-y-3">
              <Button fullWidth size="lg" onClick={() => setStage("first_time")}>
                {t("onb.getStarted")}
                <ArrowRight className="h-4 w-4" />
              </Button>
              <Button
                fullWidth
                size="lg"
                variant="success"
                onClick={() => loadDemoData({ tutorialPreference: "hint" })}
              >
                <Sparkles className="h-4 w-4" />
                {t("onb.tryDemo")}
              </Button>
              <Button fullWidth variant="outline" onClick={() => setStage("auth")}>
                {t("onb.signIn")}
              </Button>
            </div>
            <p className="mt-5 text-[11px] text-[var(--muted)]">{t("onb.footerNote")}</p>
            <p className="mt-2 text-[11px] text-[var(--muted)]">
              <Link href="/privacy" className="underline hover:text-[var(--text)]">
                {t("auth.privacyPolicy")}
              </Link>{" "}
              ·{" "}
              <Link href="/terms" className="underline hover:text-[var(--text)]">
                {t("auth.termsOfService")}
              </Link>
            </p>
          </Card>
        )}

        {stage === "first_time" && (
          <Card padding="lg" className="text-center">
            <button
              type="button"
              onClick={() => setStage("welcome")}
              className="mb-4 block text-xs font-semibold text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
            >
              ← {t("common.back")}
            </button>
            <div className="mx-auto mb-4 h-28 w-28 overflow-hidden rounded-3xl bg-white shadow-sm flex items-center justify-center p-1.5">
              <img
                src="/images/buddy-mascot.jpg"
                alt="Budget Buddy"
                className="h-full w-full object-contain"
              />
            </div>
            <h2 className="font-display text-2xl font-bold text-[var(--text)]">
              {t("onb.firstTimeTitle")}
            </h2>
            <p className="mt-2.5 text-sm text-[var(--muted)] leading-relaxed">
              {t("onb.firstTimeDesc")}
            </p>
            <div className="mt-7 space-y-3">
              <Button
                fullWidth
                size="lg"
                onClick={() => setStage("tutorial_ask")}
              >
                {t("onb.firstTimeYes")}
                <ArrowRight className="h-4 w-4" />
              </Button>
              <Button
                fullWidth
                size="lg"
                variant="outline"
                onClick={() => {
                  setTutorialPref("hint");
                  setStage("auth");
                }}
              >
                {t("onb.firstTimeNo")}
              </Button>
            </div>
          </Card>
        )}

        {stage === "tutorial_ask" && (
          <Card padding="lg" className="text-center">
            <button
              type="button"
              onClick={() => setStage("first_time")}
              className="mb-4 block text-xs font-semibold text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
            >
              ← {t("common.back")}
            </button>
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-3xl bg-purple-100 text-[#6D28D9] dark:bg-purple-500/20 dark:text-purple-300">
              <HelpCircle className="h-8 w-8" />
            </div>
            <h2 className="font-display text-2xl font-bold text-[var(--text)]">
              {t("onb.tutorialAskTitle")}
            </h2>
            <p className="mt-2.5 text-sm text-[var(--muted)] leading-relaxed">
              {t("onb.tutorialAskDesc")}
            </p>
            <div className="mt-7 space-y-3">
              <Button
                fullWidth
                size="lg"
                variant="success"
                onClick={() => {
                  setTutorialPref("auto");
                  setSlideIdx(0);
                  setStage("slides");
                }}
              >
                {t("onb.tutorialAskYes")}
                <ArrowRight className="h-4 w-4" />
              </Button>
              <Button
                fullWidth
                size="lg"
                variant="outline"
                onClick={() => {
                  setTutorialPref("hint");
                  setStage("tutorial_hint");
                }}
              >
                {t("onb.tutorialAskNo")}
              </Button>
            </div>
          </Card>
        )}

        {stage === "tutorial_hint" && (
          <Card padding="lg" className="text-center">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-3xl bg-emerald-100 text-[#10B981] dark:bg-emerald-500/20 dark:text-emerald-300">
              <Sparkles className="h-8 w-8" />
            </div>
            <h2 className="font-display text-2xl font-bold text-[var(--text)]">
              {t("onb.tutorialHintTitle")}
            </h2>
            <p className="mt-2.5 text-sm text-[var(--muted)] leading-relaxed">
              {t("onb.tutorialHintDesc")}
            </p>

            {/* Visual preview of where the Tutorial button lives */}
            <div className="mt-6 rounded-2xl border border-dashed border-[#6D28D9]/50 bg-purple-50/50 dark:bg-purple-500/10 p-4">
              <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-[#6D28D9] bg-[var(--card)] px-4 py-2 text-xs font-bold text-[#6D28D9] dark:text-purple-300 shadow-md ring-4 ring-purple-500/15">
                <HelpCircle className="h-4 w-4" />
                {t("common.tutorial")}
              </div>
              <p className="mt-2.5 text-[11px] font-medium text-[var(--muted)]">
                {t("onb.tutorialHintLabel")}
              </p>
            </div>

            <div className="mt-7">
              <Button
                fullWidth
                size="lg"
                onClick={() => {
                  setSlideIdx(0);
                  setStage("slides");
                }}
              >
                {t("onb.tutorialHintCta")}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </Card>
        )}

        {stage === "slides" && (
          <Card padding="lg" className="text-center">
            <div className="flex items-center justify-between mb-6">
              <div className="flex gap-1.5">
                {slides.map((_, i) => (
                  <span
                    key={i}
                    className={cn(
                      "h-2 rounded-full transition-all",
                      i === slideIdx ? "w-6 bg-[#6D28D9]" : "w-2 bg-[var(--border)]"
                    )}
                  />
                ))}
              </div>
              <button
                type="button"
                onClick={() => setStage("setup")}
                className="text-xs font-semibold text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
              >
                {t("common.skip")}
              </button>
            </div>

            <div className="py-6 min-h-[210px] flex items-center justify-center">
              {slides[slideIdx].visual}
            </div>

            <h2 className="font-display text-2xl font-bold text-[var(--text)]">
              {slides[slideIdx].title}
            </h2>
            <p className="mt-2.5 text-sm text-[var(--muted)] leading-relaxed">
              {slides[slideIdx].message}
            </p>

            <div className="mt-8 flex items-center gap-3">
              {slideIdx > 0 && (
                <Button variant="secondary" onClick={() => setSlideIdx((s) => s - 1)}>
                  {t("common.back")}
                </Button>
              )}
              <Button
                fullWidth
                onClick={() =>
                  slideIdx < slides.length - 1
                    ? setSlideIdx((s) => s + 1)
                    : setStage("setup")
                }
              >
                {slideIdx < slides.length - 1 ? t("common.next") : t("onb.setUpMyBudget")}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </Card>
        )}

        {stage === "auth" && (
          <Card padding="lg">
            <div className="flex items-center justify-between mb-4">
              <button
                type="button"
                onClick={() => setStage("welcome")}
                className="text-xs font-semibold text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
              >
                ← {t("common.back")}
              </button>
              <span className="text-xs font-semibold text-[#6D28D9]">
                {authMode === "login"
                  ? t("onb.signIn")
                  : authMode === "register"
                    ? t("onb.authCreateAccount")
                    : t("onb.authResetPassword")}
              </span>
            </div>

            <h2 className="font-display text-xl font-bold text-[var(--text)]">
              {authMode === "login"
                ? t("onb.authWelcomeBack")
                : authMode === "register"
                  ? t("onb.authSaveJourney")
                  : t("onb.authForgotTitle")}
            </h2>
            <p className="text-xs text-[var(--muted)] mt-1 mb-5">{t("onb.authSubtitle")}</p>

            <form onSubmit={handleEmailAuth} className="space-y-3.5">
              {authMode === "register" && (
                <Input
                  label={t("onb.authDisplayName")}
                  id="auth-name"
                  placeholder="Alex"
                  value={authName}
                  onChange={(e) => setAuthName(e.target.value)}
                />
              )}
              <Input
                label={t("onb.authEmail")}
                id="auth-email"
                type="email"
                required
                placeholder="you@example.com"
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
              />
              {authMode !== "forgot" && (
                <Input
                  label={
                    authMode === "register" ? t("auth.passwordMin") : t("onb.authPassword")
                  }
                  id="auth-password"
                  type="password"
                  minLength={authMode === "register" ? 6 : undefined}
                  required
                  placeholder="••••••••"
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                />
              )}
              {authError && (
                <p className="rounded-xl bg-red-50 dark:bg-red-500/10 p-3 text-xs font-medium text-red-600 dark:text-red-300 break-words">
                  {authError}
                </p>
              )}
              {authMessage && (
                <p className="rounded-xl bg-emerald-50 dark:bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300 break-words">
                  {authMessage}
                </p>
              )}
              <Button fullWidth type="submit" disabled={authLoading}>
                {authLoading
                  ? t("auth.working")
                  : authMode === "login"
                    ? t("onb.signIn")
                    : authMode === "register"
                      ? t("onb.authCreateAccount")
                      : t("onb.authSendReset")}
              </Button>
            </form>

            {authMode !== "forgot" && (
              <>
                <div className="my-5 flex items-center gap-3 text-[11px] text-[var(--muted)]">
                  <span className="h-px flex-1 bg-[var(--border)]" />
                  {t("onb.authOrContinue")}
                  <span className="h-px flex-1 bg-[var(--border)]" />
                </div>
                <Button
                  fullWidth
                  variant="outline"
                  disabled={authLoading}
                  onClick={handleGoogleAuth}
                >
                  <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                    />
                  </svg>
                  {t("auth.continueGoogle")}
                </Button>
              </>
            )}

            {!firebaseReady && (
              <p className="mt-4 rounded-xl bg-blue-50 dark:bg-blue-500/10 px-3 py-2 text-[11px] text-blue-700 dark:text-blue-300 text-center break-words">
                {t("auth.localModeHint")}
              </p>
            )}

            <p className="mt-4 text-center text-[11px] text-[var(--muted)]">
              {t("auth.legalNote")}{" "}
              <Link href="/privacy" className="underline hover:text-[var(--text)]">
                {t("auth.privacyPolicy")}
              </Link>{" "}
              {t("auth.and")}{" "}
              <Link href="/terms" className="underline hover:text-[var(--text)]">
                {t("auth.termsOfService")}
              </Link>
            </p>

            <div className="mt-5 flex flex-col items-center gap-2 text-xs">
              <div className="flex gap-3">
                {authMode !== "login" && (
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode("login");
                      setAuthMessage(null);
                    }}
                    className="font-semibold text-[#6D28D9] cursor-pointer"
                  >
                    {t("onb.signIn")}
                  </button>
                )}
                {authMode !== "register" && (
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode("register");
                      setAuthMessage(null);
                    }}
                    className="font-semibold text-[#6D28D9] cursor-pointer"
                  >
                    {t("onb.authCreateAccount")}
                  </button>
                )}
                {authMode !== "forgot" && (
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode("forgot");
                      setAuthMessage(null);
                    }}
                    className="text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                  >
                    {t("onb.authForgotLink")}
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setStage("setup")}
                className="mt-1 font-medium text-[#10B981] hover:underline cursor-pointer"
              >
                {t("onb.authGuestInstead")}
              </button>
            </div>
          </Card>
        )}

        {stage === "setup" && (
          <Card padding="lg">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-xl font-bold text-[var(--text)]">
                {t("onb.setupTitle")}
              </h2>
              <button
                type="button"
                onClick={() =>
                  startAsGuest({ baseCurrency, tutorialPreference: tutorialPref })
                }
                className="text-xs font-semibold text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
              >
                {t("onb.setupSkip")}
              </button>
            </div>
            <p className="text-xs text-[var(--muted)] mb-5">{t("onb.setupSubtitle")}</p>

            <div className="space-y-5">
              <Input
                label={t("onb.setupNameLabel")}
                id="setup-name"
                placeholder="Alex"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
              />

              <div>
                <p className="text-sm font-medium text-[var(--text)] mb-2">
                  {t("onb.setupBaseCurrency")}
                </p>
                <div className="grid grid-cols-2 gap-3">
                  {(["HNL", "USD"] as Currency[]).map((cur) => (
                    <button
                      key={cur}
                      type="button"
                      onClick={() => setBaseCurrency(cur)}
                      className={cn(
                        "flex min-h-[54px] flex-col items-start justify-center rounded-2xl border px-4 py-2 text-left transition-all cursor-pointer",
                        baseCurrency === cur
                          ? "border-[#6D28D9] bg-purple-50 dark:bg-purple-500/15"
                          : "border-[var(--border)] bg-[var(--card)]"
                      )}
                    >
                      <span className="font-display text-sm font-bold text-[var(--text)]">
                        {cur} {cur === "HNL" ? "(L.)" : "($)"}
                      </span>
                      <span className="text-[11px] text-[var(--muted)]">
                        {cur === "HNL" ? t("onb.setupHnlDesc") : t("onb.setupUsdDesc")}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-sm font-medium text-[var(--text)] mb-2">
                  {t("onb.setupRecurring")}
                </p>
                <div className="flex flex-wrap gap-2">
                  {COMMON_RECURRING_PRESETS.map((preset) => {
                    const active = selectedPresets.includes(preset.name);
                    return (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() => togglePreset(preset.name)}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                          active
                            ? "border-[#6D28D9] bg-[#6D28D9] text-white"
                            : "border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text)]"
                        )}
                      >
                        {active && <Check className="h-3 w-3" />}
                        {translateRecurringPresetName(preset.name, language)}
                      </button>
                    );
                  })}
                </div>

                {customList.length > 0 && (
                  <div className="mt-2.5 space-y-1.5">
                    {customList.map((c, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between rounded-xl bg-[var(--surface-subtle)] px-3 py-2 text-xs"
                      >
                        <span className="font-medium">{c.name}</span>
                        <span className="tabular-nums text-[var(--muted)]">
                          {formatCurrency(c.amount, baseCurrency)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="mt-3 flex gap-2">
                  <input
                    type="text"
                    placeholder={t("onb.setupCustomPlaceholder")}
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    className="flex-1 min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 text-xs focus:border-[#6D28D9] focus:outline-none"
                  />
                  <input
                    type="number"
                    placeholder={t("common.amount")}
                    value={customAmount}
                    onChange={(e) => setCustomAmount(e.target.value)}
                    className="w-24 min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 text-xs focus:border-[#6D28D9] focus:outline-none"
                  />
                  <Button type="button" size="sm" variant="secondary" onClick={addCustomRecurring}>
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              <div className="pt-2 space-y-2.5">
                <Button fullWidth size="lg" onClick={finishSetup}>
                  {t("onb.setupStartGuest")}
                </Button>
                <Button
                  fullWidth
                  variant="ghost"
                  size="sm"
                  onClick={() => loadDemoData({ tutorialPreference: tutorialPref })}
                >
                  {t("onb.setupOrDemo")}
                </Button>
              </div>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
