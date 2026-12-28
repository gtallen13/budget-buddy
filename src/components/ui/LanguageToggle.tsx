"use client";

import { Globe } from "lucide-react";
import type { Language } from "@/types/models";
import { useBudgetStore } from "@/store/useBudgetStore";
import { cn } from "@/lib/utils";

interface LanguageToggleProps {
  size?: "sm" | "md";
  fullWidth?: boolean;
  className?: string;
}

export function LanguageToggle({
  size = "sm",
  fullWidth = false,
  className,
}: LanguageToggleProps) {
  const language = useBudgetStore((s) => s.language);
  const setLanguage = useBudgetStore((s) => s.setLanguage);

  const btnClasses = (active: boolean) =>
    cn(
      "rounded-full font-bold transition-all cursor-pointer whitespace-nowrap",
      size === "sm" ? "px-2.5 py-1 text-[11px]" : "px-3.5 py-1.5 text-xs",
      fullWidth && "flex-1 text-center",
      active
        ? "bg-[#6D28D9] text-white shadow-sm"
        : "text-[var(--muted)] hover:text-[var(--text)]"
    );

  return (
    <div
      role="group"
      aria-label="Language selector"
      className={cn(
        "inline-flex items-center gap-0.5 rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5 shrink-0",
        fullWidth && "w-full",
        className
      )}
    >
      <Globe
        className={cn(
          "text-[var(--muted)] shrink-0",
          size === "sm" ? "ml-1.5 mr-0.5 h-3.5 w-3.5" : "ml-2 mr-1 h-4 w-4"
        )}
      />
      {(["en", "es"] as Language[]).map((code) => (
        <button
          key={code}
          type="button"
          onClick={() => setLanguage(code)}
          aria-pressed={language === code}
          className={btnClasses(language === code)}
        >
          {code.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
