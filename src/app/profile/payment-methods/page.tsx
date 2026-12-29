"use client";

import { useState } from "react";
import Link from "next/link";
import { Archive, ArrowLeft, Edit3, Plus, RotateCcw } from "lucide-react";
import type { Currency, PaymentMethod, PaymentMethodType } from "@/types/models";
import { useBudgetStore } from "@/store/useBudgetStore";
import { useTranslation } from "@/lib/i18n/useTranslation";
import { translatePaymentMethodName } from "@/lib/i18n/translations";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Input, Select } from "@/components/ui/FormFields";
import { Modal } from "@/components/ui/Modal";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { Tooltip } from "@/components/ui/Tooltip";

export default function PaymentMethodsPage() {
  const workspace = useBudgetStore((s) => s.workspace);
  const addPaymentMethod = useBudgetStore((s) => s.addPaymentMethod);
  const updatePaymentMethod = useBudgetStore((s) => s.updatePaymentMethod);
  const archivePaymentMethod = useBudgetStore((s) => s.archivePaymentMethod);
  const restorePaymentMethod = useBudgetStore((s) => s.restorePaymentMethod);
  const { language, t } = useTranslation();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PaymentMethod | null>(null);
  const [name, setName] = useState("");
  const [type, setType] = useState<PaymentMethodType>("debit");
  const [currency, setCurrency] = useState<Currency>("HNL");

  if (!workspace) return null;

  const active = workspace.paymentMethods.filter((p) => !p.archived);
  const archived = workspace.paymentMethods.filter((p) => p.archived);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setType("debit");
    setCurrency(workspace.user.baseCurrency);
    setModalOpen(true);
  };

  const openEdit = (pm: PaymentMethod) => {
    setEditing(pm);
    setName(pm.name);
    setType(pm.type);
    setCurrency(pm.currency);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (editing) {
      await updatePaymentMethod(editing.id, { name, type, currency });
    } else {
      await addPaymentMethod({ name, type, currency });
    }
    setModalOpen(false);
  };

  const typeColor = (tp: PaymentMethodType) =>
    tp === "credit" ? "#6D28D9" : tp === "debit" ? "#3B82F6" : "#F97316";
  const typeLabel = (tp: PaymentMethodType) =>
    tp === "cash" ? t("pm.typeCash") : tp === "debit" ? t("pm.typeDebit") : t("pm.typeCredit");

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
              {t("pm.title")}
            </h1>
            <p className="text-xs text-[var(--muted)]">{t("pm.subtitle")}</p>
          </div>
        </div>
        <Button size="sm" tooltip={t("btip.addPm")} onClick={openCreate}>
          <Plus className="h-4 w-4" />
          {t("pm.addBtn")}
        </Button>
      </div>

      <Card padding="none" className="divide-y divide-[var(--border)] overflow-hidden">
        {active.map((pm) => (
          <div key={pm.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
            <div className="flex items-center gap-3 min-w-0">
              <CategoryIcon icon="credit-card" color={typeColor(pm.type)} />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[var(--text)]">
                  {translatePaymentMethodName(pm.name, language)}
                </p>
                <p className="text-xs text-[var(--muted)]">
                  {typeLabel(pm.type)} · {pm.currency}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                size="sm"
                variant="ghost"
                tooltip={t("btip.editPm")}
                aria-label={t("btip.editPm")}
                onClick={() => openEdit(pm)}
              >
                <Edit3 className="h-4 w-4" />
              </Button>
              <Button
                size="sm"
                variant="outline"
                tooltip={t("btip.archivePm")}
                onClick={() => archivePaymentMethod(pm.id)}
              >
                <Archive className="h-4 w-4" />
                {t("common.archive")}
              </Button>
            </div>
          </div>
        ))}
      </Card>

      {archived.length > 0 && (
        <div className="space-y-2.5">
          <h2 className="font-display text-sm font-bold text-[var(--muted)] px-1">
            {t("common.archived")}
          </h2>
          <Card padding="none" className="divide-y divide-[var(--border)] overflow-hidden opacity-85">
            {archived.map((pm) => (
              <div key={pm.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                <div className="flex items-center gap-3 min-w-0">
                  <CategoryIcon icon="credit-card" color={typeColor(pm.type)} />
                  <span className="truncate text-sm font-semibold text-[var(--text)]">
                    {translatePaymentMethodName(pm.name, language)}
                  </span>
                  <Badge variant="neutral">{t("common.archived")}</Badge>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  tooltip={t("btip.restorePm")}
                  onClick={() => restorePaymentMethod(pm.id)}
                >
                  <RotateCcw className="h-4 w-4" />
                  {t("common.restore")}
                </Button>
              </div>
            ))}
          </Card>
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? t("pm.editTitle") : t("pm.addTitle")}
        size="sm"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Input
            label={t("pm.nameLabel")}
            id="pm-name"
            required
            placeholder={t("pm.namePlaceholder")}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Select
            label={t("pm.typeLabel")}
            id="pm-type"
            value={type}
            onChange={(e) => setType(e.target.value as PaymentMethodType)}
          >
            <option value="cash">{t("pm.typeCash")}</option>
            <option value="debit">{t("pm.typeDebit")}</option>
            <option value="credit">{t("pm.typeCredit")}</option>
          </Select>
          <Select
            label={t("pm.defaultCurrency")}
            id="pm-cur"
            value={currency}
            onChange={(e) => setCurrency(e.target.value as Currency)}
          >
            <option value="HNL">HNL</option>
            <option value="USD">USD</option>
          </Select>
          <Button fullWidth type="submit">
            {editing ? t("common.saveChanges") : t("pm.addTitle")}
          </Button>
        </form>
      </Modal>
    </div>
  );
}
