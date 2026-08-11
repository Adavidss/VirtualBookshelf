import { useCallback, useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";

/**
 * Dragging books between and within sections.
 *
 * Written by hand rather than with a drag library for one reason: the drop
 * indicator must not be part of the layout. Inserting a real gap shifts every
 * book after it, which moves the very midpoints used to decide the drop index,
 * and the target then oscillates between two slots as you hover the boundary.
 * Instead the hook reports a `caretX` and the row paints an absolutely
 * positioned line — the row never reflows while you drag, so the index is
 * stable.
 *
 * A section can wrap onto several rows, so rows are addressed by their own key
 * and each carries `data-row-start`: the index its first book occupies within
 * the whole section. The reported index is always section-wide, measured
 * against the books still standing — the one in hand does not count.
 *
 * Touch is deliberately opt-in. On a full shelf almost every pixel is a book,
 * so making books grab the touch stream would leave no way to scroll the page.
 * Touch drags therefore only start in arrange mode; see `touchEnabled`.
 */

export interface DragState {
  bookId: string;
  fromSectionId: string;
  /** The row painting the insertion line, or null when over nothing droppable. */
  targetShelfId: string | null;
  targetSectionId: string | null;
  /** Section-wide index the book would land at. */
  targetIndex: number;
  caretX: number;
  x: number;
  y: number;
  grabX: number;
  grabY: number;
}

interface PendingDrag {
  bookId: string;
  fromSectionId: string;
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
  enabled,
}: {
  onDrop: (bookId: string, toSectionId: string, toIndex: number) => void;
  touchEnabled: boolean;
  /** False in the derived views, where an arrangement cannot be edited. */
  enabled: boolean;
}) => {
  const [drag, setDrag] = useState<DragState | null>(null);

  const rows = useRef(new Map<string, HTMLDivElement>());
  const pending = useRef<PendingDrag | null>(null);
  const active = useRef<DragState | null>(null);
  const endedAt = useRef(0);
  const onDropRef = useRef(onDrop);
  onDropRef.current = onDrop;

  const registerRow = useCallback((key: string, element: HTMLDivElement | null) => {
    if (element) rows.current.set(key, element);
    else rows.current.delete(key);
  }, []);

  const resolveTarget = useCallback((x: number, y: number, bookId: string) => {
    for (const [rowKey, row] of rows.current) {
      // A row that is not a drop target does not advertise a shelf id.
      if (!row.dataset.shelfId) continue;

      const rect = row.getBoundingClientRect();
      // Generous vertically: the pointer often sits above the books while
      // holding one over the shelf.
      if (y < rect.top - 20 || y > rect.bottom + 20) continue;

      const buttons = Array.from(row.querySelectorAll<HTMLElement>("[data-book-id]")).filter(
        (element) => element.dataset.bookId !== bookId
      );

      let local = 0;
      let caretX = 0;
      for (const button of buttons) {
        const bounds = button.getBoundingClientRect();
        if (x < bounds.left + bounds.width / 2) break;
        local += 1;
        caretX = bounds.right - rect.left;
      }
      if (local === 0) caretX = buttons.length ? buttons[0].getBoundingClientRect().left - rect.left : 0;

      const rowStart = Number(row.dataset.rowStart ?? 0);
      return {
        rowKey,
        sectionId: row.dataset.sectionId ?? rowKey,
        index: rowStart + local,
        caretX,
      };
    }
    return null;
  }, []);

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

    if (commit && state?.targetSectionId) {
      onDropRef.current(state.bookId, state.targetSectionId, state.targetIndex);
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
        fromSectionId: start.fromSectionId,
        targetShelfId: target?.rowKey ?? null,
        targetSectionId: target?.sectionId ?? null,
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
    (event: ReactPointerEvent<HTMLButtonElement>, bookId: string, sectionId: string) => {
      if (!enabled) return;
      if (event.pointerType === "mouse" && event.button !== 0) return;
      if (event.pointerType !== "mouse" && !touchEnabled) return;

      const rect = event.currentTarget.getBoundingClientRect();
      pending.current = {
        bookId,
        fromSectionId: sectionId,
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        grabX: event.clientX - rect.left,
        grabY: event.clientY - rect.top,
      };
    },
    [enabled, touchEnabled]
  );

  return { drag, startDrag, registerRow, justDragged, cancelDrag: () => finish(false) };
};
