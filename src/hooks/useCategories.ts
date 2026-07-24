"use client";

import { useCallback, useEffect, useState } from "react";

import { CategoryRepository,CategoryStatus } from "@/repositories/category/category.repository";
import { Category } from "@/types/category";
type CreateCategoryInput = {
  userId: string;
  name: string;
  icon: string;
  color: string;
  archived: boolean;
};


export function useCategories(userId?: string) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);


  const loadCategories = useCallback(async () => {
  if (!userId) {
    setCategories([]);
    setLoading(false);
    return;
  }

  setLoading(true);

  try {
    const data = await CategoryRepository.getCategories( userId, showArchived)

    setCategories(data);
    setError(null);
  } catch (err) {
    console.error(err);
    setError("Failed to load categories.");
  } finally {
    setLoading(false);
  }
}, [userId, showArchived]);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  const createCategory = async (
    category: CreateCategoryInput
  ) => {
    await CategoryRepository.createCategory(category);
    await loadCategories();
  };

  const updateCategory = async (
    id: string,
    data: Partial<Category>
  ) => {
    await CategoryRepository.updateCategory(id, data);
    await loadCategories();
  };

  const archiveCategory = async (id: string) => {
    await CategoryRepository.archiveCategory(id);
    await loadCategories();
  };

  const restoreCategory = async (id: string) => {
    await CategoryRepository.restoreCategory(id);
    await loadCategories();
  };

  return {
    categories,
    loading,
    error,

    showArchived,
    setShowArchived,

    createCategory,
    updateCategory,
    archiveCategory,
    restoreCategory,

    refresh: loadCategories,
  };
}