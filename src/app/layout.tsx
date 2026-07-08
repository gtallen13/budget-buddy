import type { Metadata } from "next";
import { Inter, Sora, Geist } from "next/font/google";
import "./globals.css";
import { cn } from "@/lib/utils";
import AuthProvider from "@/components/providers/auth-provider";

const geist = Geist({subsets:['latin'],variable:'--font-sans'});

export const inter = Inter({
  subsets: ["latin"],
});

export const sora = Sora({
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Budget Buddy",
  description: "Budget Buddy is a simple and intuitive budgeting app that helps you manage your finances effectively. Track your expenses, set budgets, and gain insights into your spending habits with ease.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>
          {children}
        </AuthProvider>
      </body>
    </html>
  );
}