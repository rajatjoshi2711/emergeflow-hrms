"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { PasswordInput } from "@/components/PasswordInput";

const MIN_LENGTH = 10;

export function ChangePasswordForm({ forced = false, homePath = "/" }: { forced?: boolean; homePath?: string }) {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setDone(false);

    if (newPassword !== confirmPassword) {
      setError("The two new passwords do not match.");
      return;
    }
    if (newPassword.length < MIN_LENGTH) {
      setError(`New password must be at least ${MIN_LENGTH} characters.`);
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "Could not change the password.");
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setDone(true);
      if (forced) {
        router.push(homePath);
        router.refresh();
      }
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex max-w-md flex-col gap-4">

      <label className="ef-label">
        Current password
        <PasswordInput
          required
          autoComplete="current-password"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
        />
      </label>

      <label className="ef-label">
        New password
        <PasswordInput
          required
          minLength={MIN_LENGTH}
          autoComplete="new-password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
        />
      </label>

      <label className="ef-label">
        Confirm new password
        <PasswordInput
          required
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
        />
      </label>

      <div className="ef-caption">
        <p className="font-semibold">Your new password must:</p>
        <ul className="ml-4 list-disc">
          <li>be at least {MIN_LENGTH} characters long</li>
          <li>be different from your current password</li>
          <li>match in both new password fields</li>
        </ul>
        <p className="mt-1">Letters, numbers, spaces and symbols are all allowed.</p>
      </div>

      {error && (
        <p className="ef-small" style={{ color: "var(--danger)" }}>
          {error}
        </p>
      )}
      {done && (
        <p className="ef-small" style={{ color: "var(--green-700)" }}>
          Password changed. You are still signed in on this device.
        </p>
      )}

      <button type="submit" disabled={submitting} className="ef-btn ef-btn-primary self-start">
        {submitting ? "Saving..." : "Change password"}
      </button>
    </form>
  );
}
