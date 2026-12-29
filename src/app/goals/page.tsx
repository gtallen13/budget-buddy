"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Archive,
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  Link2,
  Percent,
  Plus,
  RotateCcw,
  Sparkles,
  Target,
  Trash2,
} from "lucide-react";
import type { SavingsGoal, SavingsGoalEntryType } from "@/types/models";
import { useBudgetStore } from "@/store/useBudgetStore";
import { useTranslation } from "@/lib/i18n/useTranslation";
import {
  projectSavingsGoal,
  summarizeSavingsGoals,
} from "@/lib/engines/goalsEngine";
import {
  formatCurrency,
  formatShortMonthLabel,
  getExchangeRateForMonth,
} from "@/lib/engines/currency";
import { cn, formatShortDate } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { Tooltip } from "@/components/ui/Tooltip";
import { GoalFormModal } from "@/components/goals/GoalFormModal";
import { LogGoalActivityModal } from "@/components/goals/LogGoalActivityModal";

export default function GoalsPage() {
  const workspace = useBudgetStore((s) => s.workspace);
  const activeYear = useBudgetStore((s) => s.activeYear);
  const activeMonth = useBudgetStore((s) => s.activeMonth);
  const updateSavingsGoal = useBudgetStore((s) => s.updateSavingsGoal);
  const deleteSavingsGoal = useBudgetStore((s) => s.deleteSavingsGoal);
  const deleteGoalEntry = useBudgetStore((s) => s.deleteGoalEntry);
  const { language, t } = useTranslation();

  const [formOpen, setFormOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<SavingsGoal | null>(null);
  const [activityOpen, setActivityOpen] = useState(false);
  const [activityGoal, setActivityGoal] = useState<SavingsGoal | null>(null);
  const [activityDefaultType, setActivityDefaultType] =
    useState<SavingsGoalEntryType>("deposit");
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);

  if (!workspace) return null;

  const baseCurrency = workspace.user.baseCurrency;
  const activeRate = getExchangeRateForMonth(
    workspace.monthlyExchangeRates,
    activeYear,
    activeMonth
  );
  const goals = workspace.savingsGoals ?? [];
  const entries = workspace.savingsGoalEntries ?? [];

  const summary = summarizeSavingsGoals({
    goals,
    baseCurrency,
    usdToHnl: activeRate,
  });

  const activeGoals = goals.filter((g) => g.status === "active");
  const completedGoals = goals.filter((g) => g.status === "completed");
  const archivedGoals = goals.filter((g) => g.status === "archived");

  const openCreate = () => {
    setEditingGoal(null);
    setFormOpen(true);
  };

  const openEdit = (goal: SavingsGoal) => {
    setEditingGoal(goal);
    setFormOpen(true);
  };

  const openActivity = (goal: SavingsGoal, type: SavingsGoalEntryType) => {
    setActivityGoal(goal);
    setActivityDefaultType(type);
    setActivityOpen(true);
  };

  const freqLabel = (freq?: SavingsGoal["frequency"]) =>
    freq === "weekly"
      ? t("goals.freqWeekly")
      : freq === "biweekly"
        ? t("goals.freqBiweekly")
        : t("goals.freqMonthly");

  const renderGoalCard = (goal: SavingsGoal) => {
    const proj = projectSavingsGoal(goal);
    const goalEntries = entries
      .filter((e) => e.goalId === goal.id)
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
    const historyOpen = expandedHistoryId === goal.id;
    const clampedPct = Math.min(100, Math.max(0, proj.progressPct));
    const isCompleted = goal.status === "completed";
    const isArchived = goal.status === "archived";

    return (
      <Card
        key={goal.id}
        className={cn(
          "space-y-4 transition-all",
          isCompleted && "border-emerald-300 dark:border-emerald-500/40",
          isArchived && "opacity-80"
        )}
      >
        {/* Top Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <CategoryIcon icon={goal.icon} color={goal.color} size="lg" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-base sm:text-lg font-bold text-[var(--text)] truncate">
                  {goal.name}
                </h2>
                <Badge variant="neutral">{goal.currency}</Badge>
                {isCompleted && (
                  <Badge variant="green">
                    <CheckCircle2 className="h-3 w-3" />
                    {t("goals.statusCompleted")}
                  </Badge>
                )}
                {isArchived && <Badge variant="neutral">{t("common.archived")}</Badge>}
                {!isCompleted && !isArchived && proj.isOnTrack === true && (
                  <Badge variant="green">{t("goals.onTrackBadge")}</Badge>
                )}
                {!isCompleted && !isArchived && proj.isOnTrack === false && (
                  <Badge variant="amber">{t("goals.behindPaceBadge")}</Badge>
                )}
              </div>
              {goal.notes && (
                <p className="text-xs text-[var(--muted)] mt-0.5 line-clamp-2">{goal.notes}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <Tooltip text={t("common.edit")}>
              <button
                type="button"
                aria-label={t("common.edit")}
                onClick={() => openEdit(goal)}
                className="flex h-8 w-8 items-center justify-center rounded-xl text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)] cursor-pointer"
              >
                <Edit3 className="h-4 w-4" />
              </button>
            </Tooltip>
            {isArchived ? (
              <Tooltip text={t("common.restore")}>
                <button
                  type="button"
                  aria-label={t("common.restore")}
                  onClick={() => void updateSavingsGoal(goal.id, { status: "active" })}
                  className="flex h-8 w-8 items-center justify-center rounded-xl text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[#10B981] cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              </Tooltip>
            ) : (
              <Tooltip text={t("common.archive")}>
                <button
                  type="button"
                  aria-label={t("common.archive")}
                  onClick={() => void updateSavingsGoal(goal.id, { status: "archived" })}
                  className="flex h-8 w-8 items-center justify-center rounded-xl text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)] cursor-pointer"
                >
                  <Archive className="h-4 w-4" />
                </button>
              </Tooltip>
            )}
            <Tooltip text={t("common.delete")}>
              <button
                type="button"
                aria-label={t("common.delete")}
                onClick={() => void deleteSavingsGoal(goal.id)}
                className="flex h-8 w-8 items-center justify-center rounded-xl text-[var(--muted)] hover:bg-red-50 hover:text-[#EF4444] dark:hover:bg-red-500/15 cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </Tooltip>
          </div>
        </div>

        {/* Saved vs Target + Progress Bar */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2 tabular-nums">
            <div>
              <span className="font-display text-2xl font-bold text-[#10B981]">
                {formatCurrency(goal.currentBalance, goal.currency)}
              </span>
              <span className="text-xs text-[var(--muted)] ml-1.5">
                / {formatCurrency(goal.targetAmount, goal.currency)}
              </span>
            </div>
            <span className="font-display text-sm font-bold text-[var(--text)]">
              {Math.round(proj.progressPct)}%
            </span>
          </div>
          <div className="h-3 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${clampedPct}%`,
                backgroundColor: isCompleted ? "#10B981" : goal.color || "#10B981",
              }}
            />
          </div>
          {!proj.isReached && (
            <p className="text-xs text-[var(--muted)] tabular-nums">
              {t("goals.remainingToTarget", {
                amount: formatCurrency(proj.remainingAmount, goal.currency),
              })}
            </p>
          )}
        </div>

        {/* Plan Metadata Chips */}
        <div className="flex flex-wrap gap-2 text-[11px]">
          {goal.contributionAmount && goal.contributionAmount > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-subtle)] px-2.5 py-1 font-semibold text-[var(--text)] tabular-nums">
              <Sparkles className="h-3 w-3 text-[#6D28D9] dark:text-purple-300" />
              {formatCurrency(goal.contributionAmount, goal.currency)} /{" "}
              {freqLabel(goal.frequency).toLowerCase()}
            </span>
          )}
          {goal.targetDate && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-subtle)] px-2.5 py-1 font-medium text-[var(--muted)] tabular-nums">
              <Calendar className="h-3 w-3" />
              {t("goals.targetDateChip", { date: formatShortDate(goal.targetDate, language) })}
            </span>
          )}
          {goal.annualInterestRate > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 px-2.5 py-1 font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
              <Percent className="h-3 w-3" />
              {goal.annualInterestRate}% {t("goals.aprShort")}
              {proj.estimatedInterestEarned > 0 &&
                ` (+${formatCurrency(proj.estimatedInterestEarned, goal.currency)})`}
            </span>
          )}
          {!proj.isReached && proj.projectedYear && proj.projectedMonth && (
            <span className="inline-flex items-center gap-1 rounded-full bg-purple-50 dark:bg-purple-500/15 px-2.5 py-1 font-semibold text-[#6D28D9] dark:text-purple-200 tabular-nums">
              {t("goals.estDateChip", {
                date: formatShortMonthLabel(proj.projectedYear, proj.projectedMonth, language),
              })}
            </span>
          )}
        </div>

        {/* Recommended pace hint when target date is set and behind pace */}
        {!proj.isReached &&
          !isArchived &&
          proj.recommendedPerPeriod !== null &&
          proj.recommendedPerPeriod > 0 &&
          proj.isOnTrack === false && (
            <p className="rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 px-3 py-2 text-[11px] font-medium text-amber-800 dark:text-amber-200 tabular-nums">
              {t("goals.recommendedPaceHint", {
                amount: formatCurrency(proj.recommendedPerPeriod, goal.currency, {
                  showDecimals: proj.recommendedPerPeriod % 1 !== 0,
                }),
                freq: freqLabel(goal.frequency).toLowerCase(),
              })}
            </p>
          )}

        {/* Action Buttons */}
        {!isArchived && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button
              size="sm"
              variant="success"
              onClick={() => openActivity(goal, "deposit")}
            >
              <ArrowDownLeft className="h-4 w-4" />
              {t("goals.depositBtn")}
            </Button>
            {goal.currentBalance > 0 && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => openActivity(goal, "withdrawal")}
              >
                <ArrowUpRight className="h-4 w-4" />
                {t("goals.withdrawBtn")}
              </Button>
            )}
            {isCompleted && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => void updateSavingsGoal(goal.id, { status: "active" })}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {t("goals.reopenBtn")}
              </Button>
            )}
            {goalEntries.length > 0 && (
              <button
                type="button"
                onClick={() => setExpandedHistoryId(historyOpen ? null : goal.id)}
                className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
              >
                {t("goals.historyCount", { count: goalEntries.length })}
                {historyOpen ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
            )}
          </div>
        )}

        {/* Expandable Deposit / Withdrawal History */}
        {historyOpen && goalEntries.length > 0 && (
          <div className="border-t border-[var(--border)] pt-3 space-y-2">
            {goalEntries.slice(0, 15).map((entry) => {
              const isDep = entry.type === "deposit";
              return (
                <div
                  key={entry.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-[var(--surface-subtle)]/60 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={cn(
                          "font-bold",
                          isDep ? "text-[#10B981]" : "text-[#6D28D9] dark:text-purple-300"
                        )}
                      >
                        {isDep ? t("goals.depositTag") : t("goals.withdrawalTag")}
                      </span>
                      <span className="text-[var(--muted)]">
                        · {formatShortDate(entry.date, language)}
                      </span>
                      {entry.linkedTransactionId && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100/80 dark:bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                          <Link2 className="h-2.5 w-2.5" />
                          {t("goals.linkedBadge")}
                        </span>
                      )}
                    </div>
                    {entry.notes && (
                      <p className="text-[11px] text-[var(--muted)] truncate mt-0.5">
                        {entry.notes}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={cn(
                        "font-semibold tabular-nums",
                        isDep ? "text-[#10B981]" : "text-[var(--text)]"
                      )}
                    >
                      {isDep ? "+" : "−"}
                      {formatCurrency(entry.amountAppliedToGoal, goal.currency)}
                    </span>
                    <button
                      type="button"
                      aria-label={t("common.delete")}
                      onClick={() => void deleteGoalEntry(entry.id)}
                      className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-red-50 hover:text-[#EF4444] dark:hover:bg-red-500/15 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    );
  };

  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      <div className="space-y-1.5">
        <Tooltip text={t("btip.backTools")} className="lg:hidden">
          <Link
            href="/tools"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#6D28D9] dark:text-purple-300 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {t("nav.tools")}
          </Link>
        </Tooltip>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold text-[var(--text)]">
              {t("goals.title")}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--muted)] mt-0.5">
              {t("goals.subtitle")}
            </p>
          </div>
          <Button size="sm" variant="success" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            {t("goals.newBtn")}
          </Button>
        </div>
      </div>

      {/* Hero Summary Card */}
      <Card padding="none" className="overflow-hidden">
        <div className="bg-gradient-to-r from-[#10B981] to-teal-600 px-6 py-5 text-white">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-emerald-100">{t("goals.heroTotalSaved")}</p>
              <p className="mt-1 font-display text-3xl sm:text-4xl font-bold tabular-nums">
                {formatCurrency(summary.totalSavedBase, baseCurrency)}
              </p>
              {summary.totalTargetBase > 0 && (
                <p className="mt-1 text-xs text-emerald-100 tabular-nums">
                  {t("goals.heroOfTarget", {
                    target: formatCurrency(summary.totalTargetBase, baseCurrency),
                    pct: Math.round(summary.overallProgressPct),
                  })}
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-xs font-semibold">
                <Target className="h-3.5 w-3.5" />
                {t("goals.heroActiveCount", { count: summary.activeCount })}
              </span>
              {summary.completedCount > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-xs font-semibold">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {t("goals.heroCompletedCount", { count: summary.completedCount })}
                </span>
              )}
            </div>
          </div>

          {summary.totalTargetBase > 0 && (
            <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-white/25">
              <div
                className="h-full rounded-full bg-white transition-all duration-500"
                style={{ width: `${Math.min(100, Math.max(0, summary.overallProgressPct))}%` }}
              />
            </div>
          )}
        </div>
      </Card>

      {goals.length === 0 ? (
        <EmptyState
          icon={<Target className="h-7 w-7" />}
          title={t("goals.emptyTitle")}
          description={t("goals.emptyDesc")}
          action={
            <Button variant="success" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              {t("goals.emptyBtn")}
            </Button>
          }
        />
      ) : (
        <div className="space-y-6">
          {activeGoals.length > 0 && (
            <div className="space-y-3">
              <h2 className="font-display text-sm font-bold uppercase tracking-wider text-[var(--muted)] px-1">
                {t("goals.sectionActive", { count: activeGoals.length })}
              </h2>
              <div className="grid grid-cols-1 gap-4">{activeGoals.map(renderGoalCard)}</div>
            </div>
          )}

          {completedGoals.length > 0 && (
            <div className="space-y-3">
              <h2 className="font-display text-sm font-bold uppercase tracking-wider text-[#10B981] px-1">
                {t("goals.sectionCompleted", { count: completedGoals.length })}
              </h2>
              <div className="grid grid-cols-1 gap-4">{completedGoals.map(renderGoalCard)}</div>
            </div>
          )}

          {archivedGoals.length > 0 && (
            <div className="space-y-3">
              <h2 className="font-display text-sm font-bold uppercase tracking-wider text-[var(--muted)] px-1">
                {t("goals.sectionArchived", { count: archivedGoals.length })}
              </h2>
              <div className="grid grid-cols-1 gap-4">{archivedGoals.map(renderGoalCard)}</div>
            </div>
          )}
        </div>
      )}

      <GoalFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        editingGoal={editingGoal}
      />
      <LogGoalActivityModal
        open={activityOpen}
        onClose={() => setActivityOpen(false)}
        goal={activityGoal}
        defaultType={activityDefaultType}
      />
    </div>
  );
}
