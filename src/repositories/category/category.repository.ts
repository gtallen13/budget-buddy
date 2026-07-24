import {
  addDoc,
  collection,
  doc,
  getDocs,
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
    return addDoc(collection(db, COLLECTION_NAME), {
      ...category,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  static async updateCategory(
    id: string,
    data: Partial<Category>
  ) {
    const reference = doc(db, COLLECTION_NAME, id);

    await updateDoc(reference, {
      ...data,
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
}