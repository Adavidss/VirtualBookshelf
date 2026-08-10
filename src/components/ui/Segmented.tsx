import { cn } from "@/lib/utils";

/**
 * A radiogroup, not a row of buttons — arrow keys move between options and
 * screen readers announce the selected one, which a button row does not do.
 */
export const Segmented = <T extends string>({
  value,
  onChange,
  options,
  label,
  className,
}: {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
  label: string;
  className?: string;
}) => (
  <div
    role="radiogroup"
    aria-label={label}
    className={cn("inline-flex gap-0.5 rounded-xl border border-line bg-surface-2 p-1", className)}
  >
    {options.map((option) => {
      const selected = option.value === value;
      return (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={selected}
          tabIndex={selected ? 0 : -1}
          onClick={() => onChange(option.value)}
          onKeyDown={(event) => {
            const delta = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
            if (!delta) return;
            event.preventDefault();
            const index = options.findIndex((o) => o.value === value);
            const next = options[(index + delta + options.length) % options.length];
            onChange(next.value);
          }}
          className={cn(
            "press rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
            selected ? "bg-surface text-ink shadow-xs" : "text-ink-muted hover:text-ink"
          )}
        >
          {option.label}
        </button>
      );
    })}
  </div>
);
