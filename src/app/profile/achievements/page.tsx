"use client";

import Link from "next/link";
import { ArrowLeft, CheckCircle2, Lock } from "lucide-react";
import { useBudgetStore } from "@/store/useBudgetStore";
import { useTranslation } from "@/lib/i18n/useTranslation";
import { translateAchievement } from "@/lib/i18n/translations";
import { ACHIEVEMENT_DEFINITIONS } from "@/lib/engines/achievementsEngine";
import { formatShortDate } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { Tooltip } from "@/components/ui/Tooltip";

export default function AchievementsPage() {
  const workspace = useBudgetStore((s) => s.workspace);
  const { language, t } = useTranslation();

  if (!workspace) return null;

  const unlocksById = new Map<string, typeof workspace.achievementUnlocks>();
  for (const u of workspace.achievementUnlocks) {
    const list = unlocksById.get(u.achievementId) ?? [];
    list.push(u);
    unlocksById.set(u.achievementId, list);
  }

  const unlockedDefs = ACHIEVEMENT_DEFINITIONS.filter((d) => unlocksById.has(d.id));
  const lockedDefs = ACHIEVEMENT_DEFINITIONS.filter((d) => !unlocksById.has(d.id));

  return (
    <div className="space-y-5 max-w-3xl mx-auto">
      <div className="flex items-center gap-3">
        <Tooltip text={t("btip.backProfile")}>
          <Link
            href="/profile"
            aria-label={t("btip.backProfile")}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--surface-subtle)]"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Tooltip>
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--text)]">
            {t("ach.title")}
          </h1>
          <p className="text-xs text-[var(--muted)]">
            {t("ach.subtitle", {
              unlocked: unlockedDefs.length,
              total: ACHIEVEMENT_DEFINITIONS.length,
            })}
          </p>
        </div>
      </div>

      <div className="space-y-3">
        <h2 className="font-display text-sm font-bold text-[var(--text)] flex items-center gap-1.5">
          <CheckCircle2 className="h-4 w-4 text-[#10B981]" />
          {t("ach.unlockedHeading", { count: unlockedDefs.length })}
        </h2>
        {unlockedDefs.length === 0 ? (
          <Card>
            <p className="text-sm text-[var(--muted)]">{t("ach.emptyUnlocked")}</p>
          </Card>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {unlockedDefs.map((ach) => {
              const history = unlocksById.get(ach.id) ?? [];
              const latest = history[history.length - 1];
              const loc = translateAchievement(ach.id, ach.name, ach.description, language);
              return (
                <Card key={ach.id} className="flex items-start gap-3.5">
                  <CategoryIcon icon={ach.icon} color={ach.color} size="lg" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-display text-sm font-bold text-[var(--text)]">
                        {loc.name}
                      </p>
                      {ach.repeatable && history.length > 1 && (
                        <Badge variant="purple">×{history.length}</Badge>
                      )}
                    </div>
                    <p className="text-xs text-[var(--muted)] mt-0.5">{loc.description}</p>
                    <p className="text-[11px] font-medium text-[#10B981] mt-2">
                      {t("ach.earned", {
                        date: latest ? formatShortDate(latest.earnedAt, language) : "",
                      })}
                      {latest?.month ? ` · ${latest.month}` : ""}
                    </p>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <div className="space-y-3">
        <h2 className="font-display text-sm font-bold text-[var(--muted)] flex items-center gap-1.5">
          <Lock className="h-4 w-4" />
          {t("ach.lockedHeading", { count: lockedDefs.length })}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {lockedDefs.map((ach) => {
            const loc = translateAchievement(ach.id, ach.name, ach.description, language);
            return (
              <Card key={ach.id} className="flex items-start gap-3.5 opacity-70">
                <CategoryIcon icon={ach.icon} color="#64748B" size="lg" />
                <div className="min-w-0">
                  <p className="font-display text-sm font-bold text-[var(--text)]">{loc.name}</p>
                  <p className="text-xs text-[var(--muted)] mt-0.5">{loc.description}</p>
                  {ach.repeatable && (
                    <p className="text-[11px] text-[var(--muted)] mt-2">{t("ach.repeatable")}</p>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      </div>
    </div>
  );
}
