import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

export const Card = ({
  className,
  interactive,
  ...props
}: HTMLAttributes<HTMLDivElement> & { interactive?: boolean }) => (
  <div
    className={cn(
      "rounded-card border border-line bg-surface shadow-sm",
      interactive && "lift cursor-pointer hover:border-line-strong",
      className
    )}
    {...props}
  />
);

export const CardBody = ({ className, ...props }: HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("p-5", className)} {...props} />
);

export const CardHeader = ({ className, ...props }: HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("border-b border-line px-5 py-4", className)} {...props} />
);

export const CardTitle = ({ className, children }: { className?: string; children: ReactNode }) => (
  <h3 className={cn("font-display text-lg tracking-tight", className)}>{children}</h3>
);

export const CardDescription = ({ className, children }: { className?: string; children: ReactNode }) => (
  <p className={cn("mt-1 text-sm leading-relaxed text-ink-muted", className)}>{children}</p>
);
