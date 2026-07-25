"use client";

import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import { Input } from "@/components/ui/input";

import { FormField } from "@/components/forms/FormField";
import { FormSection } from "@/components/forms/FormSection";
import { FormActions } from "@/components/forms/FormActions";

import { IconPicker } from "./IconPicker";
import { ColorPicker } from "./ColorPicker";

import {
  categorySchema,
  CategoryFormValues,
} from "@/lib/validations/category";

import { CategoryRepository } from "@/repositories/category/category.repository";

interface CategoryFormProps {
  loading?: boolean;

  defaultValues?: CategoryFormValues;

  onCancel?: () =>void;

  onSubmit: (values: CategoryFormValues) => void | Promise<void>;
}

export function CategoryForm({
  loading = false,
  defaultValues,
  onCancel,
  onSubmit,
}: CategoryFormProps) {
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors },
  } = useForm<CategoryFormValues>({
    resolver: zodResolver(categorySchema),

    defaultValues: defaultValues ?? {
      name: "",
      icon: "🍔",
      color: "#F97316",
    },
  });

  useEffect(() => {
    if (defaultValues) {
      reset(defaultValues);
    }
  }, [defaultValues, reset]);

  const icon = watch("icon");
  const color = watch("color");

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="space-y-8"
    >
      <FormSection
        title="Category"
        description="Choose how this category will appear."
      >
        <FormField
          label="Category Name"
          required
          error={errors.name?.message}
        >
          <Input
            placeholder="Food"
            {...register("name")}
          />
        </FormField>

        <FormField
          label="Icon"
          required
          error={errors.icon?.message}
        >
          <IconPicker
            value={icon}
            onChange={(value) =>
              setValue("icon", value, {
                shouldValidate: true,
              })
            }
          />
        </FormField>

        <FormField
          label="Color"
          required
          error={errors.color?.message}
        >
          <ColorPicker
            value={color}
            onChange={(value) =>
              setValue("color", value, {
                shouldValidate: true,
              })
            }
          />
        </FormField>
      </FormSection>

      <FormActions
        loading={loading}
        submitText="Save Category"
        onCancel={onCancel}
      />
    </form>
  );
}