"use client";

import {
  Award,
  Briefcase,
  Car,
  Coffee,
  CreditCard,
  Flame,
  Gamepad2,
  Gift,
  GraduationCap,
  Heart,
  Home,
  Landmark,
  MoreHorizontal,
  Music,
  PieChart,
  PiggyBank,
  Plane,
  Repeat,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Snowflake,
  Tag,
  Target,
  TrendingUp,
  Trophy,
  Utensils,
  Wallet,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

export const ICON_MAP: Record<string, LucideIcon> = {
  home: Home,
  utensils: Utensils,
  "piggy-bank": PiggyBank,
  car: Car,
  zap: Zap,
  gamepad: Gamepad2,
  "more-horizontal": MoreHorizontal,
  wallet: Wallet,
  "shopping-bag": ShoppingBag,
  coffee: Coffee,
  heart: Heart,
  plane: Plane,
  gift: Gift,
  music: Music,
  briefcase: Briefcase,
  smartphone: Smartphone,
  "graduation-cap": GraduationCap,
  "credit-card": CreditCard,
  landmark: Landmark,
  tag: Tag,
  target: Target,
  "pie-chart": PieChart,
  "shield-check": ShieldCheck,
  flame: Flame,
  "trending-up": TrendingUp,
  repeat: Repeat,
  award: Award,
  trophy: Trophy,
  snowflake: Snowflake,
};

export const CATEGORY_ICON_CHOICES = [
  "home",
  "utensils",
  "piggy-bank",
  "car",
  "zap",
  "gamepad",
  "shopping-bag",
  "coffee",
  "heart",
  "plane",
  "gift",
  "music",
  "briefcase",
  "smartphone",
  "graduation-cap",
  "landmark",
  "credit-card",
  "more-horizontal",
];

export const CATEGORY_COLOR_CHOICES = [
  "#6D28D9",
  "#10B981",
  "#EC4899",
  "#F97316",
  "#F59E0B",
  "#6366F1",
  "#3B82F6",
  "#14B8A6",
  "#EF4444",
  "#64748B",
];

export function CategoryIcon({
  icon,
  color = "#6D28D9",
  size = "md",
  solid = false,
  className,
}: {
  icon: string;
  color?: string;
  size?: "sm" | "md" | "lg";
  solid?: boolean;
  className?: string;
}) {
  const Icon = ICON_MAP[icon] ?? Tag;
  const sizes = {
    sm: { box: "h-8 w-8 rounded-xl", icon: "h-4 w-4" },
    md: { box: "h-10 w-10 rounded-2xl", icon: "h-5 w-5" },
    lg: { box: "h-12 w-12 rounded-2xl", icon: "h-6 w-6" },
  };
  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center",
        sizes[size].box,
        className
      )}
      style={{
        backgroundColor: solid ? color : `${color}1F`,
        color: solid ? "#FFFFFF" : color,
      }}
    >
      <Icon className={sizes[size].icon} />
    </div>
  );
}
