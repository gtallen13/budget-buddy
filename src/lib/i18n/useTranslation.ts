"use client";

import { useBudgetStore } from "@/store/useBudgetStore";
import { translate, type TranslationKey } from "./translations";

export function useTranslation() {
  const language = useBudgetStore((s) => s.language);
  const setLanguage = useBudgetStore((s) => s.setLanguage);
  const toggleLanguage = useBudgetStore((s) => s.toggleLanguage);

  const t = (key: TranslationKey, vars?: Record<string, string | number>) =>
    translate(language, key, vars);

  return { language, setLanguage, toggleLanguage, t };
}
