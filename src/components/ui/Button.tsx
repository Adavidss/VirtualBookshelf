import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

type Variant = "primary" | "accent" | "secondary" | "subtle" | "ghost" | "outline" | "danger";
type Size = "xs" | "sm" | "md" | "lg" | "icon" | "icon-sm";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-primary text-primary-ink hover:brightness-110 shadow-sm",
  accent: "bg-accent text-accent-ink hover:brightness-110 shadow-sm",
  secondary: "bg-surface-2 text-ink hover:bg-surface-3 border border-line",
  subtle: "bg-surface-2/60 text-ink-soft hover:bg-surface-2 hover:text-ink",
  ghost: "text-ink-soft hover:bg-surface-2 hover:text-ink",
  outline: "border border-line-strong text-ink hover:bg-surface-2",
  danger: "bg-clay text-white hover:brightness-110 shadow-sm",
};

const SIZES: Record<Size, string> = {
  xs: "h-8 px-2.5 text-xs gap-1.5 rounded-lg",
  sm: "h-9 px-3 text-sm gap-1.5 rounded-lg",
  md: "h-11 px-4 text-sm gap-2 rounded-xl",
  lg: "h-12 px-6 text-base gap-2 rounded-xl",
  icon: "size-11 rounded-xl",
  "icon-sm": "size-9 rounded-lg",
};

/**
 * Shared so a real `<a>`/`<Link>` can look like a button without an anchor
 * being nested inside one — which is invalid, and breaks keyboard activation.
 */
export const buttonClasses = ({
  variant = "primary",
  size = "md",
  className,
}: { variant?: Variant; size?: Size; className?: string } = {}) =>
  cn(
    "press inline-flex shrink-0 items-center justify-center font-medium whitespace-nowrap",
    "transition-[background-color,color,filter,box-shadow] duration-200",
    "disabled:pointer-events-none disabled:opacity-50",
    VARIANTS[variant],
    SIZES[size],
    className
  );

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  children?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", loading, disabled, children, ...props }, ref) => (
    <button ref={ref} disabled={disabled || loading} className={buttonClasses({ variant, size, className })} {...props}>
      {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
      {children}
    </button>
  )
);

Button.displayName = "Button";
