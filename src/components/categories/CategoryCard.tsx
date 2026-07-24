"use client";

import { Pencil, Archive, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

import { Category } from "@/types/category";

interface CategoryCardProps {
  category: Category;

  onEdit?: (category: Category) => void;
  onArchive?: (category: Category) => void;
  onRestore?: (category: Category) => void;
}

export function CategoryCard({
  category,
  onEdit,
  onArchive,
  onRestore,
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

        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onEdit?.(category)}
          >
            <Pencil className="h-4 w-4" />
          </Button>

          {category.archived ? (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => onRestore?.(category)}
            >
              <RotateCcw className="h-4 w-4" />
            </Button>
          ) : (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => onArchive?.(category)}
            >
              <Archive className="h-4 w-4" />
            </Button>
          )}
        </div>

      </CardContent>
    </Card>
  );
}