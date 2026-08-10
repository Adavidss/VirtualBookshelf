import { useCallback, useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";

/**
 * Dragging books between and within shelves.
 *
 * Written by hand rather than with a drag library for one reason: the drop
 * indicator must not be part of the layout. Inserting a real gap shifts every
 * book after it, which moves the very midpoints used to decide the drop index,
 * and the target then oscillates between two slots as you hover the boundary.
 * Instead the hook reports a `caretX` and the shelf paints an absolutely
 * positioned line — the row never reflows while you drag, so the index is
 * stable.
 *
 * Touch is deliberately opt-in. On a full shelf almost every pixel is a book,
 * so making books grab the touch stream would leave no way to scroll the page.
 * Touch drags therefore only start in arrange mode; see `touchEnabled`.
 */

export interface DragState {
  bookId: string;
  fromShelfId: string;
  targetShelfId: string | null;
  targetIndex: number;
  /** Where to paint the insertion line, relative to the target row. */
  caretX: number;
  /** Current pointer position, in client coordinates. */
  x: number;
  y: number;
  /** Where inside the book it was grabbed, so the ghost sits under the cursor. */
  grabX: number;
  grabY: number;
}

interface PendingDrag {
  bookId: string;
  fromShelfId: string;
  pointerId: number;
  startX: number;
  startY: number;
  grabX: number;
  grabY: number;
}

const MOUSE_THRESHOLD = 6;

export const useShelfDrag = ({
  onDrop,
  touchEnabled,
}: {
  onDrop: (bookId: string, toShelfId: string, toIndex: number) => void;
  touchEnabled: boolean;
}) => {
  const [drag, setDrag] = useState<DragState | null>(null);

  const rows = useRef(new Map<string, HTMLDivElement>());
  const pending = useRef<PendingDrag | null>(null);
  const active = useRef<DragState | null>(null);
  const onDropRef = useRef(onDrop);
  onDropRef.current = onDrop;

  const registerRow = useCallback((shelfId: string, element: HTMLDivElement | null) => {
    if (element) rows.current.set(shelfId, element);
    else rows.current.delete(shelfId);
  }, []);

  /** Which shelf is under the pointer, and where in it the book would land. */
  const resolveTarget = useCallback((x: number, y: number, bookId: string) => {
    for (const [shelfId, row] of rows.current) {
      const rect = row.getBoundingClientRect();
      // Generous vertically: aiming at a 150px-tall opening is easy, but the
      // pointer often sits above the books while holding one over the shelf.
      if (y < rect.top - 28 || y > rect.bottom + 28) continue;

      const buttons = Array.from(row.querySelectorAll<HTMLElement>("[data-book-id]")).filter(
        (element) => element.dataset.bookId !== bookId
      );

      let index = 0;
      let caretX = 0;
      for (const button of buttons) {
        const bounds = button.getBoundingClientRect();
        if (x < bounds.left + bounds.width / 2) break;
        index += 1;
        caretX = bounds.right - rect.left;
      }
      if (index === 0) caretX = buttons.length ? buttons[0].getBoundingClientRect().left - rect.left : 0;

      return { shelfId, index, caretX };
    }
    return null;
  }, []);

  const endedAt = useRef(0);

  const finish = useCallback((commit: boolean) => {
    const state = active.current;
    pending.current = null;
    active.current = null;
    setDrag(null);
    document.body.style.removeProperty("user-select");
    document.body.style.removeProperty("cursor");

    // Releasing after a drag still fires `click` on the book. Record when the
    // drag ended so that click can be told apart from a real tap.
    if (state) endedAt.current = Date.now();

    if (commit && state?.targetShelfId) {
      onDropRef.current(state.bookId, state.targetShelfId, state.targetIndex);
    }
  }, []);

  /** True for the moment right after a drag, when the trailing click arrives. */
  const justDragged = useCallback(() => Date.now() - endedAt.current < 200, []);

  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      const start = pending.current;
      if (!start || event.pointerId !== start.pointerId) return;

      if (!active.current) {
        const moved = Math.hypot(event.clientX - start.startX, event.clientY - start.startY);
        if (moved < MOUSE_THRESHOLD) return;
        document.body.style.setProperty("user-select", "none");
        document.body.style.setProperty("cursor", "grabbing");
      }

      const target = resolveTarget(event.clientX, event.clientY, start.bookId);
      const next: DragState = {
        bookId: start.bookId,
        fromShelfId: start.fromShelfId,
        targetShelfId: target?.shelfId ?? null,
        targetIndex: target?.index ?? 0,
        caretX: target?.caretX ?? 0,
        x: event.clientX,
        y: event.clientY,
        grabX: start.grabX,
        grabY: start.grabY,
      };
      active.current = next;
      setDrag(next);
    };

    const onUp = (event: PointerEvent) => {
      if (!pending.current || event.pointerId !== pending.current.pointerId) return;
      // No movement past the threshold means this was a click, not a drag —
      // let the button's own onClick open the book.
      finish(Boolean(active.current));
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && active.current) {
        event.preventDefault();
        finish(false);
      }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [finish, resolveTarget]);

  const startDrag = useCallback(
    (event: ReactPointerEvent<HTMLButtonElement>, bookId: string, shelfId: string) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      if (event.pointerType !== "mouse" && !touchEnabled) return;

      const rect = event.currentTarget.getBoundingClientRect();
      pending.current = {
        bookId,
        fromShelfId: shelfId,
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        grabX: event.clientX - rect.left,
        grabY: event.clientY - rect.top,
      };
    },
    [touchEnabled]
  );

  return { drag, startDrag, registerRow, justDragged, cancelDrag: () => finish(false) };
};
