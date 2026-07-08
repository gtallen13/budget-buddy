"use client";

import Header from "./header";
import BottomNavigation from "./bottom-navigation";
import FloatingActionButton from "./floating-action-button";

export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main className="pb-24">
        {children}
      </main>

      <FloatingActionButton />

      <BottomNavigation />
    </div>
  );
}