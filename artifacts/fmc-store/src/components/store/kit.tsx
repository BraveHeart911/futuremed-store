import type { ReactNode } from "react";
import { CheckCircle2, Clock, CircleSlash, Lock } from "lucide-react";

/**
 * Small shared storefront primitives for the "Clinical Precision" system.
 * Index numbers are layout ordinals only (01, 02 …), never product data.
 */
export function SectionHeader({ index, overline, title, lead, action, tone = "light", id, className = "" }: {
  index?: string; overline?: string; title: ReactNode; lead?: ReactNode; action?: ReactNode;
  tone?: "light" | "dark"; id?: string; className?: string;
}) {
  const dark = tone === "dark";
  return (
    <div className={`mb-6 md:mb-9 ${className}`}>
      {(index || overline) && (
        <div className={`mb-3 flex items-center gap-3 ${dark ? "text-[hsl(var(--brand-mint))]" : "text-primary"}`}>
          {index && <span className="fm-num text-xs font-semibold" dir="ltr">{index}</span>}
          {index && overline && <span className={`h-px w-6 ${dark ? "bg-white/30" : "bg-primary/40"}`} aria-hidden="true" />}
          {overline && <span className="fm-overline" dir="ltr">{overline}</span>}
        </div>
      )}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 max-w-3xl">
          <h2 id={id} className={`font-display text-[1.45rem] font-bold leading-[1.25] sm:text-3xl lg:text-[2.25rem] ${dark ? "text-white" : ""}`}>{title}</h2>
          {lead && <p className={`mt-2.5 text-[15px] leading-7 md:text-base ${dark ? "text-white/70" : "text-muted-foreground"}`}>{lead}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
    </div>
  );
}

export function Ticks({ light = false, className = "" }: { light?: boolean; className?: string }) {
  return <div className={`fm-ticks ${light ? "fm-ticks-light" : ""} ${className}`} aria-hidden="true" />;
}

type PillKind = "available" | "soon" | "unavailable" | "draft";
export function StatusPill({ kind, children, testId }: { kind: PillKind; children: ReactNode; testId?: string }) {
  const map: Record<PillKind, { cls: string; Icon: typeof CheckCircle2 }> = {
    available: { cls: "bg-[hsl(96_30%_90%)] text-[hsl(108_35%_22%)] ring-[hsl(108_23%_31%/.18)]", Icon: CheckCircle2 },
    soon: { cls: "bg-[hsl(40_80%_93%)] text-[hsl(32_70%_28%)] ring-[hsl(38_72%_46%/.3)]", Icon: Clock },
    unavailable: { cls: "bg-muted text-muted-foreground ring-border", Icon: CircleSlash },
    draft: { cls: "bg-[hsl(40_80%_93%)] text-[hsl(32_70%_28%)] ring-[hsl(38_72%_46%/.3)]", Icon: Lock },
  };
  const { cls, Icon } = map[kind];
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold leading-none ring-1 ring-inset ${cls}`} data-testid={testId}>
      <Icon className="h-3 w-3" aria-hidden="true" />{children}
    </span>
  );
}

/** Bilingual product/category name: primary language big, the other language as a quiet secondary line. */
export function DualName({ primary, secondary, className = "" }: { primary: string; secondary?: string | null; className?: string }) {
  return (
    <span className={className}>
      <span className="block">{primary}</span>
      {secondary && secondary !== primary && <span className="mt-0.5 block text-[0.78em] font-normal text-muted-foreground" dir="auto">{secondary}</span>}
    </span>
  );
}

/** Three-step purchase indicator shared by cart and checkout. */
export function CheckoutSteps({ current, labels }: { current: 1 | 2 | 3; labels: [string, string, string] }) {
  return (
    <ol className="flex items-center gap-2 text-[12.5px] sm:gap-3 sm:text-sm" aria-label="Checkout progress">
      {labels.map((l, i) => {
        const n = i + 1; const on = n === current; const done = n < current;
        return (
          <li key={l} className="flex min-w-0 items-center gap-2 sm:gap-3" aria-current={on ? "step" : undefined}>
            <span className={`fm-num grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-semibold ${on ? "bg-[hsl(var(--brand-deep))] text-white" : done ? "bg-primary text-primary-foreground" : "border border-input text-muted-foreground"}`}>{n}</span>
            <span className={`truncate ${on ? "font-semibold text-foreground" : "text-muted-foreground"}`}>{l}</span>
            {n < 3 && <span className="h-px w-5 shrink-0 bg-border sm:w-10" aria-hidden="true" />}
          </li>
        );
      })}
    </ol>
  );
}
