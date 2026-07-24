"use client";

import ProtectedRoute from "@/components/auth/protected-route";
import { useAuthStore } from "@/stores/auth-store";
import { useCategories } from "@/hooks/useCategories";
import { CategoryDialog } from "@/components/categories/CategoryDialog";
import AppLayout from "@/components/layout/app-layout";
import { CategoryCard } from "@/components/categories/CategoryCard";
import { Category } from "@/types/category";
import { useState } from "react";
import {Button} from "@/components/ui/button"; 
import { Plus } from "lucide-react";
export default function CategoriesPage() {
  const { user } = useAuthStore();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(null);

  const {
    categories,
    loading,
    error,
    createCategory,
    updateCategory
  } = useCategories(user?.uid);

  return (
    <ProtectedRoute>
      <AppLayout>
        <div className="container mx-auto max-w-4xl p-6">

          <div className="flex items-center gap-2">
            <Button
              onClick={() => {
                setSelectedCategory(null);
                setDialogOpen(true);
              }}
            >
              <Plus className="mr-2 h-4 w-4" />
              Add Category
            </Button>

            <CategoryDialog
              open={dialogOpen}
              onOpenChange={(open) => {
                setDialogOpen(open);

                if (!open) {
                  setSelectedCategory(null);
                }
              }}
              title={selectedCategory ? "Edit Category" : "New Category"}
              defaultValues={
                selectedCategory
                  ? {
                      name: selectedCategory.name,
                      icon: selectedCategory.icon,
                      color: selectedCategory.color,
                    }
                  : undefined
              }
              onSubmit={async (values) => {
                if (!user) return;

                if (selectedCategory) {
                  await updateCategory(selectedCategory.id, {
                    name: values.name,
                    icon: values.icon,
                    color: values.color,
                  });
                } else {
                  await createCategory({
                    userId: user.uid,
                    name: values.name,
                    icon: values.icon,
                    color: values.color,
                    archived: false,
                  });
                }
                setSelectedCategory(null);
              }}
            />
          </div>

          {loading && (
            <p>Loading categories...</p>
          )}

          {error && (
            <p className="text-red-500">
              {error}
            </p>
          )}

          {!loading && categories.length === 0 && (
            <div className="rounded-lg border p-6">
              <h2 className="font-semibold">
                No categories yet
              </h2>

              <p className="text-muted-foreground mt-2">
                Your categories will appear here.
              </p>
            </div>
          )}

          <div className="space-y-3">
            {categories.map((category) => (
              <CategoryCard
                key={category.id}
                category={category}
                onEdit={(category) => {
                  setSelectedCategory(category);
                  setDialogOpen(true);
                }}
              />
            ))}
          </div>

        </div>
      </AppLayout>
    </ProtectedRoute>
  );
}