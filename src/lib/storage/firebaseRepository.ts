import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  writeBatch,
  type Firestore,
} from "firebase/firestore";
import type { WorkspaceSnapshot } from "@/types/models";
import { getFirebaseServices, isFirebaseConfigured } from "./firebaseConfig";
import { localRepository } from "./localRepository";
import type { DataRepository } from "./repository";

const USER_COLLECTIONS = [
  "categories",
  "paymentMethods",
  "budgets",
  "transactions",
  "recurringExpenses",
  "recurringIncome",
  "notifications",
  "achievements",
  "monthlyExchangeRates",
] as const;

type UserCollectionName = (typeof USER_COLLECTIONS)[number];

const MAX_BATCH_OPS = 400; // Firestore hard limit is 500

/**
 * Recursively strips `undefined` object properties because Cloud Firestore
 * rejects documents containing `undefined` values.
 */
export function stripUndefined<T>(value: T): T {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

/**
 * Re-keys a local guest/demo workspace to a real Firebase Auth UID so
 * 100% of existing data migrates seamlessly when upgrading or signing in.
 */
export function rekeyWorkspaceUserId(
  ws: WorkspaceSnapshot,
  newUid: string,
  meta?: { email?: string; displayName?: string; authProvider?: WorkspaceSnapshot["user"]["authProvider"] }
): WorkspaceSnapshot {
  const budgetIdMap = new Map<string, string>();
  const budgets = ws.budgets.map((b) => {
    const nextId = `${b.year}-${String(b.month).padStart(2, "0")}-${newUid}`;
    budgetIdMap.set(b.id, nextId);
    return { ...b, id: nextId, userId: newUid };
  });

  const transactions = ws.transactions.map((t) => ({
    ...t,
    userId: newUid,
    budgetId: budgetIdMap.get(t.budgetId) ?? t.budgetId,
  }));

  return {
    ...ws,
    isDemoData: false,
    user: {
      ...ws.user,
      id: newUid,
      email: meta?.email ?? ws.user.email,
      displayName: meta?.displayName ?? ws.user.displayName,
      authProvider: meta?.authProvider ?? ws.user.authProvider,
      updatedAt: new Date().toISOString(),
    },
    categories: ws.categories.map((c) => ({ ...c, userId: newUid })),
    paymentMethods: ws.paymentMethods.map((p) => ({ ...p, userId: newUid })),
    budgets,
    transactions,
    recurringExpenses: ws.recurringExpenses.map((r) => ({ ...r, userId: newUid })),
    recurringIncome: ws.recurringIncome.map((r) => ({ ...r, userId: newUid })),
    notifications: ws.notifications.map((n) => ({ ...n, userId: newUid })),
    achievementUnlocks: ws.achievementUnlocks.map((a) => ({ ...a, userId: newUid })),
  };
}

type PendingOp =
  | { kind: "set"; ref: ReturnType<typeof doc>; data: Record<string, unknown> }
  | { kind: "delete"; ref: ReturnType<typeof doc> };

async function commitChunked(db: Firestore, ops: PendingOp[]): Promise<void> {
  for (let i = 0; i < ops.length; i += MAX_BATCH_OPS) {
    const chunk = ops.slice(i, i + MAX_BATCH_OPS);
    const batch = writeBatch(db);
    for (const op of chunk) {
      if (op.kind === "set") {
        batch.set(op.ref, op.data);
      } else {
        batch.delete(op.ref);
      }
    }
    await batch.commit();
  }
}

/**
 * Production Cloud Firestore repository with:
 * - Strict owner-only reads/writes scoped to `request.auth.uid`
 * - `stripUndefined()` sanitization
 * - Chunked batches (<= 400 ops per commit)
 * - Diff-based deletions (deleted items are removed in Firestore, no zombies)
 * - Complete local-first fallback when NEXT_PUBLIC_FIREBASE_* keys are unset
 */
export class FirebaseRepository implements DataRepository {
  private syncedIds = new Map<UserCollectionName, Set<string>>();
  private syncedUid: string | null = null;

  getMode(): "local" | "firebase" {
    return isFirebaseConfigured() ? "firebase" : "local";
  }

  isFirebaseConfigured(): boolean {
    return isFirebaseConfigured();
  }

  resetSyncCache() {
    this.syncedIds.clear();
    this.syncedUid = null;
  }

  private recordSyncedIds(uid: string, map: Record<UserCollectionName, string[]>) {
    this.syncedUid = uid;
    this.syncedIds.clear();
    for (const name of USER_COLLECTIONS) {
      this.syncedIds.set(name, new Set(map[name]));
    }
  }

  async load(): Promise<WorkspaceSnapshot | null> {
    const services = getFirebaseServices();
    if (!services || !services.auth.currentUser) {
      return localRepository.load();
    }

    const uid = services.auth.currentUser.uid;
    try {
      const fetchUserCol = async <T>(name: UserCollectionName): Promise<{ id: string; data: T }[]> => {
        const snap = await getDocs(
          query(collection(services.db, name), where("userId", "==", uid))
        );
        return snap.docs.map((d) => ({ id: d.id, data: d.data() as T }));
      };

      const [
        userDocSnap,
        categories,
        paymentMethods,
        budgets,
        transactions,
        recurringExpenses,
        recurringIncome,
        notifications,
        achievements,
        rates,
      ] = await Promise.all([
        getDoc(doc(services.db, "users", uid)),
        fetchUserCol<WorkspaceSnapshot["categories"][number]>("categories"),
        fetchUserCol<WorkspaceSnapshot["paymentMethods"][number]>("paymentMethods"),
        fetchUserCol<WorkspaceSnapshot["budgets"][number]>("budgets"),
        fetchUserCol<WorkspaceSnapshot["transactions"][number]>("transactions"),
        fetchUserCol<WorkspaceSnapshot["recurringExpenses"][number]>("recurringExpenses"),
        fetchUserCol<WorkspaceSnapshot["recurringIncome"][number]>("recurringIncome"),
        fetchUserCol<WorkspaceSnapshot["notifications"][number]>("notifications"),
        fetchUserCol<WorkspaceSnapshot["achievementUnlocks"][number]>("achievements"),
        fetchUserCol<WorkspaceSnapshot["monthlyExchangeRates"][number]>("monthlyExchangeRates"),
      ]);

      if (!userDocSnap.exists()) {
        return null;
      }

      const user = userDocSnap.data() as WorkspaceSnapshot["user"];
      this.recordSyncedIds(uid, {
        categories: categories.map((x) => x.id),
        paymentMethods: paymentMethods.map((x) => x.id),
        budgets: budgets.map((x) => x.id),
        transactions: transactions.map((x) => x.id),
        recurringExpenses: recurringExpenses.map((x) => x.id),
        recurringIncome: recurringIncome.map((x) => x.id),
        notifications: notifications.map((x) => x.id),
        achievements: achievements.map((x) => x.id),
        monthlyExchangeRates: rates.map((x) => x.id),
      });

      const snapshot: WorkspaceSnapshot = {
        version: 2,
        isDemoData: false,
        user: { ...user, id: uid },
        categories: categories.map((x) => x.data),
        paymentMethods: paymentMethods.map((x) => x.data),
        budgets: budgets.map((x) => x.data),
        transactions: transactions.map((x) => x.data),
        recurringExpenses: recurringExpenses.map((x) => x.data),
        recurringIncome: recurringIncome.map((x) => x.data),
        notifications: notifications.map((x) => x.data),
        achievementUnlocks: achievements.map((x) => x.data),
        monthlyExchangeRates: rates.map((x) => x.data),
      };

      await localRepository.save(snapshot);
      return snapshot;
    } catch (err) {
      console.error("Firestore load failed, falling back to local cache:", err);
      const cached = await localRepository.load();
      return cached && cached.user.id === uid ? cached : null;
    }
  }

  async save(snapshot: WorkspaceSnapshot): Promise<void> {
    // Always mirror locally for instant offline-first responsiveness
    await localRepository.save(snapshot);

    const services = getFirebaseServices();
    if (!services || !services.auth.currentUser) return;
    // Never upload Alex's sample demo workspace into a user's real cloud account
    if (snapshot.isDemoData) return;

    const uid = services.auth.currentUser.uid;
    try {
      const ops: PendingOp[] = [];
      ops.push({
        kind: "set",
        ref: doc(services.db, "users", uid),
        data: stripUndefined({ ...snapshot.user, id: uid }) as unknown as Record<string, unknown>,
      });

      const docIdFor = (name: UserCollectionName, itemId: string) =>
        name === "monthlyExchangeRates" ? `${uid}_${itemId}` : itemId;

      const collectionMap: Record<UserCollectionName, { id: string }[]> = {
        categories: snapshot.categories,
        paymentMethods: snapshot.paymentMethods,
        budgets: snapshot.budgets,
        transactions: snapshot.transactions,
        recurringExpenses: snapshot.recurringExpenses,
        recurringIncome: snapshot.recurringIncome,
        notifications: snapshot.notifications,
        achievements: snapshot.achievementUnlocks,
        monthlyExchangeRates: snapshot.monthlyExchangeRates,
      };

      const nextIdsRecord: Record<UserCollectionName, string[]> = {
        categories: [],
        paymentMethods: [],
        budgets: [],
        transactions: [],
        recurringExpenses: [],
        recurringIncome: [],
        notifications: [],
        achievements: [],
        monthlyExchangeRates: [],
      };

      const canDiffDelete = this.syncedUid === uid;

      for (const name of USER_COLLECTIONS) {
        const currentIds = new Set<string>();
        for (const item of collectionMap[name]) {
          const docId = docIdFor(name, item.id);
          currentIds.add(docId);
          nextIdsRecord[name].push(docId);
          ops.push({
            kind: "set",
            ref: doc(services.db, name, docId),
            data: stripUndefined({ ...item, userId: uid }) as unknown as Record<string, unknown>,
          });
        }

        if (canDiffDelete) {
          const prevIds = this.syncedIds.get(name);
          if (prevIds) {
            for (const oldId of prevIds) {
              if (!currentIds.has(oldId)) {
                ops.push({
                  kind: "delete",
                  ref: doc(services.db, name, oldId),
                });
              }
            }
          }
        }
      }

      await commitChunked(services.db, ops);
      this.recordSyncedIds(uid, nextIdsRecord);
    } catch (err) {
      console.error("Firestore save failed (local cache preserved):", err);
    }
  }

  /**
   * Permanently deletes every Firestore document owned by `uid` across all
   * collections and the `users/{uid}` profile document. Must be called
   * BEFORE `deleteUser()` while `request.auth.uid` is still valid.
   */
  async deleteAllUserData(uid: string): Promise<void> {
    const services = getFirebaseServices();
    if (!services) return;

    const ops: PendingOp[] = [];
    for (const name of USER_COLLECTIONS) {
      const snap = await getDocs(
        query(collection(services.db, name), where("userId", "==", uid))
      );
      for (const d of snap.docs) {
        ops.push({ kind: "delete", ref: d.ref });
      }
    }
    ops.push({ kind: "delete", ref: doc(services.db, "users", uid) });

    await commitChunked(services.db, ops);
    this.resetSyncCache();
  }

  async clear(): Promise<void> {
    this.resetSyncCache();
    await localRepository.clear();
  }
}

export const firebaseRepository = new FirebaseRepository();

export function getRepository(): DataRepository {
  return isFirebaseConfigured() ? firebaseRepository : localRepository;
}
