"use client";

import type { ReactNode } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

interface TooltipProps {
  text?: string;
  children: ReactNode;
  className?: string;
}

interface TooltipCoords {
  top: number;
  left: number;
  placement: "top" | "bottom";
}

function isFinePointer(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(hover: hover) and (pointer: fine)").matches;
}

/**
 * Lightweight desktop-only hover tooltip.
 * Uses fixed viewport-clamped positioning so it never gets clipped by overflow-hidden
 * cards or scrollable modals, and ignores touch devices so tooltips never get stuck.
 */
export function Tooltip({ text, children, className }: TooltipProps) {
  const [coords, setCoords] = useState<TooltipCoords | null>(null);
  const triggerRef = useRef<HTMLSpanElement>(null);

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const maxWidth = Math.min(230, window.innerWidth - 24);
    const half = maxWidth / 2;
    const centerX = rect.left + rect.width / 2;
    const clampedLeft = Math.min(
      window.innerWidth - 12 - half,
      Math.max(12 + half, centerX)
    );
    const placement: "top" | "bottom" = rect.top < 64 ? "bottom" : "top";
    const top = placement === "top" ? rect.top - 8 : rect.bottom + 8;
    setCoords({ top, left: clampedLeft, placement });
  }, []);

  useEffect(() => {
    if (!coords) return;
    const hide = () => setCoords(null);
    window.addEventListener("scroll", hide, true);
    window.addEventListener("resize", hide);
    return () => {
      window.removeEventListener("scroll", hide, true);
      window.removeEventListener("resize", hide);
    };
  }, [coords]);

  if (!text) return <>{children}</>;

  return (
    <span
      ref={triggerRef}
      className={cn("inline-flex", className)}
      onMouseEnter={() => {
        if (isFinePointer()) updatePosition();
      }}
      onMouseLeave={() => setCoords(null)}
      onFocus={() => {
        if (isFinePointer()) updatePosition();
      }}
      onBlur={() => setCoords(null)}
      onClick={() => setCoords(null)}
    >
      {children}
      {coords && (
        <span
          role="tooltip"
          style={{
            top: coords.top,
            left: coords.left,
            transform:
              coords.placement === "top"
                ? "translate(-50%, -100%)"
                : "translate(-50%, 0)",
          }}
          className="fixed z-[70] pointer-events-none max-w-[230px] rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-2.5 py-1.5 text-[11px] font-medium leading-snug text-center whitespace-normal break-words shadow-xl"
        >
          {text}
        </span>
      )}
    </span>
  );
}
