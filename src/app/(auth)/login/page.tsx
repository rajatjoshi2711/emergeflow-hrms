"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ROLE_HOME } from "@/lib/roles";
import { Logo } from "@/components/Logo";
import { PasswordInput } from "@/components/PasswordInput";
import type { Role } from "@/generated/prisma/enums";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await response.json();

      if (!response.ok) {
        setError(data.error ?? "Something went wrong. Try again.");
        return;
      }

      // Back to the page that sent them here (an interview link, say), if it's one of ours.
      const from = new URLSearchParams(window.location.search).get("from");
      const back = from && /^\/(?!\/)/.test(from) && !from.includes("\\") ? from : null;
      router.push(data.mustChangePassword ? "/account" : (back ?? ROLE_HOME[data.role as Role] ?? "/"));
      router.refresh();
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="ef-app-bg flex min-h-screen flex-1 flex-col items-center justify-center px-4 py-16">
      <div className="mb-8 flex flex-col items-center gap-3">
        <Logo height={48} />
        <span className="ef-eyebrow">HRMS</span>
      </div>
      <div className="ef-panel w-full max-w-sm p-8">
        <h1 className="ef-page-title">Sign in</h1>
        <p className="ef-small mt-1 mb-6" style={{ color: "var(--text-secondary)" }}>
          Use your work email. Your admin gives you your first password.
        </p>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <label className="ef-label">
            Work email
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="ef-input"
              autoComplete="email"
            />
          </label>

          <label className="ef-label">
            Password
            <PasswordInput
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
            />
          </label>

          {error && (
            <p className="ef-small" style={{ color: "var(--danger)" }}>
              {error}
            </p>
          )}

          <button type="submit" disabled={submitting} className="ef-btn ef-btn-primary mt-2 h-10">
            {submitting ? "Signing in..." : "Sign in"}
          </button>
        </form>
      </div>
    </div>
  );
}
