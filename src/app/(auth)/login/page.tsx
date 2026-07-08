"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { loginWithEmail,loginWithGoogle, loginAsGuest } from "@/lib/firebase/auth";

export default function LoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] =
    useState("");

  const [loading, setLoading] =
    useState(false);

  const [error, setError] =
    useState("");

  const handleLogin = async (
    e: React.FormEvent
  ) => {
    e.preventDefault();

    try {
      setLoading(true);
      setError("");

      await loginWithEmail(
        email,
        password
      );

      router.push("/dashboard");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin =
  async () => {
    try {
      await loginWithGoogle();

      router.push(
        "/dashboard"
      );
    } catch (error) {
      console.error(error);
    }
  };

  const handleGuestLogin =
  async () => {
    try {
      await loginAsGuest();

      router.push(
        "/dashboard"
      );
    } catch (error) {
      console.error(error);
    }
  };

  return (
    <div className="mx-auto mt-20 max-w-md">
      <h1 className="mb-6 text-3xl font-bold">
        Sign In
      </h1>

      <form
        onSubmit={handleLogin}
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

        <input
          className="w-full rounded border p-3"
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) =>
            setPassword(e.target.value)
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
            ? "Signing In..."
            : "Sign In"}
        </button>

        <button
          type="button"
          onClick={
            handleGoogleLogin
          } className="w-full rounded border p-3">
            Continue with Google
        </button>

        <button type="button" onClick={handleGuestLogin} className="w-full rounded border p-3">
          Continue as Guest
        </button>
      </form>
    </div>
  );
}