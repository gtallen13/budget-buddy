import assert from "node:assert/strict";
import {
  applyQuickAllocate,
  computeBudgetTotals,
  computeDailyPacing,
  detectOverspendingSuggestions,
  getMonthTransactions,
  recordAllocationAdjustment,
  sortCategoriesWithOtherLast,
} from "../src/lib/engines/budgetEngine";
import {
  convertCurrency,
  formatCurrency,
  formatMonthLabel,
  DEFAULT_USD_TO_HNL,
} from "../src/lib/engines/currency";
import {
  TRANSLATIONS,
  translateCategoryName,
  translatePaymentMethodName,
  translateBudgetStatus,
  translateHealthLevel,
} from "../src/lib/i18n/translations";
import {
  calculateAdherenceScore,
  calculateBudgetHealthScore,
} from "../src/lib/engines/healthScoreEngine";
import { buildMonthlyReport } from "../src/lib/engines/reportsEngine";
import { syncNotifications } from "../src/lib/engines/notificationsEngine";
import { evaluateAchievements } from "../src/lib/engines/achievementsEngine";
import {
  buildExcelWorkbook,
  buildJsonBackup,
  buildTransactionsCsv,
} from "../src/lib/engines/exportEngine";
import {
  evaluateMathExpression,
  hasMathOperator,
} from "../src/lib/engines/mathExpression";
import {
  rekeyWorkspaceUserId,
  stripUndefined,
} from "../src/lib/storage/firebaseRepository";
import { createDemoWorkspace } from "../src/lib/engines/seedData";

function test(name: string, fn: () => void) {
  fn();
  console.log(`PASS  ${name}`);
}

const demo = createDemoWorkspace();
const julyBudget = demo.budgets.find((b) => b.year === 2026 && b.month === 7)!;
const julyTxs = getMonthTransactions(demo.transactions, julyBudget.id, 2026, 7);

test("Demo workspace matches mockup totals (Income 45,500 | Spent 18,200 | Remaining 27,300)", () => {
  const totals = computeBudgetTotals(julyBudget, julyTxs, demo.categories);
  assert.equal(totals.totalIncome, 45500);
  assert.equal(totals.totalSpent, 18200);
  assert.equal(totals.remainingCash, 27300);
  assert.equal(totals.budgetUsedPct, 40);
  assert.equal(totals.totalAllocated, 43500);
  assert.equal(totals.unallocatedAmount, 2000);
});

test("Multi-currency conversion and formatting", () => {
  assert.equal(convertCurrency(100, "USD", "HNL", 26.45), 2645);
  assert.equal(convertCurrency(2645, "HNL", "USD", 26.45), 100);
  assert.equal(convertCurrency(500, "HNL", "HNL", DEFAULT_USD_TO_HNL), 500);
  assert.equal(formatCurrency(45500, "HNL"), "L. 45,500");
  assert.equal(formatCurrency(1250.5, "USD", { showDecimals: true }), "$1,250.50");
});

test("Daily safe-to-spend and month pacing", () => {
  const totals = computeBudgetTotals(julyBudget, julyTxs, demo.categories);
  const pacing = computeDailyPacing(julyBudget, totals, 2026, 7, new Date(2026, 6, 14));
  assert.equal(pacing.daysInMonth, 31);
  assert.equal(pacing.currentDay, 14);
  assert.equal(pacing.remainingDays, 18);
  assert.equal(pacing.paceStatus, "on_track");
  assert.ok(pacing.paceDeltaPct > 5 && pacing.paceDeltaPct < 6);
  assert.ok(pacing.safeToSpendToday > 1500 && pacing.safeToSpendToday < 1520);
});

test("Quick-allocate helpers (50/30/20, autofill savings, distribute evenly)", () => {
  const split = applyQuickAllocate("split_50_30_20", 45500, julyBudget.allocations, demo.categories);
  const splitSum = Math.round(split.reduce((a, b) => a + b.currentAmount, 0));
  assert.ok(splitSum === 45500);
  const loansCat = demo.categories.find((c) => c.name === "Loans");
  const ccCat = demo.categories.find((c) => c.name === "Credit Cards");
  assert.ok(loansCat && ccCat, "Demo categories should include Loans and Credit Cards");
  assert.equal(translateCategoryName("Loans", "es"), "Préstamos");
  assert.equal(translateCategoryName("Credit Cards", "es"), "Tarjetas de Crédito");
  assert.ok((split.find((a) => a.categoryId === loansCat!.id)?.currentAmount ?? 0) > 0);
  assert.ok((split.find((a) => a.categoryId === ccCat!.id)?.currentAmount ?? 0) > 0);

  const autofilled = applyQuickAllocate(
    "autofill_savings",
    45500,
    julyBudget.allocations,
    demo.categories
  );
  const autoSum = Math.round(autofilled.reduce((a, b) => a + b.currentAmount, 0));
  assert.equal(autoSum, 45500);
  const savingsCat = demo.categories.find((c) => c.name === "Savings")!;
  const savingsAlloc = autofilled.find((a) => a.categoryId === savingsCat.id)!;
  assert.equal(savingsAlloc.currentAmount, 6825 + 2000);

  const even = applyQuickAllocate("distribute_even", 45500, julyBudget.allocations, demo.categories);
  const evenSum = Math.round(even.reduce((a, b) => a + b.currentAmount, 0));
  assert.equal(evenSum, 45500);
});

test("Budget Health Score matches V1 spec worked adherence examples", () => {
  assert.equal(calculateAdherenceScore(40000, 38000), 40);
  assert.equal(calculateAdherenceScore(40000, 44000), 28);
  assert.equal(calculateAdherenceScore(40000, 55000), 10);

  const health = calculateBudgetHealthScore(
    julyBudget,
    julyTxs,
    demo.categories,
    new Date(2026, 6, 14)
  );
  assert.ok(health.score >= 85 && health.score <= 100, `Expected score >= 85, got ${health.score}`);
  assert.equal(health.components.length, 5);
  const maxSum = health.components.reduce((a, c) => a + c.maxScore, 0);
  assert.equal(maxSum, 100);
});

test("Overspending detection & adjustment audit history", () => {
  const entCat = demo.categories.find((c) => c.name === "Entertainment")!;
  const tightenedBudget = {
    ...julyBudget,
    allocations: recordAllocationAdjustment(julyBudget.allocations, entCat.id, 700, "Test tighten"),
  };
  const updatedAlloc = tightenedBudget.allocations.find((a) => a.categoryId === entCat.id)!;
  assert.ok(updatedAlloc.adjustmentHistory.length >= 2);
  const totals = computeBudgetTotals(tightenedBudget, julyTxs, demo.categories);
  const suggestions = detectOverspendingSuggestions(tightenedBudget, totals, demo.categories);
  assert.ok(suggestions.some((s) => s.overCategoryId === entCat.id && s.exceededAmount === 850));
});

test("Reports engine computes MoM delta, top category, and payment method shares", () => {
  const report = buildMonthlyReport({
    budget: julyBudget,
    budgets: demo.budgets,
    transactions: julyTxs,
    allTransactions: demo.transactions,
    categories: demo.categories,
    paymentMethods: demo.paymentMethods,
    year: 2026,
    month: 7,
  });
  assert.equal(report.topCategory?.name, "Food");
  assert.equal(report.topPaymentMethod?.name, "Credit Card");
  assert.ok(report.momDeltaPct !== null && Math.round(report.momDeltaPct) === 12);
  assert.equal(report.largestTransactions.length, 5);
});

test("Notifications 14-day retention expires stale alerts", () => {
  const staleDate = new Date("2025-01-01T00:00:00.000Z");
  const synced = syncNotifications({
    userId: demo.user.id,
    existing: [
      {
        id: "old_1",
        userId: demo.user.id,
        title: "Old alert",
        message: "Should expire",
        severity: "info",
        isRead: false,
        createdAt: staleDate.toISOString(),
        expiresAt: "2025-01-15T00:00:00.000Z",
      },
    ],
    budget: julyBudget,
    allTransactions: demo.transactions,
    categories: demo.categories,
    baseCurrency: "HNL",
    now: new Date(2026, 6, 14),
  });
  assert.ok(!synced.some((n) => n.id === "old_1"));
});

test("Achievements unlock engine detects milestones without duplicates", () => {
  const unlocks = evaluateAchievements({
    userId: demo.user.id,
    budgets: demo.budgets,
    transactions: demo.transactions,
    categories: demo.categories,
    existingUnlocks: demo.achievementUnlocks,
  });
  assert.ok(unlocks.some((u) => u.achievementId === "first_budget"));
  assert.ok(unlocks.some((u) => u.achievementId === "under_budget"));
  assert.equal(unlocks.length, demo.achievementUnlocks.length);
});

test("CSV, Excel, and JSON export builders succeed", () => {
  const csv = buildTransactionsCsv(demo, "2026-07");
  assert.ok(csv.startsWith("Date,Type,Description"));
  assert.ok(csv.includes("Supermarket"));

  const json = buildJsonBackup(demo);
  const parsed = JSON.parse(json);
  assert.equal(parsed.user.displayName, "Alex");
  assert.ok(Array.isArray(parsed.budgets) && parsed.budgets.length === 3);

  const wb = buildExcelWorkbook(demo);
  assert.ok(wb.SheetNames.includes("Transactions"));
  assert.ok(wb.SheetNames.includes("Budgets"));
  assert.equal(wb.SheetNames.length, 8);
});

test("Bilingual EN/ES translations have full parity and Honduras localization", () => {
  const enKeys = Object.keys(TRANSLATIONS.en).sort();
  const esKeys = Object.keys(TRANSLATIONS.es).sort();
  assert.deepEqual(enKeys, esKeys);
  for (const key of enKeys as (keyof typeof TRANSLATIONS.en)[]) {
    assert.ok(TRANSLATIONS.en[key].trim().length > 0, `Empty EN key: ${key}`);
    assert.ok(TRANSLATIONS.es[key].trim().length > 0, `Empty ES key: ${key}`);
  }

  assert.equal(formatMonthLabel(2026, 7, "es"), "Julio 2026");
  assert.equal(formatMonthLabel(2026, 7, "en"), "July 2026");
  assert.equal(translateCategoryName("Food", "es"), "Comida");
  assert.equal(translateCategoryName("Unallocated", "es"), "Sin asignar");
  assert.equal(translateCategoryName("My Custom Cat", "es"), "My Custom Cat");
  assert.equal(translatePaymentMethodName("Credit Card", "es"), "Tarjeta de Crédito");
  assert.equal(translatePaymentMethodName("BAC Personal", "es"), "BAC Personal");
  assert.equal(translateBudgetStatus("draft", "es"), "Borrador");
  assert.equal(translateHealthLevel("Excellent", "es"), "Excelente");

  const totals = computeBudgetTotals(julyBudget, julyTxs, demo.categories);
  const pacingEs = computeDailyPacing(julyBudget, totals, 2026, 7, new Date(2026, 6, 14), "es");
  assert.equal(pacingEs.paceLabel, "A buen ritmo");
  assert.ok(pacingEs.paceMessage.includes("Día 14 de 31"));

  const healthEs = calculateBudgetHealthScore(
    julyBudget,
    julyTxs,
    demo.categories,
    new Date(2026, 6, 14),
    "es"
  );
  assert.equal(healthEs.components[0].label, "Cumplimiento del presupuesto");

  const reportEs = buildMonthlyReport({
    budget: julyBudget,
    budgets: demo.budgets,
    transactions: julyTxs,
    allTransactions: demo.transactions,
    categories: demo.categories,
    paymentMethods: demo.paymentMethods,
    year: 2026,
    month: 7,
    lang: "es",
  });
  assert.ok(reportEs.paymentInsight.includes("tarjetas de crédito"));
  assert.equal(reportEs.weeklyTrend[0].label, "S1");

  const notifEs = syncNotifications({
    userId: demo.user.id,
    existing: [],
    budget: julyBudget,
    allTransactions: demo.transactions,
    categories: demo.categories,
    baseCurrency: "HNL",
    now: new Date(2026, 6, 14),
    lang: "es",
  });
  assert.ok(notifEs.some((n) => n.title.includes("pago fijo")));
});

test("Safe inline calculator math expression parser", () => {
  assert.equal(hasMathOperator("650 + 890 + 280"), true);
  assert.equal(hasMathOperator("4500"), false);

  const add = evaluateMathExpression("650 + 890 + 280");
  assert.ok(add.ok && add.value === 1820 && add.isExpression);

  const sub = evaluateMathExpression("4550 - 550");
  assert.ok(sub.ok && sub.value === 4000);

  const prec = evaluateMathExpression("650 + 150 * 2");
  assert.ok(prec.ok && prec.value === 950);

  const paren = evaluateMathExpression("(650 + 150) * 2");
  assert.ok(paren.ok && paren.value === 1600);

  const div = evaluateMathExpression("100 / 3");
  assert.ok(div.ok && div.value === 33.33);

  const uniMul = evaluateMathExpression("450 × 4");
  assert.ok(uniMul.ok && uniMul.value === 1800);

  const uniDiv = evaluateMathExpression("1,200 ÷ 3");
  assert.ok(uniDiv.ok && uniDiv.value === 400);

  const divZero = evaluateMathExpression("500 / 0");
  assert.equal(divZero.ok, false);

  const negClamp = evaluateMathExpression("100 - 500");
  assert.ok(negClamp.ok && negClamp.value === 0);

  const badSyntax = evaluateMathExpression("650 + * 200");
  assert.equal(badSyntax.ok, false);
});

test("Other category always sorts last in categories and budget summaries", () => {
  const customCat = {
    id: "cat_pets",
    userId: demo.user.id,
    name: "Pets",
    icon: "heart",
    color: "#14B8A6",
    archived: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  const sorted = sortCategoriesWithOtherLast([...demo.categories, customCat]);
  assert.equal(sorted[sorted.length - 1].name, "Other");

  const totals = computeBudgetTotals(julyBudget, julyTxs, demo.categories);
  const lastSummaryCat = demo.categories.find(
    (c) => c.id === totals.categorySummaries[totals.categorySummaries.length - 1].categoryId
  );
  assert.equal(lastSummaryCat?.name, "Other");
});

test("Alerts celebrate exact 100%, give heads-up at 85-99%, and warn >100%", () => {
  const entCat = demo.categories.find((c) => c.name === "Entertainment")!;
  const otherCat = demo.categories.find((c) => c.name === "Other")!;
  const foodCat = demo.categories.find((c) => c.name === "Food")!;
  // July spent: Entertainment = 1550 (set alloc = 1550 -> 100%), Other = 1000 (set alloc = 1100 -> ~91%), Food = 6550 (set alloc = 6000 -> >100%)
  const testBudget = {
    ...julyBudget,
    allocations: julyBudget.allocations.map((a) => {
      if (a.categoryId === entCat.id) return { ...a, currentAmount: 1550 };
      if (a.categoryId === otherCat.id) return { ...a, currentAmount: 1100 };
      if (a.categoryId === foodCat.id) return { ...a, currentAmount: 6000 };
      return a;
    }),
  };

  const alerts = syncNotifications({
    userId: demo.user.id,
    existing: [],
    budget: testBudget,
    allTransactions: demo.transactions,
    categories: demo.categories,
    baseCurrency: "HNL",
    now: new Date(2026, 6, 14),
    lang: "en",
  });

  const entComplete = alerts.find((a) => a.key === `cat_complete_2026-07_${entCat.id}`);
  assert.ok(entComplete && entComplete.severity === "info", "100% category should be positive info");
  assert.ok(!alerts.some((a) => a.key === `cat_warn_2026-07_${entCat.id}`), "100% should not warn");

  const otherWarn = alerts.find((a) => a.key === `cat_warn_2026-07_${otherCat.id}`);
  assert.ok(otherWarn && otherWarn.severity === "warning", "91% category should be warning");

  const foodOver = alerts.find((a) => a.key === `cat_over_2026-07_${foodCat.id}`);
  assert.ok(foodOver && foodOver.severity === "critical", ">100% category should be critical");
});

test("Firestore stripUndefined and rekeyWorkspaceUserId preserve data safely", () => {
  const cleaned = stripUndefined({
    a: 1,
    b: undefined,
    nested: { c: "ok", d: undefined, arr: [{ e: 2, f: undefined }] },
  });
  assert.equal("b" in cleaned, false);
  assert.equal("d" in cleaned.nested, false);
  assert.equal("f" in cleaned.nested.arr[0], false);
  assert.equal(cleaned.nested.c, "ok");

  const rekeyed = rekeyWorkspaceUserId(demo, "firebase_uid_999", {
    email: "maria@example.com",
    authProvider: "google",
  });
  assert.equal(rekeyed.user.id, "firebase_uid_999");
  assert.equal(rekeyed.user.email, "maria@example.com");
  assert.equal(rekeyed.user.authProvider, "google");
  assert.equal(rekeyed.isDemoData, false);
  assert.ok(rekeyed.budgets.every((b) => b.userId === "firebase_uid_999"));
  assert.ok(rekeyed.transactions.every((t) => t.userId === "firebase_uid_999"));
  const julyRekeyed = rekeyed.budgets.find((b) => b.year === 2026 && b.month === 7)!;
  assert.equal(julyRekeyed.id, "2026-07-firebase_uid_999");
  assert.ok(rekeyed.transactions.some((t) => t.budgetId === julyRekeyed.id));
});

console.log("\nAll Budget Buddy V1 engine checks passed!");
