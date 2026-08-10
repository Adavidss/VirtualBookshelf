import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import type { Book, Shelf as ShelfModel } from "@/types";
import { designSpine } from "@/lib/spine";
import { useShelfDrag } from "@/lib/useShelfDrag";
import { BookSpine, bookWidth } from "@/components/shelf/BookSpine";
import { CASE_DEPTH, SHELF_PADDING, Shelf } from "@/components/shelf/Shelf";

const SIDE_WIDTH = 16;
const TOP_THICKNESS = 20;
const PLINTH_HEIGHT = 16;
/** Room at the end of each shelf for the per-shelf controls. */
const CONTROLS_SLACK = 104;

interface BookcaseProps {
  shelves: ShelfModel[];
  books: Record<string, Book>;
  showCovers: boolean;
  lively: boolean;
  arrangeMode: boolean;
  selectedBookId?: string | null;
  onOpenBook: (bookId: string) => void;
  onAddBook: (shelfId: string) => void;
  onShelfMenu: (shelfId: string) => void;
  onMoveBook: (bookId: string, toShelfId: string, toIndex: number) => void;
}

export const Bookcase = ({
  shelves,
  books,
  showCovers,
  lively,
  arrangeMode,
  selectedBookId,
  onOpenBook,
  onAddBook,
  onShelfMenu,
  onMoveBook,
}: BookcaseProps) => {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [viewportWidth, setViewportWidth] = useState(0);
  const [announcement, setAnnouncement] = useState("");
  const refocus = useRef<string | null>(null);

  const designs = useMemo(
    () => new Map(Object.values(books).map((book) => [book.id, designSpine(book)])),
    [books]
  );

  const booksOf = useCallback(
    (shelf: ShelfModel) => shelf.bookIds.map((id) => books[id]).filter(Boolean),
    [books]
  );

  useLayoutEffect(() => {
    const element = scrollerRef.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setViewportWidth(entry.contentRect.width));
    observer.observe(element);
    setViewportWidth(element.clientWidth);
    return () => observer.disconnect();
  }, []);

  // The case is as wide as its fullest shelf, and never narrower than the view.
  // CONTROLS_SLACK keeps clear space at the end of every shelf: the add and
  // options buttons are pinned to the right of the case, and without it a nearly
  // full shelf pushes its last books straight underneath them.
  const caseWidth = useMemo(() => {
    const widest = shelves.reduce((max, shelf) => {
      const width = booksOf(shelf).reduce((total, book) => {
        const design = designs.get(book.id);
        return design ? total + bookWidth(design, Boolean(book.spine?.faceOut)) : total;
      }, 0);
      return Math.max(max, width);
    }, 0);
    return Math.max(viewportWidth, widest + SHELF_PADDING * 2 + CONTROLS_SLACK);
  }, [shelves, booksOf, designs, viewportWidth]);

  const { drag, startDrag, registerRow, justDragged } = useShelfDrag({
    onDrop: onMoveBook,
    touchEnabled: arrangeMode,
  });

  const handleOpen = useCallback(
    (bookId: string) => {
      // The click that ends a drag must not also open the book.
      if (justDragged()) return;
      onOpenBook(bookId);
    },
    [justDragged, onOpenBook]
  );

  const handlePointerDown = useCallback(
    (event: PointerEvent<HTMLButtonElement>, bookId: string, shelfId: string) => {
      startDrag(event, bookId, shelfId);
    },
    [startDrag]
  );

  /**
   * Keyboard equivalents for every drag. Alt+arrows move the focused book —
   * without this the whole arranging feature would be mouse-only.
   */
  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>, bookId: string, shelfId: string) => {
      if (!event.altKey) return;
      const direction = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" }[event.key];
      if (!direction) return;
      event.preventDefault();

      const shelfIndex = shelves.findIndex((shelf) => shelf.id === shelfId);
      if (shelfIndex === -1) return;
      const shelf = shelves[shelfIndex];
      const index = shelf.bookIds.indexOf(bookId);
      const title = books[bookId]?.title ?? "Book";

      if (direction === "left" || direction === "right") {
        const target = direction === "left" ? index - 1 : index + 2;
        if (direction === "left" ? index === 0 : index >= shelf.bookIds.length - 1) return;
        onMoveBook(bookId, shelfId, target);
        setAnnouncement(
          `${title} moved to position ${direction === "left" ? index : index + 2} of ${shelf.bookIds.length} on ${shelf.name}`
        );
      } else {
        const nextShelf = shelves[shelfIndex + (direction === "up" ? -1 : 1)];
        if (!nextShelf) return;
        onMoveBook(bookId, nextShelf.id, nextShelf.bookIds.length);
        setAnnouncement(`${title} moved to ${nextShelf.name}`);
      }

      refocus.current = bookId;
    },
    [books, onMoveBook, shelves]
  );

  // Moving a book across shelves remounts its button, which drops focus.
  useEffect(() => {
    if (!refocus.current) return;
    const id = refocus.current;
    refocus.current = null;
    requestAnimationFrame(() => {
      document.querySelector<HTMLButtonElement>(`[data-book-id="${id}"]`)?.focus();
    });
  }, [shelves]);

  const draggedBook = drag ? books[drag.bookId] : undefined;
  const draggedDesign = draggedBook ? designs.get(draggedBook.id) : undefined;

  return (
    <>
      <div
        ref={scrollerRef}
        className="no-scrollbar overflow-x-auto overflow-y-hidden overscroll-x-contain"
        style={{ perspective: "2400px", perspectiveOrigin: "50% 42%" }}
      >
        <div
          className="relative mx-auto"
          style={{
            width: caseWidth,
            transformStyle: "preserve-3d",
            // Leaves room for the top plank and the depth of the case behind it.
            paddingTop: TOP_THICKNESS,
          }}
        >
          {/* Top plank of the case. */}
          <div
            className="absolute inset-x-0 top-0"
            style={{ height: TOP_THICKNESS, transformStyle: "preserve-3d" }}
          >
            <div
              className="wood absolute"
              style={{ top: "50%", left: "50%", width: "100%", height: TOP_THICKNESS, transform: "translate(-50%, -50%)" }}
            />
            {/* The underside, which is what you actually see from below. */}
            <div
              className="absolute"
              style={{
                top: "50%",
                left: "50%",
                width: "100%",
                height: CASE_DEPTH,
                transform: `translate(-50%, -50%) rotateX(-90deg) translateZ(${TOP_THICKNESS / 2}px)`,
                backgroundColor: "var(--wood-edge)",
                // rotateX(-90deg) swings the top edge forward, so 0% is the
                // front of the case and 100% is the back: darkest deepest in.
                backgroundImage: "linear-gradient(180deg, rgb(0 0 0 / 0.2), rgb(0 0 0 / 0.55))",
              }}
            />
          </div>

          {shelves.map((shelf) => (
            <Shelf
              key={shelf.id}
              shelf={shelf}
              books={booksOf(shelf)}
              designs={designs}
              caseWidth={caseWidth}
              showCovers={showCovers}
              lively={lively}
              arrangeMode={arrangeMode}
              selectedBookId={selectedBookId}
              drag={drag}
              registerRow={registerRow}
              onOpenBook={handleOpen}
              onBookPointerDown={handlePointerDown}
              onBookKeyDown={handleKeyDown}
              onAddBook={onAddBook}
              onShelfMenu={onShelfMenu}
            />
          ))}

          {/*
            The plinth the case stands on. Structural as well as decorative: the
            bottom shelf's board runs flush to the end of the case, so without a
            base its brass name plate is clipped by the container's rounded edge.
          */}
          <div className="relative" style={{ height: PLINTH_HEIGHT, transformStyle: "preserve-3d" }}>
            <div
              className="wood absolute inset-0"
              style={{ filter: "brightness(0.82)" }}
            />
            <div className="absolute inset-x-0 top-0 h-px bg-black/40" />
          </div>

          {/* Side panels, standing in the padding either side of the books. */}
          {(["left", "right"] as const).map((side) => (
            <div
              key={side}
              className="pointer-events-none absolute top-0 bottom-0"
              style={{
                left: side === "left" ? 0 : undefined,
                right: side === "right" ? 0 : undefined,
                width: SIDE_WIDTH,
                transformStyle: "preserve-3d",
              }}
            >
              <div className="wood absolute inset-0" />
              {/* The inner face, running back into the case. */}
              <div
                className="absolute top-0 bottom-0"
                style={{
                  left: "50%",
                  width: CASE_DEPTH,
                  transform: `translateX(-50%) rotateY(${side === "left" ? 90 : -90}deg) translateZ(${SIDE_WIDTH / 2}px)`,
                  backgroundColor: "var(--wood-edge)",
                  backgroundImage: `linear-gradient(${side === "left" ? 90 : 270}deg, rgb(0 0 0 / 0.5), rgb(0 0 0 / 0.12))`,
                }}
              />
            </div>
          ))}
        </div>
      </div>

      {/* The book in hand, following the pointer. */}
      {drag && draggedBook && draggedDesign
        ? createPortal(
            <div
              className="pointer-events-none fixed z-[90]"
              style={{
                left: drag.x - drag.grabX,
                top: drag.y - drag.grabY,
                perspective: "900px",
                filter: "drop-shadow(0 18px 22px rgb(0 0 0 / 0.45))",
              }}
            >
              <div style={{ transformStyle: "preserve-3d", transform: "rotateX(-12deg) rotateZ(2.5deg) scale(1.06)" }}>
                <BookSpine
                  book={draggedBook}
                  design={draggedDesign}
                  faceOut={draggedBook.spine?.faceOut}
                  showCover={showCovers}
                  lively={false}
                />
              </div>
            </div>,
            document.body
          )
        : null}

      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </>
  );
};
