"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Edit3, Plus, Power, Trash2 } from "lucide-react";
import type { Currency, RecurringIncome } from "@/types/models";
import { useBudgetStore } from "@/store/useBudgetStore";
import { useTranslation } from "@/lib/i18n/useTranslation";
import { formatCurrency } from "@/lib/engines/currency";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Input, Select } from "@/components/ui/FormFields";
import { AmountMathInput } from "@/components/ui/AmountMathInput";
import { Modal } from "@/components/ui/Modal";
import { EmptyState } from "@/components/ui/EmptyState";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { Tooltip } from "@/components/ui/Tooltip";

export default function RecurringIncomePage() {
  const workspace = useBudgetStore((s) => s.workspace);
  const addRecurringIncome = useBudgetStore((s) => s.addRecurringIncome);
  const updateRecurringIncome = useBudgetStore((s) => s.updateRecurringIncome);
  const deleteRecurringIncome = useBudgetStore((s) => s.deleteRecurringIncome);
  const toggleRecurringIncome = useBudgetStore((s) => s.toggleRecurringIncome);
  const { t } = useTranslation();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RecurringIncome | null>(null);
  const [sourceName, setSourceName] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState<Currency>("HNL");

  if (!workspace) return null;

  const openCreate = () => {
    setEditing(null);
    setSourceName("");
    setAmount("");
    setCurrency(workspace.user.baseCurrency);
    setModalOpen(true);
  };

  const openEdit = (rec: RecurringIncome) => {
    setEditing(rec);
    setSourceName(rec.sourceName);
    setAmount(String(rec.expectedAmount));
    setCurrency(rec.currency);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    if (!sourceName.trim() || !Number.isFinite(num) || num <= 0) return;
    if (editing) {
      await updateRecurringIncome(editing.id, {
        sourceName: sourceName.trim(),
        expectedAmount: num,
        currency,
      });
    } else {
      await addRecurringIncome({
        sourceName: sourceName.trim(),
        expectedAmount: num,
        currency,
        active: true,
      });
    }
    setModalOpen(false);
  };

  return (
    <div className="space-y-5 max-w-3xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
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
              {t("ri.title")}
            </h1>
            <p className="text-xs text-[var(--muted)]">{t("ri.subtitle")}</p>
          </div>
        </div>
        <Button size="sm" variant="success" tooltip={t("btip.addRecInc")} onClick={openCreate}>
          <Plus className="h-4 w-4" />
          {t("ri.addBtn")}
        </Button>
      </div>

      {workspace.recurringIncome.length === 0 ? (
        <EmptyState
          title={t("ri.emptyTitle")}
          description={t("ri.emptyDesc")}
          action={
            <Button variant="success" tooltip={t("btip.addRecInc")} onClick={openCreate}>
              {t("ri.emptyBtn")}
            </Button>
          }
        />
      ) : (
        <Card padding="none" className="divide-y divide-[var(--border)] overflow-hidden">
          {workspace.recurringIncome.map((rec) => (
            <div
              key={rec.id}
              className={`flex flex-wrap items-center justify-between gap-3 px-5 py-4 ${
                !rec.active ? "opacity-60" : ""
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <CategoryIcon icon="trending-up" color="#10B981" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-semibold text-[var(--text)]">
                      {rec.sourceName}
                    </p>
                    <Badge variant={rec.active ? "green" : "neutral"}>
                      {rec.active ? t("common.active") : t("common.paused")}
                    </Badge>
                  </div>
                  <p className="text-xs text-[var(--muted)] tabular-nums">
                    {formatCurrency(rec.expectedAmount, rec.currency)} {t("ri.perMonth")}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  size="sm"
                  variant="ghost"
                  tooltip={t("btip.toggleActive")}
                  aria-label={t("btip.toggleActive")}
                  onClick={() => toggleRecurringIncome(rec.id)}
                >
                  <Power className="h-4 w-4" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  tooltip={t("btip.editItem")}
                  aria-label={t("btip.editItem")}
                  onClick={() => openEdit(rec)}
                >
                  <Edit3 className="h-4 w-4" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  tooltip={t("btip.deleteItem")}
                  aria-label={t("btip.deleteItem")}
                  onClick={() => deleteRecurringIncome(rec.id)}
                >
                  <Trash2 className="h-4 w-4 text-[#EF4444]" />
                </Button>
              </div>
            </div>
          ))}
        </Card>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? t("ri.editTitle") : t("ri.addTitle")}
        size="md"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Input
            label={t("ri.sourceLabel")}
            id="ri-name"
            required
            placeholder={t("ri.sourcePlaceholder")}
            value={sourceName}
            onChange={(e) => setSourceName(e.target.value)}
          />
          <AmountMathInput
            label={t("re.expectedAmount")}
            tooltip={t("tip.riAmount")}
            id="ri-amt"
            size="md"
            currency={currency}
            value={Number(amount) || 0}
            onChange={(val) => setAmount(val > 0 ? String(val) : "")}
          />
          <Select
            label={t("common.currency")}
            id="ri-cur"
            value={currency}
            onChange={(e) => setCurrency(e.target.value as Currency)}
          >
            <option value="HNL">HNL</option>
            <option value="USD">USD</option>
          </Select>
          <Button fullWidth variant="success" type="submit" tooltip={t("common.save")}>
            {editing ? t("common.saveChanges") : t("ri.addSourceBtn")}
          </Button>
        </form>
      </Modal>
    </div>
  );
}
