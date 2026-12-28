import type { WorkspaceSnapshot } from "@/types/models";

export interface DataRepository {
  getMode(): "local" | "firebase";
  isFirebaseConfigured(): boolean;
  load(): Promise<WorkspaceSnapshot | null>;
  save(snapshot: WorkspaceSnapshot): Promise<void>;
  clear(): Promise<void>;
}
