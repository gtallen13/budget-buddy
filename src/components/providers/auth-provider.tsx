"use client";

import { useEffect } from "react";
import { onAuthStateChanged } from "firebase/auth";

import { auth } from "@/lib/firebase/client";
import { getUserProfile } from "@/lib/firebase/auth";

import { useAuthStore } from "@/stores/auth-store";

export default function AuthProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const {
    setUser,
    setProfile,
    setLoading,
    clearAuth,
  } = useAuthStore();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(
      auth,
      async (firebaseUser) => {
        try {
          setLoading(true);

          if (!firebaseUser) {
            clearAuth();
            return;
          }

          setUser(firebaseUser);

          const profile = await getUserProfile(
            firebaseUser.uid
          );

          if (profile) {
            setProfile(profile);
          } else {
            setProfile(null);
          }
        } catch (error) {
          console.error(
            "Auth Provider Error:",
            error
          );
        } finally {
          setLoading(false);
        }
      }
    );

    return () => unsubscribe();
  }, [
    setUser,
    setProfile,
    setLoading,
    clearAuth,
  ]);

  return <>{children}</>;
}