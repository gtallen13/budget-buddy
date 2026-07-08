"use client";

import { useState } from "react";

import ProtectedRoute from "@/components/auth/protected-route";
import { useAuthStore } from "@/stores/auth-store";

import { updateUserProfile } from "@/lib/firebase/auth";
import AppLayout from "@/components/layout/app-layout";

export default function ProfilePage() {
  const { user, profile } = useAuthStore();

  const [displayName, setDisplayName] =
    useState(profile?.displayName ?? "");

  const [baseCurrency, setBaseCurrency] =
    useState<"HNL" | "USD">(
      profile?.baseCurrency ?? "HNL"
    );

  const [timezone, setTimezone] =
    useState(profile?.timezone ?? "");

  const [financialGoals, setFinancialGoals] =
    useState(
      profile?.financialGoals?.join(", ") ?? ""
    );

  const [saving, setSaving] =
    useState(false);

  const handleSave = async () => {
    if (!user) return;

    try {
      setSaving(true);

      await updateUserProfile(user.uid, {
        displayName,
        baseCurrency,
        timezone,
        financialGoals:
          financialGoals
            .split(",")
            .map((goal) => goal.trim())
            .filter(Boolean),
      });

      alert("Profile updated");
    } catch (error) {
      console.error(error);
      alert("Unable to save profile");
    } finally {
      setSaving(false);
    }
  };

  return (
    <ProtectedRoute>
      <AppLayout>
        <div className="mx-auto max-w-2xl p-8">
          <h1 className="mb-6 text-3xl font-bold">
            Profile
          </h1>

          {/* Account Info */}

          <div className="mb-6 rounded-xl border p-6">
            <h2 className="mb-4 text-xl font-semibold">
              Account
            </h2>

            <div className="space-y-2">
              <p>
                <strong>Email:</strong>{" "}
                {profile?.email || "Guest"}
              </p>

              <p>
                <strong>Provider:</strong>{" "}
                {profile?.authProvider ??
                  "email"}
              </p>

              <p>
                <strong>User ID:</strong>{" "}
                {user?.uid}
              </p>
            </div>
          </div>

          {/* Settings */}

          <div className="rounded-xl border p-6">
            <h2 className="mb-4 text-xl font-semibold">
              Preferences
            </h2>

            <div className="space-y-4">
              <div>
                <label className="mb-1 block">
                  Name
                </label>

                <input
                  className="w-full rounded border p-3"
                  value={displayName}
                  onChange={(e) =>
                    setDisplayName(
                      e.target.value
                    )
                  }
                />
              </div>

              <div>
                <label className="mb-1 block">
                  Base Currency
                </label>

                <select
                  className="w-full rounded border p-3"
                  value={baseCurrency}
                  onChange={(e) =>
                    setBaseCurrency(
                      e.target.value as
                        | "HNL"
                        | "USD"
                    )
                  }
                >
                  <option value="HNL">
                    HNL
                  </option>

                  <option value="USD">
                    USD
                  </option>
                </select>
              </div>

              <div>
                <label className="mb-1 block">
                  Timezone
                </label>

                <input
                  className="w-full rounded border p-3"
                  placeholder="America/Tegucigalpa"
                  value={timezone}
                  onChange={(e) =>
                    setTimezone(
                      e.target.value
                    )
                  }
                />
              </div>

              <div>
                <label className="mb-1 block">
                  Financial Goals
                </label>

                <textarea
                  className="w-full rounded border p-3"
                  rows={4}
                  placeholder="Emergency Fund, Save for Car, Vacation Fund"
                  value={financialGoals}
                  onChange={(e) =>
                    setFinancialGoals(
                      e.target.value
                    )
                  }
                />
              </div>

              <button
                onClick={handleSave}
                disabled={saving}
                className="rounded bg-purple-600 px-4 py-2 text-white"
              >
                {saving
                  ? "Saving..."
                  : "Save Profile"}
              </button>
            </div>
          </div>
        </div>
      </AppLayout>
    </ProtectedRoute>
  );
}