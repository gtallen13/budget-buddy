"use client";

import { useState } from "react";
import Link from "next/link";
import { Archive, ArrowLeft, Edit3, Plus, RotateCcw } from "lucide-react";
import type { Category } from "@/types/models";
import { useBudgetStore } from "@/store/useBudgetStore";
import { useTranslation } from "@/lib/i18n/useTranslation";
import { translateCategoryName } from "@/lib/i18n/translations";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Input } from "@/components/ui/FormFields";
import { Modal } from "@/components/ui/Modal";
import {
  CATEGORY_COLOR_CHOICES,
  CATEGORY_ICON_CHOICES,
  CategoryIcon,
} from "@/components/ui/CategoryIcon";
import { Tooltip } from "@/components/ui/Tooltip";

export default function CategoriesPage() {
  const workspace = useBudgetStore((s) => s.workspace);
  const addCategory = useBudgetStore((s) => s.addCategory);
  const updateCategory = useBudgetStore((s) => s.updateCategory);
  const archiveCategory = useBudgetStore((s) => s.archiveCategory);
  const restoreCategory = useBudgetStore((s) => s.restoreCategory);
  const { language, t } = useTranslation();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [name, setName] = useState("");
  const [icon, setIcon] = useState("shopping-bag");
  const [color, setColor] = useState("#6D28D9");

  if (!workspace) return null;

  const active = workspace.categories.filter((c) => !c.archived && !c.isSystem);
  const archived = workspace.categories.filter((c) => c.archived);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setIcon("shopping-bag");
    setColor("#6D28D9");
    setModalOpen(true);
  };

  const openEdit = (cat: Category) => {
    setEditing(cat);
    setName(cat.name);
    setIcon(cat.icon);
    setColor(cat.color);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (editing) {
      await updateCategory(editing.id, { name, icon, color });
    } else {
      await addCategory({ name, icon, color });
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
              {t("cat.title")}
            </h1>
            <p className="text-xs text-[var(--muted)]">{t("cat.subtitle")}</p>
          </div>
        </div>
        <Button size="sm" tooltip={t("btip.addCategory")} onClick={openCreate}>
          <Plus className="h-4 w-4" />
          {t("cat.newBtn")}
        </Button>
      </div>

      <Card padding="none" className="divide-y divide-[var(--border)] overflow-hidden">
        {active.map((cat) => (
          <div key={cat.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
            <div className="flex items-center gap-3 min-w-0">
              <CategoryIcon icon={cat.icon} color={cat.color} />
              <span className="truncate text-sm font-semibold text-[var(--text)]">
                {translateCategoryName(cat.name, language)}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                size="sm"
                variant="ghost"
                tooltip={t("btip.editCategory")}
                aria-label={t("btip.editCategory")}
                onClick={() => openEdit(cat)}
              >
                <Edit3 className="h-4 w-4" />
              </Button>
              <Button
                size="sm"
                variant="outline"
                tooltip={t("btip.archiveCategory")}
                onClick={() => archiveCategory(cat.id)}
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
            {t("cat.archivedHeading")}
          </h2>
          <Card padding="none" className="divide-y divide-[var(--border)] overflow-hidden opacity-85">
            {archived.map((cat) => (
              <div key={cat.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                <div className="flex items-center gap-3 min-w-0">
                  <CategoryIcon icon={cat.icon} color={cat.color} />
                  <span className="truncate text-sm font-semibold text-[var(--text)]">
                    {translateCategoryName(cat.name, language)}
                  </span>
                  <Badge variant="neutral">{t("common.archived")}</Badge>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  tooltip={t("btip.restoreCategory")}
                  onClick={() => restoreCategory(cat.id)}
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
        title={editing ? t("cat.editTitle") : t("cat.newBtn")}
        size="sm"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="flex justify-center">
            <CategoryIcon icon={icon} color={color} size="lg" />
          </div>
          <Input
            label={t("cat.nameLabel")}
            id="cat-name"
            required
            placeholder={t("cat.namePlaceholder")}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <div>
            <p className="text-sm font-medium text-[var(--text)] mb-2">{t("cat.colorLabel")}</p>
            <div className="flex flex-wrap gap-2">
              {CATEGORY_COLOR_CHOICES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`h-8 w-8 rounded-full cursor-pointer transition-transform ${
                    color === c ? "scale-110 ring-2 ring-offset-2 ring-[#6D28D9]" : ""
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>
          <div>
            <p className="text-sm font-medium text-[var(--text)] mb-2">{t("cat.iconLabel")}</p>
            <div className="grid grid-cols-8 gap-2">
              {CATEGORY_ICON_CHOICES.map((ic) => (
                <button
                  key={ic}
                  type="button"
                  onClick={() => setIcon(ic)}
                  className={`flex h-9 w-9 items-center justify-center rounded-xl border cursor-pointer ${
                    icon === ic
                      ? "border-[#6D28D9] bg-purple-50 dark:bg-purple-500/20"
                      : "border-[var(--border)]"
                  }`}
                >
                  <CategoryIcon icon={ic} color={color} size="sm" />
                </button>
              ))}
            </div>
          </div>
          <Button fullWidth type="submit">
            {editing ? t("common.saveChanges") : t("cat.createBtn")}
          </Button>
        </form>
      </Modal>
    </div>
  );
}
