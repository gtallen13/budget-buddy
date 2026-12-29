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
  "debts",
  "debtPayments",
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

export function docIdForCollection(
  name: UserCollectionName,
  uid: string,
  itemId: string
): string {
  return name === "budgets" ? itemId : `${uid}_${itemId}`;
}

export function dedupeById<T extends { id: string }>(
  uid: string,
  rows: { id: string; data: T }[]
): T[] {
  const map = new Map<string, { docId: string; data: T }>();
  for (const row of rows) {
    const preferredDocId = `${uid}_${row.data.id}`;
    const existing = map.get(row.data.id);
    if (!existing || row.id === preferredDocId) {
      map.set(row.data.id, { docId: row.id, data: row.data });
    }
  }
  return Array.from(map.values()).map((entry) => entry.data);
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

  const transactions = ws.transactions.map((t) => {
    const mapped = budgetIdMap.get(t.budgetId);
    if (mapped) return { ...t, userId: newUid, budgetId: mapped };
    const monthPrefix = t.date.slice(0, 7);
    const fallbackBudgetId = /^\d{4}-\d{2}$/.test(monthPrefix)
      ? `${monthPrefix}-${newUid}`
      : `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}-${newUid}`;
    return { ...t, userId: newUid, budgetId: fallbackBudgetId };
  });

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
    debts: (ws.debts ?? []).map((d) => ({ ...d, userId: newUid })),
    debtPayments: (ws.debtPayments ?? []).map((p) => ({ ...p, userId: newUid })),
    debtPlan: ws.debtPlan ?? {
      extraMonthlyPayment: 0,
      cushionTipDismissed: false,
      updatedAt: new Date().toISOString(),
    },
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
 * - UID-prefixed doc IDs across all non-budget collections (seamless migration from legacy un-prefixed docs)
 * - Diff-based deletions (deleted items and legacy un-prefixed duplicates are removed in Firestore)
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
        debts,
        debtPayments,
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
        fetchUserCol<WorkspaceSnapshot["debts"][number]>("debts"),
        fetchUserCol<WorkspaceSnapshot["debtPayments"][number]>("debtPayments"),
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
        debts: debts.map((x) => x.id),
        debtPayments: debtPayments.map((x) => x.id),
      });

      const snapshot: WorkspaceSnapshot = {
        version: 3,
        isDemoData: false,
        user: { ...user, id: uid },
        categories: dedupeById(uid, categories),
        paymentMethods: dedupeById(uid, paymentMethods),
        budgets: budgets.map((x) => x.data),
        transactions: dedupeById(uid, transactions),
        recurringExpenses: dedupeById(uid, recurringExpenses),
        recurringIncome: dedupeById(uid, recurringIncome),
        notifications: dedupeById(uid, notifications),
        achievementUnlocks: dedupeById(uid, achievements),
        monthlyExchangeRates: dedupeById(uid, rates),
        debts: dedupeById(uid, debts),
        debtPayments: dedupeById(uid, debtPayments),
        debtPlan: user.debtPlan ?? {
          extraMonthlyPayment: 0,
          cushionTipDismissed: false,
          updatedAt: user.updatedAt ?? new Date().toISOString(),
        },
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
        data: stripUndefined({
          ...snapshot.user,
          id: uid,
          debtPlan: snapshot.debtPlan,
        }) as unknown as Record<string, unknown>,
      });

      const docIdFor = (name: UserCollectionName, itemId: string) =>
        docIdForCollection(name, uid, itemId);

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
        debts: snapshot.debts ?? [],
        debtPayments: snapshot.debtPayments ?? [],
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
        debts: [],
        debtPayments: [],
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
