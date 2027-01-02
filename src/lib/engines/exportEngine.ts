import * as XLSX from "xlsx";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { isNativeApp } from "@/lib/mobile/capacitor";
import type { WorkspaceSnapshot } from "@/types/models";
import { getMonthKey } from "./currency";

function escapeCsvCell(val: string | number | boolean | undefined | null): string {
  const str = val === undefined || val === null ? "" : String(val);
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildTransactionsCsv(snapshot: WorkspaceSnapshot, monthKey?: string): string {
  const catMap = new Map(snapshot.categories.map((c) => [c.id, c.name]));
  const pmMap = new Map(snapshot.paymentMethods.map((p) => [p.id, p.name]));

  const rows = snapshot.transactions
    .filter((t) => (!monthKey ? true : t.date.slice(0, 7) === monthKey))
    .sort((a, b) => b.date.localeCompare(a.date));

  const header = [
    "Date",
    "Type",
    "Description",
    "Category",
    "Payment Method",
    "Original Amount",
    "Currency",
    "Exchange Rate (USD->HNL)",
    `Amount (${snapshot.user.baseCurrency})`,
    "Notes",
  ];

  const lines = [
    header.join(","),
    ...rows.map((t) =>
      [
        t.date,
        t.type,
        t.description ?? t.sourceName ?? "",
        t.categoryId ? catMap.get(t.categoryId) ?? "" : "",
        t.paymentMethodId ? pmMap.get(t.paymentMethodId) ?? "" : "",
        t.amountOriginal,
        t.currency,
        t.exchangeRate,
        t.amountBaseCurrency,
        t.notes ?? "",
      ]
        .map(escapeCsvCell)
        .join(",")
    ),
  ];

  return lines.join("\n");
}

export function buildJsonBackup(snapshot: WorkspaceSnapshot): string {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      app: "Budget Buddy V1",
      user: snapshot.user,
      budgets: snapshot.budgets,
      transactions: snapshot.transactions,
      categories: snapshot.categories,
      paymentMethods: snapshot.paymentMethods,
      recurringExpenses: snapshot.recurringExpenses,
      recurringIncome: snapshot.recurringIncome,
      monthlyExchangeRates: snapshot.monthlyExchangeRates,
      achievements: snapshot.achievementUnlocks,
      notifications: snapshot.notifications,
      debts: snapshot.debts ?? [],
      debtPayments: snapshot.debtPayments ?? [],
      debtPlan: snapshot.debtPlan,
      savingsGoals: snapshot.savingsGoals ?? [],
      savingsGoalEntries: snapshot.savingsGoalEntries ?? [],
    },
    null,
    2
  );
}

export function buildExcelWorkbook(snapshot: WorkspaceSnapshot): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();
  const catMap = new Map(snapshot.categories.map((c) => [c.id, c.name]));
  const pmMap = new Map(snapshot.paymentMethods.map((p) => [p.id, p.name]));
  const debtMap = new Map((snapshot.debts ?? []).map((d) => [d.id, d.name]));

  const summarySheet = XLSX.utils.json_to_sheet([
    {
      "Display Name": snapshot.user.displayName,
      Email: snapshot.user.email,
      "Base Currency": snapshot.user.baseCurrency,
      "Auth Method": snapshot.user.authProvider,
      "Total Budgets": snapshot.budgets.length,
      "Total Transactions": snapshot.transactions.length,
      "Total Debts": (snapshot.debts ?? []).length,
      "Exported At": new Date().toISOString(),
    },
  ]);
  XLSX.utils.book_append_sheet(wb, summarySheet, "Summary");

  const txSheet = XLSX.utils.json_to_sheet(
    snapshot.transactions.map((t) => ({
      Date: t.date,
      Type: t.type,
      Description: t.description ?? t.sourceName ?? "",
      Category: t.categoryId ? catMap.get(t.categoryId) ?? "" : "",
      "Payment Method": t.paymentMethodId ? pmMap.get(t.paymentMethodId) ?? "" : "",
      "Original Amount": t.amountOriginal,
      Currency: t.currency,
      "Exchange Rate": t.exchangeRate,
      [`Base Amount (${snapshot.user.baseCurrency})`]: t.amountBaseCurrency,
      Notes: t.notes ?? "",
    }))
  );
  XLSX.utils.book_append_sheet(wb, txSheet, "Transactions");

  const budgetSheet = XLSX.utils.json_to_sheet(
    snapshot.budgets.map((b) => ({
      Month: getMonthKey(b.year, b.month),
      Status: b.status,
      "Total Income": b.totalIncome,
      "Total Allocated": b.totalAllocated,
      "Total Spent": b.totalSpent,
      Unallocated: b.unallocatedAmount,
    }))
  );
  XLSX.utils.book_append_sheet(wb, budgetSheet, "Budgets");

  const catSheet = XLSX.utils.json_to_sheet(
    snapshot.categories.map((c) => ({
      Name: c.name,
      Color: c.color,
      Icon: c.icon,
      Archived: c.archived ? "Yes" : "No",
    }))
  );
  XLSX.utils.book_append_sheet(wb, catSheet, "Categories");

  const pmSheet = XLSX.utils.json_to_sheet(
    snapshot.paymentMethods.map((p) => ({
      Name: p.name,
      Type: p.type,
      Currency: p.currency,
      Archived: p.archived ? "Yes" : "No",
    }))
  );
  XLSX.utils.book_append_sheet(wb, pmSheet, "Payment Methods");

  const recurringSheet = XLSX.utils.json_to_sheet([
    ...snapshot.recurringExpenses.map((r) => ({
      Kind: "Expense",
      Name: r.name,
      Amount: r.expectedAmount,
      Currency: r.currency,
      Category: catMap.get(r.categoryId) ?? "",
      "Due Day": r.dueDay ?? 1,
      Active: r.active ? "Yes" : "No",
    })),
    ...snapshot.recurringIncome.map((r) => ({
      Kind: "Income",
      Name: r.sourceName,
      Amount: r.expectedAmount,
      Currency: r.currency,
      Category: "Income",
      "Due Day": 1,
      Active: r.active ? "Yes" : "No",
    })),
  ]);
  XLSX.utils.book_append_sheet(wb, recurringSheet, "Recurring");

  const achSheet = XLSX.utils.json_to_sheet(
    snapshot.achievementUnlocks.map((a) => ({
      Achievement: a.achievementId,
      Month: a.month ?? "One-time",
      "Earned At": a.earnedAt,
    }))
  );
  XLSX.utils.book_append_sheet(wb, achSheet, "Achievements");

  const notifSheet = XLSX.utils.json_to_sheet(
    snapshot.notifications.map((n) => ({
      Severity: n.severity,
      Title: n.title,
      Message: n.message,
      Read: n.isRead ? "Yes" : "No",
      "Created At": n.createdAt,
    }))
  );
  XLSX.utils.book_append_sheet(wb, notifSheet, "Notifications");

  const debtsSheet = XLSX.utils.json_to_sheet(
    (snapshot.debts ?? []).map((d) => ({
      Name: d.name,
      Type: d.type,
      Status: d.status,
      Currency: d.currency,
      "Original Balance": d.originalBalance,
      "Current Balance": d.currentBalance,
      "APR (%)": d.apr,
      "Minimum Payment": d.minimumPayment,
      "Due Day": d.dueDay ?? "",
      Notes: d.notes ?? "",
    }))
  );
  XLSX.utils.book_append_sheet(wb, debtsSheet, "Debts");

  const debtPaymentsSheet = XLSX.utils.json_to_sheet(
    (snapshot.debtPayments ?? []).map((p) => ({
      Date: p.date,
      Debt: debtMap.get(p.debtId) ?? p.debtId,
      "Original Amount": p.amountOriginal,
      Currency: p.currency,
      "Applied to Debt": p.amountAppliedToDebt,
      [`Base Amount (${snapshot.user.baseCurrency})`]: p.amountBaseCurrency,
      "Balance Before": p.balanceBefore,
      "Balance After": p.balanceAfter,
      "Linked Tx ID": p.linkedTransactionId ?? "",
      Notes: p.notes ?? "",
    }))
  );
  XLSX.utils.book_append_sheet(wb, debtPaymentsSheet, "Debt Payments");

  return wb;
}

function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

async function shareNativeFile(base64Data: string, filename: string, title: string): Promise<void> {
  const written = await Filesystem.writeFile({
    path: filename,
    data: base64Data,
    directory: Directory.Cache,
  });
  await Share.share({
    title,
    files: [written.uri],
    dialogTitle: title,
  });
}

function triggerDownload(content: BlobPart, filename: string, mimeType: string) {
  if (typeof window === "undefined") return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function downloadCSV(snapshot: WorkspaceSnapshot, monthKey?: string): Promise<void> {
  const csv = buildTransactionsCsv(snapshot, monthKey);
  const suffix = monthKey ? `-${monthKey}` : "-all";
  const filename = `budget-buddy-transactions${suffix}.csv`;
  if (isNativeApp()) {
    await shareNativeFile(utf8ToBase64(csv), filename, filename);
    return;
  }
  triggerDownload(csv, filename, "text/csv;charset=utf-8;");
}

export async function downloadJSON(snapshot: WorkspaceSnapshot): Promise<void> {
  const json = buildJsonBackup(snapshot);
  const filename = "budget-buddy-backup.json";
  if (isNativeApp()) {
    await shareNativeFile(utf8ToBase64(json), filename, filename);
    return;
  }
  triggerDownload(json, filename, "application/json;charset=utf-8;");
}

export async function downloadExcel(snapshot: WorkspaceSnapshot): Promise<void> {
  const wb = buildExcelWorkbook(snapshot);
  const filename = "budget-buddy-report.xlsx";
  if (isNativeApp()) {
    const base64 = XLSX.write(wb, { bookType: "xlsx", type: "base64" }) as string;
    await shareNativeFile(base64, filename, "Budget Buddy Report");
    return;
  }
  XLSX.writeFile(wb, filename);
}
