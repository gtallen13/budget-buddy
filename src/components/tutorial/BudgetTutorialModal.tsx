"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Home,
  LayoutGrid,
  List,
  PieChart,
  Snowflake,
  User,
  X,
} from "lucide-react";
import { useBudgetStore } from "@/store/useBudgetStore";
import { useTranslation } from "@/lib/i18n/useTranslation";
import type { TranslationKey } from "@/lib/i18n/translations";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Tooltip } from "@/components/ui/Tooltip";

interface TourStepConfig {
  route: string;
  target: string;
  screenKey: TranslationKey;
  screenIcon: typeof Home;
  titleKey: TranslationKey;
  bodyKey: TranslationKey;
}

const TOUR_STEPS: TourStepConfig[] = [
  {
    route: "/",
    target: "dashboard-overview",
    screenKey: "nav.home",
    screenIcon: Home,
    titleKey: "tut.step1Title",
    bodyKey: "tut.step1Body",
  },
  {
    route: "/",
    target: "add-button",
    screenKey: "nav.home",
    screenIcon: Home,
    titleKey: "tut.step2Title",
    bodyKey: "tut.step2Body",
  },
  {
    route: "/budget",
    target: "budget-controls",
    screenKey: "nav.budget",
    screenIcon: PieChart,
    titleKey: "tut.step3Title",
    bodyKey: "tut.step3Body",
  },
  {
    route: "/transactions",
    target: "transactions-section",
    screenKey: "nav.transactions",
    screenIcon: List,
    titleKey: "tut.step4Title",
    bodyKey: "tut.step4Body",
  },
  {
    route: "/tools",
    target: "tools-hub",
    screenKey: "nav.tools",
    screenIcon: LayoutGrid,
    titleKey: "tut.stepToolsTitle",
    bodyKey: "tut.stepToolsBody",
  },
  {
    route: "/debt",
    target: "debt-section",
    screenKey: "nav.debtSnowball",
    screenIcon: Snowflake,
    titleKey: "tut.stepDebtTitle",
    bodyKey: "tut.stepDebtBody",
  },
  {
    route: "/reports",
    target: "reports-section",
    screenKey: "nav.reports",
    screenIcon: BarChart3,
    titleKey: "tut.step5Title",
    bodyKey: "tut.step5Body",
  },
  {
    route: "/profile",
    target: "profile-building-blocks",
    screenKey: "nav.profileSettings",
    screenIcon: User,
    titleKey: "tut.step6Title",
    bodyKey: "tut.step6Body",
  },
  {
    route: "/profile",
    target: "profile-recurring",
    screenKey: "nav.profileSettings",
    screenIcon: User,
    titleKey: "tut.step7Title",
    bodyKey: "tut.step7Body",
  },
];

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

function findVisibleTarget(targetName: string): HTMLElement | null {
  if (typeof document === "undefined") return null;
  const nodes = document.querySelectorAll<HTMLElement>(`[data-tour="${targetName}"]`);
  for (const el of nodes) {
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return el;
    }
  }
  return null;
}

export function BudgetTutorialModal() {
  const router = useRouter();
  const pathname = usePathname();
  const tutorialOpen = useBudgetStore((s) => s.tutorialOpen);
  const closeTutorial = useBudgetStore((s) => s.closeTutorial);
  const { t } = useTranslation();

  const [step, setStep] = useState(0);
  const [targetRect, setTargetRect] = useState<SpotlightRect | null>(null);
  const [placeTop, setPlaceTop] = useState(false);

  const currentStep = TOUR_STEPS[step] ?? TOUR_STEPS[0];

  useEffect(() => {
    if (tutorialOpen) {
      setStep(0);
    } else {
      setTargetRect(null);
    }
  }, [tutorialOpen]);

  // Escape key closes tour
  useEffect(() => {
    if (!tutorialOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeTutorial();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [tutorialOpen, closeTutorial]);

  // Navigate to the step's route if needed
  useEffect(() => {
    if (!tutorialOpen) return;
    if (pathname !== currentStep.route) {
      setTargetRect(null);
      router.push(currentStep.route);
    }
  }, [tutorialOpen, pathname, currentStep.route, router]);

  const measureTarget = useCallback((el: HTMLElement) => {
    const rect = el.getBoundingClientRect();
    const pad = 8;
    const top = Math.max(4, rect.top - pad);
    const left = Math.max(4, rect.left - pad);
    const width = Math.min(window.innerWidth - left - 4, rect.width + pad * 2);
    const height = Math.min(window.innerHeight - top - 4, rect.height + pad * 2);
    setTargetRect({ top, left, width, height });

    // Place coach card on the opposite half of the screen from the highlighted target
    const centerY = rect.top + rect.height / 2;
    setPlaceTop(centerY > window.innerHeight * 0.52);
  }, []);

  // Poll until target mounts after route change, scroll into view, and track resize/scroll
  useEffect(() => {
    if (!tutorialOpen || pathname !== currentStep.route) return;

    let attempts = 0;
    let activeEl: HTMLElement | null = null;
    let cancelled = false;

    const tryAttach = () => {
      if (cancelled) return;
      const el = findVisibleTarget(currentStep.target);
      if (el) {
        activeEl = el;
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        // Measure immediately and again shortly after smooth scroll settles
        measureTarget(el);
        window.setTimeout(() => {
          if (!cancelled && activeEl) measureTarget(activeEl);
        }, 320);
        return true;
      }
      return false;
    };

    const found = tryAttach();
    const interval = found
      ? null
      : window.setInterval(() => {
          attempts += 1;
          if (tryAttach() || attempts >= 24) {
            if (interval) window.clearInterval(interval);
          }
        }, 100);

    const onReposition = () => {
      if (activeEl) {
        measureTarget(activeEl);
      } else {
        const el = findVisibleTarget(currentStep.target);
        if (el) {
          activeEl = el;
          measureTarget(el);
        }
      }
    };

    window.addEventListener("resize", onReposition);
    window.addEventListener("scroll", onReposition, true);

    return () => {
      cancelled = true;
      if (interval) window.clearInterval(interval);
      window.removeEventListener("resize", onReposition);
      window.removeEventListener("scroll", onReposition, true);
    };
  }, [tutorialOpen, pathname, currentStep.route, currentStep.target, measureTarget]);

  if (!tutorialOpen) return null;

  const isLast = step === TOUR_STEPS.length - 1;
  const ScreenIcon = currentStep.screenIcon;

  const handleFinish = () => {
    closeTutorial();
    router.push("/");
  };

  return (
    <div
      className="fixed inset-0 z-50"
      role="dialog"
      aria-modal="true"
      aria-label={t("tut.headerTitle")}
    >
      {/* Dimmed backdrop / Spotlight cutout */}
      {targetRect ? (
        <>
          {/* Click blocker behind coach card */}
          <div className="fixed inset-0 z-50 bg-transparent" />
          <div
            className="pointer-events-none fixed z-[51] rounded-3xl border-2 border-[#A78BFA] ring-4 ring-purple-500/35 transition-all duration-300 ease-out"
            style={{
              top: targetRect.top,
              left: targetRect.left,
              width: targetRect.width,
              height: targetRect.height,
              boxShadow: "0 0 0 9999px rgba(15, 23, 42, 0.62)",
            }}
          />
        </>
      ) : (
        <div className="fixed inset-0 z-[51] bg-slate-950/60 backdrop-blur-[1px] transition-opacity" />
      )}

      {/* Floating Friendly Coach Card */}
      <div
        className={cn(
          "fixed left-1/2 z-[60] w-[calc(100%-24px)] max-w-md -translate-x-1/2 rounded-[26px] border border-[var(--border)] bg-[var(--card)] p-4 sm:p-5 shadow-2xl transition-all duration-300 overflow-x-hidden",
          placeTop ? "top-20" : "bottom-4 sm:bottom-6"
        )}
      >
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 shrink-0 overflow-hidden rounded-xl bg-white border border-slate-100 shadow-sm p-0.5">
              <img
                src="/images/buddy-mascot.jpg"
                alt="Budget Buddy"
                className="h-full w-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <p className="font-display text-xs font-bold text-[#6D28D9] dark:text-purple-300 truncate">
                {t("tut.headerTitle")}
              </p>
              <p className="text-[11px] font-medium text-[var(--muted)]">
                {t("tut.stepCounter", { current: step + 1, total: TOUR_STEPS.length })}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <Tooltip text={t("tut.exitTour")}>
              <button
                type="button"
                onClick={closeTutorial}
                aria-label={t("tut.exitTour")}
                className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </Tooltip>
          </div>
        </div>

        {/* Progress Dots / Bar */}
        <div className="flex gap-1 mb-3.5">
          {TOUR_STEPS.map((_, i) => (
            <span
              key={i}
              className={cn(
                "h-1.5 flex-1 rounded-full transition-colors",
                i <= step ? "bg-[#6D28D9]" : "bg-[var(--surface-subtle)]"
              )}
            />
          ))}
        </div>

        <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-purple-100 dark:bg-purple-500/20 px-3 py-1 text-xs font-bold text-[#6D28D9] dark:text-purple-200">
          <ScreenIcon className="h-3.5 w-3.5 shrink-0" />
          {t("tut.screenLabel", { screen: t(currentStep.screenKey) })}
        </div>

        <h3 className="font-display text-lg font-bold leading-snug text-[var(--text)] break-words">
          {t(currentStep.titleKey)}
        </h3>
        <p className="mt-1.5 text-sm text-[var(--muted)] leading-relaxed break-words">
          {t(currentStep.bodyKey)}
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-[var(--border)]">
          {step === 0 ? (
            <button
              type="button"
              onClick={closeTutorial}
              title={t("tut.exitTour")}
              className="px-2 py-1 text-xs font-semibold text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
            >
              {t("tut.exitTour")}
            </button>
          ) : (
            <Button
              variant="secondary"
              size="sm"
              tooltip={t("btip.tourPrev")}
              onClick={() => setStep((s) => s - 1)}
            >
              {t("common.back")}
            </Button>
          )}

          {isLast ? (
            <Button
              variant="success"
              size="sm"
              tooltip={t("btip.tourFinish")}
              onClick={handleFinish}
            >
              <CheckCircle2 className="h-4 w-4" />
              {t("tut.finishTour")}
            </Button>
          ) : (
            <Button
              size="sm"
              tooltip={t("btip.tourNext")}
              onClick={() => setStep((s) => s + 1)}
            >
              {t("common.next")}
              <ArrowRight className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
