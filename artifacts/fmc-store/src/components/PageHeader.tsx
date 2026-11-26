import { Ticks } from "@/components/store/kit";

export function PageHeader({ eyebrow, title, lead, children }: { eyebrow: string; title: string; lead?: string; children?: React.ReactNode }) {
  return (
    <section className="border-b bg-white">
      <div className="fm-container py-8 md:py-14">
        <p className="fm-overline mb-3 flex items-center gap-3 text-primary" dir="ltr" style={{ justifyContent: "flex-start" }}>{eyebrow}</p>
        <h1 className="max-w-3xl font-display text-[1.75rem] font-bold leading-tight md:text-[2.6rem]">{title}</h1>
        {lead && <p className="mt-3 max-w-2xl text-[15px] leading-7 text-muted-foreground md:text-lg md:leading-8">{lead}</p>}
        {children}
      </div>
      <Ticks />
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
