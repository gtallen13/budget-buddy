"use client";

import { cn } from "@/lib/utils";
import {CATEGORY_ICONS} from "../../constants/category-options";

interface IconPickerProps {
  value: string;
  onChange: (icon: string) => void;
}

export function IconPicker({
  value,
  onChange,
}: IconPickerProps) {
  return (
    <div className="grid grid-cols-6 gap-3">
      {CATEGORY_ICONS.map((icon:string) => (
        <button
          key={icon}
          type="button"
          onClick={() => onChange(icon)}
          className={cn(
            "flex h-14 w-14 items-center justify-center rounded-lg border text-2xl transition-all hover:scale-105 hover:border-primary",
            value === icon &&
              "border-primary bg-primary/10 ring-2 ring-primary"
          )}
        >
          {icon}
        </button>
      ))}
    </div>
  );
}