"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, CheckCheck } from "lucide-react";

type Item = { id: string; title: string; body: string; link: string; readAt: string | null; createdAt: string };

const POLL_MS = 60_000;

function timeAgo(iso: string): string {
  const seconds = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 60) return "Just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} d ago`;
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, "0")} ${d.toLocaleDateString("en-GB", { month: "long" })} ${d.getFullYear()}`;
}

/** The bell in the top bar: unread count, and a list of recent notifications. */
export function NotificationBell() {
  const router = useRouter();
  const [items, setItems] = useState<Item[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const wrapper = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/notifications", { cache: "no-store" });
      if (!response.ok) return;
      const data = await response.json();
      setItems(data.items);
      setUnread(data.unread);
      setLoaded(true);
    } catch {
      // Offline or between deploys: keep what we have and try again on the next tick.
    }
  }, []);

  // Fetch now, every minute while the tab is visible, and whenever the tab regains focus.
  useEffect(() => {
    const first = setTimeout(load, 0);
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, POLL_MS);
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [load]);

  useEffect(() => {
    if (!open) return;
    function onClick(e: MouseEvent) {
      if (wrapper.current && !wrapper.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function markRead(body: { id: string } | { all: true }) {
    await fetch("/api/notifications/read", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => undefined);
  }

  function openItem(item: Item) {
    setOpen(false);
    if (!item.readAt) {
      setItems((list) => list.map((i) => (i.id === item.id ? { ...i, readAt: new Date().toISOString() } : i)));
      setUnread((n) => Math.max(0, n - 1));
      markRead({ id: item.id });
    }
    router.push(item.link);
  }

  function markAllRead() {
    const now = new Date().toISOString();
    setItems((list) => list.map((i) => (i.readAt ? i : { ...i, readAt: now })));
    setUnread(0);
    markRead({ all: true });
  }

  return (
    <div ref={wrapper} className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((o) => !o);
          if (!open) load();
        }}
        className="relative flex h-9 w-9 items-center justify-center rounded-full transition-colors hover:bg-[var(--blue-50)]"
        style={{ color: "var(--neutral-600)" }}
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        aria-expanded={open}
        aria-haspopup="true"
      >
        <Bell size={20} strokeWidth={1.5} />
        {unread > 0 && (
          <span
            className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-bold"
            style={{ background: "var(--danger)", color: "white", boxShadow: "0 0 0 2px white" }}
          >
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          className="fixed inset-x-2 top-[calc(var(--shell-nav-height)+4px)] z-50 flex max-h-[70vh] flex-col overflow-hidden rounded-[var(--radius-card)] border bg-white sm:absolute sm:inset-x-auto sm:right-0 sm:top-11 sm:w-96"
          style={{ borderColor: "var(--border)", boxShadow: "var(--shadow-lg)" }}
          role="dialog"
          aria-label="Notifications"
        >
          <div className="flex items-center justify-between border-b px-4 py-3" style={{ borderColor: "var(--border)" }}>
            <p className="ef-small font-semibold">Notifications</p>
            {unread > 0 && (
              <button type="button" onClick={markAllRead} className="ef-btn ef-btn-text ef-btn-sm flex items-center gap-1">
                <CheckCheck size={14} /> Mark all as read
              </button>
            )}
          </div>
          <div className="overflow-y-auto">
            {!loaded ? (
              <p className="ef-small p-4" style={{ color: "var(--text-secondary)" }}>
                Loading...
              </p>
            ) : items.length === 0 ? (
              <div className="flex flex-col items-center gap-2 p-8 text-center">
                <Bell size={28} strokeWidth={1.5} style={{ color: "var(--neutral-300)" }} />
                <p className="ef-small" style={{ color: "var(--text-secondary)" }}>
                  You&apos;re all caught up.
                </p>
              </div>
            ) : (
              <ul>
                {items.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => openItem(item)}
                      className="flex w-full gap-3 border-b px-4 py-3 text-left transition-colors last:border-b-0 hover:bg-[var(--neutral-25)]"
                      style={{ borderColor: "var(--border-subtle)", background: item.readAt ? undefined : "var(--blue-50)" }}
                    >
                      <span
                        className="mt-1.5 h-2 w-2 shrink-0 rounded-full"
                        style={{ background: item.readAt ? "transparent" : "var(--blue-500)" }}
                        aria-hidden
                      />
                      <span className="min-w-0 flex-1">
                        <span className={`ef-small block ${item.readAt ? "" : "font-semibold"}`}>{item.title}</span>
                        <span className="ef-caption mt-0.5 block" style={{ color: "var(--text-secondary)" }}>
                          {item.body}
                        </span>
                        <span className="ef-caption mt-1 block" style={{ color: "var(--neutral-400)" }}>
                          {timeAgo(item.createdAt)}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
