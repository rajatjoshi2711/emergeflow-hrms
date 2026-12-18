"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Maximize2, Minus, Plus, UserRound } from "lucide-react";
import { ROLE_LABEL } from "@/lib/roles";
import type { Role } from "@/generated/prisma/enums";

export type OrgPerson = {
  id: string;
  name: string;
  email: string;
  employeeCode: string;
  role: Role;
  employmentType: "full_time" | "intern";
  assignedAdminId: string | null;
  photoId: string | null;
};

type Node = OrgPerson & { reports: Node[] };

const MIN_ZOOM = 0.3;
const MAX_ZOOM = 2;
const ROLE_ACCENT: Record<Role, { color: string; soft: string }> = {
  admin: { color: "var(--blue-500)", soft: "var(--info-soft)" },
  hr: { color: "var(--green-600)", soft: "var(--success-soft)" },
  employee: { color: "var(--neutral-600)", soft: "var(--neutral-100)" },
};

/** Builds the reporting tree. People with no manager, or in a loop, become roots. */
function buildTree(people: OrgPerson[]): Node[] {
  const nodes = new Map<string, Node>(people.map((p) => [p.id, { ...p, reports: [] }]));
  const roots: Node[] = [];
  for (const node of nodes.values()) {
    // Walk up the chain to make sure it ends; a loop would hide everyone in it.
    let cursor = node.assignedAdminId;
    const seen = new Set([node.id]);
    let loops = false;
    while (cursor) {
      if (seen.has(cursor)) {
        loops = true;
        break;
      }
      seen.add(cursor);
      cursor = nodes.get(cursor)?.assignedAdminId ?? null;
    }
    const manager = node.assignedAdminId ? nodes.get(node.assignedAdminId) : undefined;
    if (manager && !loops) manager.reports.push(node);
    else roots.push(node);
  }
  const sort = (list: Node[]) => {
    list.sort((a, b) => b.reports.length - a.reports.length || a.name.localeCompare(b.name));
    list.forEach((n) => sort(n.reports));
  };
  sort(roots);
  return roots;
}

function countAll(node: Node): number {
  return node.reports.reduce((sum, r) => sum + 1 + countAll(r), 0);
}

function PersonCard({ node, linked }: { node: Node; linked: boolean }) {
  const accent = ROLE_ACCENT[node.role];
  const total = countAll(node);
  return (
    <CardShell
      href={linked ? `/admin/people/${node.id}` : null}
      className="flex w-56 flex-col items-center gap-2 rounded-[var(--radius-card)] border bg-white px-4 pb-4 pt-5 text-center transition-shadow hover:shadow-[var(--shadow-md)]"
      style={{ borderColor: "var(--border)", borderTop: `4px solid ${accent.color}`, boxShadow: "var(--shadow-sm)" }}
    >
      <div
        className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-full"
        style={{ background: accent.soft, color: accent.color }}
      >
        {node.photoId ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/api/profile/files/${node.photoId}`} alt="" className="h-full w-full object-cover" draggable={false} />
        ) : (
          <UserRound size={30} />
        )}
      </div>
      <div className="min-w-0">
        <p className="ef-small truncate font-semibold" title={node.name}>
          {node.name}
        </p>
        <p className="ef-caption truncate" style={{ color: "var(--text-secondary)" }} title={node.email}>
          {node.email}
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-1">
        <span className="rounded px-2 text-[11px] font-medium leading-5" style={{ background: accent.soft, color: accent.color }}>
          {ROLE_LABEL[node.role]}
        </span>
        <span className="rounded px-2 text-[11px] font-medium leading-5" style={{ background: "var(--neutral-50)", color: "var(--text-secondary)" }}>
          {node.employeeCode}
        </span>
        {node.employmentType === "intern" && (
          <span className="rounded px-2 text-[11px] font-medium leading-5" style={{ background: "var(--warning-soft)", color: "var(--neutral-700)" }}>
            Intern
          </span>
        )}
      </div>
      {node.reports.length > 0 && (
        <p className="ef-caption" style={{ color: "var(--text-secondary)" }}>
          {node.reports.length} direct {node.reports.length === 1 ? "report" : "reports"}
          {total > node.reports.length ? `, ${total} in all` : ""}
        </p>
      )}
    </CardShell>
  );
}

/** A card links to the profile only when the viewer may open it. HR can't open admin profiles. */
function CardShell({ href, className, style, children }: { href: string | null; className: string; style: React.CSSProperties; children: React.ReactNode }) {
  if (!href) {
    return (
      <div className={className} style={style}>
        {children}
      </div>
    );
  }
  return (
    <Link href={href} className={className} style={style} onPointerDown={(e) => e.stopPropagation()} draggable={false}>
      {children}
    </Link>
  );
}

function Branch({ node, viewerIsAdmin }: { node: Node; viewerIsAdmin: boolean }) {
  return (
    <li>
      <PersonCard node={node} linked={viewerIsAdmin || node.role !== "admin"} />
      {node.reports.length > 0 && (
        <ul>
          {node.reports.map((r) => (
            <Branch key={r.id} node={r} viewerIsAdmin={viewerIsAdmin} />
          ))}
        </ul>
      )}
    </li>
  );
}

export function OrgChart({ people, viewerIsAdmin }: { people: OrgPerson[]; viewerIsAdmin: boolean }) {
  const roots = useMemo(() => buildTree(people), [people]);
  const viewport = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  // Touch: every finger on the chart, and the starting point of a two-finger pinch.
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ distance: number; zoom: number } | null>(null);

  const clamp = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(z * 100) / 100));

  // Mirrors zoom so event handlers always read the latest value.
  const zoomRef = useRef(1);
  const applyZoom = (z: number) => {
    zoomRef.current = z;
    setZoom(z);
  };

  /** Zooms keeping the point under (cx, cy), in viewport pixels, fixed on screen. */
  const zoomAt = useCallback((next: number, cx?: number, cy?: number) => {
    const current = zoomRef.current;
    const z = clamp(next);
    const box = viewport.current?.getBoundingClientRect();
    const px = cx ?? (box ? box.width / 2 : 0);
    const py = cy ?? (box ? box.height / 2 : 0);
    applyZoom(z);
    setPan((p) => ({ x: px - ((px - p.x) * z) / current, y: py - ((py - p.y) * z) / current }));
  }, []);

  /** Fits the whole chart in view, never above 100%. */
  const fit = useCallback(() => {
    const box = viewport.current?.getBoundingClientRect();
    const el = content.current;
    if (!box || !el) return;
    const w = el.scrollWidth;
    const h = el.scrollHeight;
    const z = clamp(Math.min(1, (box.width - 48) / w, (box.height - 48) / h));
    applyZoom(z);
    setPan({ x: (box.width - w * z) / 2, y: 24 });
  }, []);

  useEffect(() => {
    fit();
  }, [fit]);

  // Ctrl/Cmd + wheel (and trackpad pinch) zooms; a plain wheel pans.
  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    function onWheel(e: WheelEvent) {
      e.preventDefault();
      const box = el!.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) {
        zoomAt(zoomRef.current * Math.exp(-e.deltaY * 0.01), e.clientX - box.left, e.clientY - box.top);
      } else {
        setPan((p) => ({ x: p.x - e.deltaX, y: p.y - e.deltaY }));
      }
    }
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomAt]);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "+" || e.key === "=") zoomAt(zoom + 0.1);
    else if (e.key === "-") zoomAt(zoom - 0.1);
    else if (e.key === "0") fit();
  }

  if (people.length === 0) {
    return <p className="ef-small">No active people yet.</p>;
  }

  return (
    <section className="ef-panel relative overflow-hidden">
      <div className="absolute right-4 top-4 z-10 flex items-center gap-1 rounded-[var(--radius-button)] border bg-white p-1" style={{ borderColor: "var(--border)", boxShadow: "var(--shadow-sm)" }}>
        <button type="button" className="ef-btn ef-btn-text ef-btn-sm" onClick={() => zoomAt(zoom - 0.1)} disabled={zoom <= MIN_ZOOM} aria-label="Zoom out">
          <Minus size={16} />
        </button>
        <button type="button" className="ef-caption w-14 text-center font-semibold" onClick={() => zoomAt(1)} title="Reset to 100%">
          {Math.round(zoom * 100)}%
        </button>
        <button type="button" className="ef-btn ef-btn-text ef-btn-sm" onClick={() => zoomAt(zoom + 0.1)} disabled={zoom >= MAX_ZOOM} aria-label="Zoom in">
          <Plus size={16} />
        </button>
        <span className="mx-1 h-5 w-px" style={{ background: "var(--border)" }} />
        <button type="button" className="ef-btn ef-btn-text ef-btn-sm" onClick={fit} aria-label="Fit to screen" title="Fit to screen">
          <Maximize2 size={16} />
        </button>
      </div>
      <p className="ef-caption absolute bottom-3 left-4 z-10" style={{ color: "var(--text-secondary)" }}>
        <span className="hidden sm:inline">Drag to move. Ctrl + scroll or pinch to zoom. Click a card to open the profile.</span>
        <span className="sm:hidden">Drag to move, pinch to zoom. Tap a card to open the profile.</span>
      </p>

      <div
        ref={viewport}
        tabIndex={0}
        onKeyDown={onKeyDown}
        className="relative h-[calc(100dvh-200px)] min-h-[420px] sm:h-[calc(100vh-220px)] sm:min-h-[480px] cursor-grab touch-none select-none overflow-hidden outline-none active:cursor-grabbing"
        style={{
          backgroundColor: "var(--bg-subtle)",
          backgroundImage: "radial-gradient(var(--neutral-200) 1px, transparent 1px)",
          backgroundSize: `${20 * zoom}px ${20 * zoom}px`,
          backgroundPosition: `${pan.x}px ${pan.y}px`,
        }}
        onPointerDown={(e) => {
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          e.currentTarget.setPointerCapture(e.pointerId);
          if (pointers.current.size === 2) {
            // Two fingers: pinch to zoom instead of dragging.
            const [a, b] = [...pointers.current.values()];
            pinch.current = { distance: Math.hypot(a.x - b.x, a.y - b.y), zoom: zoomRef.current };
            drag.current = null;
          } else if (pointers.current.size === 1) {
            drag.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
          }
        }}
        onPointerMove={(e) => {
          if (!pointers.current.has(e.pointerId)) return;
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (pinch.current && pointers.current.size === 2) {
            const [a, b] = [...pointers.current.values()];
            const box = e.currentTarget.getBoundingClientRect();
            const scale = Math.hypot(a.x - b.x, a.y - b.y) / pinch.current.distance;
            zoomAt(pinch.current.zoom * scale, (a.x + b.x) / 2 - box.left, (a.y + b.y) / 2 - box.top);
            return;
          }
          if (!drag.current) return;
          setPan({ x: drag.current.panX + e.clientX - drag.current.x, y: drag.current.panY + e.clientY - drag.current.y });
        }}
        onPointerUp={(e) => {
          pointers.current.delete(e.pointerId);
          pinch.current = null;
          drag.current = null;
        }}
        onPointerCancel={(e) => {
          pointers.current.delete(e.pointerId);
          pinch.current = null;
          drag.current = null;
        }}
        aria-label="Org chart. Use plus and minus to zoom, 0 to fit."
      >
        <div
          ref={content}
          className="absolute left-0 top-0 w-max origin-top-left"
          style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
        >
          <ul className="ef-orgtree gap-10">
            {roots.map((root) => (
              <Branch key={root.id} node={root} viewerIsAdmin={viewerIsAdmin} />
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
