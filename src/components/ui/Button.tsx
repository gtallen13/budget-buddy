"use client";

import type { ButtonHTMLAttributes, MouseEvent } from "react";
import { cn } from "@/lib/utils";
import { Tooltip } from "@/components/ui/Tooltip";
import { hapticTap } from "@/lib/mobile/capacitor";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "success" | "danger" | "ghost" | "outline";
  size?: "sm" | "md" | "lg";
  fullWidth?: boolean;
  tooltip?: string;
}

export function Button({
  variant = "primary",
  size = "md",
  fullWidth = false,
  tooltip,
  className,
  children,
  title,
  onClick,
  disabled,
  ...props
}: ButtonProps) {
  const variants: Record<NonNullable<ButtonProps["variant"]>, string> = {
    primary:
      "bg-[#6D28D9] text-white hover:bg-[#5B21B6] active:scale-[0.99] shadow-sm shadow-purple-500/20 disabled:bg-purple-300 dark:disabled:bg-purple-900/50",
    secondary:
      "bg-[var(--surface-subtle)] text-[var(--text)] hover:bg-slate-200 dark:hover:bg-slate-700",
    success:
      "bg-[#10B981] text-white hover:bg-emerald-600 active:scale-[0.99] shadow-sm shadow-emerald-500/20",
    danger:
      "bg-[#EF4444] text-white hover:bg-red-600 active:scale-[0.99] shadow-sm shadow-red-500/20",
    outline:
      "border border-[var(--border)] bg-[var(--card)] text-[var(--text)] hover:bg-[var(--surface-subtle)]",
    ghost: "bg-transparent text-[var(--text)] hover:bg-[var(--surface-subtle)]",
  };

  const sizes: Record<NonNullable<ButtonProps["size"]>, string> = {
    sm: "min-h-[38px] px-3.5 text-sm rounded-xl",
    md: "min-h-[44px] px-5 text-sm rounded-2xl",
    lg: "min-h-[50px] px-6 text-base rounded-2xl",
  };

  const handleClick = (e: MouseEvent<HTMLButtonElement>) => {
    if (!disabled && (variant === "primary" || variant === "success" || variant === "danger")) {
      void hapticTap("light");
    }
    onClick?.(e);
  };

  const buttonEl = (
    <button
      title={title ?? tooltip}
      disabled={disabled}
      onClick={handleClick}
      className={cn(
        "inline-flex items-center justify-center gap-2 font-semibold transition-all duration-150 cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6D28D9]/50 whitespace-normal text-center leading-snug",
        variants[variant],
        sizes[size],
        fullWidth && "w-full",
        className
      )}
      {...props}
    >
      {children}
    </button>
  );

  if (tooltip) {
    return (
      <Tooltip text={tooltip} className={fullWidth ? "w-full" : undefined}>
        {buttonEl}
      </Tooltip>
    );
  }

  return buttonEl;
}
