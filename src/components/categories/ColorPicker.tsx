"use client";

import { cn } from "@/lib/utils";
import { CATEGORY_COLORS } from "@/constants/category-options";

interface ColorPickerProps {
  value: string;
  onChange: (color: string) => void;
}

export function ColorPicker({
  value,
  onChange,
}: ColorPickerProps) {
  return (
    <div className="grid grid-cols-6 gap-3">
      {CATEGORY_COLORS.map((color) => (
        <button
          key={color}
          type="button"
          onClick={() => onChange(color)}
          className={cn(
            "h-12 w-12 rounded-full border-2 transition-all hover:scale-110",
            value === color
              ? "ring-4 ring-primary border-primary"
              : "border-muted"
          )}
          style={{
            backgroundColor: color,
          }}
        />
      ))}
    </div>
  );
}