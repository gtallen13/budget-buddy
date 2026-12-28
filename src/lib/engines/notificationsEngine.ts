import type {
  Budget,
  Category,
  Currency,
  Language,
  NotificationItem,
  Transaction,
} from "@/types/models";
import { generateId } from "@/lib/utils";
import { translateCategoryName } from "@/lib/i18n/translations";
import {
  computeBudgetTotals,
  detectOverspendingSuggestions,
  getMonthTransactions,
} from "./budgetEngine";
import { formatCurrency, formatMonthLabel, getMonthKey } from "./currency";

const FOURTEEN_DAYS_MS = 14 * 24 * 60 * 60 * 1000;

export function syncNotifications(params: {
  userId: string;
  existing: NotificationItem[];
  budget: Budget | null;
  allTransactions: Transaction[];
  categories: Category[];
  baseCurrency: Currency;
  now?: Date;
  lang?: Language;
}): NotificationItem[] {
  const { userId, existing, budget, allTransactions, categories, baseCurrency, lang = "en" } = params;
  const isEs = lang === "es";
  const now = params.now ?? new Date();
  const nowIso = now.toISOString();
  const expiresIso = new Date(now.getTime() + FOURTEEN_DAYS_MS).toISOString();

  // Retain only unexpired notifications (14-day retention)
  const unexpired = existing.filter((n) => new Date(n.expiresAt).getTime() > now.getTime());
  const byKey = new Map<string, NotificationItem>();
  for (const n of unexpired) {
    if (n.key) byKey.set(n.key, n);
  }

  const generated: NotificationItem[] = [];
  const upsert = (
    key: string,
    item: Omit<NotificationItem, "id" | "userId" | "key" | "isRead" | "expiresAt" | "createdAt">
  ) => {
    const prev = byKey.get(key);
    generated.push({
      id: prev?.id ?? generateId("ntf"),
      userId,
      key,
      isRead: prev?.isRead ?? false,
      createdAt: prev?.createdAt ?? nowIso,
      expiresAt: expiresIso,
      ...item,
    });
  };

  if (budget) {
    const monthKey = getMonthKey(budget.year, budget.month);
    const monthLabel = formatMonthLabel(budget.year, budget.month, lang);
    const monthTxs = getMonthTransactions(allTransactions, budget.id, budget.year, budget.month);
    const totals = computeBudgetTotals(budget, monthTxs, categories);
    const suggestions = detectOverspendingSuggestions(budget, totals, categories);
    const catMap = new Map(categories.map((c) => [c.id, c]));

    // 1. Draft budget reminder
    if (budget.status === "draft") {
      upsert(`draft_${monthKey}`, {
        title: isEs ? `El presupuesto de ${monthLabel} está listo` : `${monthLabel} budget is ready`,
        message: isEs
          ? "Revisa tus asignaciones sugeridas y activa tu plan mensual."
          : "Review your suggested allocations and activate your monthly plan.",
        severity: "info",
        actionType: "budget",
        actionPayload: { monthKey },
      });
    }

    // 2. Overall monthly budget exceeded (Critical) or completed 100% (Positive Info)
    if (totals.totalIncome > 0 && totals.totalSpent > totals.totalIncome) {
      const over = totals.totalSpent - totals.totalIncome;
      upsert(`monthly_over_${monthKey}`, {
        title: isEs ? "Presupuesto mensual excedido" : "Monthly budget exceeded",
        message: isEs
          ? `Has excedido tus ingresos de ${monthLabel} por ${formatCurrency(over, baseCurrency)}.`
          : `You have exceeded your ${monthLabel} income by ${formatCurrency(over, baseCurrency)}.`,
        severity: "critical",
        actionType: "budget",
        actionPayload: { monthKey },
      });
    } else if (
      totals.totalIncome > 0 &&
      Math.abs(totals.totalSpent - totals.totalIncome) < 0.01
    ) {
      upsert(`monthly_complete_${monthKey}`, {
        title: isEs ? "¡Plan mensual completado!" : "Monthly plan completed!",
        message: isEs
          ? `¡Excelente! Completaste el 100% de tu presupuesto planificado para ${monthLabel}.`
          : `Great job! You completed 100% of your planned budget for ${monthLabel}.`,
        severity: "info",
        actionType: "budget",
        actionPayload: { monthKey },
      });
    }

    // 3. Per-category exceeded (Critical) with 1-click reallocation payload
    for (const s of suggestions) {
      const overName = translateCategoryName(s.overCategoryName, lang);
      const fromName = translateCategoryName(s.suggestedFromCategoryName, lang);
      const moveNote =
        s.availableFromSource > 0
          ? isEs
            ? ` ¿Mover ${formatCurrency(s.recommendedMoveAmount, baseCurrency)} desde ${fromName}?`
            : ` Move ${formatCurrency(s.recommendedMoveAmount, baseCurrency)} from ${fromName}?`
          : "";
      upsert(`cat_over_${monthKey}_${s.overCategoryId}`, {
        title: isEs
          ? `Presupuesto de ${overName} excedido`
          : `${overName} budget exceeded`,
        message: isEs
          ? `Excediste tu presupuesto de ${overName} por ${formatCurrency(s.exceededAmount, baseCurrency)}.${moveNote}`
          : `You have exceeded your budget for ${overName} by ${formatCurrency(s.exceededAmount, baseCurrency)}.${moveNote}`,
        severity: "critical",
        actionType: s.availableFromSource > 0 ? "reallocate" : "budget",
        actionPayload: {
          fromCategoryId: s.suggestedFromCategoryId ?? undefined,
          toCategoryId: s.overCategoryId,
          amount: s.recommendedMoveAmount,
          monthKey,
        },
      });
    }

    // 4. Category completed at exact 100% (Positive Info) or 85%-99% heads-up (Warning)
    for (const summary of totals.categorySummaries) {
      if (summary.allocated <= 0 || summary.isOverBudget) continue;
      const rawName = catMap.get(summary.categoryId)?.name ?? "Category";
      const name = translateCategoryName(rawName, lang);

      if (Math.abs(summary.remaining) < 0.01) {
        upsert(`cat_complete_${monthKey}_${summary.categoryId}`, {
          title: isEs
            ? `¡Presupuesto de ${name} completado!`
            : `${name} budget completed!`,
          message: isEs
            ? `¡Muy bien! Completaste el 100% de lo que planificaste para ${name}.`
            : `Awesome! You completed 100% of what you planned for ${name}.`,
          severity: "info",
          actionType: "budget",
          actionPayload: { monthKey },
        });
      } else if (summary.percentUsed >= 85 && summary.percentUsed < 100) {
        upsert(`cat_warn_${monthKey}_${summary.categoryId}`, {
          title: isEs ? `${name} casi al límite` : `${name} almost at limit`,
          message: isEs
            ? `Aviso: ya usaste el ${Math.round(summary.percentUsed)}% de tu presupuesto de ${name}.`
            : `Heads up: you've used ${Math.round(summary.percentUsed)}% of your ${name} budget.`,
          severity: "warning",
          actionType: "budget",
          actionPayload: { monthKey },
        });
      }
    }

    // 5. Unconfirmed recurring bills (Reminder)
    const pendingRecurring = monthTxs.filter(
      (t) => t.type === "expense" && Boolean(t.recurringExpenseId) && !t.recurringConfirmed
    );
    if (pendingRecurring.length > 0) {
      const names = pendingRecurring
        .slice(0, 2)
        .map((t) => t.description ?? (isEs ? "Pago recurrente" : "Recurring bill"))
        .join(", ");
      upsert(`recurring_pending_${monthKey}`, {
        title: isEs
          ? `${pendingRecurring.length} ${pendingRecurring.length === 1 ? "pago fijo" : "pagos fijos"} por revisar`
          : `${pendingRecurring.length} recurring ${pendingRecurring.length === 1 ? "bill" : "bills"} to review`,
        message: isEs
          ? `Confirma el monto real de ${names}${pendingRecurring.length > 2 ? ` y ${pendingRecurring.length - 2} más` : ""}.`
          : `Confirm actual amounts for ${names}${pendingRecurring.length > 2 ? ` and ${pendingRecurring.length - 2} more` : ""}.`,
        severity: "reminder",
        actionType: "recurring",
        actionPayload: { monthKey },
      });
    }

    // 6. Positive reinforcement (Info)
    const underBudgetCount = totals.categorySummaries.filter(
      (s) => s.allocated > 0 && !s.isOverBudget
    ).length;
    if (underBudgetCount >= 2) {
      upsert(`under_budget_${monthKey}`, {
        title: isEs ? "¡Excelente progreso este mes!" : "Great progress this month!",
        message: isEs
          ? `¡Muy bien! Estás bajo el presupuesto en ${underBudgetCount} categorías.`
          : `Great job! You're under budget in ${underBudgetCount} categories.`,
        severity: "info",
        actionType: "transactions",
        actionPayload: { monthKey },
      });
    }
  }

  // Keep custom/non-keyed unexpired notifications too
  const manual = unexpired.filter((n) => !n.key);
  const severityRank: Record<NotificationItem["severity"], number> = {
    critical: 0,
    warning: 1,
    reminder: 2,
    info: 3,
  };

  return [...generated, ...manual].sort((a, b) => {
    const rankDiff = severityRank[a.severity] - severityRank[b.severity];
    if (rankDiff !== 0) return rankDiff;
    return b.createdAt.localeCompare(a.createdAt);
  });
}
