"use client";

import { useEffect } from "react";

/**
 * On phones, .ef-table rows turn into stacked cards (see globals.css), and each cell
 * shows its column name from a data-label attribute. This copies the header text onto
 * every cell, and keeps doing it as rows are added or re-rendered, so no table has to
 * label its cells by hand.
 */
function labelTable(table: HTMLTableElement) {
  const headers = Array.from(table.querySelectorAll("thead th")).map((th) => th.textContent?.trim() ?? "");
  if (headers.length === 0) return;
  for (const row of Array.from(table.querySelectorAll("tbody tr"))) {
    let column = 0;
    for (const cell of Array.from((row as HTMLTableRowElement).cells)) {
      const label = headers[column] ?? "";
      if (cell.getAttribute("data-label") !== label) cell.setAttribute("data-label", label);
      column += cell.colSpan || 1;
    }
  }
}

export function ResponsiveTables() {
  useEffect(() => {
    const labelAll = () => document.querySelectorAll<HTMLTableElement>("table.ef-table").forEach(labelTable);
    labelAll();
    let queued = false;
    const observer = new MutationObserver(() => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        labelAll();
      });
    });
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);
  return null;
}
