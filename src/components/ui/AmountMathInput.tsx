"use client";

import { useEffect, useRef, useState } from "react";
import { Calculator, Delete, Plus, X } from "lucide-react";
import type { Currency } from "@/types/models";
import { useTranslation } from "@/lib/i18n/useTranslation";
import { formatCurrency } from "@/lib/engines/currency";
import {
  evaluateMathExpression,
  hasMathOperator,
} from "@/lib/engines/mathExpression";
import { cn } from "@/lib/utils";
import { HelpTip } from "@/components/ui/HelpTip";
import { Tooltip } from "@/components/ui/Tooltip";
import { hapticSelection, hapticTap } from "@/lib/mobile/capacitor";

export interface MathQuickChip {
  label: string;
  amount: number;
}

interface AmountMathInputProps {
  value: number;
  onChange: (nextValue: number) => void;
  currency: Currency;
  label?: string;
  tooltip?: string;
  hint?: string;
  id?: string;
  placeholder?: string;
  size?: "sm" | "md" | "hero";
  quickChips?: MathQuickChip[];
  autoFocus?: boolean;
  className?: string;
  keypadClassName?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  hideInlineKeypad?: boolean;
  showPrefix?: boolean;
}

function formatInputNumber(val: number): string {
  if (!Number.isFinite(val) || val === 0) return "";
  return String(val);
}

export function AmountMathKeypad({
  expression,
  currency,
  quickChips,
  onExpressionChange,
  onApply,
  onClose,
  className,
}: {
  expression: string;
  currency: Currency;
  quickChips?: MathQuickChip[];
  onExpressionChange: (next: string) => void;
  onApply: () => void;
  onClose: () => void;
  className?: string;
}) {
  const { t } = useTranslation();
  const evalRes = evaluateMathExpression(expression);
  const showInvalid = expression.trim().length > 0 && !evalRes.ok;

  const appendToken = (token: string) => {
    if (["+", "-", "×", "÷"].includes(token)) {
      const trimmed = expression.trimEnd();
      if (!trimmed) {
        if (token === "-") onExpressionChange("-");
        return;
      }
      // Replace trailing operator if user taps two operators in a row
      const replaced = trimmed.replace(/[+\-×÷*/]$/, "").trimEnd();
      onExpressionChange(`${replaced} ${token} `);
      return;
    }
    onExpressionChange(`${expression}${token}`);
  };

  const handleBackspace = () => {
    const trimmed = expression.trimEnd();
    if (!trimmed) {
      onExpressionChange("");
      return;
    }
    onExpressionChange(trimmed.slice(0, -1).trimEnd());
  };

  const handleQuickChip = (amount: number) => {
    const trimmed = expression.trim();
    if (!trimmed || trimmed === "0") {
      onExpressionChange(String(amount));
      return;
    }
    if (/[+\-×÷*/]\s*$/.test(trimmed)) {
      onExpressionChange(`${trimmed} ${amount}`);
      return;
    }
    onExpressionChange(`${trimmed} + ${amount}`);
  };

  const keys = [
    ["7", "8", "9", "÷"],
    ["4", "5", "6", "×"],
    ["1", "2", "3", "-"],
    [".", "0", "BACK", "+"],
  ];

  return (
    <div
      className={cn(
        "rounded-2xl border border-[#6D28D9]/30 bg-[var(--card)] p-3 shadow-lg space-y-2.5",
        className
      )}
    >
      {/* Readout */}
      <div className="flex items-center justify-between gap-2 rounded-xl bg-[var(--surface-subtle)] px-3 py-2">
        <div className="min-w-0 flex-1">
          <p className="truncate font-mono text-xs text-[var(--muted)]">
            {expression.trim() || "0"}
          </p>
          <p
            className={cn(
              "font-display text-base font-bold tabular-nums",
              showInvalid ? "text-[#EF4444]" : "text-[var(--text)]"
            )}
          >
            {showInvalid
              ? t("calc.invalid")
              : `= ${formatCurrency(evalRes.ok ? evalRes.value : 0, currency, {
                  showDecimals: evalRes.ok && evalRes.value % 1 !== 0,
                })}`}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("common.close")}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--muted)] hover:bg-[var(--card)] hover:text-[var(--text)] cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Helper description */}
      <p className="text-[11px] font-medium text-[var(--muted)] px-0.5">
        {t("tip.calcPadDesc")}
      </p>

      {/* Optional Recurring Bills Quick-Add Chips */}
      {quickChips && quickChips.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[11px] font-medium text-[var(--muted)] px-0.5">
            {t("calc.recurringQuickAdd")}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {quickChips.map((chip, idx) => (
              <button
                key={`${chip.label}-${idx}`}
                type="button"
                onClick={() => handleQuickChip(chip.amount)}
                className="inline-flex items-center gap-1 rounded-full border border-[#6D28D9]/25 bg-purple-50 dark:bg-purple-500/15 px-2.5 py-1 text-[11px] font-semibold text-[#6D28D9] dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-500/25 cursor-pointer tabular-nums"
              >
                <Plus className="h-3 w-3" />
                {chip.label} ({formatCurrency(chip.amount, currency)})
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Touch Keypad */}
      <div className="grid grid-cols-4 gap-1.5">
        {keys.flat().map((key) => {
          const isOp = ["+", "-", "×", "÷"].includes(key);
          const isBack = key === "BACK";
          return (
            <button
              key={key}
              type="button"
              onClick={() => {
                void hapticSelection();
                if (isBack) handleBackspace();
                else appendToken(key);
              }}
              aria-label={isBack ? "Backspace" : key}
              className={cn(
                "flex min-h-[42px] items-center justify-center rounded-xl text-sm font-bold transition-all active:scale-95 cursor-pointer",
                isOp
                  ? "bg-purple-100 text-[#6D28D9] hover:bg-purple-200 dark:bg-purple-500/25 dark:text-purple-200"
                  : isBack
                    ? "bg-[var(--surface-subtle)] text-[var(--muted)] hover:text-[var(--text)]"
                    : "bg-[var(--surface-subtle)]/80 text-[var(--text)] hover:bg-[var(--border)]/70"
              )}
            >
              {isBack ? <Delete className="h-4 w-4" /> : key === "-" ? "−" : key}
            </button>
          );
        })}
      </div>

      {/* Bottom Action Row */}
      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={() => {
            void hapticTap("light");
            onExpressionChange("");
          }}
          className="min-h-[40px] rounded-xl bg-red-50 text-xs font-bold text-[#EF4444] hover:bg-red-100 dark:bg-red-500/15 dark:hover:bg-red-500/25 cursor-pointer"
        >
          {t("calc.clear")}
        </button>
        <button
          type="button"
          disabled={!evalRes.ok}
          onClick={() => {
            void hapticTap("light");
            onApply();
          }}
          className="col-span-2 min-h-[40px] rounded-xl bg-[#6D28D9] text-xs font-bold text-white hover:bg-[#5B21B6] disabled:opacity-50 cursor-pointer"
        >
          = {t("calc.apply")}
        </button>
      </div>
    </div>
  );
}

export function AmountMathInput({
  value,
  onChange,
  currency,
  label,
  tooltip,
  hint,
  id,
  placeholder,
  size = "md",
  quickChips,
  autoFocus = false,
  className,
  keypadClassName,
  open: controlledOpen,
  onOpenChange,
  hideInlineKeypad = false,
  showPrefix = true,
}: AmountMathInputProps) {
  const { t } = useTranslation();
  const [text, setText] = useState<string>(() =>
    size === "sm" ? String(value) : formatInputNumber(value)
  );
  const [internalOpen, setInternalOpen] = useState(false);
  const isFocusedRef = useRef(false);

  const isOpen = controlledOpen !== undefined ? controlledOpen : internalOpen;
  const setIsOpen = (next: boolean) => {
    if (onOpenChange) onOpenChange(next);
    else setInternalOpen(next);
  };

  // Sync external value changes (e.g. range slider drag, Quick-Allocate buttons)
  // whenever user is not mid-expression inside the box.
  useEffect(() => {
    if (isFocusedRef.current && hasMathOperator(text)) return;
    if (isOpen && hasMathOperator(text)) return;
    const nextFormatted = size === "sm" ? String(value) : formatInputNumber(value);
    const currentEval = evaluateMathExpression(text);
    if (!currentEval.ok || currentEval.value !== value) {
      setText(nextFormatted);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, size]);

  const evalResult = evaluateMathExpression(text);
  const isExpr = hasMathOperator(text);
  const prefix = currency === "HNL" ? "L." : "$";

  const handleTextChange = (next: string) => {
    // Permit digits, whitespace, commas, decimal, and math operators
    const sanitized = next.replace(/[^0-9+\-*/×÷−.,()\s]/g, "");
    setText(sanitized);
    const res = evaluateMathExpression(sanitized);
    if (res.ok) {
      onChange(res.value);
    }
  };

  const commitExpression = (closePad = false) => {
    const res = evaluateMathExpression(text);
    if (res.ok) {
      onChange(res.value);
      setText(size === "sm" ? String(res.value) : formatInputNumber(res.value));
      if (closePad) setIsOpen(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && isExpr) {
      e.preventDefault();
      commitExpression(true);
    } else if (e.key === "=") {
      e.preventDefault();
      commitExpression(false);
    }
  };

  const handleToggleKeypad = () => {
    if (!isOpen && !text.trim() && value > 0) {
      setText(String(value));
    }
    setIsOpen(!isOpen);
  };

  if (size === "hero") {
    return (
      <div className={cn("space-y-2.5", className)}>
        <div className="flex items-center justify-center gap-2 min-w-0">
          {showPrefix && (
            <span className="font-display text-2xl font-bold text-[var(--muted)] shrink-0">
              {prefix}
            </span>
          )}
          <input
            id={id}
            type="text"
            inputMode="decimal"
            autoFocus={autoFocus}
            placeholder={placeholder ?? "0.00"}
            value={text}
            onFocus={() => {
              isFocusedRef.current = true;
            }}
            onBlur={() => {
              isFocusedRef.current = false;
              if (isExpr && !isOpen) commitExpression(false);
            }}
            onKeyDown={handleKeyDown}
            onChange={(e) => handleTextChange(e.target.value)}
            className="flex-1 min-w-0 max-w-[210px] bg-transparent text-center font-display text-2xl sm:text-3xl font-bold text-[var(--text)] tabular-nums focus:outline-none"
          />
          <Tooltip text={t("tip.calcButton")}>
            <button
              type="button"
              onClick={handleToggleKeypad}
              aria-label={t("tip.calcButton")}
              aria-pressed={isOpen}
              className={cn(
                "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors cursor-pointer",
                isOpen
                  ? "border-[#6D28D9] bg-[#6D28D9] text-white"
                  : "border-[var(--border)] bg-[var(--card)] text-[#6D28D9] dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-500/15"
              )}
            >
              <Calculator className="h-4 w-4" />
            </button>
          </Tooltip>
        </div>

        <div className="flex items-center justify-center">
          {isExpr ? (
            evalResult.ok ? (
              <span className="rounded-full bg-purple-100 dark:bg-purple-500/20 px-2.5 py-0.5 text-[11px] font-bold text-[#6D28D9] dark:text-purple-300 tabular-nums">
                = {formatCurrency(evalResult.value, currency, { showDecimals: evalResult.value % 1 !== 0 })}
              </span>
            ) : (
              <span className="rounded-full bg-red-100 dark:bg-red-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-[#EF4444]">
                {t("calc.invalid")}
              </span>
            )
          ) : (
            <span className="text-[11px] text-[var(--muted)]">{t("calc.hint")}</span>
          )}
        </div>

        {!hideInlineKeypad && isOpen && (
          <AmountMathKeypad
            expression={text}
            currency={currency}
            quickChips={quickChips}
            onExpressionChange={handleTextChange}
            onApply={() => commitExpression(true)}
            onClose={() => setIsOpen(false)}
            className={keypadClassName}
          />
        )}
      </div>
    );
  }

  return (
    <div className={cn("space-y-1.5", className)}>
      {label && (
        <div className="flex items-center gap-1.5">
          <label htmlFor={id} className="block text-sm font-medium text-[var(--text)]">
            {label}
          </label>
          {tooltip && <HelpTip text={tooltip} align="left" />}
        </div>
      )}
      <div className="flex items-center gap-1.5">
        <div className="relative flex-1 min-w-0">
          {showPrefix && (
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-medium text-[var(--muted)]">
              {prefix}
            </span>
          )}
          <input
            id={id}
            type="text"
            inputMode="decimal"
            autoFocus={autoFocus}
            placeholder={placeholder ?? "0"}
            value={text}
            onFocus={() => {
              isFocusedRef.current = true;
            }}
            onBlur={() => {
              isFocusedRef.current = false;
              if (isExpr && !isOpen) commitExpression(false);
            }}
            onKeyDown={handleKeyDown}
            onChange={(e) => handleTextChange(e.target.value)}
            className={cn(
              "w-full border border-[var(--border)] bg-[var(--card)] text-[var(--text)] tabular-nums focus:border-[#6D28D9] focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/20 transition-colors",
              size === "sm"
                ? cn("min-h-[38px] rounded-xl pr-2.5 text-right text-sm font-bold", showPrefix ? "pl-7" : "pl-3")
                : cn("min-h-[44px] rounded-2xl pr-3 text-sm font-semibold", showPrefix ? "pl-8" : "pl-4"),
              !evalResult.ok && text.trim() && "border-[#EF4444]"
            )}
          />
        </div>
        <Tooltip text={t("tip.calcButton")}>
          <button
            type="button"
            onClick={handleToggleKeypad}
            aria-label={t("tip.calcButton")}
            aria-pressed={isOpen}
            className={cn(
              "flex shrink-0 items-center justify-center border transition-colors cursor-pointer",
              size === "sm" ? "h-[38px] w-[38px] rounded-xl" : "h-[44px] w-[44px] rounded-2xl",
              isOpen
                ? "border-[#6D28D9] bg-[#6D28D9] text-white"
                : "border-[var(--border)] bg-[var(--card)] text-[#6D28D9] dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-500/15"
            )}
          >
            <Calculator className="h-4 w-4" />
          </button>
        </Tooltip>
      </div>

      {isExpr ? (
        <p
          className={cn(
            "text-[11px] font-semibold tabular-nums",
            evalResult.ok ? "text-[#6D28D9] dark:text-purple-300" : "text-[#EF4444]"
          )}
        >
          {evalResult.ok
            ? `= ${formatCurrency(evalResult.value, currency, {
                showDecimals: evalResult.value % 1 !== 0,
              })}`
            : t("calc.invalid")}
        </p>
      ) : (
        hint && <p className="text-[11px] text-[var(--muted)]">{hint}</p>
      )}

      {!hideInlineKeypad && isOpen && (
        <AmountMathKeypad
          expression={text}
          currency={currency}
          quickChips={quickChips}
          onExpressionChange={handleTextChange}
          onApply={() => commitExpression(true)}
          onClose={() => setIsOpen(false)}
          className={keypadClassName}
        />
      )}
    </div>
  );
}
