"use client";

import Link from "next/link";
import { ArrowLeft, Shield } from "lucide-react";
import { useTranslation } from "@/lib/i18n/useTranslation";
import { Card } from "@/components/ui/Card";
import { LanguageToggle } from "@/components/ui/LanguageToggle";

export default function PrivacyPage() {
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
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-purple-100 text-[#6D28D9] dark:bg-purple-500/20 dark:text-purple-300">
            <Shield className="h-6 w-6" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold text-[var(--text)]">
              {t("auth.privacyPolicy")}
            </h1>
            <p className="text-xs text-[var(--muted)]">{t("legal.lastUpdated")}</p>
          </div>
        </div>

        <div className="space-y-4 text-sm text-[var(--text)]/90 leading-relaxed">
          <section>
            <h2 className="font-display text-base font-bold mb-1">
              {isEs ? "1. Qué datos guardamos" : "1. What Data We Store"}
            </h2>
            <p className="text-[var(--muted)]">
              {isEs
                ? "Budget Buddy solo guarda la información que tú ingresas manualmente: presupuestos, categorías, montos, notas, métodos de pago (solo nombres), pagos recurrentes, metas financieras y tu correo/nombre si creas una cuenta. Nunca pedimos contraseñas bancarias, números de tarjeta, CVV ni documentos de identidad."
                : "Budget Buddy only stores information you enter yourself: budgets, categories, amounts, notes, payment method labels, recurring bills/income, financial goals, and your email/name if you create an account. We never ask for bank passwords, card numbers, CVVs, or government IDs."}
            </p>
          </section>

          <section>
            <h2 className="font-display text-base font-bold mb-1">
              {isEs ? "2. Cómo protegemos tus datos" : "2. How Your Data Is Protected"}
            </h2>
            <p className="text-[var(--muted)]">
              {isEs
                ? "Toda la información transmitida usa HTTPS/TLS y, cuando usas una cuenta en la nube con Firebase, se almacena cifrada en reposo (AES-256) bajo reglas estrictas de propiedad: solo tú puedes leer o modificar tus datos. Si prefieres no subir nada a la nube, puedes usar el modo invitado local en tu dispositivo."
                : "All data in transit uses HTTPS/TLS. When you sign in with a cloud account, your data is stored encrypted at rest (AES-256) in Google Cloud Firestore with strict owner-only security rules — only your authenticated account can read or edit your records. You may also stay in local-only Guest mode so nothing leaves your device."}
            </p>
          </section>

          <section>
            <h2 className="font-display text-base font-bold mb-1">
              {isEs ? "3. Inicio de sesión con Google" : "3. Google Sign-In"}
            </h2>
            <p className="text-[var(--muted)]">
              {isEs
                ? "Si eliges continuar con Google, solo recibimos tu nombre, correo electrónico e identificador básico de cuenta para autenticarte. No accedemos a tu Gmail, Google Drive ni contactos, y nunca vendemos tus datos."
                : "If you sign in with Google, we only receive your basic profile name, email address, and account identifier for authentication. We never access your Gmail, Drive, or contacts, and we never sell your data."}
            </p>
          </section>

          <section>
            <h2 className="font-display text-base font-bold mb-1">
              {isEs ? "4. Exportación y eliminación" : "4. Export & Permanent Deletion"}
            </h2>
            <p className="text-[var(--muted)]">
              {isEs
                ? "Puedes exportar todos tus datos en CSV, Excel o JSON en cualquier momento desde Perfil y Ajustes. También puedes eliminar tu cuenta permanentemente con verificación nativa (Google o contraseña), borrando todos tus documentos en la nube y datos locales."
                : "You can export all your data in CSV, Excel, or JSON anytime from Profile & Settings. You can also permanently delete your account using native verification (Google pop-up or password), which erases all of your cloud records and local cache."}
            </p>
          </section>
        </div>
      </Card>
    </div>
  );
}
