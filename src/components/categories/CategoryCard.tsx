"use client";

import { Pencil } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

import { Category } from "@/types/category";

interface CategoryCardProps {
  category: Category;
  onEdit?: (category: Category) => void;
}

export function CategoryCard({
  category,
  onEdit,
}: CategoryCardProps) {
  return (
    <Card className="transition-shadow hover:shadow-md">
      <CardContent className="flex items-center justify-between p-5">
        <div className="flex items-center gap-4">
          <div
            className="flex h-12 w-12 items-center justify-center rounded-xl text-2xl"
            style={{
              backgroundColor: `${category.color}20`,
            }}
          >
            {category.icon}
          </div>

          <div>
            <h3 className="font-semibold">
              {category.name}
            </h3>

            <div className="mt-1 flex items-center gap-2">
              <div
                className="h-3 w-3 rounded-full border"
                style={{
                  backgroundColor: category.color,
                }}
              />

              <span className="text-sm text-muted-foreground">
                {category.color}
              </span>
            </div>
          </div>
        </div>

        <Button
          size="icon"
          variant="ghost"
          onClick={() => onEdit?.(category)}
        >
          <Pencil className="h-4 w-4" />
        </Button>
      </CardContent>
    </Card>
  );
}