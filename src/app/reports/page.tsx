"use client";

import ProtectedRoute from "@/components/auth/protected-route";
import AppLayout from "@/components/layout/app-layout";

export default function TransactionsPage() {
  return (
    <ProtectedRoute>
      <AppLayout>
        <div className="p-8">
          <h1 className="text-3xl font-bold">
            Reports
          </h1>
        </div>
      </AppLayout>
    </ProtectedRoute>
  );
}