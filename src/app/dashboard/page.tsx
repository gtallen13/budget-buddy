"use client";

import ProtectedRoute from "@/components/auth/protected-route";
import { useAuthStore } from "@/stores/auth-store";
import { logout } from "@/lib/firebase/auth";
import AppLayout from "@/components/layout/app-layout";
import Link from "next/link"; 

export default function DashboardPage() {
  const { profile, user } = useAuthStore();

  return (
    <ProtectedRoute>
      <AppLayout>
        <div className="min-h-screen p-8">
          <a
            href="/profile"
            className="mb-4 inline-block rounded bg-purple-600 px-4 py-2 text-white"
          >
            Profile
          </a>
          <h1 className="mb-2 text-3xl font-bold">
            Dashboard
          </h1>

          <p className="mb-6 text-muted-foreground">
            Welcome back {profile?.displayName}
          </p>
          <Link href="/categories" className="inline-flex rounded-md bg-primary px-4 py-2 text-primary-foreground">
            Open Categories
          </Link>
          {/* Guest Account Banner */}
          {profile?.isGuest && (
            <div className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-4">
              <h2 className="font-semibold">
                Guest Account
              </h2>

              <p className="mt-2 text-sm">
                You are currently using Budget Buddy as a guest.
              </p>

              <button className="mt-4 rounded-lg bg-purple-600 px-4 py-2 text-white">
                Save My Data
              </button>
            </div>
          )}

          {/* Authentication Status */}
          <div className="mb-6 rounded-xl border p-6">
            <h2 className="mb-4 text-xl font-semibold">
              Authentication Status
            </h2>

            <div className="space-y-2">
              <p>
                <strong>User ID:</strong>{" "}
                {user?.uid}
              </p>

              <p>
                <strong>Name:</strong>{" "}
                {profile?.displayName}
              </p>

              <p>
                <strong>Email:</strong>{" "}
                {profile?.email || "No email"}
              </p>

              <p>
                <strong>Currency:</strong>{" "}
                {profile?.baseCurrency}
              </p>

              <p>
                <strong>Guest:</strong>{" "}
                {profile?.isGuest
                  ? "Yes"
                  : "No"}
              </p>

              <p>
                <strong>Provider:</strong>{" "}
                {profile?.authProvider ??
                  "email"}
              </p>
            </div>
          </div>

          {/* Week 2 Progress Card */}
          <div className="mb-6 rounded-xl border p-6">
            <h2 className="mb-4 text-xl font-semibold">
              Budget Buddy Status
            </h2>

            <div className="space-y-2">
              <p>✅ Email Authentication</p>
              <p>✅ Google Authentication</p>
              <p>✅ Guest Authentication</p>
              <p>✅ Firestore Profiles</p>
              <p>✅ Protected Routes</p>
              <p>⏳ Profile System</p>
              <p>⏳ App Navigation</p>
            </div>
          </div>

          {/* Logout */}
          <button
            onClick={logout}
            className="cursor-pointer rounded-lg bg-red-500 px-4 py-2 text-white"
          >
            Logout
          </button>
        </div>
      </AppLayout>
    </ProtectedRoute>
  );
}