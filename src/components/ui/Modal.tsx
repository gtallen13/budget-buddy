"use client";

import type { ReactNode } from "react";
import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/lib/i18n/useTranslation";
import { Tooltip } from "@/components/ui/Tooltip";
import { pushBackHandler } from "@/lib/mobile/nativeBack";

let openModalCount = 0;

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  size?: "sm" | "md" | "lg" | "xl";
  children: ReactNode;
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  size = "md",
  children,
}: ModalProps) {
  const { t } = useTranslation();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
    };
    window.addEventListener("keydown", onKey);
    const removeBack = pushBackHandler(() => {
      onCloseRef.current();
      return true;
    });
    openModalCount += 1;
    if (openModalCount === 1) {
      document.body.style.overflow = "hidden";
    }
    return () => {
      window.removeEventListener("keydown", onKey);
      removeBack();
      openModalCount = Math.max(0, openModalCount - 1);
      if (openModalCount === 0) {
        document.body.style.overflow = "";
      }
    };
  }, [open]);

  if (!open) return null;

  const widths = {
    sm: "max-w-md",
    md: "max-w-lg",
    lg: "max-w-2xl",
    xl: "max-w-3xl",
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div
        className="bb-backdrop-in absolute inset-0 bg-slate-950/50 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
      />
      <div
        className={cn(
          "bb-sheet-up sm:bb-modal-pop relative z-10 w-full max-h-[92vh] overflow-y-auto overflow-x-hidden rounded-t-[28px] sm:rounded-[28px] border border-[var(--border)] bg-[var(--card)] shadow-2xl",
          widths[size]
        )}
      >
        <div
          className="mx-auto mt-2.5 mb-0.5 h-1.5 w-10 rounded-full bg-[var(--border)] sm:hidden"
          aria-hidden="true"
        />
        {(title || subtitle) && (
          <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-[var(--border)] bg-[var(--card)]/95 px-4 sm:px-6 py-4 backdrop-blur">
            <div className="min-w-0 flex-1">
              {title && (
                <h2 className="font-display text-lg font-semibold leading-snug text-[var(--text)] break-words">
                  {title}
                </h2>
              )}
              {subtitle && (
                <p className="text-xs leading-snug text-[var(--muted)] mt-0.5 break-words">
                  {subtitle}
                </p>
              )}
            </div>
            <Tooltip text={t("common.close")}>
              <button
                type="button"
                onClick={onClose}
                aria-label={t("common.close")}
                title={t("common.close")}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)] cursor-pointer transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </Tooltip>
          </div>
        )}
        <div className="p-4 pb-[calc(1rem+var(--safe-bottom))] sm:p-6 min-w-0 break-words">
          {children}
        </div>
      </div>
    </div>
  );
}
