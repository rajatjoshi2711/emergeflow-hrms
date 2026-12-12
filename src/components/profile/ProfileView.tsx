"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { AlertTriangle, Award, CheckCircle2, FileText, Trash2, Upload, UserRound } from "lucide-react";
import { formatDate } from "@/lib/format";
import { BLOOD_GROUPS, isValidPhone, MAX_ADDRESS_LENGTH } from "@/lib/onboarding";
import {
  isResumeStale,
  MAX_PROFILE_FILE_BYTES,
  PROFILE_FILE_TYPES,
  REQUIRED_DOCUMENTS,
  resumeDueDate,
  type ProfileFileKind,
} from "@/lib/profile-rules";

export type ProfileFileMeta = {
  id: string;
  kind: ProfileFileKind;
  docType: string | null;
  title: string | null;
  fileName: string;
  sizeBytes: number;
  uploadedAt: string;
};

export type ProfileDetails = {
  phone: string;
  personalEmail: string;
  dateOfBirth: string; // YYYY-MM-DD or ""
  emergencyContact: string;
  bloodGroup: string;
  permanentAddress: string;
  currentAddress: string;
};

function formatSize(bytes: number) {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

const fileUrl = (id: string) => `/api/profile/files/${id}`;

async function uploadFile(kind: ProfileFileKind, file: File, extra: Record<string, string> = {}): Promise<string | null> {
  if (file.size > MAX_PROFILE_FILE_BYTES) return "The file must be 4 MB or smaller.";
  const form = new FormData();
  form.set("kind", kind);
  form.set("file", file);
  for (const [k, v] of Object.entries(extra)) form.set(k, v);
  try {
    const response = await fetch("/api/profile/files", { method: "POST", body: form });
    if (response.ok) return null;
    const data = await response.json().catch(() => ({}));
    return data.error ?? "Could not upload the file.";
  } catch {
    return "Could not reach the server. Try again.";
  }
}

function Section({ title, icon, actions, children }: { title: string; icon: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="ef-panel overflow-hidden">
      <header className="ef-panel-header flex items-center justify-between gap-3">
        <h2 className="ef-panel-title flex items-center gap-2">
          {icon}
          {title}
        </h2>
        {actions}
      </header>
      <div className="ef-panel-body">{children}</div>
    </section>
  );
}

function ErrorText({ children }: { children: React.ReactNode }) {
  return (
    <p className="ef-small" role="alert" style={{ color: "var(--danger)" }}>
      {children}
    </p>
  );
}

/** A hidden file input behind a button. Calls onPick with the chosen file. */
function FilePickButton({
  kind,
  label,
  busy,
  onPick,
  variant = "secondary",
}: {
  kind: ProfileFileKind;
  label: string;
  busy: boolean;
  onPick: (file: File) => void;
  variant?: "primary" | "secondary";
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={ref}
        type="file"
        hidden
        accept={PROFILE_FILE_TYPES[kind].accept}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) onPick(file);
        }}
      />
      <button type="button" className={`ef-btn ef-btn-${variant} ef-btn-sm`} disabled={busy} onClick={() => ref.current?.click()}>
        <Upload size={14} /> {busy ? "Uploading..." : label}
      </button>
    </>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="ef-caption" style={{ color: "var(--text-secondary)" }}>
        {label}
      </dt>
      <dd className="ef-small mt-0.5 whitespace-pre-line">{value || "Not provided"}</dd>
    </div>
  );
}

export function ProfileView({
  editable,
  workDetails,
  details,
  files,
}: {
  /** True only on the person's own profile. HR and admins see it read-only. */
  editable: boolean;
  workDetails: { label: string; value: string }[];
  details: ProfileDetails;
  files: ProfileFileMeta[];
}) {
  const router = useRouter();
  const photo = files.find((f) => f.kind === "photo");
  const resumes = files.filter((f) => f.kind === "resume");
  const certifications = files.filter((f) => f.kind === "certification");
  const documents = new Map(files.filter((f) => f.kind === "document").map((f) => [f.docType, f]));
  const latestResume = resumes[0];
  const resumeStale = isResumeStale(latestResume ? new Date(latestResume.uploadedAt) : null);

  const [busy, setBusy] = useState<string | null>(null);
  const [fileError, setFileError] = useState<{ area: string; message: string } | null>(null);

  async function handleUpload(area: string, kind: ProfileFileKind, file: File, extra?: Record<string, string>, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return false;
    setFileError(null);
    setBusy(area);
    const error = await uploadFile(kind, file, extra);
    setBusy(null);
    if (error) {
      setFileError({ area, message: error });
      return false;
    }
    router.refresh();
    return true;
  }

  const areaError = (area: string) => (fileError?.area === area ? <ErrorText>{fileError.message}</ErrorText> : null);

  return (
    <div className="flex flex-col gap-6">
      {/* Photo and work details */}
      <section className="ef-panel flex flex-col gap-6 p-6 sm:flex-row sm:items-start">
        <div className="flex flex-col items-center gap-3">
          <div
            className="flex h-28 w-28 items-center justify-center overflow-hidden rounded-full"
            style={{ background: "var(--info-soft)", color: "var(--blue-500)" }}
          >
            {photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={fileUrl(photo.id)} alt="Profile photo" className="h-full w-full object-cover" />
            ) : (
              <UserRound size={48} />
            )}
          </div>
          {editable && (
            <FilePickButton
              kind="photo"
              label={photo ? "Change photo" : "Add photo"}
              busy={busy === "photo"}
              onPick={(file) => handleUpload("photo", "photo", file)}
            />
          )}
          {areaError("photo")}
        </div>
        <dl className="grid flex-1 gap-4 sm:grid-cols-2">
          {workDetails.map((f) => (
            <Field key={f.label} label={f.label} value={f.value} />
          ))}
          {editable && (
            <p className="ef-caption sm:col-span-2" style={{ color: "var(--text-secondary)" }}>
              HR manages these work details. Ask HR if anything needs correcting.
            </p>
          )}
        </dl>
      </section>

      <DetailsSection editable={editable} details={details} />

      {/* Resume */}
      <Section
        title="Resume"
        icon={<FileText size={18} />}
        actions={
          editable && (
            <FilePickButton
              kind="resume"
              label={latestResume ? "Upload newer version" : "Upload resume"}
              busy={busy === "resume"}
              variant="primary"
              onPick={(file) => handleUpload("resume", "resume", file)}
            />
          )
        }
      >
        <div className="flex flex-col gap-4">
          {resumeStale && (
            <div
              className="ef-small flex items-start gap-2 rounded-[var(--radius-card)] border p-3"
              style={{ background: "var(--warning-soft)", borderColor: "var(--warning)" }}
              role="status"
            >
              <AlertTriangle size={16} className="mt-0.5 shrink-0" style={{ color: "var(--warning)" }} />
              <span>
                {latestResume
                  ? `${editable ? "Your" : "The"} resume was last updated on ${formatDate(latestResume.uploadedAt)}. Resumes should be refreshed every 3 months${editable ? ", so please upload a newer version." : "."}`
                  : `No resume uploaded yet. Resumes should be refreshed every 3 months${editable ? ", so please upload yours." : "."}`}
              </span>
            </div>
          )}
          {!resumeStale && latestResume && (
            <p className="ef-caption" style={{ color: "var(--text-secondary)" }}>
              Next update due by {formatDate(resumeDueDate(new Date(latestResume.uploadedAt)))}.
            </p>
          )}
          {areaError("resume")}
          {resumes.length > 0 && (
            <ul className="flex flex-col gap-2">
              {resumes.map((r, i) => (
                <FileRow key={r.id} file={r} label={i === 0 ? "Current" : undefined} />
              ))}
            </ul>
          )}
        </div>
      </Section>

      {/* Documents */}
      <Section title="Documents" icon={<FileText size={18} />}>
        <p className="ef-caption mb-4" style={{ color: "var(--text-secondary)" }}>
          {editable
            ? "Upload anything missing. Once a document is on file it can't be replaced; ask HR if one is wrong."
            : "Documents can be uploaded once and can't be replaced."}
        </p>
        <ul className="flex flex-col gap-2">
          {REQUIRED_DOCUMENTS.map((doc) => {
            const file = documents.get(doc.key);
            return (
              <li
                key={doc.key}
                className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-card)] border p-3"
                style={{ borderColor: "var(--border)" }}
              >
                <div className="flex min-w-0 items-center gap-3">
                  {file ? (
                    <CheckCircle2 size={18} style={{ color: "var(--success)" }} />
                  ) : (
                    <AlertTriangle size={18} style={{ color: "var(--warning)" }} />
                  )}
                  <div className="min-w-0">
                    <p className="ef-small font-semibold">{doc.label}</p>
                    {file ? (
                      <a href={fileUrl(file.id)} target="_blank" rel="noopener" className="ef-caption truncate hover:underline" style={{ color: "var(--blue-500)" }}>
                        {file.fileName} · uploaded {formatDate(file.uploadedAt)}
                      </a>
                    ) : (
                      <p className="ef-caption" style={{ color: "var(--text-secondary)" }}>
                        Missing
                      </p>
                    )}
                  </div>
                </div>
                {editable && !file && (
                  <FilePickButton
                    kind="document"
                    label="Upload"
                    busy={busy === doc.key}
                    onPick={(f) =>
                      handleUpload(
                        doc.key,
                        "document",
                        f,
                        { docType: doc.key },
                        `Upload "${f.name}" as your ${doc.label}? Once uploaded it can't be replaced.`
                      )
                    }
                  />
                )}
                {fileError?.area === doc.key && <div className="w-full">{areaError(doc.key)}</div>}
              </li>
            );
          })}
        </ul>
      </Section>

      <CertificationsSection
        editable={editable}
        certifications={certifications}
        busy={busy === "certification"}
        error={areaError("certification")}
        onUpload={(file, title) => handleUpload("certification", "certification", file, { title })}
      />
    </div>
  );
}

function FileRow({ file, label, onDelete }: { file: ProfileFileMeta; label?: string; onDelete?: () => void }) {
  return (
    <li className="flex items-center justify-between gap-3 rounded-[var(--radius-card)] border p-3" style={{ borderColor: "var(--border)" }}>
      <div className="min-w-0">
        <a href={fileUrl(file.id)} target="_blank" rel="noopener" className="ef-small font-semibold hover:underline" style={{ color: "var(--blue-500)" }}>
          {file.title ?? file.fileName}
        </a>
        <p className="ef-caption truncate" style={{ color: "var(--text-secondary)" }}>
          {file.title ? `${file.fileName} · ` : ""}
          {formatSize(file.sizeBytes)} · uploaded {formatDate(file.uploadedAt)}
        </p>
      </div>
      <div className="flex items-center gap-2">
        {label && <span className="ef-badge ef-badge-success">{label}</span>}
        {onDelete && (
          <button type="button" onClick={onDelete} className="ef-btn ef-btn-text ef-btn-sm" style={{ color: "var(--danger)" }} aria-label={`Delete ${file.title ?? file.fileName}`}>
            <Trash2 size={14} />
          </button>
        )}
      </div>
    </li>
  );
}

function CertificationsSection({
  editable,
  certifications,
  busy,
  error,
  onUpload,
}: {
  editable: boolean;
  certifications: ProfileFileMeta[];
  busy: boolean;
  error: React.ReactNode;
  onUpload: (file: File, title: string) => Promise<boolean>;
}) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLocalError(null);
    if (!title.trim()) return setLocalError("Enter the certification's name.");
    if (!file) return setLocalError("Choose the certificate file.");
    if (await onUpload(file, title.trim())) {
      setTitle("");
      setFile(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function remove(cert: ProfileFileMeta) {
    if (!window.confirm(`Remove "${cert.title}" from your profile?`)) return;
    const response = await fetch(fileUrl(cert.id), { method: "DELETE" });
    if (!response.ok) window.alert("Could not remove the certification.");
    router.refresh();
  }

  return (
    <Section title="Training certifications" icon={<Award size={18} />}>
      <div className="flex flex-col gap-4">
        {certifications.length === 0 ? (
          <p className="ef-small" style={{ color: "var(--text-secondary)" }}>
            No certifications added yet.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {certifications.map((c) => (
              <FileRow key={c.id} file={c} onDelete={editable ? () => remove(c) : undefined} />
            ))}
          </ul>
        )}
        {editable && (
          <form onSubmit={submit} className="flex flex-col gap-3 border-t pt-4" style={{ borderColor: "var(--border-subtle)" }}>
            <p className="ef-small font-semibold">Add a certification</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="ef-label">
                Name
                <input className="ef-input" value={title} maxLength={150} onChange={(e) => setTitle(e.target.value)} placeholder="For example, AWS Cloud Practitioner" />
              </label>
              <label className="ef-label">
                Certificate
                <input ref={fileRef} type="file" className="ef-input" accept={PROFILE_FILE_TYPES.certification.accept} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
                <span className="ef-caption">PDF or image, up to 4 MB.</span>
              </label>
            </div>
            {localError && <ErrorText>{localError}</ErrorText>}
            {error}
            <div>
              <button type="submit" className="ef-btn ef-btn-primary ef-btn-sm" disabled={busy}>
                <Upload size={14} /> {busy ? "Uploading..." : "Add certification"}
              </button>
            </div>
          </form>
        )}
      </div>
    </Section>
  );
}

function DetailsSection({ editable, details }: { editable: boolean; details: ProfileDetails }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(details);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const set = (key: keyof ProfileDetails) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (!isValidPhone(form.phone)) return setError("Enter a valid phone number (10 to 15 digits).");
    if (!isValidPhone(form.emergencyContact)) return setError("Enter a valid emergency contact number (10 to 15 digits).");
    if (!form.bloodGroup) return setError("Choose your blood group.");
    if (!form.permanentAddress.trim() || !form.currentAddress.trim()) return setError("Enter both addresses.");
    setSaving(true);
    try {
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) return setError(data.error ?? "Could not save your details.");
      setEditing(false);
      setSaved(true);
      router.refresh();
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setSaving(false);
    }
  }

  const view = (
    <dl className="grid gap-4 sm:grid-cols-2">
      <Field label="Phone number" value={details.phone} />
      <Field label="Personal email" value={details.personalEmail} />
      <Field label="Date of birth" value={details.dateOfBirth ? formatDate(details.dateOfBirth) : ""} />
      <Field label="Emergency contact number" value={details.emergencyContact} />
      <Field label="Blood group" value={details.bloodGroup} />
      <div className="hidden sm:block" />
      <Field label="Permanent address" value={details.permanentAddress} />
      <Field label="Temporary address" value={details.currentAddress} />
    </dl>
  );

  return (
    <Section
      title="Personal details"
      icon={<UserRound size={18} />}
      actions={
        editable &&
        !editing && (
          <button
            type="button"
            className="ef-btn ef-btn-secondary ef-btn-sm"
            onClick={() => {
              setForm(details);
              setSaved(false);
              setEditing(true);
            }}
          >
            Edit
          </button>
        )
      }
    >
      {!editing ? (
        <div className="flex flex-col gap-3">
          {saved && (
            <p className="ef-small" role="status" style={{ color: "var(--green-700)" }}>
              Your details are saved.
            </p>
          )}
          {view}
        </div>
      ) : (
        <form onSubmit={save} className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="ef-label">
              Phone number
              <input className="ef-input" type="tel" required value={form.phone} onChange={set("phone")} />
            </label>
            <label className="ef-label">
              Personal email (optional)
              <input className="ef-input" type="email" value={form.personalEmail} onChange={set("personalEmail")} />
            </label>
            <label className="ef-label">
              Date of birth (optional)
              <input className="ef-input" type="date" max={new Date().toISOString().slice(0, 10)} value={form.dateOfBirth} onChange={set("dateOfBirth")} />
            </label>
            <label className="ef-label">
              Emergency contact number
              <input className="ef-input" type="tel" required value={form.emergencyContact} onChange={set("emergencyContact")} />
            </label>
            <label className="ef-label">
              Blood group
              <select className="ef-input" required value={form.bloodGroup} onChange={set("bloodGroup")}>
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
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="ef-label">
              Permanent address
              <textarea className="ef-input min-h-24" required maxLength={MAX_ADDRESS_LENGTH} value={form.permanentAddress} onChange={set("permanentAddress")} />
            </label>
            <label className="ef-label">
              Temporary address
              <textarea className="ef-input min-h-24" required maxLength={MAX_ADDRESS_LENGTH} value={form.currentAddress} onChange={set("currentAddress")} />
            </label>
          </div>
          {error && <ErrorText>{error}</ErrorText>}
          <div className="flex gap-2">
            <button type="submit" className="ef-btn ef-btn-primary ef-btn-sm" disabled={saving}>
              {saving ? "Saving..." : "Save"}
            </button>
            <button type="button" className="ef-btn ef-btn-text ef-btn-sm" onClick={() => setEditing(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </Section>
  );
}
