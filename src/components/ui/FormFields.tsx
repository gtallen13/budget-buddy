import type { InputHTMLAttributes, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/utils";
import { HelpTip } from "@/components/ui/HelpTip";

interface FieldWrapperProps {
  label: string;
  hint?: string;
  tooltip?: string;
  error?: string;
  htmlFor?: string;
  className?: string;
}

export function FieldLabel({
  label,
  htmlFor,
  tooltip,
}: {
  label: string;
  htmlFor?: string;
  tooltip?: string;
}) {
  return (
    <div className="mb-1.5 flex items-center gap-1.5">
      <label
        htmlFor={htmlFor}
        className="block text-sm font-medium text-[var(--text)]"
      >
        {label}
      </label>
      {tooltip && <HelpTip text={tooltip} align="left" />}
    </div>
  );
}

const inputBase =
  "w-full min-h-[44px] rounded-2xl border border-[var(--border)] bg-[var(--card)] px-4 text-sm text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[#6D28D9] focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/20 transition-colors";

export function Input({
  label,
  hint,
  tooltip,
  error,
  className,
  id,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & FieldWrapperProps) {
  return (
    <div className={className}>
      <FieldLabel label={label} htmlFor={id} tooltip={tooltip} />
      <input id={id} className={cn(inputBase, error && "border-red-500")} {...props} />
      {hint && !error && <p className="mt-1 text-xs text-[var(--muted)]">{hint}</p>}
      {error && <p className="mt-1 text-xs text-red-500">{error}</p>}
    </div>
  );
}

export function Select({
  label,
  hint,
  tooltip,
  error,
  className,
  id,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & FieldWrapperProps) {
  return (
    <div className={className}>
      <FieldLabel label={label} htmlFor={id} tooltip={tooltip} />
      <select id={id} className={cn(inputBase, error && "border-red-500")} {...props}>
        {children}
      </select>
      {hint && !error && <p className="mt-1 text-xs text-[var(--muted)]">{hint}</p>}
      {error && <p className="mt-1 text-xs text-red-500">{error}</p>}
    </div>
  );
}

export function Textarea({
  label,
  hint,
  tooltip,
  error,
  className,
  id,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & FieldWrapperProps) {
  return (
    <div className={className}>
      <FieldLabel label={label} htmlFor={id} tooltip={tooltip} />
      <textarea
        id={id}
        className={cn(inputBase, "py-3 min-h-[84px] resize-none", error && "border-red-500")}
        {...props}
      />
      {hint && !error && <p className="mt-1 text-xs text-[var(--muted)]">{hint}</p>}
      {error && <p className="mt-1 text-xs text-red-500">{error}</p>}
    </div>
  );
}
