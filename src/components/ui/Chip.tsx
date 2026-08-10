import type { ButtonHTMLAttributes, HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

type Tone = "neutral" | "outline" | "accent" | "moss" | "clay" | "inkblue" | "plum" | "brass";

const TONES: Record<Tone, string> = {
  neutral: "bg-surface-2 text-ink-soft",
  outline: "border border-line text-ink-soft",
  accent: "bg-accent/15 text-accent",
  moss: "bg-moss/15 text-moss",
  clay: "bg-clay/15 text-clay",
  inkblue: "bg-inkblue/15 text-inkblue",
  plum: "bg-plum/15 text-plum",
  brass: "bg-brass/15 text-brass",
};

export const Chip = ({
  className,
  tone = "neutral",
  ...props
}: HTMLAttributes<HTMLSpanElement> & { tone?: Tone }) => (
  <span
    className={cn(
      "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap",
      TONES[tone],
      className
    )}
    {...props}
  />
);

export const FilterChip = ({
  active,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }) => (
  <button
    type="button"
    aria-pressed={active}
    className={cn(
      "press inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium whitespace-nowrap transition-colors",
      active
        ? "border-transparent bg-primary text-primary-ink"
        : "border-line bg-surface text-ink-soft hover:border-line-strong hover:text-ink",
      className
    )}
    {...props}
  />
);
