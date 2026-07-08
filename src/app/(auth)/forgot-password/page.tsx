"use client";

import { useState } from "react";
import { resetPassword } from "@/lib/firebase/auth";

export default function ForgotPasswordPage() {
  const [email, setEmail] =
    useState("");

  const [message, setMessage] =
    useState("");

  const [error, setError] =
    useState("");

  const handleReset = async (
    e: React.FormEvent
  ) => {
    e.preventDefault();

    try {
      await resetPassword(email);

      setMessage(
        "Password reset email sent."
      );
      setError("");
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <div className="mx-auto mt-20 max-w-md">
      <h1 className="mb-6 text-3xl font-bold">
        Forgot Password
      </h1>

      <form
        onSubmit={handleReset}
        className="space-y-4"
      >
        <input
          className="w-full rounded border p-3"
          type="email"
          placeholder="Email"
          value={email}
          onChange={(e) =>
            setEmail(e.target.value)
          }
        />

        {message && (
          <p className="text-green-600">
            {message}
          </p>
        )}

        {error && (
          <p className="text-red-500">
            {error}
          </p>
        )}

        <button
          className="w-full rounded bg-purple-600 p-3 text-white"
        >
          Send Reset Link
        </button>
      </form>
    </div>
  );
}