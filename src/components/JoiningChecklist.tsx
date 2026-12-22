"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { JOINING_CHECKLIST, missingSteps } from "@/lib/joining-checklist";

export function JoiningChecklist({
  homePath,
  initialDone,
  policies,
}: {
  homePath: string;
  initialDone: string[];
  policies: { id: string; title: string }[];
}) {
  const router = useRouter();
  const [done, setDone] = useState(() => new Set(initialDone));
  const [saving, setSaving] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const left = missingSteps(done).length;
  const count = JOINING_CHECKLIST.filter((s) => done.has(s.key)).length;

  async function send(method: "PUT" | "POST", body?: object): Promise<boolean> {
    setError(null);
    try {
      const response = await fetch("/api/onboarding/checklist", {
        method,
        headers: { "Content-Type": "application/json" },
        body: body && JSON.stringify(body),
      });
      if (response.ok) return true;
      const data = await response.json().catch(() => ({}));
      setError(data.error ?? "Could not save. Try again.");
    } catch {
      setError("Could not reach the server. Try again.");
    }
    return false;
  }

  async function toggle(key: string, checked: boolean) {
    setSaving(key);
    // The box changes only once it's saved, so what they see is what HR sees.
    if (await send("PUT", { key, done: checked })) {
      setDone((current) => {
        const next = new Set(current);
        if (checked) next.add(key);
        else next.delete(key);
        return next;
      });
    }
    setSaving(null);
  }

  async function finish() {
    setFinishing(true);
    if (await send("POST")) {
      router.push(homePath);
      router.refresh();
      return;
    }
    setFinishing(false);
  }

  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-5">
      <div>
        <p className="ef-small mb-2 font-semibold">
          {count} of {JOINING_CHECKLIST.length} done
        </p>
        <div className="h-2 overflow-hidden rounded-full" style={{ background: "var(--neutral-100)" }} aria-hidden>
          <div
            className="h-full rounded-full transition-[width]"
            style={{ width: `${(count / JOINING_CHECKLIST.length) * 100}%`, background: "var(--green-500)" }}
          />
        </div>
      </div>

      <ol className="flex flex-col">
        {JOINING_CHECKLIST.map((step, i) => (
          <li key={step.key} className="border-b py-3" style={{ borderColor: "var(--border)" }}>
            <label className="ef-small flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                className="mt-1"
                checked={done.has(step.key)}
                disabled={saving !== null || finishing}
                onChange={(e) => toggle(step.key, e.target.checked)}
              />
              <span>
                {i + 1}. {step.text}
                {step.optional && <span className="ef-badge ef-badge-neutral ml-2">Optional</span>}
              </span>
            </label>
            {step.key === "policies" && policies.length > 0 && (
              <ul className="ef-small ml-7 mt-2 flex flex-col gap-1">
                {policies.map((p) => (
                  <li key={p.id}>
                    <a href={`/api/policies/${p.id}`} target="_blank" rel="noopener" className="underline" style={{ color: "var(--blue-500)" }}>
                      {p.title}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ol>

      {error && (
        <p className="ef-small" role="alert" style={{ color: "var(--danger)" }}>
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="ef-btn ef-btn-primary" onClick={finish} disabled={left > 0 || saving !== null || finishing}>
          {finishing ? "Finishing..." : "Finish and open the portal"}
        </button>
        <button type="button" className="ef-btn ef-btn-text" onClick={signOut}>
          Sign out
        </button>
        {left > 0 && (
          <span className="ef-caption">
            {left} required {left === 1 ? "step" : "steps"} left
          </span>
        )}
      </div>
    </div>
  );
}
