"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Check, Copy, RotateCcw } from "lucide-react";

export default function AppErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    console.error("Budget Buddy client error:", error);
  }, [error]);

  const details = [
    `${error.name || "Error"}: ${error.message || "Unknown client error"}`,
    error.digest ? `Digest: ${error.digest}` : null,
    error.stack ? error.stack.split("\n").slice(0, 8).join("\n") : null,
  ]
    .filter(Boolean)
    .join("\n");

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(details);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="flex min-h-[60vh] items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-[28px] border border-[var(--border)] bg-[var(--card)] p-6 shadow-lg space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-red-50 dark:bg-red-500/15 text-[#EF4444]">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold text-[var(--text)]">
              Something went wrong
            </h2>
            <p className="mt-1 text-xs text-[var(--muted)] leading-relaxed">
              An unexpected error interrupted this screen. Your saved data is safe — try recovering below, or copy the error details so we can fix it right away.
            </p>
          </div>
        </div>

        <details open className="rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5 text-xs">
          <summary className="cursor-pointer font-semibold text-[var(--text)]">
            Technical error details
          </summary>
          <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-all font-mono text-[11px] text-red-700 dark:text-red-300">
            {details}
          </pre>
        </details>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3.5 text-xs font-semibold text-[var(--text)] hover:bg-[var(--surface-subtle)] cursor-pointer"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-[#10B981]" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? "Copied!" : "Copy error"}
          </button>
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#6D28D9] px-4 text-xs font-semibold text-white hover:bg-[#5B21B6] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Try Again
          </button>
        </div>
      </div>
    </div>
  );
}
