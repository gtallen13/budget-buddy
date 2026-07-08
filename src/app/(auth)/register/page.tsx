"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import {
  registerWithEmail,
} from "@/lib/firebase/auth";

export default function RegisterPage() {
  const router = useRouter();

  const [displayName, setDisplayName] =
    useState("");

  const [email, setEmail] =
    useState("");

  const [password, setPassword] =
    useState("");

  const [confirmPassword,
    setConfirmPassword] =
    useState("");

  const [error, setError] =
    useState("");

  const [loading, setLoading] =
    useState(false);

  const handleRegister = async (
    e: React.FormEvent
  ) => {
    e.preventDefault();

    if (
      password !== confirmPassword
    ) {
      setError(
        "Passwords do not match"
      );
      return;
    }

    try {
      setLoading(true);

      await registerWithEmail(
        email,
        password,
        displayName
      );

      router.push("/dashboard");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto mt-20 max-w-md">
      <h1 className="mb-6 text-3xl font-bold">
        Create Account
      </h1>

      <form
        onSubmit={handleRegister}
        className="space-y-4"
      >
        <input
          className="w-full rounded border p-3"
          placeholder="Name"
          value={displayName}
          onChange={(e) =>
            setDisplayName(
              e.target.value
            )
          }
        />

        <input
          className="w-full rounded border p-3"
          type="email"
          placeholder="Email"
          value={email}
          onChange={(e) =>
            setEmail(e.target.value)
          }
        />

        <input
          className="w-full rounded border p-3"
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) =>
            setPassword(e.target.value)
          }
        />

        <input
          className="w-full rounded border p-3"
          type="password"
          placeholder="Confirm Password"
          value={confirmPassword}
          onChange={(e) =>
            setConfirmPassword(
              e.target.value
            )
          }
        />

        {error && (
          <p className="text-red-500">
            {error}
          </p>
        )}

        <button
          className="w-full rounded bg-purple-600 p-3 text-white"
          disabled={loading}
        >
          {loading
            ? "Creating..."
            : "Create Account"}
        </button>
      </form>
    </div>
  );
}