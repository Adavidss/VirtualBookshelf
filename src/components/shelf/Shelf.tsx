import { type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { MoreHorizontal, Plus } from "lucide-react";
import type { Book, Shelf as ShelfModel } from "@/types";
import type { DragState } from "@/lib/useShelfDrag";
import type { SpineDesign } from "@/lib/spine";
import { BookSpine, bookWidth } from "@/components/shelf/BookSpine";
import { cn, pluralize } from "@/lib/utils";

/** How far back the case runs. Deeper than the deepest book, so nothing pokes through. */
export const CASE_DEPTH = 140;
export const BOARD_THICKNESS = 22;
export const SHELF_PADDING = 18;
const HEADROOM = 26;
const MIN_OPENING = 152;

interface ShelfProps {
  shelf: ShelfModel;
  books: Book[];
  designs: Map<string, SpineDesign>;
  caseWidth: number;
  showCovers: boolean;
  lively: boolean;
  arrangeMode: boolean;
  selectedBookId?: string | null;
  drag: DragState | null;
  registerRow: (shelfId: string, element: HTMLDivElement | null) => void;
  onOpenBook: (bookId: string) => void;
  onBookPointerDown: (event: PointerEvent<HTMLButtonElement>, bookId: string, shelfId: string) => void;
  onBookKeyDown: (event: KeyboardEvent<HTMLButtonElement>, bookId: string, shelfId: string) => void;
  onAddBook: (shelfId: string) => void;
  onShelfMenu: (shelfId: string) => void;
}

export const openingHeightFor = (books: Book[], designs: Map<string, SpineDesign>) => {
  const tallest = books.reduce((max, book) => Math.max(max, designs.get(book.id)?.height ?? 0), 0);
  return Math.max(MIN_OPENING, tallest + HEADROOM);
};

export const Shelf = ({
  shelf,
  books,
  designs,
  caseWidth,
  showCovers,
  lively,
  arrangeMode,
  selectedBookId,
  drag,
  registerRow,
  onOpenBook,
  onBookPointerDown,
  onBookKeyDown,
  onAddBook,
  onShelfMenu,
}: ShelfProps) => {
  const opening = openingHeightFor(books, designs);
  const isDropTarget = drag?.targetShelfId === shelf.id;

  // The book being dragged is lifted off the board, so it neither takes up
  // space nor counts towards the lean of the shelf it came from.
  const standing = books.filter((book) => book.id !== drag?.bookId);
  const usedWidth = standing.reduce((total, book) => {
    const design = designs.get(book.id);
    return design ? total + bookWidth(design, Boolean(book.spine?.faceOut)) : total;
  }, 0);
  const freeWidth = caseWidth - SHELF_PADDING * 2 - usedWidth;

  // The last book tips into the gap, the way it does on a shelf that is not
  // full. Under ~34px of slack there is nowhere to fall, so it stays upright.
  const lastLean = freeWidth > 34 && !drag ? Math.min(11, 3 + freeWidth / 40) : 0;

  return (
    <section aria-label={shelf.name} className="relative" style={{ transformStyle: "preserve-3d" }}>
      <div className="relative" style={{ height: opening + BOARD_THICKNESS, transformStyle: "preserve-3d" }}>
        {/* Back panel of the case, at the far end of the recess. */}
        <div
          className="absolute inset-x-0 top-0"
          style={{
            height: opening,
            transform: `translateZ(${-CASE_DEPTH}px)`,
            backgroundColor: "var(--wood-back)",
            backgroundImage:
              "repeating-linear-gradient(90deg, rgb(0 0 0 / 0.14) 0 1px, transparent 1px 7px), linear-gradient(180deg, rgb(0 0 0 / 0.55), transparent 42%, rgb(0 0 0 / 0.25))",
          }}
        />

        {/* The books. Bottom-aligned, because they stand on the board. */}
        <div
          ref={(element) => registerRow(shelf.id, element)}
          data-shelf-id={shelf.id}
          className={cn("absolute flex items-end", arrangeMode && "touch-none")}
          style={{
            left: SHELF_PADDING,
            right: SHELF_PADDING,
            bottom: BOARD_THICKNESS,
            height: opening,
            transformStyle: "preserve-3d",
          }}
        >
          {standing.length === 0 ? (
            <div className="flex h-full w-full items-center justify-center">
              {isDropTarget ? (
                <span className="rounded-lg border-2 border-dashed border-accent/70 bg-accent/10 px-4 py-2.5 text-sm font-medium text-white/90">
                  Drop here
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => onAddBook(shelf.id)}
                  className="press flex items-center gap-2 rounded-xl border border-dashed border-white/25 px-4 py-2.5 text-sm text-white/70 transition-colors hover:border-white/45 hover:text-white/90"
                >
                  <Plus className="size-4" />
                  Add the first book
                </button>
              )}
            </div>
          ) : null}

          {standing.map((book, index) => {
            const design = designs.get(book.id);
            if (!design) return null;
            return (
              <BookSpine
                key={book.id}
                book={book}
                design={design}
                faceOut={book.spine?.faceOut}
                showCover={showCovers}
                lively={lively}
                lean={index === standing.length - 1 ? lastLean : 0}
                selected={selectedBookId === book.id}
                onOpen={() => onOpenBook(book.id)}
                onPointerDown={(event) => onBookPointerDown(event, book.id, shelf.id)}
                onKeyDown={(event) => onBookKeyDown(event, book.id, shelf.id)}
              />
            );
          })}

          {/*
            The insertion line is absolutely positioned rather than inserted into
            the row. A real gap would shift the books whose midpoints decide the
            drop index, and the target would flicker between two slots.
          */}
          {isDropTarget && standing.length > 0 ? (
            <div
              aria-hidden
              className="pointer-events-none absolute bottom-0 rounded-full bg-accent"
              style={{
                left: drag.caretX - 1.5,
                width: 3,
                height: Math.min(opening - 8, 132),
                transform: "translateZ(60px)",
                boxShadow: "0 0 10px 2px color-mix(in oklab, var(--accent) 60%, transparent)",
              }}
            />
          ) : null}
        </div>

        {/* The board the books stand on: a front edge and a top surface. */}
        <div className="absolute inset-x-0 bottom-0" style={{ height: BOARD_THICKNESS, transformStyle: "preserve-3d" }}>
          <div
            className="wood absolute"
            style={
              {
                top: "50%",
                left: "50%",
                width: "100%",
                height: BOARD_THICKNESS,
                transform: "translate(-50%, -50%)",
              } as CSSProperties
            }
          />
          <div
            className="wood-top absolute"
            style={{
              top: "50%",
              left: "50%",
              width: "100%",
              height: CASE_DEPTH,
              transform: `translate(-50%, -50%) rotateX(90deg) translateZ(${BOARD_THICKNESS / 2}px)`,
            }}
          />
        </div>

        {/*
          Brass name plate, screwed to the front edge of the board.

          The z offset is what keeps it readable, not decoration. Shelves below
          the camera show the top surface of their own board, and that surface
          projects up the screen across the front edge. At a 1px offset the
          browser sorted the plate behind it and the bottom shelf's name was
          half-covered; standing the plate properly proud of the board settles
          the order in every position.
        */}
        <div
          className="pointer-events-none absolute bottom-0 flex items-center"
          style={{ left: SHELF_PADDING, height: BOARD_THICKNESS, transform: "translateZ(20px)" }}
        >
          <h2
            className="rounded-[3px] px-2 py-[3px] text-[10px] font-semibold tracking-[0.16em] uppercase"
            style={{
              background: "linear-gradient(180deg, oklch(0.82 0.1 88), oklch(0.68 0.1 84))",
              color: "oklch(0.28 0.04 80)",
              boxShadow: "0 1px 2px rgb(0 0 0 / 0.45), inset 0 1px 0 rgb(255 255 255 / 0.5)",
            }}
          >
            {shelf.name}
          </h2>
          <span className="ml-2 text-[10px] font-medium text-white/45">{pluralize(books.length, "book")}</span>
        </div>

        {/* Shelf controls, held off the board edge so they stay 36px tap targets. */}
        <div
          className="absolute flex items-center gap-1"
          style={{ right: SHELF_PADDING, bottom: BOARD_THICKNESS + 6, transform: "translateZ(2px)" }}
        >
          <button
            type="button"
            onClick={() => onAddBook(shelf.id)}
            aria-label={`Add a book to ${shelf.name}`}
            className="press grid size-9 place-items-center rounded-lg border border-white/15 bg-black/35 text-white/75 backdrop-blur-sm transition-colors hover:bg-black/55 hover:text-white"
          >
            <Plus className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => onShelfMenu(shelf.id)}
            aria-label={`Options for ${shelf.name}`}
            className="press grid size-9 place-items-center rounded-lg border border-white/15 bg-black/35 text-white/75 backdrop-blur-sm transition-colors hover:bg-black/55 hover:text-white"
          >
            <MoreHorizontal className="size-4" />
          </button>
        </div>
      </div>
    </section>
  );
};
