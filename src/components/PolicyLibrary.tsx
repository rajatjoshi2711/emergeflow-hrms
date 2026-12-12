"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { FileText, Trash2, Upload } from "lucide-react";
import { formatDate } from "@/lib/format";
import { MAX_POLICY_BYTES, MAX_POLICY_TITLE } from "@/lib/policies";

type Doc = {
  id: string;
  title: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedByName: string;
  uploadedAt: string;
};

function formatSize(bytes: number) {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function PolicyLibrary({ docs, canManage }: { docs: Doc[]; canManage: boolean }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  async function upload(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (!title.trim()) return setError("Enter a title.");
    if (!file) return setError("Choose a file to upload.");
    if (file.size > MAX_POLICY_BYTES) return setError("The file must be 4 MB or smaller.");

    const form = new FormData();
    form.set("title", title.trim());
    form.set("file", file);
    setUploading(true);
    try {
      const response = await fetch("/api/policies", { method: "POST", body: form });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) return setError(data.error ?? "Could not upload the document.");
      setTitle("");
      setFile(null);
      if (fileRef.current) fileRef.current.value = "";
      router.refresh();
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setUploading(false);
    }
  }

  async function remove(doc: Doc) {
    if (!window.confirm(`Delete "${doc.title}"? Everyone loses access to it. This can't be undone.`)) return;
    setDeletingId(doc.id);
    try {
      const response = await fetch(`/api/policies/${doc.id}`, { method: "DELETE" });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        window.alert(data.error ?? "Could not delete the document.");
      }
      router.refresh();
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {canManage && (
        <section className="ef-panel overflow-hidden">
          <header className="ef-panel-header">
            <h2 className="ef-panel-title">Upload a document</h2>
          </header>
          <form onSubmit={upload} className="ef-panel-body flex flex-col gap-4">
            <div className="grid gap-4 md:grid-cols-2">
              <label className="ef-label">
                Title
                <input
                  className="ef-input"
                  value={title}
                  maxLength={MAX_POLICY_TITLE}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="For example, Leave policy 2027"
                  required
                />
              </label>
              <label className="ef-label">
                File
                <input
                  ref={fileRef}
                  type="file"
                  className="ef-input"
                  accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  required
                />
                <span className="ef-caption">PDF, Word or image, up to 4 MB.</span>
              </label>
            </div>
            {error && (
              <p className="ef-small" role="alert" style={{ color: "var(--danger)" }}>
                {error}
              </p>
            )}
            <div>
              <button type="submit" className="ef-btn ef-btn-primary" disabled={uploading}>
                <Upload size={16} /> {uploading ? "Uploading..." : "Upload"}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="ef-panel overflow-hidden">
        <header className="ef-panel-header">
          <h2 className="ef-panel-title">Documents</h2>
        </header>
        {docs.length === 0 ? (
          <p className="ef-panel-body ef-small" style={{ color: "var(--text-secondary)" }}>
            No policies have been published yet.
          </p>
        ) : (
          <ul>
            {docs.map((doc) => (
              <li
                key={doc.id}
                className="flex items-center gap-4 border-b px-5 py-4 last:border-b-0"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-button)]"
                  style={{ background: "var(--info-soft)", color: "var(--blue-500)" }}
                >
                  <FileText size={20} />
                </span>
                <div className="min-w-0 flex-1">
                  <a
                    href={`/api/policies/${doc.id}`}
                    target="_blank"
                    rel="noopener"
                    className="ef-small font-semibold hover:underline"
                    style={{ color: "var(--blue-500)" }}
                  >
                    {doc.title}
                  </a>
                  <p className="ef-caption truncate" style={{ color: "var(--text-secondary)" }}>
                    {doc.fileName} · {formatSize(doc.sizeBytes)} · Added {formatDate(doc.uploadedAt)} by {doc.uploadedByName}
                  </p>
                </div>
                {canManage && (
                  <button
                    type="button"
                    onClick={() => remove(doc)}
                    disabled={deletingId === doc.id}
                    className="ef-btn ef-btn-text ef-btn-sm"
                    style={{ color: "var(--danger)" }}
                    aria-label={`Delete ${doc.title}`}
                  >
                    <Trash2 size={16} /> {deletingId === doc.id ? "Deleting..." : "Delete"}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
