"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Info } from "lucide-react";
import { cn } from "@/lib/utils";

interface HelpTipProps {
  text: string;
  align?: "left" | "center" | "right";
  className?: string;
}

interface TipCoords {
  top: number;
  left: number;
  placement: "top" | "bottom";
}

/**
 * Plain-language tooltip popover that works on both desktop hover/focus
 * and mobile tap. Uses fixed viewport-clamped positioning so it never
 * clips inside scrollable modals or overflow-hidden cards.
 */
export function HelpTip({ text, className }: HelpTipProps) {
  const [coords, setCoords] = useState<TipCoords | null>(null);
  const wrapperRef = useRef<HTMLSpanElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const openTip = useCallback(() => {
    const el = buttonRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const tipWidth = Math.min(240, window.innerWidth - 24);
    const desiredLeft = rect.left + rect.width / 2 - tipWidth / 2;
    const clampedLeft = Math.min(
      window.innerWidth - tipWidth - 12,
      Math.max(12, desiredLeft)
    );
    const placement: "top" | "bottom" = rect.top < 110 ? "bottom" : "top";
    const top = placement === "top" ? rect.top - 8 : rect.bottom + 8;
    setCoords({ top, left: clampedLeft, placement });
  }, []);

  const closeTip = useCallback(() => setCoords(null), []);

  useEffect(() => {
    if (!coords) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        closeTip();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeTip();
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", closeTip, true);
    window.addEventListener("resize", closeTip);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", closeTip, true);
      window.removeEventListener("resize", closeTip);
    };
  }, [coords, closeTip]);

  return (
    <span
      ref={wrapperRef}
      className={cn("relative inline-flex items-center align-middle", className)}
      onMouseEnter={openTip}
      onMouseLeave={closeTip}
    >
      <button
        ref={buttonRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (coords) closeTip();
          else openTip();
        }}
        onFocus={openTip}
        onBlur={closeTip}
        aria-label={text}
        aria-expanded={Boolean(coords)}
        className="inline-flex h-5 w-5 items-center justify-center rounded-full text-[var(--muted)] hover:bg-purple-100 hover:text-[#6D28D9] dark:hover:bg-purple-500/20 dark:hover:text-purple-300 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6D28D9]/40"
      >
        <Info className="h-3.5 w-3.5" />
      </button>

      {coords && (
        <span
          role="tooltip"
          style={{
            top: coords.top,
            left: coords.left,
            width: "min(240px, calc(100vw - 24px))",
            transform: coords.placement === "top" ? "translateY(-100%)" : "translateY(0)",
          }}
          className="fixed z-[70] pointer-events-none rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-left text-[11px] font-normal leading-relaxed text-[var(--text)] whitespace-normal break-words shadow-xl"
        >
          {text}
        </span>
      )}
    </span>
  );
}
