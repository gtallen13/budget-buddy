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
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
export default function CategoriesPage() {
  const { user } = useAuthStore();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(null);

  const {
    categories,
    loading,
    error,

    showArchived,
    setShowArchived,


    createCategory,
    updateCategory,
    archiveCategory,
    restoreCategory,
  } = useCategories(user?.uid);

  const activeCategories = categories.filter(
    category => !category.archived
  );

  const archivedCategories = categories.filter(
      category => category.archived
  );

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

            <div className="mb-6 flex items-center gap-3">
              <Switch
                  id="showArchived"
                  checked={showArchived}
                  onCheckedChange={setShowArchived}
              />
              <Label htmlFor="showArchived">
                  Show Archived Categories
              </Label>
          </div>
              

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
                try {
                  if (!user) return;

                  if (selectedCategory) {
                    await updateCategory(selectedCategory.id, {
                      name: values.name.trim(),
                      icon: values.icon,
                      color: values.color,
                    });
                    toast.success("Category updated.");
                  } else {
                    await createCategory({
                      userId: user.uid,
                      name: values.name.trim(),
                      icon: values.icon,
                      color: values.color,
                      archived: false,
                    });
                    toast.success("Category created.");
                  }

                  setSelectedCategory(null);

                } catch (error) {
                  toast.error(
                    error instanceof Error
                      ? error.message
                      : "Something went wrong."
                  );
                }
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
            {activeCategories.length === 0 ? (
              <div className="rounded-lg border border-dashed p-10 text-center">
                <h3 className="text-lg font-semibold">
                  No categories yet
                </h3>

                <p className="mt-2 text-sm text-muted-foreground">
                  Create your first category to organize your budget.
                </p>
              </div>
            ) : (
              activeCategories.map((category) => (
                <CategoryCard
                  key={category.id}
                  category={category}
                  onEdit={(category) => {
                    setSelectedCategory(category);
                    setDialogOpen(true);
                  }}
                  onArchive={async (category) => {
                    await archiveCategory(category.id);
                  }}
                />
              ))
            )}

            {showArchived && (
              <>
                <div className="my-6 border-t pt-6">
                  <h2 className="text-lg font-semibold">
                    Archived Categories
                  </h2>
                </div>

                {archivedCategories.length === 0 ? (
                  <div className="rounded-lg border border-dashed p-8 text-center">
                    <p className="text-sm text-muted-foreground">
                      No archived categories.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {archivedCategories.map((category) => (
                      <CategoryCard
                        key={category.id}
                        category={category}
                        onEdit={(category) => {
                          setSelectedCategory(category);
                          setDialogOpen(true);
                        }}
                        onRestore={async (category) => {
                          await restoreCategory(category.id);
                        }}
                      />
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

        </div>
      </AppLayout>
    </ProtectedRoute>
  );
}