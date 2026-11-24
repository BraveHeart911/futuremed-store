export function PageHeader({ eyebrow, title, lead, children }: { eyebrow: string; title: string; lead?: string; children?: React.ReactNode }) {
  return (
    <section className="border-b bg-secondary/40 fm-grid-bg">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10 md:py-16 fm-rise">
        <p className="fm-eyebrow text-primary mb-3" dir="ltr">{eyebrow}</p>
        <h1 className="font-display text-3xl md:text-5xl font-bold leading-tight max-w-3xl">{title}</h1>
        {lead && <p className="mt-4 max-w-2xl text-muted-foreground md:text-lg leading-relaxed">{lead}</p>}
        {children}
      </div>
    </section>
  );
}

export function ErrorState({ message, onRetry, retryLabel }: { message: string; onRetry: () => void; retryLabel: string }) {
  return (
    <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-6 text-center" role="alert" data-testid="status-error">
      <p className="text-sm mb-4">{message}</p>
      <button onClick={onRetry} className="rounded-full border bg-background px-4 py-2 text-sm font-medium hover:bg-secondary" data-testid="button-retry">{retryLabel}</button>
    </div>
  );
}
