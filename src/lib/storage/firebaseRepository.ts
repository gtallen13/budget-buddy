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
  "savingsGoals",
  "savingsGoalEntries",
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
    savingsGoals: (ws.savingsGoals ?? []).map((g) => ({ ...g, userId: newUid })),
    savingsGoalEntries: (ws.savingsGoalEntries ?? []).map((e) => ({ ...e, userId: newUid })),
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

export type LoadWorkspaceResult =
  | { status: "found"; snapshot: WorkspaceSnapshot; partialFailures: UserCollectionName[] }
  | { status: "not_found" }
  | { status: "error"; error: unknown; cachedFallback: WorkspaceSnapshot | null };

export function shouldCreateFreshWorkspaceOnLoad(
  status: LoadWorkspaceResult["status"]
): boolean {
  return status === "not_found";
}

function emptyIdsMap(): Record<UserCollectionName, string[]> {
  return {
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
    savingsGoals: [],
    savingsGoalEntries: [],
  };
}

/**
 * Production Cloud Firestore repository with:
 * - Strict owner-only reads/writes scoped to `request.auth.uid`
 * - `stripUndefined()` sanitization
 * - Chunked batches (<= 400 ops per commit)
 * - UID-prefixed doc IDs across all non-budget collections (seamless migration from legacy un-prefixed docs)
 * - Diff-based deletions (deleted items and legacy un-prefixed duplicates are removed in Firestore)
 * - Partial-failure protection (`Promise.allSettled`) so a single failing collection never wipes user data
 * - Serialized cloud writes with `flush()` support before sign-out
 * - Complete local-first fallback when NEXT_PUBLIC_FIREBASE_* keys are unset
 */
export class FirebaseRepository implements DataRepository {
  private syncedIds = new Map<UserCollectionName, Set<string>>();
  private syncedUid: string | null = null;
  private failedLoadCollections = new Set<UserCollectionName>();
  private saveChain: Promise<{ ok: boolean; error?: string }> = Promise.resolve({ ok: true });
  private lastSaveResult: { ok: boolean; error?: string } = { ok: true };

  getMode(): "local" | "firebase" {
    return isFirebaseConfigured() ? "firebase" : "local";
  }

  isFirebaseConfigured(): boolean {
    return isFirebaseConfigured();
  }

  resetSyncCache() {
    this.syncedIds.clear();
    this.syncedUid = null;
    this.failedLoadCollections.clear();
    this.lastSaveResult = { ok: true };
  }

  async loadWithStatus(): Promise<LoadWorkspaceResult> {
    const services = getFirebaseServices();
    if (!services || !services.auth.currentUser) {
      const local = await localRepository.load();
      return local
        ? { status: "found", snapshot: local, partialFailures: [] }
        : { status: "not_found" };
    }

    const uid = services.auth.currentUser.uid;
    let userDocSnap;
    try {
      userDocSnap = await getDoc(doc(services.db, "users", uid));
    } catch (err) {
      console.error("Firestore user profile load failed:", err);
      const cached = await localRepository.load();
      return {
        status: "error",
        error: err,
        cachedFallback: cached && cached.user.id === uid ? cached : null,
      };
    }

    if (!userDocSnap.exists()) {
      this.failedLoadCollections.clear();
      return { status: "not_found" };
    }

    const cached = await localRepository.load();
    const matchingCache = cached && cached.user.id === uid ? cached : null;

    const fetchUserCol = async <T>(
      name: UserCollectionName
    ): Promise<{ id: string; data: T }[]> => {
      const snap = await getDocs(
        query(collection(services.db, name), where("userId", "==", uid))
      );
      return snap.docs.map((d) => ({ id: d.id, data: d.data() as T }));
    };

    const settled = await Promise.allSettled([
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
      fetchUserCol<NonNullable<WorkspaceSnapshot["savingsGoals"]>[number]>("savingsGoals"),
      fetchUserCol<NonNullable<WorkspaceSnapshot["savingsGoalEntries"]>[number]>("savingsGoalEntries"),
    ]);

    const partialFailures: UserCollectionName[] = [];
    this.failedLoadCollections.clear();
    if (this.syncedUid !== uid) {
      this.syncedIds.clear();
      this.syncedUid = uid;
    }

    let firstError: unknown = null;
    const readSettled = <T>(
      idx: number,
      name: UserCollectionName
    ): { ok: true; rows: { id: string; data: T }[] } | { ok: false } => {
      const result = settled[idx];
      if (result.status === "fulfilled") {
        const rows = result.value as { id: string; data: T }[];
        this.syncedIds.set(name, new Set(rows.map((x) => x.id)));
        return { ok: true, rows };
      }
      if (firstError === null) firstError = result.reason;
      console.error(`Firestore collection load failed for ${name}:`, result.reason);
      partialFailures.push(name);
      this.failedLoadCollections.add(name);
      // Do NOT record failed collection IDs so diff-delete never removes unreadable docs
      this.syncedIds.delete(name);
      return { ok: false };
    };

    const catRes = readSettled<WorkspaceSnapshot["categories"][number]>(0, "categories");
    const pmRes = readSettled<WorkspaceSnapshot["paymentMethods"][number]>(1, "paymentMethods");
    const budRes = readSettled<WorkspaceSnapshot["budgets"][number]>(2, "budgets");
    const txRes = readSettled<WorkspaceSnapshot["transactions"][number]>(3, "transactions");
    const reRes = readSettled<WorkspaceSnapshot["recurringExpenses"][number]>(4, "recurringExpenses");
    const riRes = readSettled<WorkspaceSnapshot["recurringIncome"][number]>(5, "recurringIncome");
    const ntfRes = readSettled<WorkspaceSnapshot["notifications"][number]>(6, "notifications");
    const achRes = readSettled<WorkspaceSnapshot["achievementUnlocks"][number]>(7, "achievements");
    const fxRes = readSettled<WorkspaceSnapshot["monthlyExchangeRates"][number]>(8, "monthlyExchangeRates");
    const debtRes = readSettled<WorkspaceSnapshot["debts"][number]>(9, "debts");
    const dpRes = readSettled<WorkspaceSnapshot["debtPayments"][number]>(10, "debtPayments");
    const goalRes = readSettled<NonNullable<WorkspaceSnapshot["savingsGoals"]>[number]>(11, "savingsGoals");
    const geRes = readSettled<NonNullable<WorkspaceSnapshot["savingsGoalEntries"]>[number]>(12, "savingsGoalEntries");

    if (!catRes.ok && !budRes.ok && !txRes.ok) {
      return {
        status: "error",
        error: firstError ?? new Error("Failed to load core Firestore collections"),
        cachedFallback: matchingCache,
      };
    }

    const user = userDocSnap.data() as WorkspaceSnapshot["user"];
    const snapshot: WorkspaceSnapshot = {
      version: 4,
      isDemoData: false,
      user: { ...user, id: uid },
      categories: catRes.ok ? dedupeById(uid, catRes.rows) : matchingCache?.categories ?? [],
      paymentMethods: pmRes.ok ? dedupeById(uid, pmRes.rows) : matchingCache?.paymentMethods ?? [],
      budgets: budRes.ok ? budRes.rows.map((x) => x.data) : matchingCache?.budgets ?? [],
      transactions: txRes.ok ? dedupeById(uid, txRes.rows) : matchingCache?.transactions ?? [],
      recurringExpenses: reRes.ok
        ? dedupeById(uid, reRes.rows)
        : matchingCache?.recurringExpenses ?? [],
      recurringIncome: riRes.ok
        ? dedupeById(uid, riRes.rows)
        : matchingCache?.recurringIncome ?? [],
      notifications: ntfRes.ok
        ? dedupeById(uid, ntfRes.rows)
        : matchingCache?.notifications ?? [],
      achievementUnlocks: achRes.ok
        ? dedupeById(uid, achRes.rows)
        : matchingCache?.achievementUnlocks ?? [],
      monthlyExchangeRates: fxRes.ok
        ? dedupeById(uid, fxRes.rows)
        : matchingCache?.monthlyExchangeRates ?? [],
      debts: debtRes.ok ? dedupeById(uid, debtRes.rows) : matchingCache?.debts ?? [],
      debtPayments: dpRes.ok
        ? dedupeById(uid, dpRes.rows)
        : matchingCache?.debtPayments ?? [],
      debtPlan: user.debtPlan ?? {
        extraMonthlyPayment: 0,
        cushionTipDismissed: false,
        updatedAt: user.updatedAt ?? new Date().toISOString(),
      },
      savingsGoals: goalRes.ok
        ? dedupeById(uid, goalRes.rows)
        : matchingCache?.savingsGoals ?? [],
      savingsGoalEntries: geRes.ok
        ? dedupeById(uid, geRes.rows)
        : matchingCache?.savingsGoalEntries ?? [],
    };

    await localRepository.save(snapshot);
    return { status: "found", snapshot, partialFailures };
  }

  async load(): Promise<WorkspaceSnapshot | null> {
    const res = await this.loadWithStatus();
    if (res.status === "found") return res.snapshot;
    if (res.status === "error") return res.cachedFallback;
    return null;
  }

  async saveWithResult(
    snapshot: WorkspaceSnapshot
  ): Promise<{ ok: boolean; error?: string }> {
    // Always mirror locally for instant offline-first responsiveness
    await localRepository.save(snapshot);

    const services = getFirebaseServices();
    if (!services || !services.auth.currentUser) return { ok: true };
    // Never upload Alex's sample demo workspace into a user's real cloud account
    if (snapshot.isDemoData) return { ok: true };

    const uid = services.auth.currentUser.uid;
    const runFirestoreWrite = async (): Promise<{ ok: boolean; error?: string }> => {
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
          savingsGoals: snapshot.savingsGoals ?? [],
          savingsGoalEntries: snapshot.savingsGoalEntries ?? [],
        };

        const nextIdsRecord = emptyIdsMap();
        const writtenCollections: UserCollectionName[] = [];
        const canDiffDelete = this.syncedUid === uid;

        for (const name of USER_COLLECTIONS) {
          const items = collectionMap[name];
          const wasFailedLoad = this.failedLoadCollections.has(name);

          // Never overwrite/diff-delete an unreadable collection with an empty slice
          if (wasFailedLoad && items.length === 0) {
            continue;
          }

          writtenCollections.push(name);
          const currentIds = new Set<string>();
          for (const item of items) {
            const docId = docIdFor(name, item.id);
            currentIds.add(docId);
            nextIdsRecord[name].push(docId);
            ops.push({
              kind: "set",
              ref: doc(services.db, name, docId),
              data: stripUndefined({ ...item, userId: uid }) as unknown as Record<string, unknown>,
            });
          }

          if (canDiffDelete && !wasFailedLoad) {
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
        this.syncedUid = uid;
        for (const name of writtenCollections) {
          this.syncedIds.set(name, new Set(nextIdsRecord[name]));
          this.failedLoadCollections.delete(name);
        }
        this.lastSaveResult = { ok: true };
        return this.lastSaveResult;
      } catch (err) {
        console.error("Firestore save failed (local cache preserved):", err);
        this.lastSaveResult = {
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        };
        return this.lastSaveResult;
      }
    };

    const queued = this.saveChain.then(runFirestoreWrite, runFirestoreWrite);
    this.saveChain = queued;
    return queued;
  }

  async save(snapshot: WorkspaceSnapshot): Promise<void> {
    await this.saveWithResult(snapshot);
  }

  async flush(snapshot?: WorkspaceSnapshot): Promise<{ ok: boolean; error?: string }> {
    const settled = await this.saveChain;
    if (
      (!settled.ok || !this.lastSaveResult.ok) &&
      snapshot &&
      !snapshot.isDemoData &&
      getFirebaseServices()?.auth.currentUser
    ) {
      return this.saveWithResult(snapshot);
    }
    return settled;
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
