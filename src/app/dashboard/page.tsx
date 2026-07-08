"use client";

import ProtectedRoute from "@/components/auth/protected-route";
import { useAuthStore } from "@/stores/auth-store";


import { logout } from "@/lib/firebase/auth";


export default function DashboardPage() {
  const { profile } = useAuthStore();

  return (
    <ProtectedRoute>
      <div className="p-8">
        <h1 className="text-3xl font-bold">
          Dashboard
        </h1>

        <p className="mt-4">
          Welcome {profile?.displayName}
        </p>

        <div className="rounded-xl border p-4">
            <h2>
                Authentication Status
            </h2>

            <p>
                User:
                {profile?.email}
            </p>

            <p>
                Currency:
                {profile?.baseCurrency}
            </p>
        </div>
        <button onClick={logout} className="mt-6 rounded bg-red-500 px-4 py-2 text-white cursor-pointer">
            Logout
        </button>
      </div>
    </ProtectedRoute>
  );
}