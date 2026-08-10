import { useEffect, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export const Container = ({ className, children }: { className?: string; children: ReactNode }) => (
  <div className={cn("mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8", className)}>{children}</div>
);

export const PageHeader = ({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) => (
  <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
    <div className="min-w-0">
      {eyebrow ? (
        <p className="mb-1.5 text-xs font-semibold tracking-[0.14em] text-accent uppercase">{eyebrow}</p>
      ) : null}
      <h1 className="font-display text-3xl tracking-tight sm:text-4xl">{title}</h1>
      {description ? <p className="mt-2 max-w-2xl text-pretty leading-relaxed text-ink-muted">{description}</p> : null}
    </div>
    {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
  </header>
);

export const SectionHeader = ({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) => (
  <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
    <div className="min-w-0">
      <h2 className="font-display text-xl tracking-tight">{title}</h2>
      {description ? <p className="mt-1 text-sm text-ink-muted">{description}</p> : null}
    </div>
    {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
  </div>
);

/**
 * Never a bare "no data" — an empty state exists to offer the next action.
 */
export const EmptyState = ({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) => (
  <div className="rounded-card border border-dashed border-line-strong bg-surface-2/40 px-6 py-14 text-center">
    {icon ? <div className="mx-auto mb-4 grid size-12 place-items-center rounded-2xl bg-surface text-ink-muted">{icon}</div> : null}
    <h3 className="font-display text-lg tracking-tight">{title}</h3>
    <p className="mx-auto mt-2 max-w-sm text-pretty text-sm leading-relaxed text-ink-muted">{description}</p>
    {action ? <div className="mt-6 flex justify-center">{action}</div> : null}
  </div>
);

export const useDocumentMeta = (title: string, description?: string) => {
  useEffect(() => {
    document.title = `${title} · Virtual Bookshelf`;
    if (!description) return;
    const meta = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (meta) meta.content = description;
  }, [title, description]);
};
