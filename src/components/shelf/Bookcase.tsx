import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import type { Book, ZoomLevel } from "@/types";
import { ZOOM_SCALE } from "@/types";
import type { Section as SectionModel } from "@/lib/sections";
import { designSpine, type SpineDesign } from "@/lib/spine";
import { useShelfDrag } from "@/lib/useShelfDrag";
import { BookSpine } from "@/components/shelf/BookSpine";
import { SIDE_WIDTH, Section, TOP_THICKNESS, caseMetrics, fitScale, scaleDesign } from "@/components/shelf/Section";
import { clamp } from "@/lib/utils";

/** The sticky header, the hint line under the case, and the tab bar below it. */
const HEADER_HEIGHT = 56;
const CHROME_BELOW_CASE = 132;

interface BookcaseProps {
  sections: SectionModel[];
  books: Record<string, Book>;
  zoom: ZoomLevel;
  showCovers: boolean;
  lively: boolean;
  arrangeMode: boolean;
  editable: boolean;
  selectedBookId?: string | null;
  onOpenBook: (bookId: string) => void;
  onAddBook: (sectionId: string) => void;
  onSectionMenu: (sectionId: string) => void;
  onMoveBook: (bookId: string, toSectionId: string, toIndex: number) => void;
}

export const Bookcase = ({
  sections,
  books,
  zoom,
  showCovers,
  lively,
  arrangeMode,
  editable,
  selectedBookId,
  onOpenBook,
  onAddBook,
  onSectionMenu,
  onMoveBook,
}: BookcaseProps) => {
  const frameRef = useRef<HTMLDivElement>(null);
  const [frameWidth, setFrameWidth] = useState(0);
  const [announcement, setAnnouncement] = useState("");
  const refocus = useRef<string | null>(null);

  const [fitHeight, setFitHeight] = useState(0);

  const baseDesigns = useMemo(() => {
    const map = new Map<string, SpineDesign>();
    for (const book of Object.values(books)) map.set(book.id, designSpine(book));
    return map;
  }, [books]);

  // "all" has no fixed scale: solve for the largest one whose whole case still
  // fits the screen. Everything else is a fixed step.
  const scale = useMemo(() => {
    if (zoom !== "all") return ZOOM_SCALE[zoom];
    if (frameWidth <= 0 || fitHeight <= 0) return ZOOM_SCALE.far;
    return fitScale(sections, baseDesigns, frameWidth, fitHeight);
  }, [zoom, frameWidth, fitHeight, sections, baseDesigns]);

  const metrics = useMemo(() => caseMetrics(scale), [scale]);

  const designs = useMemo(() => {
    const map = new Map<string, SpineDesign>();
    for (const [id, design] of baseDesigns) map.set(id, scaleDesign(design, scale));
    return map;
  }, [baseDesigns, scale]);

  useLayoutEffect(() => {
    const element = frameRef.current;
    if (!element) return;

    const measure = () => {
      setFrameWidth(element.clientWidth);
      /*
       * Fit to the screen, not to the gap under the page header. Targeting the
       * space below the header left only ~330px on a phone, and with 16 genre
       * sections the label rails alone ate most of it — the fitter hit its
       * floor and the case overflowed anyway. Sizing to the viewport means the
       * whole case is on screen together once you scroll it into view, which is
       * what "see it all at once" actually asks for.
       */
      setFitHeight(Math.max(220, window.innerHeight - HEADER_HEIGHT - CHROME_BELOW_CASE));
    };

    const observer = new ResizeObserver(measure);
    observer.observe(element);
    measure();
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  // Books wrap to fit rather than running off the side, so the case never
  // scrolls horizontally and the whole library is reachable by scrolling down.
  const availableWidth = Math.max(40, frameWidth - SIDE_WIDTH * 2 - metrics.padding * 2);

  const { drag, startDrag, registerRow, justDragged } = useShelfDrag({
    onDrop: onMoveBook,
    touchEnabled: arrangeMode,
    enabled: editable,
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
    (event: PointerEvent<HTMLButtonElement>, bookId: string, sectionId: string) => {
      startDrag(event, bookId, sectionId);
    },
    [startDrag]
  );

  /**
   * Keyboard equivalents for every drag. Alt+arrows move the focused book —
   * without this the whole arranging feature would be pointer-only.
   */
  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>, bookId: string, sectionId: string) => {
      if (!editable || !event.altKey) return;
      const direction = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" }[event.key];
      if (!direction) return;
      event.preventDefault();

      const sectionIndex = sections.findIndex((section) => section.id === sectionId);
      if (sectionIndex === -1) return;
      const section = sections[sectionIndex];
      const index = section.books.findIndex((book) => book.id === bookId);
      if (index === -1) return;
      const title = books[bookId]?.title ?? "Book";

      if (direction === "left" || direction === "right") {
        const to = clamp(index + (direction === "left" ? -1 : 1), 0, section.books.length - 1);
        if (to === index) return;
        onMoveBook(bookId, sectionId, to);
        setAnnouncement(`${title} moved to position ${to + 1} of ${section.books.length} on ${section.name}`);
      } else {
        const next = sections[sectionIndex + (direction === "up" ? -1 : 1)];
        if (!next?.editable) return;
        onMoveBook(bookId, next.id, next.books.length);
        setAnnouncement(`${title} moved to ${next.name}`);
      }

      refocus.current = bookId;
    },
    [books, editable, onMoveBook, sections]
  );

  // Moving a book across sections remounts its button, which drops focus.
  useEffect(() => {
    if (!refocus.current) return;
    const id = refocus.current;
    refocus.current = null;
    requestAnimationFrame(() => {
      document.querySelector<HTMLButtonElement>(`[data-book-id="${id}"]`)?.focus();
    });
  }, [sections]);

  const draggedBook = drag ? books[drag.bookId] : undefined;
  const draggedDesign = draggedBook ? designs.get(draggedBook.id) : undefined;

  return (
    <>
      <div
        ref={frameRef}
        className="relative overflow-hidden"
        style={{
          perspective: `${Math.round(2400 * Math.max(scale, 0.55))}px`,
          perspectiveOrigin: "50% 42%",
          // The inside of the case. Sections do not tile the frame edge to edge
          // — the label rails and the gaps between rows leave slivers — and
          // without this the page shows through them. In dark mode that passed
          // for shadow; against a cream page it was a white frame round the books.
          backgroundColor: "var(--wood-back)",
        }}
      >
        <div className="relative" style={{ transformStyle: "preserve-3d", paddingTop: TOP_THICKNESS }}>
          {/* Top plank of the case. */}
          <div className="absolute inset-x-0 top-0" style={{ height: TOP_THICKNESS, transformStyle: "preserve-3d" }}>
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
                height: metrics.depth,
                transform: `translate(-50%, -50%) rotateX(-90deg) translateZ(${TOP_THICKNESS / 2}px)`,
                backgroundColor: "var(--wood-edge)",
                // rotateX(-90deg) swings the top edge forward, so 0% is the
                // front of the case and 100% is the back: darkest deepest in.
                backgroundImage: "linear-gradient(180deg, rgb(0 0 0 / 0.2), rgb(0 0 0 / 0.55))",
              }}
            />
          </div>

          <div style={{ marginLeft: SIDE_WIDTH, marginRight: SIDE_WIDTH, transformStyle: "preserve-3d" }}>
            {sections.map((section) => (
              <Section
                key={section.id}
                section={section}
                designs={designs}
                metrics={metrics}
                availableWidth={availableWidth}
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
                onSectionMenu={onSectionMenu}
              />
            ))}
          </div>

          {/* Side panels, standing either side of the books. */}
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
                  width: metrics.depth,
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
                  lift={metrics.lift}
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
