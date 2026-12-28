import type { WorkspaceSnapshot } from "@/types/models";
import type { DataRepository } from "./repository";

export const LOCAL_STORAGE_KEY = "budget_buddy_workspace_v1";

export class LocalRepository implements DataRepository {
  getMode(): "local" | "firebase" {
    return "local";
  }

  isFirebaseConfigured(): boolean {
    return false;
  }

  async load(): Promise<WorkspaceSnapshot | null> {
    if (typeof window === "undefined") return null;
    try {
      const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as WorkspaceSnapshot;
      if (!parsed || typeof parsed !== "object" || !parsed.user) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  async save(snapshot: WorkspaceSnapshot): Promise<void> {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      // Storage quota or restricted mode; keep app responsive in-memory
    }
  }

  async clear(): Promise<void> {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.removeItem(LOCAL_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }
}

export const localRepository = new LocalRepository();
