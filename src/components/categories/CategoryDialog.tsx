"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

import { CategoryForm } from "./CategoryForm";
import { CategoryFormValues } from "@/lib/validations/category";
import { CategoryRepository } from "@/repositories/category/category.repository";

interface CategoryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;

  title?: string;
  trigger?: React.ReactNode;

  loading?: boolean;
  defaultValues?: CategoryFormValues;

  onSubmit: (
    values: CategoryFormValues
  ) => Promise<void>;
}

export function CategoryDialog({
  open,
  onOpenChange,
  title = "New Category",
  trigger,
  loading = false,
  defaultValues,
  onSubmit,
}: CategoryDialogProps) {

  
  
  async function handleSubmit(values: CategoryFormValues) {

    await onSubmit(values);
    onOpenChange(false);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      {trigger && (
        <DialogTrigger asChild>
          {trigger}
        </DialogTrigger>
      )}

      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>

        <CategoryForm
          loading={loading}
          defaultValues={defaultValues}
          onCancel={() => onOpenChange(false)}
          onSubmit={handleSubmit}
        />
      </DialogContent>
    </Dialog>
  );
}