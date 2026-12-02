export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="ef-page-title">{title}</h1>
        {description && (
          <p className="ef-small mt-1" style={{ color: "var(--text-secondary)" }}>
            {description}
          </p>
        )}
      </div>
      {actions}
    </div>
  );
}

export function Panel({
  title,
  actions,
  children,
  flush = false,
}: {
  title?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  /** Drop body padding, for tables that run edge to edge. */
  flush?: boolean;
}) {
  return (
    <section className="ef-panel overflow-hidden">
      {title && (
        <header className="ef-panel-header">
          <h2 className="ef-panel-title">{title}</h2>
          {actions}
        </header>
      )}
      <div className={flush ? "overflow-x-auto" : "ef-panel-body"}>{children}</div>
    </section>
  );
}
