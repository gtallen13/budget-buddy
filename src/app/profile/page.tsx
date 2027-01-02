"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Award,
  ChevronRight,
  CreditCard,
  Download,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  LogOut,
  Moon,
  Repeat,
  Shield,
  Sun,
  Trash2,
  TrendingUp,
} from "lucide-react";
import type { Currency } from "@/types/models";
import { useBudgetStore } from "@/store/useBudgetStore";
import { useTranslation } from "@/lib/i18n/useTranslation";
import { downloadCSV, downloadExcel, downloadJSON } from "@/lib/engines/exportEngine";
import { getMonthKey } from "@/lib/engines/currency";
import { isFirebaseConfigured } from "@/lib/storage/firebaseConfig";
import { hapticTap, isIOSNative, isNativeApp } from "@/lib/mobile/capacitor";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/FormFields";
import { Modal } from "@/components/ui/Modal";

export default function ProfilePage() {
  const workspace = useBudgetStore((s) => s.workspace);
  const activeYear = useBudgetStore((s) => s.activeYear);
  const activeMonth = useBudgetStore((s) => s.activeMonth);
  const updateProfile = useBudgetStore((s) => s.updateProfile);
  const toggleTheme = useBudgetStore((s) => s.toggleTheme);
  const upgradeGuestWithGoogle = useBudgetStore((s) => s.upgradeGuestWithGoogle);
  const upgradeGuestWithApple = useBudgetStore((s) => s.upgradeGuestWithApple);
  const upgradeGuestWithEmail = useBudgetStore((s) => s.upgradeGuestWithEmail);
  const authLoading = useBudgetStore((s) => s.authLoading);
  const logout = useBudgetStore((s) => s.logout);
  const deleteAccount = useBudgetStore((s) => s.deleteAccount);
  const { language, t } = useTranslation();

  const [displayName, setDisplayName] = useState(workspace?.user.displayName ?? "");
  const [email, setEmail] = useState(workspace?.user.email ?? "");
  const [country, setCountry] = useState(workspace?.user.country ?? "Honduras");
  const [timezone, setTimezone] = useState(workspace?.user.timezone ?? "America/Tegucigalpa");
  const [baseCurrency, setBaseCurrency] = useState<Currency>(
    workspace?.user.baseCurrency ?? "HNL"
  );
  const [goalsText, setGoalsText] = useState(
    (workspace?.user.financialGoals ?? []).join("\n")
  );
  const [savedBanner, setSavedBanner] = useState(false);

  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [upgradeEmail, setUpgradeEmail] = useState("");
  const [upgradePassword, setUpgradePassword] = useState("");
  const [upgradeName, setUpgradeName] = useState(workspace?.user.displayName ?? "");
  const [upgradeError, setUpgradeError] = useState<string | null>(null);
  const [showAppleAuth, setShowAppleAuth] = useState(false);

  const [exportingKind, setExportingKind] = useState<"csv" | "excel" | "json" | null>(null);
  const [exportStatus, setExportStatus] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [guestSignOutOpen, setGuestSignOutOpen] = useState(false);
  const [syncSignOutOpen, setSyncSignOutOpen] = useState(false);
  const [syncSignOutError, setSyncSignOutError] = useState<string | null>(null);
  const [syncSignOutWorking, setSyncSignOutWorking] = useState(false);

  useEffect(() => {
    setShowAppleAuth(isIOSNative());
  }, []);

  useEffect(() => {
    if (!workspace) return;
    setDisplayName(workspace.user.displayName);
    setEmail(workspace.user.email);
    setUpgradeName(workspace.user.displayName);
  }, [workspace?.user.id, workspace?.user.displayName, workspace?.user.email]);

  if (!workspace) return null;

  const isGuest = workspace.user.authProvider === "guest";
  const firebaseReady = isFirebaseConfigured();

  const handleExport = async (kind: "csv" | "excel" | "json") => {
    if (exportingKind) return;
    void hapticTap("light");
    setExportingKind(kind);
    setExportStatus(null);
    try {
      if (kind === "csv") {
        await downloadCSV(workspace, getMonthKey(activeYear, activeMonth));
      } else if (kind === "excel") {
        await downloadExcel(workspace);
      } else {
        await downloadJSON(workspace);
      }
      if (isNativeApp()) {
        setExportStatus({ kind: "ok", text: t("prof.exportShared") });
      }
    } catch {
      setExportStatus({ kind: "err", text: t("prof.exportError") });
    } finally {
      setExportingKind(null);
    }
  };

  const handleSignOut = async () => {
    if (isGuest) {
      setGuestSignOutOpen(true);
      return;
    }
    setSyncSignOutWorking(true);
    const res = await logout();
    setSyncSignOutWorking(false);
    if (!res.ok) {
      setSyncSignOutError(res.error ?? t("prof.signOutSyncFailed"));
      setSyncSignOutOpen(true);
    }
  };

  const handleRetryAndSignOut = async () => {
    setSyncSignOutWorking(true);
    const res = await logout();
    setSyncSignOutWorking(false);
    if (res.ok) {
      setSyncSignOutOpen(false);
    } else {
      setSyncSignOutError(res.error ?? t("prof.signOutSyncFailed"));
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateProfile({
      displayName: displayName.trim() || workspace.user.displayName,
      email: email.trim(),
      country: country.trim(),
      timezone: timezone.trim(),
      baseCurrency,
      language,
      financialGoals: goalsText
        .split("\n")
        .map((g) => g.trim())
        .filter(Boolean),
    });
    setSavedBanner(true);
    setTimeout(() => setSavedBanner(false), 2000);
  };

  const handleUpgradeGoogle = async () => {
    setUpgradeError(null);
    const res = await upgradeGuestWithGoogle();
    if (res.ok) setUpgradeOpen(false);
    else setUpgradeError(res.error);
  };

  const handleUpgradeApple = async () => {
    setUpgradeError(null);
    const res = await upgradeGuestWithApple();
    if (res.ok) setUpgradeOpen(false);
    else setUpgradeError(res.error);
  };

  const handleUpgradeEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setUpgradeError(null);
    const res = await upgradeGuestWithEmail({
      email: upgradeEmail.trim(),
      password: upgradePassword,
      displayName: upgradeName.trim() || workspace.user.displayName,
    });
    if (res.ok) setUpgradeOpen(false);
    else setUpgradeError(res.error);
  };

  const handleConfirmDelete = async () => {
    setDeleteError(null);
    const res = await deleteAccount({
      password: workspace.user.authProvider === "email" ? deletePassword : undefined,
    });
    if (!res.ok) {
      setDeleteError(res.error);
    }
  };

  const managementLinks = [
    {
      href: "/profile/categories",
      title: t("cat.title"),
      desc: t("prof.catDesc"),
      icon: FolderKanban,
      color: "#6D28D9",
    },
    {
      href: "/profile/payment-methods",
      title: t("pm.title"),
      desc: t("prof.pmDesc"),
      icon: CreditCard,
      color: "#3B82F6",
    },
    {
      href: "/profile/recurring-expenses",
      title: t("re.title"),
      desc: t("prof.recExpDesc"),
      icon: Repeat,
      color: "#F97316",
    },
    {
      href: "/profile/recurring-income",
      title: t("ri.title"),
      desc: t("prof.recIncDesc"),
      icon: TrendingUp,
      color: "#10B981",
    },
    {
      href: "/profile/achievements",
      title: t("ach.title"),
      desc: t("prof.achDesc", { count: workspace.achievementUnlocks.length }),
      icon: Award,
      color: "#F59E0B",
    },
  ];

  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--text)]">
            {t("nav.profileSettings")}
          </h1>
          <p className="text-xs text-[var(--muted)] mt-0.5">{t("prof.subtitle")}</p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={firebaseReady ? "green" : "blue"}>
            <Shield className="h-3 w-3" />
            {firebaseReady ? t("prof.cloudSync") : t("prof.localStorage")}
          </Badge>
        </div>
      </div>

      {isGuest && (
        <Card className="border-purple-200 bg-gradient-to-r from-purple-50 to-white dark:from-purple-500/15 dark:to-[var(--card)] dark:border-purple-500/30">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <Badge variant="purple">{t("nav.guestAccount")}</Badge>
              <p className="mt-2 font-display text-base font-bold text-[var(--text)]">
                {t("prof.guestTitle")}
              </p>
              <p className="text-xs text-[var(--muted)] mt-0.5">{t("prof.guestDesc")}</p>
            </div>
            <Button tooltip={t("btip.saveMyData")} onClick={() => setUpgradeOpen(true)}>
              {t("prof.saveMyData")}
            </Button>
          </div>
        </Card>
      )}

      <Card padding="none" className="divide-y divide-[var(--border)] overflow-hidden">
        <div data-tour="profile-building-blocks" className="divide-y divide-[var(--border)]">
          {managementLinks.slice(0, 2).map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="flex items-center justify-between gap-3 px-5 py-4 hover:bg-[var(--surface-subtle)]/60 transition-colors"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl"
                    style={{ backgroundColor: `${item.color}1F`, color: item.color }}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[var(--text)]">{item.title}</p>
                    <p className="text-xs text-[var(--muted)]">{item.desc}</p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-[var(--muted)] shrink-0" />
              </Link>
            );
          })}
        </div>
        <div data-tour="profile-recurring" className="divide-y divide-[var(--border)]">
          {managementLinks.slice(2, 4).map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="flex items-center justify-between gap-3 px-5 py-4 hover:bg-[var(--surface-subtle)]/60 transition-colors"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl"
                    style={{ backgroundColor: `${item.color}1F`, color: item.color }}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[var(--text)]">{item.title}</p>
                    <p className="text-xs text-[var(--muted)]">{item.desc}</p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-[var(--muted)] shrink-0" />
              </Link>
            );
          })}
        </div>
        {managementLinks.slice(4).map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="flex items-center justify-between gap-3 px-5 py-4 hover:bg-[var(--surface-subtle)]/60 transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl"
                  style={{ backgroundColor: `${item.color}1F`, color: item.color }}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[var(--text)]">{item.title}</p>
                  <p className="text-xs text-[var(--muted)]">{item.desc}</p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-[var(--muted)] shrink-0" />
            </Link>
          );
        })}
      </Card>

      <Card>
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-base font-bold text-[var(--text)]">
            {t("prof.preferences")}
          </h2>
          <Badge variant="neutral" className="capitalize">
            {t("prof.authLabel", { provider: workspace.user.authProvider })}
          </Badge>
        </div>

        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label={t("onb.authDisplayName")}
              id="prof-name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
            <Input
              label={t("onb.authEmail")}
              id="prof-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Select
              label={t("prof.baseCurrency")}
              tooltip={t("tip.baseCurrency")}
              id="prof-currency"
              value={baseCurrency}
              onChange={(e) => setBaseCurrency(e.target.value as Currency)}
            >
              <option value="HNL">HNL — {t("onb.setupHnlDesc")} (L.)</option>
              <option value="USD">USD — {t("onb.setupUsdDesc")} ($)</option>
            </Select>
            <Input
              label={t("prof.country")}
              id="prof-country"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
            />
            <Input
              label={t("prof.timezone")}
              id="prof-tz"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
            />
          </div>

          <Button type="button" variant="outline" tooltip={t("btip.themeToggle")} onClick={toggleTheme}>
            {workspace.user.theme === "dark" ? (
              <>
                <Sun className="h-4 w-4 text-amber-400" />
                {t("prof.switchToLight")}
              </>
            ) : (
              <>
                <Moon className="h-4 w-4 text-[#6D28D9]" />
                {t("prof.switchToDark")}
              </>
            )}
          </Button>

          <div>
            <label
              htmlFor="prof-goals"
              className="block text-sm font-medium text-[var(--text)] mb-1.5"
            >
              {t("prof.goalsLabel")}
            </label>
            <textarea
              id="prof-goals"
              rows={3}
              value={goalsText}
              onChange={(e) => setGoalsText(e.target.value)}
              className="w-full rounded-2xl border border-[var(--border)] bg-[var(--card)] px-4 py-3 text-sm text-[var(--text)] focus:border-[#6D28D9] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-3">
            <Button type="submit" tooltip={t("btip.saveProfile")}>
              {t("prof.savePreferences")}
            </Button>
            {savedBanner && (
              <span className="text-xs font-semibold text-[#10B981]">{t("common.saved")}</span>
            )}
          </div>
        </form>
      </Card>

      <Card>
        <h2 className="font-display text-base font-bold text-[var(--text)] mb-1">
          {t("prof.exportsTitle")}
        </h2>
        <p className="text-xs text-[var(--muted)] mb-4">{t("prof.exportsDesc")}</p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Button
            variant="outline"
            disabled={exportingKind !== null}
            tooltip={t("btip.exportCsv")}
            onClick={() => void handleExport("csv")}
          >
            <FileText className="h-4 w-4 text-[#6D28D9]" />
            {t("prof.exportCsv")}
          </Button>
          <Button
            variant="outline"
            disabled={exportingKind !== null}
            tooltip={t("btip.exportExcel")}
            onClick={() => void handleExport("excel")}
          >
            <FileSpreadsheet className="h-4 w-4 text-[#10B981]" />
            {t("prof.exportExcel")}
          </Button>
          <Button
            variant="outline"
            disabled={exportingKind !== null}
            tooltip={t("btip.exportJson")}
            onClick={() => void handleExport("json")}
          >
            <Download className="h-4 w-4 text-[#3B82F6]" />
            {t("prof.exportJson")}
          </Button>
        </div>
        {exportStatus && (
          <p
            role={exportStatus.kind === "err" ? "alert" : "status"}
            className={`mt-3 text-xs font-medium ${
              exportStatus.kind === "err"
                ? "text-red-600 dark:text-red-300"
                : "text-[#10B981]"
            }`}
          >
            {exportStatus.text}
          </p>
        )}

        <div className="mt-5 pt-5 border-t border-[var(--border)] flex flex-wrap gap-3">
          <Button
            variant="outline"
            size="sm"
            disabled={syncSignOutWorking}
            tooltip={t("btip.signOut")}
            onClick={() => void handleSignOut()}
          >
            <LogOut className="h-4 w-4" />
            {t("prof.signOut")}
          </Button>
          <Button
            variant="danger"
            size="sm"
            tooltip={t("btip.deleteAccount")}
            onClick={() => {
              setDeleteOpen(true);
              setDeletePassword("");
              setDeleteError(null);
            }}
          >
            <Trash2 className="h-4 w-4" />
            {t("prof.deleteAccount")}
          </Button>
        </div>

        <div className="mt-4 flex flex-wrap gap-4 text-[11px] text-[var(--muted)]">
          <Link href="/privacy" className="underline hover:text-[var(--text)]">
            {t("auth.privacyPolicy")}
          </Link>
          <Link href="/terms" className="underline hover:text-[var(--text)]">
            {t("auth.termsOfService")}
          </Link>
        </div>
      </Card>

      <Modal
        open={upgradeOpen}
        onClose={() => setUpgradeOpen(false)}
        title={t("prof.saveMyData")}
        subtitle={t("prof.upgradeSubtitle")}
        size="sm"
      >
        <div className="space-y-4">
          {!firebaseReady && (
            <p className="rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 px-3 py-2.5 text-[11px] font-medium text-amber-800 dark:text-amber-300 text-center break-words">
              {t("auth.notConfigured")}
            </p>
          )}
          <Button
            fullWidth
            variant="outline"
            disabled={authLoading || !firebaseReady}
            tooltip={t("btip.saveMyData")}
            onClick={handleUpgradeGoogle}
          >
            <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            {t("auth.upgradeWithGoogle")}
          </Button>
          {showAppleAuth && (
            <Button
              fullWidth
              disabled={authLoading || !firebaseReady}
              tooltip={t("btip.saveMyData")}
              onClick={handleUpgradeApple}
              className="bg-slate-950 text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200 shadow-none"
            >
              <svg className="h-4 w-4 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" />
              </svg>
              {t("auth.upgradeWithApple")}
            </Button>
          )}

          <div className="flex items-center gap-3 text-[11px] text-[var(--muted)]">
            <span className="h-px flex-1 bg-[var(--border)]" />
            {t("auth.upgradeOrEmail")}
            <span className="h-px flex-1 bg-[var(--border)]" />
          </div>

          <form onSubmit={handleUpgradeEmail} className="space-y-3.5">
            <Input
              label={t("onb.authDisplayName")}
              id="upg-name"
              value={upgradeName}
              onChange={(e) => setUpgradeName(e.target.value)}
            />
            <Input
              label={t("onb.authEmail")}
              id="upg-email"
              type="email"
              required
              placeholder="alex@example.com"
              value={upgradeEmail}
              onChange={(e) => setUpgradeEmail(e.target.value)}
            />
            <Input
              label={t("auth.passwordMin")}
              id="upg-pass"
              type="password"
              minLength={6}
              required
              placeholder="••••••••"
              value={upgradePassword}
              onChange={(e) => setUpgradePassword(e.target.value)}
            />
            {upgradeError && (
              <p className="rounded-xl bg-red-50 dark:bg-red-500/10 p-3 text-xs font-medium text-red-600 dark:text-red-300 break-words">
                {upgradeError}
              </p>
            )}
            <Button
              fullWidth
              type="submit"
              disabled={authLoading || !firebaseReady}
              tooltip={t("btip.saveMyData")}
            >
              {authLoading ? t("auth.working") : t("prof.convertAccount")}
            </Button>
          </form>
        </div>
      </Modal>

      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title={t("prof.deleteAccount")}
        subtitle={t("prof.deleteSubtitle")}
        size="sm"
      >
        <div className="space-y-4">
          <p className="text-xs text-[var(--muted)] leading-relaxed break-words">
            {t("prof.deleteWarning")}
          </p>

          {workspace.user.authProvider === "google" ? (
            <div className="space-y-3">
              <p className="rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 p-3 text-xs text-amber-800 dark:text-amber-300 break-words">
                {t("auth.deleteGoogleHint")}
              </p>
              {deleteError && (
                <p className="rounded-xl bg-red-50 dark:bg-red-500/10 p-3 text-xs font-medium text-red-600 dark:text-red-300 break-words">
                  {deleteError}
                </p>
              )}
              <div className="flex flex-col-reverse sm:flex-row gap-2.5">
                <Button
                  variant="secondary"
                  fullWidth
                  tooltip={t("common.cancel")}
                  onClick={() => setDeleteOpen(false)}
                >
                  {t("common.cancel")}
                </Button>
                <Button
                  variant="danger"
                  fullWidth
                  disabled={authLoading}
                  tooltip={t("btip.deleteAccount")}
                  onClick={handleConfirmDelete}
                >
                  {authLoading ? t("auth.deleting") : t("auth.deleteGoogleBtn")}
                </Button>
              </div>
            </div>
          ) : workspace.user.authProvider === "apple" ? (
            <div className="space-y-3">
              <p className="rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 p-3 text-xs text-amber-800 dark:text-amber-300 break-words">
                {t("auth.deleteAppleHint")}
              </p>
              {deleteError && (
                <p className="rounded-xl bg-red-50 dark:bg-red-500/10 p-3 text-xs font-medium text-red-600 dark:text-red-300 break-words">
                  {deleteError}
                </p>
              )}
              <div className="flex flex-col-reverse sm:flex-row gap-2.5">
                <Button
                  variant="secondary"
                  fullWidth
                  tooltip={t("common.cancel")}
                  onClick={() => setDeleteOpen(false)}
                >
                  {t("common.cancel")}
                </Button>
                <Button
                  variant="danger"
                  fullWidth
                  disabled={authLoading}
                  tooltip={t("btip.deleteAccount")}
                  onClick={handleConfirmDelete}
                >
                  {authLoading ? t("auth.deleting") : t("auth.deleteAppleBtn")}
                </Button>
              </div>
            </div>
          ) : workspace.user.authProvider === "email" ? (
            <div className="space-y-3">
              <p className="rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 p-3 text-xs text-amber-800 dark:text-amber-300 break-words">
                {t("auth.deleteEmailHint")}
              </p>
              <Input
                label={t("auth.deletePasswordLabel")}
                id="del-pass"
                type="password"
                required
                placeholder="••••••••"
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                error={deleteError ?? undefined}
              />
              <div className="flex flex-col-reverse sm:flex-row gap-2.5">
                <Button
                  variant="secondary"
                  fullWidth
                  tooltip={t("common.cancel")}
                  onClick={() => setDeleteOpen(false)}
                >
                  {t("common.cancel")}
                </Button>
                <Button
                  variant="danger"
                  fullWidth
                  disabled={authLoading}
                  tooltip={t("btip.deleteAccount")}
                  onClick={handleConfirmDelete}
                >
                  {authLoading ? t("auth.deleting") : t("auth.deleteConfirmBtn")}
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {deleteError && (
                <p className="rounded-xl bg-red-50 dark:bg-red-500/10 p-3 text-xs font-medium text-red-600 dark:text-red-300 break-words">
                  {deleteError}
                </p>
              )}
              <div className="flex flex-col-reverse sm:flex-row gap-2.5">
                <Button
                  variant="secondary"
                  fullWidth
                  tooltip={t("common.cancel")}
                  onClick={() => setDeleteOpen(false)}
                >
                  {t("common.cancel")}
                </Button>
                <Button
                  variant="danger"
                  fullWidth
                  disabled={authLoading}
                  tooltip={t("btip.deleteAccount")}
                  onClick={handleConfirmDelete}
                >
                  {authLoading ? t("auth.deleting") : t("prof.deleteGuestConfirm")}
                </Button>
              </div>
            </div>
          )}
        </div>
      </Modal>

      <Modal
        open={guestSignOutOpen}
        onClose={() => setGuestSignOutOpen(false)}
        title={t("prof.guestSignOutTitle")}
        size="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-[var(--muted)] leading-relaxed">
            {t("prof.guestSignOutDesc")}
          </p>
          <div className="flex flex-col gap-2">
            <Button
              variant="primary"
              fullWidth
              onClick={() => {
                setGuestSignOutOpen(false);
                setUpgradeOpen(true);
              }}
            >
              {t("prof.saveMyData")}
            </Button>
            <Button
              variant="danger"
              fullWidth
              onClick={() => {
                setGuestSignOutOpen(false);
                void logout({ force: true });
              }}
            >
              {t("prof.signOutAnyway")}
            </Button>
            <Button
              variant="secondary"
              fullWidth
              onClick={() => setGuestSignOutOpen(false)}
            >
              {t("common.cancel")}
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={syncSignOutOpen}
        onClose={() => {
          if (!syncSignOutWorking) setSyncSignOutOpen(false);
        }}
        title={t("prof.signOutSyncTitle")}
        size="sm"
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 p-3 text-xs font-medium text-amber-800 dark:text-amber-200 leading-relaxed break-words">
            {syncSignOutError ?? t("prof.signOutSyncFailed")}
          </div>
          <div className="flex flex-col gap-2">
            <Button
              variant="primary"
              fullWidth
              disabled={syncSignOutWorking}
              onClick={() => void handleRetryAndSignOut()}
            >
              {syncSignOutWorking ? t("prof.retryingSync") : t("prof.signOutRetryAndExit")}
            </Button>
            <Button
              variant="danger"
              fullWidth
              disabled={syncSignOutWorking}
              onClick={() => {
                setSyncSignOutOpen(false);
                void logout({ force: true });
              }}
            >
              {t("prof.signOutAnyway")}
            </Button>
            <Button
              variant="secondary"
              fullWidth
              disabled={syncSignOutWorking}
              onClick={() => setSyncSignOutOpen(false)}
            >
              {t("common.cancel")}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
