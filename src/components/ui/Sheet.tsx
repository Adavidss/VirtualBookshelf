import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export const Sheet = ({
  open,
  onClose,
  title,
  description,
  size = "md",
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  size?: "md" | "lg";
  children: ReactNode;
  footer?: ReactNode;
}) => {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    // showModal() throws if the dialog is already open, and close() on an
    // already-closed dialog silently cancels the exit transition.
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-labelledby="sheet-title"
      // Esc fires `cancel`; the light-dismiss click is handled below.
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClose={() => {
        // Covers any close the component did not initiate, so React state
        // cannot drift out of sync with the element's actual open state.
        if (open) onClose();
      }}
      onClick={(event) => {
        // The dialog element fills the viewport; its child panel does not.
        // A click landing on the dialog itself is therefore a backdrop click.
        if (event.target === ref.current) onClose();
      }}
    >
      <div
        className={cn(
          "mx-auto flex max-h-[88dvh] w-full flex-col overflow-hidden border border-line bg-surface shadow-xl",
          "rounded-t-xl2 sm:rounded-xl2",
          size === "lg" ? "sm:max-w-3xl" : "sm:max-w-lg"
        )}
      >
        {/* Grab handle — a bottom sheet needs an affordance for the gesture. */}
        <div className="flex justify-center pt-2.5 sm:hidden" aria-hidden>
          <div className="h-1 w-9 rounded-full bg-line-strong" />
        </div>

        <div className="flex items-start gap-4 px-5 pt-4 pb-3 sm:pt-5">
          <div className="min-w-0 flex-1">
            <h2 id="sheet-title" className="font-display text-xl tracking-tight">
              {title}
            </h2>
            {description ? <p className="mt-1 text-sm leading-relaxed text-ink-muted">{description}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="press -mr-1 grid size-9 shrink-0 place-items-center rounded-lg text-ink-muted transition-colors hover:bg-surface-2 hover:text-ink"
          >
            <X className="size-4.5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">{children}</div>

        {footer ? (
          <div className="border-t border-line bg-surface-2/50 px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
            {footer}
          </div>
        ) : null}
      </div>
    </dialog>
  );
};
