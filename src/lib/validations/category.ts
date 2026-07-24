import { z } from "zod";

export const categorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Category name must be at least 2 characters.")
    .max(30, "Category name cannot exceed 30 characters."),

  icon: z
    .string()
    .min(1, "Please select an icon."),

  color: z
    .string()
    .regex(
      /^#[0-9A-Fa-f]{6}$/,
      "Please select a valid color."
    ),
});

export type CategoryFormValues = z.infer<typeof categorySchema>;