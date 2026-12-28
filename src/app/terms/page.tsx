"use client";

import Link from "next/link";
import { ArrowLeft, FileText } from "lucide-react";
import { useTranslation } from "@/lib/i18n/useTranslation";
import { Card } from "@/components/ui/Card";
import { LanguageToggle } from "@/components/ui/LanguageToggle";

export default function TermsPage() {
  const { language, t } = useTranslation();
  const isEs = language === "es";

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--card)] px-4 py-2 text-xs font-semibold text-[var(--text)] hover:bg-[var(--surface-subtle)]"
        >
          <ArrowLeft className="h-4 w-4" />
          {t("legal.backHome")}
        </Link>
        <LanguageToggle size="sm" />
      </div>

      <Card padding="lg" className="space-y-5">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-[#10B981] dark:bg-emerald-500/20 dark:text-emerald-300">
            <FileText className="h-6 w-6" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold text-[var(--text)]">
              {t("auth.termsOfService")}
            </h1>
            <p className="text-xs text-[var(--muted)]">{t("legal.lastUpdated")}</p>
          </div>
        </div>

        <div className="space-y-4 text-sm text-[var(--text)]/90 leading-relaxed">
          <section>
            <h2 className="font-display text-base font-bold mb-1">
              {isEs ? "1. Propósito informativo" : "1. Personal Planning Tool"}
            </h2>
            <p className="text-[var(--muted)]">
              {isEs
                ? "Budget Buddy es una herramienta personal de organización financiera. No ofrece asesoría legal, fiscal ni de inversión profesional. Las tasas de cambio mostradas son de referencia y puedes editarlas manualmente."
                : "Budget Buddy is a personal budgeting companion. It does not provide professional financial, tax, or legal advice. Monthly exchange rates are provided as reference snapshots and can be edited manually."}
            </p>
          </section>

          <section>
            <h2 className="font-display text-base font-bold mb-1">
              {isEs ? "2. Tu cuenta y respaldos" : "2. Your Account & Backups"}
            </h2>
            <p className="text-[var(--muted)]">
              {isEs
                ? "Eres responsable de mantener seguro el acceso a tu dispositivo y cuenta. Si usas el modo invitado local, te recomendamos exportar respaldos periódicos en JSON desde tu Perfil."
                : "You are responsible for keeping access to your device and account secure. If you use local-only Guest mode, we recommend periodically downloading a JSON backup from Profile & Settings."}
            </p>
          </section>

          <section>
            <h2 className="font-display text-base font-bold mb-1">
              {isEs ? "3. Disponibilidad del servicio" : "3. Service Availability"}
            </h2>
            <p className="text-[var(--muted)]">
              {isEs
                ? "El servicio se ofrece tal cual («as is») y puede recibir mejoras o actualizaciones periódicas para hacerlo más rápido, claro y útil."
                : "The service is provided as-is and may be updated over time to improve clarity, reliability, and features."}
            </p>
          </section>

          <section>
            <h2 className="font-display text-base font-bold mb-1">
              {isEs ? "4. Propiedad de tus datos" : "4. Ownership of Your Data"}
            </h2>
            <p className="text-[var(--muted)]">
              {isEs
                ? "Conservas el 100% de la propiedad sobre los registros financieros que creas en Budget Buddy y puedes exportarlos o borrarlos cuando lo desees."
                : "You retain 100% ownership of all financial records you create in Budget Buddy and may export or delete them at any time."}
            </p>
          </section>
        </div>
      </Card>
    </div>
  );
}
