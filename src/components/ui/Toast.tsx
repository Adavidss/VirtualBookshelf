import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { cn, uid } from "@/lib/utils";

type Tone = "neutral" | "success" | "danger";

interface Toast {
  id: string;
  message: string;
  tone: Tone;
  action?: { label: string; onClick: () => void };
  /** Held in the list through its exit animation, then dropped. */
  leaving?: boolean;
}

interface ToastContextValue {
  toast: (message: string, options?: { tone?: Tone; action?: Toast["action"] }) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used inside <ToastProvider>");
  return context;
};

const TONES: Record<Tone, string> = {
  neutral: "border-line bg-surface text-ink",
  success: "border-moss/40 bg-surface text-ink",
  danger: "border-clay/40 bg-surface text-ink",
};

const EXIT_MS = 200;

/**
 * A modal <dialog> paints in the browser's top layer, which sits above every
 * z-index in the document — so a toast raised from inside a sheet ("Shelf
 * renamed", "Book shelved") was appearing *behind* that sheet's backdrop,
 * dimmed and unreadable. The popover API is the only other way into the top
 * layer, so the toast region is a manual popover kept permanently open.
 *
 * Where popover is unsupported the attribute is left off entirely: the element
 * must not be given `popover` without `showPopover()` succeeding, or the UA
 * stylesheet's `display: none` would hide every toast.
 */
const SUPPORTS_POPOVER =
  typeof HTMLElement !== "undefined" && typeof HTMLElement.prototype.showPopover === "function";

export const ToastProvider = ({ children }: { children: ReactNode }) => {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const layer = useRef<HTMLDivElement>(null);

  /**
   * Order within the top layer is insertion order, not z-index — so a sheet
   * opened after this popover still covers it. Re-showing lifts the toast layer
   * back to the front, which is why this runs every time a toast appears rather
   * than once on mount.
   */
  const raise = useCallback(() => {
    const element = layer.current;
    if (!element || !SUPPORTS_POPOVER) return;
    try {
      if (element.matches(":popover-open")) element.hidePopover();
      element.showPopover();
    } catch {
      // Left in the normal layer; toasts still show, just below any open sheet.
    }
  }, []);

  useEffect(() => raise(), [raise]);

  const after = useCallback((ms: number, action: () => void) => {
    const timer = setTimeout(() => {
      timers.current.delete(timer);
      action();
    }, ms);
    timers.current.add(timer);
  }, []);

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, []);

  const dismiss = useCallback(
    (id: string) => {
      setToasts((current) => current.map((item) => (item.id === id ? { ...item, leaving: true } : item)));
      after(EXIT_MS, () => setToasts((current) => current.filter((item) => item.id !== id)));
    },
    [after]
  );

  const toast = useCallback<ToastContextValue["toast"]>(
    (message, options) => {
      // Raise BEFORE the toast is inserted. Re-showing a popover toggles its
      // `display`, which cancels and restarts every animation inside it — doing
      // this after insertion pinned each toast's entry animation at time zero,
      // leaving it permanently invisible.
      raise();
      const item: Toast = { id: uid(), message, tone: options?.tone ?? "neutral", action: options?.action };
      // Three is the point where a stack stops being readable.
      setToasts((current) => [...current.slice(-2), item]);
      after(item.action ? 7000 : 4000, () => dismiss(item.id));
    },
    [after, dismiss, raise]
  );

  const value = useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        ref={layer}
        role="status"
        aria-live="polite"
        popover={SUPPORTS_POPOVER ? "manual" : undefined}
        className="toast-layer pointer-events-none fixed inset-x-0 bottom-0 z-[100] flex flex-col items-center gap-2 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
      >
        {toasts.map((item) => (
          <div
            key={item.id}
            className={cn(
              "toast pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-xl border px-4 py-3 text-sm shadow-lg",
              item.leaving && "toast-leaving",
              TONES[item.tone]
            )}
          >
            <span className="min-w-0 flex-1">{item.message}</span>
            {item.action ? (
              <button
                type="button"
                onClick={() => {
                  item.action?.onClick();
                  dismiss(item.id);
                }}
                className="shrink-0 font-medium text-accent underline-offset-2 hover:underline"
              >
                {item.action.label}
              </button>
            ) : null}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};
