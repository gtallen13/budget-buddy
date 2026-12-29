"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckCheck,
  Clock,
  Info,
} from "lucide-react";
import type { NotificationSeverity } from "@/types/models";
import { useBudgetStore } from "@/store/useBudgetStore";
import { useTranslation } from "@/lib/i18n/useTranslation";
import { formatShortDate, cn } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";

type FilterKey = "all" | NotificationSeverity;

export default function NotificationsPage() {
  const workspace = useBudgetStore((s) => s.workspace);
  const activeYear = useBudgetStore((s) => s.activeYear);
  const activeMonth = useBudgetStore((s) => s.activeMonth);
  const markNotificationRead = useBudgetStore((s) => s.markNotificationRead);
  const markNotificationUnread = useBudgetStore((s) => s.markNotificationUnread);
  const markAllNotificationsRead = useBudgetStore((s) => s.markAllNotificationsRead);
  const reallocateBetweenCategories = useBudgetStore((s) => s.reallocateBetweenCategories);
  const { language, t } = useTranslation();

  const [filter, setFilter] = useState<FilterKey>("all");

  if (!workspace) return null;

  const activeBudget =
    workspace.budgets.find((b) => b.year === activeYear && b.month === activeMonth) ?? null;

  const filtered = workspace.notifications.filter((n) =>
    filter === "all" ? true : n.severity === filter
  );
  const unreadCount = workspace.notifications.filter((n) => !n.isRead).length;

  const severityStyles: Record<NotificationSeverity, { card: string; icon: typeof Info }> = {
    critical: {
      card: "bg-red-50 border-red-200 dark:bg-red-500/10 dark:border-red-500/30",
      icon: AlertTriangle,
    },
    warning: {
      card: "bg-amber-50 border-amber-200 dark:bg-amber-500/10 dark:border-amber-500/30",
      icon: AlertTriangle,
    },
    reminder: {
      card: "bg-purple-50 border-purple-200 dark:bg-purple-500/10 dark:border-purple-500/30",
      icon: Clock,
    },
    info: {
      card: "bg-blue-50 border-blue-200 dark:bg-blue-500/10 dark:border-blue-500/30",
      icon: Info,
    },
  };

  const iconColors: Record<NotificationSeverity, string> = {
    critical: "text-[#EF4444]",
    warning: "text-[#F59E0B]",
    reminder: "text-[#6D28D9]",
    info: "text-[#3B82F6]",
  };

  return (
    <div className="space-y-5 max-w-3xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--text)]">
            {t("nav.alerts")}
          </h1>
          <p className="text-xs text-[var(--muted)] mt-0.5">
            {t("ntf.subtitle", { count: unreadCount })}
          </p>
        </div>
        {unreadCount > 0 && (
          <Button
            size="sm"
            variant="outline"
            tooltip={t("btip.markAllRead")}
            onClick={markAllNotificationsRead}
          >
            <CheckCheck className="h-4 w-4" />
            {t("ntf.markAllRead")}
          </Button>
        )}
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {(
          [
            { key: "all", label: t("ntf.filterAll") },
            { key: "critical", label: t("ntf.filterCritical") },
            { key: "warning", label: t("ntf.filterWarning") },
            { key: "reminder", label: t("ntf.filterReminder") },
            { key: "info", label: t("ntf.filterInfo") },
          ] as { key: FilterKey; label: string }[]
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setFilter(item.key)}
            className={cn(
              "min-h-[40px] rounded-full px-4 text-xs sm:text-sm font-semibold whitespace-nowrap transition-all cursor-pointer",
              filter === item.key
                ? "bg-[#6D28D9] text-white shadow-sm"
                : "border border-[var(--border)] bg-[var(--card)] text-[var(--muted)] hover:text-[var(--text)]"
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-6 w-6" />}
          title={t("ntf.emptyTitle")}
          description={t("ntf.emptyDesc")}
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => {
            const conf = severityStyles[item.severity];
            const Icon = conf.icon;
            const targetHref =
              item.actionType === "recurring"
                ? "/profile/recurring-expenses"
                : item.actionType === "transactions"
                  ? "/transactions"
                  : item.actionType === "debt"
                    ? "/debt"
                    : item.actionType === "goals"
                      ? "/goals"
                      : "/budget";

            return (
              <Card
                key={item.id}
                padding="sm"
                className={cn("border transition-opacity", conf.card, item.isRead && "opacity-75")}
              >
                <div className="flex items-start gap-3">
                  <Icon className={cn("h-5 w-5 shrink-0 mt-0.5", iconColors[item.severity])} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-bold text-[var(--text)]">{item.title}</p>
                      <span className="text-[11px] text-[var(--muted)]">
                        {formatShortDate(item.createdAt, language)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[var(--text)]/85 leading-relaxed">
                      {item.message}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-3 text-xs font-semibold">
                      {item.actionType === "reallocate" &&
                      activeBudget &&
                      item.actionPayload?.toCategoryId &&
                      item.actionPayload?.amount ? (
                        <button
                          type="button"
                          title={t("btip.approveRealloc")}
                          onClick={() =>
                            reallocateBetweenCategories({
                              budgetId: activeBudget.id,
                              fromCategoryId: item.actionPayload?.fromCategoryId ?? null,
                              toCategoryId: item.actionPayload!.toCategoryId!,
                              amount: item.actionPayload!.amount!,
                            })
                          }
                          className="inline-flex items-center gap-1 text-[#6D28D9] dark:text-purple-300 hover:underline cursor-pointer"
                        >
                          {t("dash.approveReallocation")} <ArrowRight className="h-3 w-3" />
                        </button>
                      ) : (
                        <Link
                          href={targetHref}
                          className="inline-flex items-center gap-1 text-[#6D28D9] dark:text-purple-300 hover:underline"
                        >
                          {t("common.viewDetails")} <ArrowRight className="h-3 w-3" />
                        </Link>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          item.isRead
                            ? markNotificationUnread(item.id)
                            : markNotificationRead(item.id)
                        }
                        className="text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                      >
                        {item.isRead ? t("ntf.markUnread") : t("ntf.markRead")}
                      </button>
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
