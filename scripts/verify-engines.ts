import assert from "node:assert/strict";
import * as XLSX from "xlsx";
import {
  applyQuickAllocate,
  buildDraftBudgetFromPrevious,
  computeBudgetTotals,
  computeDailyPacing,
  computeWizardSeedAllocations,
  detectOverspendingSuggestions,
  getEffectiveTransactionType,
  getMonthTransactions,
  recordAllocationAdjustment,
  sortCategoriesWithOtherLast,
  stripMonthIncomeTransactions,
} from "../src/lib/engines/budgetEngine";
import {
  calculateRecommendedContribution,
  monthlyEquivalentContribution,
  projectSavingsGoal,
  summarizeSavingsGoals,
} from "../src/lib/engines/goalsEngine";
import {
  convertCurrency,
  formatCurrency,
  formatMonthLabel,
  DEFAULT_USD_TO_HNL,
} from "../src/lib/engines/currency";
import {
  computeDeductionAmount,
  computeIncomeBreakdown,
  formatDeductionsNote,
  getRecurringIncomeBreakdown,
} from "../src/lib/engines/incomeDeductions";
import {
  excelSerialToIsoDate,
  parseBchDailyWorkbook,
} from "../src/lib/engines/bchExchangeRate";
import {
  TRANSLATIONS,
  translateCategoryName,
  translateDeductionPresetName,
  translatePaymentMethodName,
  translateBudgetStatus,
  translateHealthLevel,
  translateIncomePresetName,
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
  dedupeById,
  docIdForCollection,
  rekeyWorkspaceUserId,
  shouldCreateFreshWorkspaceOnLoad,
  stripUndefined,
} from "../src/lib/storage/firebaseRepository";
import {
  applyInitialSetupToWorkspace,
  createDemoWorkspace,
  createFreshGuestWorkspace,
} from "../src/lib/engines/seedData";
import {
  computeMonthlyInterest,
  getDefaultCategoryIdForDebtType,
  hasNegativeAmortization,
  monthlyRateToApr,
  simulateMortgageSummary,
  simulateSnowballPlan,
  sortDebtsForSnowball,
} from "../src/lib/engines/debtEngine";
import type { Debt, DebtPayment } from "../src/types/models";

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
    recurringExpenses: demo.recurringExpenses,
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
  assert.ok(Array.isArray(parsed.debts));
  assert.ok(Array.isArray(parsed.debtPayments));
  assert.ok(parsed.debtPlan && typeof parsed.debtPlan.extraMonthlyPayment === "number");

  const wb = buildExcelWorkbook(demo);
  assert.ok(wb.SheetNames.includes("Transactions"));
  assert.ok(wb.SheetNames.includes("Budgets"));
  assert.ok(wb.SheetNames.includes("Debts"));
  assert.ok(wb.SheetNames.includes("Debt Payments"));
  assert.equal(wb.SheetNames.length, 10);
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
  assert.ok(!notifEs.some((n) => n.title.includes("pago fijo")));
  assert.ok(notifEs.some((n) => n.title.includes("Excelente progreso")));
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

test("Debt Snowball orders mixed HNL/USD debts smallest-first with APR tie-break and excludes mortgages", () => {
  const debts: Debt[] = [
    {
      id: "d_mortgage",
      userId: "u1",
      name: "Home Mortgage",
      type: "mortgage",
      currency: "HNL",
      originalBalance: 2000000,
      currentBalance: 1800000,
      apr: 10.5,
      minimumPayment: 19000,
      status: "active",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
    {
      id: "d_usd_auto",
      userId: "u1",
      name: "Auto Loan USD",
      type: "auto_loan",
      currency: "USD",
      originalBalance: 1500,
      currentBalance: 1000, // 26,450 HNL
      apr: 14,
      minimumPayment: 150,
      status: "active",
      createdAt: "2026-01-02T00:00:00.000Z",
      updatedAt: "2026-01-02T00:00:00.000Z",
    },
    {
      id: "d_hnl_card_low_apr",
      userId: "u1",
      name: "Bank Card A",
      type: "credit_card",
      currency: "HNL",
      originalBalance: 12000,
      currentBalance: 10000,
      apr: 24,
      minimumPayment: 700,
      status: "active",
      createdAt: "2026-01-03T00:00:00.000Z",
      updatedAt: "2026-01-03T00:00:00.000Z",
    },
    {
      id: "d_hnl_card_high_apr",
      userId: "u1",
      name: "Store Card B",
      type: "credit_card",
      currency: "HNL",
      originalBalance: 12000,
      currentBalance: 10000, // Same balance, higher APR wins tie-break
      apr: 42,
      minimumPayment: 900,
      status: "active",
      createdAt: "2026-01-04T00:00:00.000Z",
      updatedAt: "2026-01-04T00:00:00.000Z",
    },
  ];

  const sorted = sortDebtsForSnowball(debts, "HNL", 26.45);
  assert.equal(sorted.length, 3, "Mortgage must be excluded from Snowball order");
  assert.deepEqual(
    sorted.map((d) => d.id),
    ["d_hnl_card_high_apr", "d_hnl_card_low_apr", "d_usd_auto"]
  );

  const mortgageSummary = simulateMortgageSummary(debts[0], 2026, 7);
  assert.equal(mortgageSummary.hasNegativeAmortization, false);
  assert.ok(mortgageSummary.monthsRemaining !== null && mortgageSummary.monthsRemaining > 100);
  assert.ok(mortgageSummary.monthlyInterest > 15000);
});

test("Debt Snowball rollover, extra payment, and one-time windfall beat minimums-only", () => {
  const debts: Debt[] = [
    {
      id: "s1",
      userId: "u1",
      name: "Store Card",
      type: "credit_card",
      currency: "HNL",
      originalBalance: 12000,
      currentBalance: 8500,
      apr: 42,
      minimumPayment: 650,
      status: "active",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
    {
      id: "s2",
      userId: "u1",
      name: "Personal Loan",
      type: "personal_loan",
      currency: "HNL",
      originalBalance: 45000,
      currentBalance: 30000,
      apr: 18,
      minimumPayment: 1800,
      status: "active",
      createdAt: "2026-01-02T00:00:00.000Z",
      updatedAt: "2026-01-02T00:00:00.000Z",
    },
  ];

  const baseSim = simulateSnowballPlan({
    debts,
    extraMonthlyPayment: 0,
    baseCurrency: "HNL",
    usdToHnl: 26.45,
    startYear: 2026,
    startMonth: 7,
  });
  const boostedSim = simulateSnowballPlan({
    debts,
    extraMonthlyPayment: 1500,
    baseCurrency: "HNL",
    usdToHnl: 26.45,
    startYear: 2026,
    startMonth: 7,
  });
  const windfallSim = simulateSnowballPlan({
    debts,
    extraMonthlyPayment: 1500,
    oneTimeWindfall: 8500,
    baseCurrency: "HNL",
    usdToHnl: 26.45,
    startYear: 2026,
    startMonth: 7,
  });

  assert.equal(baseSim.stalled, false);
  assert.ok(baseSim.monthsSaved > 0, "Snowball rollover alone should save months vs minimums-only");
  assert.ok(boostedSim.monthsToDebtFree! < baseSim.monthsToDebtFree!);
  assert.ok(boostedSim.interestSavedBase > baseSim.interestSavedBase);
  assert.ok(windfallSim.monthsToDebtFree! < boostedSim.monthsToDebtFree!);
  assert.equal(boostedSim.focusTarget?.debt.id, "s1");
  assert.equal(boostedSim.focusTarget?.recommendedPaymentNative, 2150);
  assert.equal(boostedSim.milestones.length, 2);
});

test("0% APR, monthly-to-APR helper, and negative amortization stalled safeguard", () => {
  assert.equal(monthlyRateToApr(3.5), 42);
  assert.equal(computeMonthlyInterest(10000, 0), 0);

  const zeroAprDebt: Debt = {
    id: "z1",
    userId: "u1",
    name: "Cuotas 0%",
    type: "other",
    currency: "HNL",
    originalBalance: 6000,
    currentBalance: 6000,
    apr: 0,
    minimumPayment: 1000,
    status: "active",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
  const zeroSim = simulateSnowballPlan({
    debts: [zeroAprDebt],
    extraMonthlyPayment: 0,
    baseCurrency: "HNL",
    usdToHnl: 26.45,
    startYear: 2026,
    startMonth: 7,
  });
  assert.equal(zeroSim.monthsToDebtFree, 6);
  assert.equal(zeroSim.totalInterestSnowballBase, 0);

  const negDebt: Debt = {
    id: "n1",
    userId: "u1",
    name: "High APR Min",
    type: "credit_card",
    currency: "HNL",
    originalBalance: 20000,
    currentBalance: 20000,
    apr: 60, // 5%/mo = 1,000 interest
    minimumPayment: 500, // < 1,000 interest
    status: "active",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
  assert.equal(hasNegativeAmortization(negDebt), true);
  const negSim = simulateSnowballPlan({
    debts: [negDebt],
    extraMonthlyPayment: 0,
    baseCurrency: "HNL",
    usdToHnl: 26.45,
    startYear: 2026,
    startMonth: 7,
  });
  assert.equal(negSim.stalled, true);
  assert.deepEqual(negSim.stalledDebtIds, ["n1"]);
});

test("Debt achievements, alerts, and rekeyWorkspaceUserId work seamlessly", () => {
  const paidConsumer: Debt = {
    id: "d_paid",
    userId: "old_uid",
    name: "Cleared Card",
    type: "credit_card",
    currency: "HNL",
    originalBalance: 5000,
    currentBalance: 0,
    apr: 36,
    minimumPayment: 400,
    status: "paid_off",
    paidOffAt: "2026-07-10T00:00:00.000Z",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-07-10T00:00:00.000Z",
  };
  const dueNegDebt: Debt = {
    id: "d_warn",
    userId: "old_uid",
    name: "Urgent Card",
    type: "credit_card",
    currency: "HNL",
    originalBalance: 20000,
    currentBalance: 20000,
    apr: 60,
    minimumPayment: 500,
    dueDay: 16,
    status: "active",
    createdAt: "2026-02-01T00:00:00.000Z",
    updatedAt: "2026-02-01T00:00:00.000Z",
  };
  const payment: DebtPayment = {
    id: "dp_1",
    userId: "old_uid",
    debtId: "d_paid",
    amountOriginal: 5000,
    currency: "HNL",
    exchangeRate: 26.45,
    amountBaseCurrency: 5000,
    amountAppliedToDebt: 5000,
    balanceBefore: 5000,
    balanceAfter: 0,
    date: "2026-07-10",
    createdAt: "2026-07-10T00:00:00.000Z",
  };

  const unlocksOnlyPaid = evaluateAchievements({
    userId: "old_uid",
    budgets: demo.budgets,
    transactions: demo.transactions,
    categories: demo.categories,
    existingUnlocks: [],
    debts: [paidConsumer],
    debtPayments: [payment],
  });
  assert.ok(unlocksOnlyPaid.some((u) => u.achievementId === "debt_plan_started"));
  assert.ok(unlocksOnlyPaid.some((u) => u.achievementId === "first_debt_crushed"));
  assert.ok(unlocksOnlyPaid.some((u) => u.achievementId === "debt_free_champion"));

  const alerts = syncNotifications({
    userId: "old_uid",
    existing: [],
    budget: julyBudget,
    allTransactions: demo.transactions,
    categories: demo.categories,
    baseCurrency: "HNL",
    debts: [dueNegDebt],
    debtPayments: [],
    now: new Date(2026, 6, 14),
    lang: "en",
  });
  assert.ok(alerts.some((a) => a.key === "debt_neg_amort_d_warn" && a.actionType === "debt"));
  assert.ok(alerts.some((a) => a.key === "debt_due_2026-07_d_warn" && a.severity === "reminder"));

  const wsWithDebt = {
    ...demo,
    debts: [paidConsumer, dueNegDebt],
    debtPayments: [payment],
  };
  const rekeyed = rekeyWorkspaceUserId(wsWithDebt, "new_uid_123");
  assert.ok(rekeyed.debts.every((d) => d.userId === "new_uid_123"));
  assert.ok(rekeyed.debtPayments.every((p) => p.userId === "new_uid_123"));

  // Verify UID-prefixed doc ID helper and legacy deduplication
  assert.equal(docIdForCollection("budgets", "uidA", "2026-07-uidA"), "2026-07-uidA");
  assert.equal(docIdForCollection("debts", "uidA", "debt_1"), "uidA_debt_1");
  assert.equal(docIdForCollection("transactions", "uidA", "tx_1"), "uidA_tx_1");
  const deduped = dedupeById("uidA", [
    { id: "tx_1", data: { id: "tx_1", val: "legacy" } },
    { id: "uidA_tx_1", data: { id: "tx_1", val: "prefixed" } },
  ]);
  assert.equal(deduped.length, 1);
  assert.equal(deduped[0].val, "prefixed");

  // Verify orphan transaction budgetId gets re-keyed to YYYY-MM-<newUid>
  const wsWithOrphan = {
    ...demo,
    transactions: [
      {
        ...demo.transactions[0],
        budgetId: "2025-11-old_guest_uid",
        date: "2025-11-15",
      },
    ],
  };
  const rekeyedOrphan = rekeyWorkspaceUserId(wsWithOrphan, "fb_uid_777");
  assert.equal(rekeyedOrphan.transactions[0].budgetId, "2025-11-fb_uid_777");
});

test("Income-first setup wizard saves templates, applies current month cleanly, and translates income presets", () => {
  assert.equal(translateIncomePresetName("Salary", "es"), "Salario");
  assert.equal(translateIncomePresetName("Biweekly Pay", "es"), "Quincena");
  assert.equal(translateIncomePresetName("Custom Gig", "es"), "Custom Gig");

  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const fresh = createFreshGuestWorkspace({
    displayName: "Guest",
    baseCurrency: "HNL",
    onboardingCompleted: false,
  });
  assert.equal(fresh.user.onboardingCompleted, false);

  // applyToCurrentMonth = true (mixed HNL/USD)
  const applied = applyInitialSetupToWorkspace({
    ws: fresh,
    displayName: "Gabriel",
    baseCurrency: "HNL",
    recurringIncomeItems: [
      { sourceName: "Salary", expectedAmount: 35000, currency: "HNL" },
      { sourceName: "Freelance", expectedAmount: 200, currency: "USD" },
    ],
    recurringExpenseItems: [
      { name: "Rent", expectedAmount: 8500, currency: "HNL", categoryName: "Housing", dueDay: 1 },
      { name: "Internet", expectedAmount: 890, currency: "HNL", categoryName: "Utilities", dueDay: 15 },
      { name: "Streaming", expectedAmount: 10, currency: "USD", categoryName: "Entertainment", dueDay: 22 },
      // Zero-amount row should be filtered out
      { name: "Empty Bill", expectedAmount: 0, currency: "HNL", categoryName: "Other", dueDay: 20 },
    ],
    applyToCurrentMonth: true,
    year,
    month,
  });

  assert.equal(applied.user.onboardingCompleted, true);
  assert.equal(applied.user.displayName, "Gabriel");
  assert.equal(applied.recurringIncome.length, 2);
  assert.equal(applied.recurringExpenses.length, 3);

  const budgetApplied = applied.budgets.find((b) => b.year === year && b.month === month)!;
  assert.equal(budgetApplied.status, "active");
  assert.ok(budgetApplied.activatedAt);

  const expectedIncome = 35000 + convertCurrency(200, "USD", "HNL", DEFAULT_USD_TO_HNL);
  assert.equal(budgetApplied.totalIncome, expectedIncome);

  const incomeTxs = applied.transactions.filter((tx) => tx.type === "income");
  const expenseTxs = applied.transactions.filter((tx) => tx.type === "expense");
  assert.equal(incomeTxs.length, 2);
  assert.ok(incomeTxs.every((tx) => tx.recurringConfirmed === true));
  assert.equal(expenseTxs.length, 0, "Recurring expenses must stay in planned budget, not Transactions");
  assert.equal(budgetApplied.totalSpent, 0);

  const housingCat = applied.categories.find((c) => c.name === "Housing")!;
  const utilitiesCat = applied.categories.find((c) => c.name === "Utilities")!;
  const entCat = applied.categories.find((c) => c.name === "Entertainment")!;
  assert.equal(
    budgetApplied.allocations.find((a) => a.categoryId === housingCat.id)?.currentAmount,
    8500
  );
  assert.equal(
    budgetApplied.allocations.find((a) => a.categoryId === utilitiesCat.id)?.currentAmount,
    890
  );
  assert.equal(
    budgetApplied.allocations.find((a) => a.categoryId === entCat.id)?.currentAmount,
    convertCurrency(10, "USD", "HNL", DEFAULT_USD_TO_HNL)
  );

  // applyToCurrentMonth = false
  const templatesOnly = applyInitialSetupToWorkspace({
    ws: fresh,
    displayName: "Ana",
    baseCurrency: "USD",
    recurringIncomeItems: [
      { sourceName: "Salary", expectedAmount: 2500, currency: "USD" },
    ],
    recurringExpenseItems: [
      { name: "Rent", expectedAmount: 900, currency: "USD", categoryName: "Housing", dueDay: 1 },
    ],
    applyToCurrentMonth: false,
    year,
    month,
  });

  assert.equal(templatesOnly.user.onboardingCompleted, true);
  assert.equal(templatesOnly.user.displayName, "Ana");
  assert.equal(templatesOnly.user.baseCurrency, "USD");
  assert.equal(templatesOnly.recurringIncome.length, 1);
  assert.equal(templatesOnly.recurringExpenses.length, 1);
  assert.equal(templatesOnly.transactions.length, 0);
  const budgetTemplatesOnly = templatesOnly.budgets.find((b) => b.year === year && b.month === month)!;
  assert.equal(budgetTemplatesOnly.status, "draft");
});

test("Payroll deductions compute percentage/fixed items, cap net at zero, and flow into setup & drafts", () => {
  assert.equal(computeDeductionAmount(35000, { mode: "percentage", value: 2 }), 700);
  assert.equal(computeDeductionAmount(35000, { mode: "fixed", value: 500 }), 500);

  const mixed = computeIncomeBreakdown(35000, [
    { id: "d1", name: "Health Insurance", mode: "percentage", value: 2 },
    { id: "d2", name: "IHSS", mode: "fixed", value: 500 },
  ]);
  assert.equal(mixed.totalDeductions, 1200);
  assert.equal(mixed.netAmount, 33800);
  assert.equal(mixed.exceedsGross, false);

  const overGross = computeIncomeBreakdown(35000, [
    { id: "d1", name: "Tax", mode: "percentage", value: 50 },
    { id: "d2", name: "Loan", mode: "fixed", value: 25000 },
  ]);
  assert.equal(overGross.netAmount, 0);
  assert.equal(overGross.exceedsGross, true);

  const legacy = getRecurringIncomeBreakdown({ expectedAmount: 12000 });
  assert.equal(legacy.grossAmount, 12000);
  assert.equal(legacy.netAmount, 12000);
  assert.equal(legacy.totalDeductions, 0);

  assert.equal(translateDeductionPresetName("Health Insurance", "es"), "Seguro Médico");
  assert.equal(translateDeductionPresetName("Health Insurance", "en"), "Health Insurance");

  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const fresh = createFreshGuestWorkspace({
    displayName: "Guest",
    baseCurrency: "HNL",
    onboardingCompleted: false,
  });
  const withDeductions = applyInitialSetupToWorkspace({
    ws: fresh,
    displayName: "Gabriel",
    baseCurrency: "HNL",
    recurringIncomeItems: [
      {
        sourceName: "Salary",
        expectedAmount: 33800,
        grossAmount: 35000,
        deductions: [
          { id: "d1", name: "Health Insurance", mode: "percentage", value: 2 },
          { id: "d2", name: "IHSS", mode: "fixed", value: 500 },
        ],
        currency: "HNL",
      },
    ],
    recurringExpenseItems: [],
    applyToCurrentMonth: true,
    year,
    month,
    lang: "en",
  });

  const savedRec = withDeductions.recurringIncome[0]!;
  assert.equal(savedRec.expectedAmount, 33800);
  assert.equal(savedRec.grossAmount, 35000);
  assert.equal(savedRec.deductions?.length, 2);

  const incomeTx = withDeductions.transactions.find((t) => t.type === "income")!;
  assert.equal(incomeTx.amountOriginal, 33800);
  assert.equal(incomeTx.notes, formatDeductionsNote(mixed, "HNL", "en"));
  const appliedBudget = withDeductions.budgets.find((b) => b.year === year && b.month === month)!;
  assert.equal(appliedBudget.totalIncome, 33800);

  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;
  const draftRes = buildDraftBudgetFromPrevious({
    userId: withDeductions.user.id,
    year: nextYear,
    month: nextMonth,
    previousBudget: appliedBudget,
    categories: withDeductions.categories,
    recurringExpenses: [],
    recurringIncome: withDeductions.recurringIncome,
    baseCurrency: "HNL",
    usdToHnl: DEFAULT_USD_TO_HNL,
    lang: "en",
  });
  const draftIncomeTx = draftRes.generatedTransactions.find((t) => t.type === "income")!;
  assert.equal(draftIncomeTx.amountOriginal, 33800);
  assert.ok(draftIncomeTx.notes && draftIncomeTx.notes.includes("Pre-tax"));
});

test("BCH daily workbook parser extracts rates, skips non-daily rows, and filters by month", () => {
  assert.equal(excelSerialToIsoDate(46385), "2026-12-29");

  const rows: unknown[][] = [
    ["Banco Central de Honduras"],
    ["Fecha", "Compra 1/", "Venta"],
    [46356, 26.71, 26.84], // 2026-11-30
    ["Noviembre 2/", 26.65, 26.78],
    [46384, 26.8305, 26.9647], // 2026-12-28
    [46385, 26.8346, 26.9688], // 2026-12-29
    ["Fuente: BCH"],
  ];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, "Tipo de Cambio Diario");
  const buf = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;

  const latest = parseBchDailyWorkbook(buf)!;
  assert.equal(latest.rateDate, "2026-12-29");
  assert.equal(latest.buyRate, 26.8346);
  assert.equal(latest.sellRate, 26.9688);
  assert.equal(latest.matchedRequestedMonth, false);

  const nov = parseBchDailyWorkbook(buf, 2026, 11)!;
  assert.equal(nov.rateDate, "2026-11-30");
  assert.equal(nov.buyRate, 26.71);
  assert.equal(nov.sellRate, 26.84);
  assert.equal(nov.matchedRequestedMonth, true);

  const fallback = parseBchDailyWorkbook(buf, 2027, 1)!;
  assert.equal(fallback.rateDate, "2026-12-29");
  assert.equal(fallback.matchedRequestedMonth, false);
});

test("Cloud load fresh-workspace guard only permits creation on not_found", () => {
  assert.equal(shouldCreateFreshWorkspaceOnLoad("not_found"), true);
  assert.equal(shouldCreateFreshWorkspaceOnLoad("error"), false);
  assert.equal(shouldCreateFreshWorkspaceOnLoad("found"), false);
});

test("Savings vs Expenses separation protects Spent, Reports, Health Score, and Alerts", () => {
  const savingsCat = demo.categories.find((c) => c.name === "Savings")!;
  const foodCat = demo.categories.find((c) => c.name === "Food")!;
  const catMap = new Map(demo.categories.map((c) => [c.id, c]));

  // Both explicit type:"savings" AND legacy type:"expense" inside a savings category resolve to "savings"
  const explicitSavingsTx = {
    ...julyTxs[0],
    id: "tx_sav_explicit",
    type: "savings" as const,
    categoryId: savingsCat.id,
    amountOriginal: 3000,
    amountBaseCurrency: 3000,
    description: "Emergency Fund Deposit",
    date: "2026-07-10",
  };
  const legacySavingsTx = {
    ...julyTxs[0],
    id: "tx_sav_legacy",
    type: "expense" as const,
    categoryId: savingsCat.id,
    amountOriginal: 4500,
    amountBaseCurrency: 4500,
    description: "Legacy Savings Transfer",
    date: "2026-07-12",
  };
  assert.equal(getEffectiveTransactionType(explicitSavingsTx, catMap), "savings");
  assert.equal(getEffectiveTransactionType(legacySavingsTx, catMap), "savings");

  const txsWithSavings = [...julyTxs, explicitSavingsTx, legacySavingsTx];
  const totals = computeBudgetTotals(julyBudget, txsWithSavings, demo.categories);

  // July true expenses stay 18,200; explicit + legacy savings total 7,500; remaining cash drops by 7,500
  assert.equal(totals.totalSpent, 18200);
  assert.equal(totals.totalSaved, 7500);
  assert.equal(totals.totalOutflow, 25700);
  assert.equal(totals.remainingCash, 45500 - 25700);

  // Exceeding the 6,000 Savings plan marks isGoalExceeded = true, NOT isOverBudget
  const savSummary = totals.categorySummaries.find((s) => s.categoryId === savingsCat.id)!;
  assert.equal(savSummary.kind, "savings");
  assert.equal(savSummary.spent, 7500);
  assert.equal(savSummary.isGoalExceeded, true);
  assert.equal(savSummary.isOverBudget, false);

  // Reports exclude savings from categoryBreakdown and populate savingsBreakdown & explicitSavingsRatePct
  const report = buildMonthlyReport({
    budget: julyBudget,
    budgets: demo.budgets,
    transactions: txsWithSavings,
    allTransactions: [...demo.transactions, explicitSavingsTx, legacySavingsTx],
    categories: demo.categories,
    paymentMethods: demo.paymentMethods,
    year: 2026,
    month: 7,
    lang: "en",
  });
  assert.equal(report.totalSpent, 18200);
  assert.equal(report.totalSaved, 7500);
  assert.equal(report.unspentCash, 45500 - 25700);
  assert.ok(!report.categoryBreakdown.some((c) => c.categoryId === savingsCat.id));
  assert.ok(report.savingsBreakdown.some((c) => c.categoryId === savingsCat.id && c.actual === 7500));
  assert.ok(report.categoryBreakdown.some((c) => c.categoryId === foodCat.id));
  assert.equal(report.explicitSavingsRatePct, Math.round((7500 / 45500) * 10000) / 100);

  // Health score does NOT penalize exceeding a Savings target
  const healthBefore = calculateBudgetHealthScore(
    julyBudget,
    julyTxs,
    demo.categories,
    new Date(2026, 6, 14),
    "en"
  );
  const healthAfter = calculateBudgetHealthScore(
    julyBudget,
    txsWithSavings,
    demo.categories,
    new Date(2026, 6, 14),
    "en"
  );
  assert.ok(healthAfter.components[1].score >= healthBefore.components[1].score);
  assert.ok(healthAfter.positives.some((p) => p.includes("Exceeded your savings plan")));

  // Exceeding Savings emits positive info alert (actionType: "goals"), never critical overspend
  const alerts = syncNotifications({
    userId: demo.user.id,
    existing: [],
    budget: julyBudget,
    allTransactions: [...demo.transactions, explicitSavingsTx, legacySavingsTx],
    categories: demo.categories,
    baseCurrency: "HNL",
    now: new Date(2026, 6, 14),
    lang: "en",
  });
  assert.ok(!alerts.some((a) => a.key === `cat_over_2026-07_${savingsCat.id}`));
  const savAlert = alerts.find((a) => a.key === `cat_savings_exceeded_2026-07_${savingsCat.id}`);
  assert.ok(savAlert && savAlert.severity === "info" && savAlert.actionType === "goals");
});

test("Savings Goals (Cuenta Objetivo) projections, schedules, BAC interest, rekey, and achievements", () => {
  // Schedule monthly equivalents (52/12 weekly, 26/12 biweekly, 1 monthly)
  assert.equal(monthlyEquivalentContribution(500, "weekly"), 2166.67);
  assert.equal(monthlyEquivalentContribution(1500, "biweekly"), 3250);
  assert.equal(monthlyEquivalentContribution(3000, "monthly"), 3000);

  // Recommended contribution with 0% vs 4% BAC HN annual interest rate
  const recZero = calculateRecommendedContribution({
    targetAmount: 100000,
    currentBalance: 40000,
    monthsUntilTarget: 12,
    frequency: "monthly",
    annualInterestRate: 0,
  });
  assert.equal(recZero, 5000);

  const recBac = calculateRecommendedContribution({
    targetAmount: 100000,
    currentBalance: 40000,
    monthsUntilTarget: 12,
    frequency: "monthly",
    annualInterestRate: 4,
  });
  assert.ok(recBac > 4500 && recBac < 5000, `4% interest should lower required monthly deposit (got ${recBac})`);

  // Projection with 4% APR produces estimated interest > 0 and projected completion date
  const proj = projectSavingsGoal(
    {
      targetAmount: 100000,
      currentBalance: 40000,
      targetDate: "2027-07-01",
      contributionAmount: 5000,
      frequency: "monthly",
      annualInterestRate: 4,
    },
    new Date(2026, 6, 1)
  );
  assert.equal(proj.remainingAmount, 60000);
  assert.equal(proj.progressPct, 40);
  assert.equal(proj.isOnTrack, true);
  assert.ok(proj.estimatedInterestEarned > 0);
  assert.ok(proj.monthsToGoal !== null && proj.monthsToGoal <= 12);

  // Portfolio summary converts mixed HNL + USD active goals to baseCurrency
  assert.ok((demo.savingsGoals?.length ?? 0) >= 2);
  const summary = summarizeSavingsGoals({
    goals: demo.savingsGoals ?? [],
    baseCurrency: "HNL",
    usdToHnl: 26,
  });
  assert.equal(summary.activeCount, 2);
  assert.ok(summary.totalSavedBase > 40000);
  assert.ok(summary.topActiveGoal !== null);

  // Rekey preserves and re-keys savingsGoals and savingsGoalEntries
  const rekeyed = rekeyWorkspaceUserId(demo, "uid_goals_test");
  assert.ok((rekeyed.savingsGoals?.length ?? 0) === (demo.savingsGoals?.length ?? 0));
  assert.ok((rekeyed.savingsGoals ?? []).every((g) => g.userId === "uid_goals_test"));
  assert.ok((rekeyed.savingsGoalEntries ?? []).every((e) => e.userId === "uid_goals_test"));

  // Achievements unlock first_savings_goal and goal_reached
  const completedGoal = {
    ...demo.savingsGoals![0],
    id: "goal_done",
    currentBalance: demo.savingsGoals![0].targetAmount,
    status: "completed" as const,
  };
  const unlocks = evaluateAchievements({
    userId: demo.user.id,
    budgets: demo.budgets,
    transactions: demo.transactions,
    categories: demo.categories,
    savingsGoals: [...(demo.savingsGoals ?? []), completedGoal],
    existingUnlocks: [],
  });
  assert.ok(unlocks.some((u) => u.achievementId === "first_savings_goal"));
  assert.ok(unlocks.some((u) => u.achievementId === "goal_reached"));

  // Translation helper covers new Spanish savings category presets
  assert.equal(translateCategoryName("Emergency Fund", "es"), "Fondo de Emergencia");
  assert.equal(translateCategoryName("Retirement / 401k", "es"), "Retiro / Pensión");
});

test("Create Monthly Budget wizard auto-fills recurring + Debt Snowball and creates planned-only budgets", () => {
  const housingCat = demo.categories.find((c) => c.name === "Housing")!;
  const ccCat = demo.categories.find((c) => c.name === "Credit Cards")!;
  const loansCat = demo.categories.find((c) => c.name === "Loans")!;
  const foodCat = demo.categories.find((c) => c.name === "Food")!;

  const sampleDebts: Debt[] = [
    {
      id: "debt_cc_1",
      userId: demo.user.id,
      name: "BAC Visa",
      type: "credit_card",
      currency: "HNL",
      originalBalance: 25000,
      currentBalance: 18000,
      apr: 36,
      minimumPayment: 1500,
      status: "active",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-07-01T00:00:00.000Z",
    },
    {
      id: "debt_loan_1",
      userId: demo.user.id,
      name: "Personal Loan",
      type: "personal_loan",
      currency: "HNL",
      originalBalance: 80000,
      currentBalance: 50000,
      apr: 18,
      minimumPayment: 2000,
      status: "active",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-07-01T00:00:00.000Z",
    },
  ];

  const snowballPlan = simulateSnowballPlan({
    debts: sampleDebts,
    extraMonthlyPayment: 1000,
    baseCurrency: "HNL",
    usdToHnl: DEFAULT_USD_TO_HNL,
    startYear: 2026,
    startMonth: 8,
  });
  assert.equal(snowballPlan.orderedDebts.length, 2);

  const snowballItems = snowballPlan.orderedDebts.map((item) => ({
    debtId: item.debt.id,
    categoryId: getDefaultCategoryIdForDebtType(item.debt.type, demo.categories)!,
    amountBase: item.recommendedPaymentBase,
  }));

  const selectedRecurring = [
    {
      id: "re_rent_test",
      userId: demo.user.id,
      name: "Rent",
      expectedAmount: 8600,
      currency: "HNL" as const,
      categoryId: housingCat.id,
      dueDay: 1,
      active: true,
      createdAt: "2026-07-01T00:00:00.000Z",
    },
  ];

  // 1) Copy from previous OFF -> exact recurring + snowball sums
  const seedFresh = computeWizardSeedAllocations({
    categories: demo.categories,
    previousBudget: null,
    selectedRecurringExpenses: selectedRecurring,
    selectedSnowballItems: snowballItems,
    baseCurrency: "HNL",
    usdToHnl: DEFAULT_USD_TO_HNL,
  });
  assert.equal(seedFresh.recurringByCategory[housingCat.id], 8600);
  assert.equal(
    seedFresh.allocations.find((a) => a.categoryId === housingCat.id)?.currentAmount,
    8600
  );
  assert.equal(
    seedFresh.allocations.find((a) => a.categoryId === foodCat.id)?.currentAmount,
    0
  );
  const expectedCcSnowball = seedFresh.snowballByCategory[ccCat.id] ?? 0;
  const expectedLoansSnowball = seedFresh.snowballByCategory[loansCat.id] ?? 0;
  assert.equal(expectedCcSnowball, 2500, "Focus Credit Card should include min 1,500 + 1,000 extra snowball");
  assert.equal(expectedLoansSnowball, 2000, "Personal Loan should include min 2,000");
  assert.equal(
    seedFresh.allocations.find((a) => a.categoryId === ccCat.id)?.currentAmount,
    expectedCcSnowball
  );
  assert.equal(
    seedFresh.allocations.find((a) => a.categoryId === loansCat.id)?.currentAmount,
    expectedLoansSnowball
  );

  // 2) Copy from previous ON -> max(previous, recurring + snowball)
  const prevWithHighHousing = {
    ...julyBudget,
    allocations: julyBudget.allocations.map((a) => {
      if (a.categoryId === housingCat.id) return { ...a, currentAmount: 10000 };
      if (a.categoryId === ccCat.id) return { ...a, currentAmount: 500 };
      return a;
    }),
  };
  const seedMerged = computeWizardSeedAllocations({
    categories: demo.categories,
    previousBudget: prevWithHighHousing,
    selectedRecurringExpenses: selectedRecurring,
    selectedSnowballItems: snowballItems,
    baseCurrency: "HNL",
    usdToHnl: DEFAULT_USD_TO_HNL,
  });
  assert.equal(
    seedMerged.allocations.find((a) => a.categoryId === housingCat.id)?.currentAmount,
    10000,
    "Higher previous Housing allocation should be preserved"
  );
  assert.equal(
    seedMerged.allocations.find((a) => a.categoryId === ccCat.id)?.currentAmount,
    expectedCcSnowball,
    "Snowball floor should raise Credit Cards above previous 500"
  );

  // 3) plannedOnly: true generates ZERO actual transactions while preserving planned income & allocations
  const plannedRes = buildDraftBudgetFromPrevious({
    userId: demo.user.id,
    year: 2026,
    month: 8,
    previousBudget: prevWithHighHousing,
    categories: demo.categories,
    recurringExpenses: selectedRecurring,
    recurringIncome: demo.recurringIncome,
    baseCurrency: "HNL",
    usdToHnl: DEFAULT_USD_TO_HNL,
    selectedIncomeIds: demo.recurringIncome.filter((r) => r.active).map((r) => r.id),
    selectedExpenseIds: selectedRecurring.map((r) => r.id),
    customAllocations: seedMerged.allocations,
    activateImmediately: true,
    plannedOnly: true,
    lang: "en",
  });
  assert.equal(plannedRes.generatedTransactions.length, 0);
  assert.equal(plannedRes.budget.totalSpent, 0);
  assert.ok(plannedRes.budget.totalIncome > 0);
  assert.equal(plannedRes.budget.status, "active");

  const plannedTotals = computeBudgetTotals(plannedRes.budget, [], demo.categories);
  assert.equal(plannedTotals.totalIncome, plannedRes.budget.totalIncome);
  assert.equal(plannedTotals.totalSpent, 0);
  assert.equal(plannedTotals.remainingCash, plannedRes.budget.totalIncome);
});

test("Overwriting an existing month strips prior month income transactions while keeping expenses, savings, and other months intact", () => {
  const demo = createDemoWorkspace();
  const julyBudget = demo.budgets.find((b) => b.year === 2026 && b.month === 7)!;
  const juneBudget = demo.budgets.find((b) => b.year === 2026 && b.month === 6)!;
  const savingsCat = demo.categories.find((c) => c.kind === "savings")!;

  const julySavingsTx = {
    id: "tx_july_sav_keep",
    userId: demo.user.id,
    budgetId: julyBudget.id,
    type: "savings" as const,
    categoryId: savingsCat.id,
    description: "Emergency deposit",
    amountOriginal: 1500,
    currency: "HNL" as const,
    exchangeRate: DEFAULT_USD_TO_HNL,
    amountBaseCurrency: 1500,
    date: "2026-07-08",
    createdAt: "2026-07-08T12:00:00.000Z",
  };
  const allTxs = [...demo.transactions, julySavingsTx];

  const julyBefore = getMonthTransactions(allTxs, julyBudget.id, 2026, 7);
  const julyIncomeBefore = julyBefore.filter((t) => t.type === "income");
  const julyExpensesBefore = julyBefore.filter((t) => t.type === "expense");
  const juneIncomeBefore = getMonthTransactions(allTxs, juneBudget.id, 2026, 6).filter(
    (t) => t.type === "income"
  );
  assert.ok(julyIncomeBefore.length > 0, "July fixture should have prior income transactions");
  assert.ok(julyExpensesBefore.length > 0, "July fixture should have expense transactions");
  assert.ok(juneIncomeBefore.length > 0, "June fixture should have income transactions");

  const stripped = stripMonthIncomeTransactions(allTxs, [julyBudget.id], 2026, 7);
  const julyAfter = getMonthTransactions(stripped, julyBudget.id, 2026, 7);
  const juneIncomeAfter = getMonthTransactions(stripped, juneBudget.id, 2026, 6).filter(
    (t) => t.type === "income"
  );

  assert.equal(
    julyAfter.filter((t) => t.type === "income").length,
    0,
    "All July income transactions should be stripped on overwrite"
  );
  assert.equal(
    julyAfter.filter((t) => t.type === "expense").length,
    julyExpensesBefore.length,
    "All July expense transactions must remain intact"
  );
  assert.ok(
    julyAfter.some((t) => t.id === "tx_july_sav_keep"),
    "July savings transactions must remain intact"
  );
  assert.equal(
    juneIncomeAfter.length,
    juneIncomeBefore.length,
    "Other months' income transactions must remain untouched"
  );

  // New overwritten planned budget totalIncome should now take effect in computeBudgetTotals
  const overwrittenBudget = { ...julyBudget, totalIncome: 52000 };
  const totalsAfter = computeBudgetTotals(overwrittenBudget, julyAfter, demo.categories);
  assert.equal(
    totalsAfter.totalIncome,
    52000,
    "computeBudgetTotals should reflect the new overwritten planned income"
  );
});

test("buildDraftBudgetFromPrevious with plannedOnly: false creates income transactions only and reserves recurring expenses in planned allocations", () => {
  const userId = "u_draft_planned_bills";
  const housingCat = demo.categories.find((c) => c.name === "Housing")!;
  const entCat = demo.categories.find((c) => c.name === "Entertainment")!;
  const { budget, generatedTransactions } = buildDraftBudgetFromPrevious({
    userId,
    year: 2027,
    month: 2,
    previousBudget: null,
    categories: demo.categories.map((c) => ({ ...c, userId })),
    recurringIncome: [
      {
        id: "ri_1",
        userId,
        sourceName: "Salary",
        expectedAmount: 35000,
        currency: "HNL",
        active: true,
        createdAt: "2027-01-01T00:00:00.000Z",
      },
    ],
    recurringExpenses: [
      {
        id: "re_rent",
        userId,
        name: "Rent",
        expectedAmount: 8500,
        currency: "HNL",
        categoryId: housingCat.id,
        dueDay: 1,
        active: true,
        createdAt: "2027-01-01T00:00:00.000Z",
      },
      {
        id: "re_stream",
        userId,
        name: "Streaming",
        expectedAmount: 10,
        currency: "USD",
        categoryId: entCat.id,
        dueDay: 15,
        active: true,
        createdAt: "2027-01-01T00:00:00.000Z",
      },
    ],
    baseCurrency: "HNL",
    usdToHnl: 26.45,
    activateImmediately: true,
    plannedOnly: false,
  });

  assert.equal(generatedTransactions.length, 1);
  assert.equal(generatedTransactions[0].type, "income");
  assert.equal(budget.totalIncome, 35000);
  assert.equal(budget.totalSpent, 0);
  assert.equal(
    budget.allocations.find((a) => a.categoryId === housingCat.id)?.currentAmount,
    8500
  );
  assert.equal(
    budget.allocations.find((a) => a.categoryId === entCat.id)?.currentAmount,
    264.5
  );
});

console.log("\nAll Budget Buddy V1 engine checks passed!");
