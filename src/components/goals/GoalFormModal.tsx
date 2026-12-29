"use client";

import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import type {
  Currency,
  SavingsGoal,
  SavingsGoalFrequency,
  SavingsGoalTemplate,
} from "@/types/models";
import { useBudgetStore } from "@/store/useBudgetStore";
import { useTranslation } from "@/lib/i18n/useTranslation";
import { translateCategoryName } from "@/lib/i18n/translations";
import { isSavingsCategory, isUnallocatedCategory } from "@/lib/engines/budgetEngine";
import {
  SAVINGS_GOAL_TEMPLATES,
  getDefaultSavingsCategoryId,
  projectSavingsGoal,
} from "@/lib/engines/goalsEngine";
import { formatCurrency, formatShortMonthLabel } from "@/lib/engines/currency";
import { cn, round2 } from "@/lib/utils";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Input, Select, Textarea } from "@/components/ui/FormFields";
import { AmountMathInput } from "@/components/ui/AmountMathInput";
import {
  CATEGORY_COLOR_CHOICES,
  CATEGORY_ICON_CHOICES,
  CategoryIcon,
} from "@/components/ui/CategoryIcon";

interface GoalFormModalProps {
  open: boolean;
  onClose: () => void;
  editingGoal: SavingsGoal | null;
}

export function GoalFormModal({ open, onClose, editingGoal }: GoalFormModalProps) {
  const workspace = useBudgetStore((s) => s.workspace);
  const addSavingsGoal = useBudgetStore((s) => s.addSavingsGoal);
  const updateSavingsGoal = useBudgetStore((s) => s.updateSavingsGoal);
  const { language, t } = useTranslation();

  const [template, setTemplate] = useState<SavingsGoalTemplate>("emergency_fund");
  const [name, setName] = useState("");
  const [icon, setIcon] = useState("shield-check");
  const [color, setColor] = useState("#10B981");
  const [currency, setCurrency] = useState<Currency>("HNL");
  const [targetAmount, setTargetAmount] = useState(0);
  const [currentBalance, setCurrentBalance] = useState(0);
  const [targetDate, setTargetDate] = useState("");
  const [frequency, setFrequency] = useState<SavingsGoalFrequency>("monthly");
  const [contributionAmount, setContributionAmount] = useState(0);
  const [annualInterestRate, setAnnualInterestRate] = useState("0");
  const [categoryId, setCategoryId] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !workspace) return;
    setError(null);
    if (editingGoal) {
      setTemplate(editingGoal.template ?? "custom");
      setName(editingGoal.name);
      setIcon(editingGoal.icon);
      setColor(editingGoal.color);
      setCurrency(editingGoal.currency);
      setTargetAmount(editingGoal.targetAmount);
      setCurrentBalance(editingGoal.currentBalance);
      setTargetDate(editingGoal.targetDate ?? "");
      setFrequency(editingGoal.frequency ?? "monthly");
      setContributionAmount(editingGoal.contributionAmount ?? 0);
      setAnnualInterestRate(String(editingGoal.annualInterestRate ?? 0));
      setCategoryId(editingGoal.categoryId ?? getDefaultSavingsCategoryId(workspace.categories) ?? "");
      setNotes(editingGoal.notes ?? "");
    } else {
      const defaultTpl = SAVINGS_GOAL_TEMPLATES[0];
      setTemplate(defaultTpl.key);
      setName("");
      setIcon(defaultTpl.icon);
      setColor(defaultTpl.color);
      setCurrency(workspace.user.baseCurrency);
      setTargetAmount(0);
      setCurrentBalance(0);
      setTargetDate("");
      setFrequency("monthly");
      setContributionAmount(0);
      setAnnualInterestRate("0");
      setCategoryId(getDefaultSavingsCategoryId(workspace.categories) ?? "");
      setNotes("");
    }
  }, [open, editingGoal, workspace]);

  if (!workspace || !open) return null;

  const savingsCategories = workspace.categories.filter(
    (c) => !c.archived && !isUnallocatedCategory(c) && isSavingsCategory(c)
  );

  const parsedRate = Math.max(0, Math.min(100, Number(annualInterestRate) || 0));
  const preview = projectSavingsGoal({
    targetAmount,
    currentBalance,
    targetDate: targetDate || undefined,
    contributionAmount: contributionAmount > 0 ? contributionAmount : undefined,
    frequency,
    annualInterestRate: parsedRate,
  });

  const selectTemplate = (key: SavingsGoalTemplate) => {
    const tpl = SAVINGS_GOAL_TEMPLATES.find((item) => item.key === key);
    if (!tpl) return;
    setTemplate(tpl.key);
    setIcon(tpl.icon);
    setColor(tpl.color);
    const knownTemplateNames = new Set(
      SAVINGS_GOAL_TEMPLATES.flatMap((x) => [x.nameEn.toLowerCase(), x.nameEs.toLowerCase()])
    );
    if (!editingGoal && (!name.trim() || knownTemplateNames.has(name.trim().toLowerCase()))) {
      setName(tpl.key === "custom" ? "" : language === "es" ? tpl.nameEs : tpl.nameEn);
    }
  };

  const freqLabel =
    frequency === "weekly"
      ? t("goals.freqWeekly")
      : frequency === "biweekly"
        ? t("goals.freqBiweekly")
        : t("goals.freqMonthly");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!name.trim()) {
      setError(t("goals.errName"));
      return;
    }
    if (!Number.isFinite(targetAmount) || targetAmount <= 0) {
      setError(t("goals.errTarget"));
      return;
    }
    setSaving(true);
    try {
      if (editingGoal) {
        await updateSavingsGoal(editingGoal.id, {
          name: name.trim(),
          template,
          icon,
          color,
          currency,
          targetAmount: round2(targetAmount),
          currentBalance: round2(Math.max(0, currentBalance)),
          targetDate: targetDate.trim() || undefined,
          contributionAmount: contributionAmount > 0 ? round2(contributionAmount) : 0,
          frequency,
          annualInterestRate: round2(parsedRate),
          categoryId: categoryId || undefined,
          notes: notes.trim() || undefined,
        });
      } else {
        await addSavingsGoal({
          name: name.trim(),
          template,
          icon,
          color,
          currency,
          targetAmount: round2(targetAmount),
          currentBalance: round2(Math.max(0, currentBalance)),
          targetDate: targetDate.trim() || undefined,
          contributionAmount: contributionAmount > 0 ? round2(contributionAmount) : undefined,
          frequency,
          annualInterestRate: round2(parsedRate),
          categoryId: categoryId || undefined,
          notes: notes.trim() || undefined,
        });
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingGoal ? t("goals.editTitle") : t("goals.newTitle")}
      subtitle={t("goals.formSubtitle")}
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* BAC Cuenta Objetivo-style Quick Templates */}
        <div>
          <p className="text-xs font-semibold text-[var(--muted)] mb-2">
            {t("goals.templatesLabel")}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {SAVINGS_GOAL_TEMPLATES.map((tpl) => {
              const active = template === tpl.key;
              return (
                <button
                  key={tpl.key}
                  type="button"
                  onClick={() => selectTemplate(tpl.key)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                    active
                      ? "border-[#10B981] bg-emerald-50 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200"
                      : "border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text)] hover:border-[#10B981]/60"
                  )}
                >
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: tpl.color }}
                  />
                  {language === "es" ? tpl.nameEs : tpl.nameEn}
                </button>
              );
            })}
          </div>
        </div>

        {/* Name + Currency */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <Input
              id="goal-name"
              label={t("goals.nameLabel")}
              placeholder={t("goals.namePlaceholder")}
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <div>
            <p className="mb-1.5 text-sm font-medium text-[var(--text)]">{t("common.currency")}</p>
            <div className="grid grid-cols-2 gap-1 rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] p-1 min-h-[44px]">
              {(["HNL", "USD"] as Currency[]).map((cur) => (
                <button
                  key={cur}
                  type="button"
                  onClick={() => setCurrency(cur)}
                  className={cn(
                    "rounded-xl text-xs font-bold transition-all cursor-pointer",
                    currency === cur
                      ? "bg-[#10B981] text-white shadow-sm"
                      : "text-[var(--muted)] hover:text-[var(--text)]"
                  )}
                >
                  {cur}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Target Amount & Current Saved Balance */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <AmountMathInput
            id="goal-target"
            label={t("goals.targetAmountLabel")}
            currency={currency}
            value={targetAmount}
            onChange={setTargetAmount}
          />
          <AmountMathInput
            id="goal-current"
            label={t("goals.currentBalanceLabel")}
            currency={currency}
            value={currentBalance}
            onChange={setCurrentBalance}
          />
        </div>

        {/* Target Date + Frequency + Planned Contribution */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)]/50 p-3.5 space-y-3">
          <p className="text-xs font-bold text-[var(--text)]">{t("goals.planSectionTitle")}</p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              id="goal-target-date"
              label={t("goals.targetDateLabel")}
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
            />
            <div>
              <p className="mb-1.5 text-sm font-medium text-[var(--text)]">
                {t("goals.frequencyLabel")}
              </p>
              <div className="grid grid-cols-3 gap-1 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-1 min-h-[44px]">
                {(["weekly", "biweekly", "monthly"] as SavingsGoalFrequency[]).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFrequency(f)}
                    className={cn(
                      "rounded-xl text-[11px] font-bold transition-all cursor-pointer",
                      frequency === f
                        ? "bg-[#6D28D9] text-white shadow-sm"
                        : "text-[var(--muted)] hover:text-[var(--text)]"
                    )}
                  >
                    {f === "weekly"
                      ? t("goals.freqWeekly")
                      : f === "biweekly"
                        ? t("goals.freqBiweekly")
                        : t("goals.freqMonthly")}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <AmountMathInput
                id="goal-contribution"
                label={t("goals.contributionLabel", { freq: freqLabel.toLowerCase() })}
                currency={currency}
                value={contributionAmount}
                onChange={setContributionAmount}
              />
              {preview.recommendedPerPeriod !== null && preview.recommendedPerPeriod > 0 && (
                <button
                  type="button"
                  onClick={() => setContributionAmount(preview.recommendedPerPeriod ?? 0)}
                  className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#6D28D9] dark:text-purple-300 hover:underline cursor-pointer"
                >
                  <Sparkles className="h-3 w-3" />
                  {t("goals.useRecommendedBtn", {
                    amount: formatCurrency(preview.recommendedPerPeriod, currency, {
                      showDecimals: preview.recommendedPerPeriod % 1 !== 0,
                    }),
                    freq: freqLabel.toLowerCase(),
                  })}
                </button>
              )}
            </div>

            <div>
              <Input
                id="goal-interest"
                label={t("goals.interestRateLabel")}
                type="number"
                inputMode="decimal"
                min="0"
                max="100"
                step="0.05"
                value={annualInterestRate}
                onChange={(e) => setAnnualInterestRate(e.target.value)}
              />
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setAnnualInterestRate(currency === "HNL" ? "4" : "0.5")}
                  className="rounded-full border border-[var(--border)] bg-[var(--card)] px-2 py-0.5 text-[10px] font-semibold text-[var(--muted)] hover:text-[var(--text)] hover:border-[#10B981] cursor-pointer"
                >
                  {currency === "HNL" ? t("goals.bacHintHnl") : t("goals.bacHintUsd")}
                </button>
                {parsedRate > 0 && (
                  <button
                    type="button"
                    onClick={() => setAnnualInterestRate("0")}
                    className="text-[10px] font-semibold text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                  >
                    0%
                  </button>
                )}
              </div>
            </div>
          </div>

          {targetAmount > 0 && (preview.projectedYear || preview.recommendedPerPeriod !== null) && (
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-500/10 px-3 py-2.5 text-xs text-emerald-900 dark:text-emerald-200 space-y-1">
              {preview.projectedYear && preview.projectedMonth && !preview.isReached && (
                <p className="font-semibold tabular-nums">
                  {t("goals.projectedFinish", {
                    date: formatShortMonthLabel(preview.projectedYear, preview.projectedMonth, language),
                  })}
                  {preview.estimatedInterestEarned > 0 &&
                    ` · ${t("goals.estInterestInline", {
                      amount: formatCurrency(preview.estimatedInterestEarned, currency),
                    })}`}
                </p>
              )}
              {preview.isReached && (
                <p className="font-semibold">{t("goals.alreadyReachedNote")}</p>
              )}
            </div>
          )}
        </div>

        {/* Default Linked Savings Category */}
        {savingsCategories.length > 0 && (
          <Select
            id="goal-category"
            label={t("goals.defaultCategoryLabel")}
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
          >
            {savingsCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {translateCategoryName(c.name, language)}
              </option>
            ))}
          </Select>
        )}

        {/* Icon & Color */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <p className="mb-1.5 text-xs font-semibold text-[var(--muted)]">{t("cat.iconLabel")}</p>
            <div className="flex flex-wrap gap-1.5">
              {["shield-check", "plane", "car", "home", "graduation-cap", "heart", "gift", "trending-up", "piggy-bank", "target", ...CATEGORY_ICON_CHOICES.slice(0, 4)]
                .filter((v, i, arr) => arr.indexOf(v) === i)
                .map((ic) => (
                  <button
                    key={ic}
                    type="button"
                    onClick={() => setIcon(ic)}
                    className={cn(
                      "rounded-xl p-1 border transition-all cursor-pointer",
                      icon === ic
                        ? "border-[#10B981] bg-emerald-50 dark:bg-emerald-500/20"
                        : "border-transparent hover:border-[var(--border)]"
                    )}
                  >
                    <CategoryIcon icon={ic} color={color} size="sm" />
                  </button>
                ))}
            </div>
          </div>
          <div>
            <p className="mb-1.5 text-xs font-semibold text-[var(--muted)]">{t("cat.colorLabel")}</p>
            <div className="flex flex-wrap gap-2 pt-1">
              {CATEGORY_COLOR_CHOICES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={cn(
                    "h-7 w-7 rounded-full transition-transform cursor-pointer",
                    color === c ? "scale-110 ring-2 ring-offset-2 ring-[var(--text)]" : ""
                  )}
                  style={{ backgroundColor: c }}
                  aria-label={c}
                />
              ))}
            </div>
          </div>
        </div>

        <Textarea
          id="goal-notes"
          label={t("common.notes")}
          placeholder={t("goals.notesPlaceholder")}
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />

        {error && (
          <p className="rounded-xl bg-red-50 dark:bg-red-500/10 p-3 text-xs font-medium text-red-600 dark:text-red-300">
            {error}
          </p>
        )}

        <div className="flex items-center gap-2.5 pt-1">
          <Button type="button" variant="secondary" fullWidth onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" variant="success" fullWidth disabled={saving}>
            {editingGoal ? t("common.saveChanges") : t("goals.createBtn")}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
