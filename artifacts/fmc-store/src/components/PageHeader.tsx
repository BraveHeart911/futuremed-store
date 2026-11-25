export function PageHeader({ eyebrow, title, lead, children }: { eyebrow: string; title: string; lead?: string; children?: React.ReactNode }) {
  return (
    <section className="border-b bg-white">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-7 md:py-12">
        <p className="fm-eyebrow text-primary/80 mb-2" dir="ltr">{eyebrow}</p>
        <h1 className="flex items-start gap-3 font-display text-2xl md:text-4xl font-bold leading-tight max-w-3xl">
          <span className="mt-1.5 h-6 w-1 shrink-0 rounded-full bg-primary md:h-8" aria-hidden="true" />{title}
        </h1>
        {lead && <p className="mt-3 max-w-2xl text-sm text-muted-foreground md:text-lg leading-relaxed">{lead}</p>}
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
