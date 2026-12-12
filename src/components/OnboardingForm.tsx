"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { BLOOD_GROUPS, isValidPhone, MAX_ADDRESS_LENGTH } from "@/lib/onboarding";

export function OnboardingForm({
  homePath,
  prefilled,
}: {
  homePath: string;
  prefilled: { label: string; value: string }[];
}) {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [emergencyContact, setEmergencyContact] = useState("");
  const [bloodGroup, setBloodGroup] = useState("");
  const [permanentAddress, setPermanentAddress] = useState("");
  const [currentAddress, setCurrentAddress] = useState("");
  const [sameAddress, setSameAddress] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (!isValidPhone(phone)) return setError("Enter a valid phone number (10 to 15 digits).");
    if (!isValidPhone(emergencyContact)) return setError("Enter a valid emergency contact number (10 to 15 digits).");
    if (phone.replace(/\D/g, "") === emergencyContact.replace(/\D/g, "")) {
      return setError("The emergency contact must be a different number from your own.");
    }
    if (!bloodGroup) return setError("Choose your blood group.");
    if (!permanentAddress.trim()) return setError("Enter your permanent address.");
    if (!sameAddress && !currentAddress.trim()) return setError("Enter your temporary address.");

    setSubmitting(true);
    try {
      const response = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, emergencyContact, bloodGroup, permanentAddress, currentAddress, sameAddress }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) return setError(data.error ?? "Could not save your details.");
      router.push(homePath);
      router.refresh();
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      <fieldset className="flex flex-col gap-3">
        <legend className="ef-panel-title mb-3">Work details</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          {prefilled.map((f) => (
            <label key={f.label} className="ef-label">
              {f.label}
              <input className="ef-input" value={f.value} readOnly disabled style={{ background: "var(--neutral-50)" }} />
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-4">
        <legend className="ef-panel-title mb-3">Your details</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="ef-label">
            Phone number
            <input className="ef-input" type="tel" autoComplete="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98765 43210" />
          </label>
          <label className="ef-label">
            Emergency contact number
            <input className="ef-input" type="tel" required value={emergencyContact} onChange={(e) => setEmergencyContact(e.target.value)} placeholder="+91 98765 43210" />
          </label>
          <label className="ef-label">
            Blood group
            <select className="ef-input" required value={bloodGroup} onChange={(e) => setBloodGroup(e.target.value)}>
              <option value="" disabled>
                Choose
              </option>
              {BLOOD_GROUPS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="ef-label">
          Permanent address
          <textarea className="ef-input min-h-24" required maxLength={MAX_ADDRESS_LENGTH} value={permanentAddress} onChange={(e) => setPermanentAddress(e.target.value)} />
        </label>
        <div className="flex flex-col gap-2">
          <label className="ef-label">
            Temporary address
            <textarea
              className="ef-input min-h-24"
              required={!sameAddress}
              disabled={sameAddress}
              maxLength={MAX_ADDRESS_LENGTH}
              value={sameAddress ? permanentAddress : currentAddress}
              onChange={(e) => setCurrentAddress(e.target.value)}
              style={sameAddress ? { background: "var(--neutral-50)" } : undefined}
            />
          </label>
          <label className="ef-small flex items-center gap-2">
            <input type="checkbox" checked={sameAddress} onChange={(e) => setSameAddress(e.target.checked)} />
            Same as permanent address
          </label>
        </div>
        <p className="ef-caption" style={{ color: "var(--text-secondary)" }}>
          All fields are required.
        </p>
      </fieldset>

      {error && (
        <p className="ef-small" role="alert" style={{ color: "var(--danger)" }}>
          {error}
        </p>
      )}
      <div>
        <button type="submit" className="ef-btn ef-btn-primary" disabled={submitting}>
          {submitting ? "Saving..." : "Finish onboarding"}
        </button>
      </div>
    </form>
  );
}
