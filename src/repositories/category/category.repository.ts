import {
  addDoc,
  collection,
  doc,
  getDocs,
  getDoc,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from "firebase/firestore";

import { db } from "@/lib/firebase/client";
import { Category } from "@/types/category";

const COLLECTION_NAME = "categories";
export type CategoryStatus = "active" | "archived" | "all";
export class CategoryRepository {
  
  static async getCategories(
    userId: string,
    showArchived = false
  ): Promise<Category[]> {

    const constraints = [
      where("userId", "==", userId),
    ];

    if (!showArchived) {
      constraints.push(
        where("archived", "==", false)
      );
    }

    const q = query(
      collection(db, COLLECTION_NAME),
      ...constraints
    );

    const snapshot = await getDocs(q);

    return snapshot.docs.map((document) => ({
      id: document.id,
      ...(document.data() as Omit<Category, "id">),
    }));
  }

  static async createCategory(
    category: Omit<Category, "id" | "createdAt" | "updatedAt">
  ) {

    const exists = await this.categoryNameExists(
      category.userId,
      category.name
    );

    if (exists) {
      throw new Error("A category with this name already exists.");
    }
    return addDoc(collection(db, COLLECTION_NAME), {
      ...category,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  static async updateCategory(
    id: string,
    updates: Partial<Category>
  ) {
    const docRef = doc(db, COLLECTION_NAME, id);

    const snapshot = await getDoc(docRef);

    if (!snapshot.exists()) {
      throw new Error("Category not found.");
    }

    const current = snapshot.data() as Category;

    if (updates.name) {
      const exists = await this.categoryNameExists(
        current.userId,
        updates.name.trim(),
        id
      );

      if (exists) {
        throw new Error("A category with this name already exists.");
      }
    }

    await updateDoc(docRef, {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  }

  static async archiveCategory(id: string) {
    const reference = doc(db, COLLECTION_NAME, id);

    await updateDoc(reference, {
      archived: true,
      archivedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  static async restoreCategory(id: string) {
    const reference = doc(db, COLLECTION_NAME, id);

    await updateDoc(reference, {
      archived: false,
      archivedAt: null,
      updatedAt: serverTimestamp(),
    });
  }

  static async categoryNameExists(
  userId: string,
  name: string,
  excludeId?: string
  ): Promise<boolean> {
    const q = query(
      collection(db, COLLECTION_NAME),
      where("userId", "==", userId),
      where("archived", "==", false),
      where("name", "==", name.trim())
    );

    const snapshot = await getDocs(q);

    return snapshot.docs.some((doc) => doc.id !== excludeId);
  }
}