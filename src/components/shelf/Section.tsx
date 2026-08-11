import { type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { MoreHorizontal, Plus } from "lucide-react";
import type { Book } from "@/types";
import type { Section as SectionModel } from "@/lib/sections";
import type { DragState } from "@/lib/useShelfDrag";
import type { SpineDesign } from "@/lib/spine";
import { BookSpine, bookWidth } from "@/components/shelf/BookSpine";
import { cn, pluralize } from "@/lib/utils";

export interface CaseMetrics {
  scale: number;
  board: number;
  depth: number;
  padding: number;
  headroom: number;
  lift: number;
}

/**
 * The case is drawn in real pixels rather than scaled with a CSS transform,
 * because `transform: scale()` on the perspective child would distort the
 * projection and blur the type. Every dimension is therefore derived here and
 * the floors keep the furniture from collapsing at the smallest zoom.
 */
export const caseMetrics = (scale: number): CaseMetrics => ({
  scale,
  board: Math.max(5, Math.round(22 * scale)),
  depth: Math.max(30, Math.round(140 * scale)),
  padding: Math.max(7, Math.round(18 * scale)),
  headroom: Math.max(5, Math.round(26 * scale)),
  lift: Math.max(5, Math.round(22 * scale)),
});

/** Greedy line-break over the books: fill a row, then start the next. */
export const packRows = <T,>(items: T[], widthOf: (item: T) => number, maxWidth: number): T[][] => {
  const rows: T[][] = [];
  let current: T[] = [];
  let used = 0;

  for (const item of items) {
    const width = widthOf(item);
    if (current.length > 0 && used + width > maxWidth) {
      rows.push(current);
      current = [];
      used = 0;
    }
    current.push(item);
    used += width;
  }

  if (current.length > 0 || rows.length === 0) rows.push(current);
  return rows;
};

interface SectionProps {
  section: SectionModel;
  designs: Map<string, SpineDesign>;
  metrics: CaseMetrics;
  availableWidth: number;
  showCovers: boolean;
  lively: boolean;
  arrangeMode: boolean;
  selectedBookId?: string | null;
  drag: DragState | null;
  registerRow: (key: string, element: HTMLDivElement | null) => void;
  onOpenBook: (bookId: string) => void;
  onBookPointerDown: (event: PointerEvent<HTMLButtonElement>, bookId: string, sectionId: string) => void;
  onBookKeyDown: (event: KeyboardEvent<HTMLButtonElement>, bookId: string, sectionId: string) => void;
  onAddBook: (sectionId: string) => void;
  onSectionMenu: (sectionId: string) => void;
}

export const Section = ({
  section,
  designs,
  metrics,
  availableWidth,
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
  onSectionMenu,
}: SectionProps) => {
  const widthOf = (book: Book) => {
    const design = designs.get(book.id);
    return design ? bookWidth(design, Boolean(book.spine?.faceOut)) : 0;
  };

  // A book being dragged is in the air, so it neither occupies a slot nor
  // affects how the rest of the shelf packs.
  const standing = section.books.filter((book) => book.id !== drag?.bookId);
  const rows = packRows(standing, widthOf, Math.max(40, availableWidth));

  let cursor = 0;
  const rowStarts = rows.map((row) => {
    const start = cursor;
    cursor += row.length;
    return start;
  });

  return (
    <section aria-label={section.name} style={{ transformStyle: "preserve-3d" }}>
      {/* Label rail across the case. */}
      <div
        className="relative flex items-center gap-2 border-y border-black/25 bg-black/25 py-1.5"
        style={{ paddingLeft: metrics.padding, paddingRight: metrics.padding }}
      >
        <h2
          className="rounded-[3px] px-2 py-[3px] text-[10px] font-semibold tracking-[0.16em] uppercase"
          style={{
            background: "linear-gradient(180deg, oklch(0.82 0.1 88), oklch(0.68 0.1 84))",
            color: "oklch(0.28 0.04 80)",
            boxShadow: "0 1px 2px rgb(0 0 0 / 0.45), inset 0 1px 0 rgb(255 255 255 / 0.5)",
          }}
        >
          {section.name}
        </h2>
        <span className="text-[10px] font-medium text-white/45">{pluralize(section.books.length, "book")}</span>

        {section.editable ? (
          <div className="ml-auto flex items-center gap-1">
            <button
              type="button"
              onClick={() => onAddBook(section.id)}
              aria-label={`Add a book to ${section.name}`}
              className="press grid size-8 place-items-center rounded-md border border-white/15 bg-black/35 text-white/75 transition-colors hover:bg-black/55 hover:text-white"
            >
              <Plus className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => onSectionMenu(section.id)}
              aria-label={`Options for ${section.name}`}
              className="press grid size-8 place-items-center rounded-md border border-white/15 bg-black/35 text-white/75 transition-colors hover:bg-black/55 hover:text-white"
            >
              <MoreHorizontal className="size-4" />
            </button>
          </div>
        ) : null}
      </div>

      {standing.length === 0 && !drag ? (
        <div className="flex items-center justify-center py-6">
          {section.editable ? (
            <button
              type="button"
              onClick={() => onAddBook(section.id)}
              className="press flex items-center gap-2 rounded-xl border border-dashed border-white/25 px-4 py-2.5 text-sm text-white/70 transition-colors hover:border-white/45 hover:text-white/90"
            >
              <Plus className="size-4" />
              Add the first book
            </button>
          ) : (
            <p className="text-sm text-white/45">Nothing here yet.</p>
          )}
        </div>
      ) : null}

      {rows.map((row, rowIndex) => (
        <Row
          key={rowIndex}
          books={row}
          rowKey={`${section.id}::${rowIndex}`}
          sectionId={section.id}
          droppable={section.editable}
          rowStart={rowStarts[rowIndex]}
          isLastRow={rowIndex === rows.length - 1}
          designs={designs}
          metrics={metrics}
          availableWidth={availableWidth}
          showCovers={showCovers}
          lively={lively}
          arrangeMode={arrangeMode}
          selectedBookId={selectedBookId}
          drag={drag}
          registerRow={registerRow}
          onOpenBook={onOpenBook}
          onBookPointerDown={onBookPointerDown}
          onBookKeyDown={onBookKeyDown}
        />
      ))}
    </section>
  );
};

interface RowProps extends Omit<SectionProps, "section" | "onAddBook" | "onSectionMenu"> {
  books: Book[];
  rowKey: string;
  sectionId: string;
  droppable: boolean;
  rowStart: number;
  isLastRow: boolean;
}

const Row = ({
  books,
  rowKey,
  sectionId,
  droppable,
  rowStart,
  isLastRow,
  designs,
  metrics,
  availableWidth,
  showCovers,
  lively,
  arrangeMode,
  selectedBookId,
  drag,
  registerRow,
  onOpenBook,
  onBookPointerDown,
  onBookKeyDown,
}: RowProps) => {
  if (books.length === 0) return null;

  const tallest = books.reduce((max, book) => Math.max(max, designs.get(book.id)?.height ?? 0), 0);
  const opening = Math.max(Math.round(46 * metrics.scale) + metrics.headroom, tallest + metrics.headroom);

  const used = books.reduce((total, book) => {
    const design = designs.get(book.id);
    return design ? total + bookWidth(design, Boolean(book.spine?.faceOut)) : total;
  }, 0);
  const free = availableWidth - used;

  // Only a part-filled row has anywhere to lean into, which in a packed section
  // means the last row and nothing above it.
  const lean = isLastRow && free > 34 * metrics.scale && !drag ? Math.min(11, 3 + free / (40 * metrics.scale)) : 0;

  const isDropTarget = drag?.targetShelfId === rowKey;

  return (
    <div className="relative" style={{ height: opening + metrics.board, transformStyle: "preserve-3d" }}>
      <div
        className="absolute inset-x-0 top-0"
        style={{
          height: opening,
          transform: `translateZ(${-metrics.depth}px)`,
          backgroundColor: "var(--wood-back)",
          backgroundImage:
            "repeating-linear-gradient(90deg, rgb(0 0 0 / 0.14) 0 1px, transparent 1px 7px), linear-gradient(180deg, rgb(0 0 0 / 0.55), transparent 42%, rgb(0 0 0 / 0.25))",
        }}
      />

      <div
        ref={(element) => registerRow(rowKey, element)}
        // Only editable sections advertise themselves as drop targets; the drag
        // hook looks for this attribute, so a status or genre view simply has
        // nowhere to drop.
        data-shelf-id={droppable ? rowKey : undefined}
        data-row-start={rowStart}
        data-section-id={sectionId}
        className={cn("absolute flex items-end", arrangeMode && "arranging")}
        style={{
          left: metrics.padding,
          right: metrics.padding,
          bottom: metrics.board,
          height: opening,
          transformStyle: "preserve-3d",
        }}
      >
        {books.map((book, index) => {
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
              lift={metrics.lift}
              lean={index === books.length - 1 ? lean : 0}
              selected={selectedBookId === book.id}
              onOpen={() => onOpenBook(book.id)}
              onPointerDown={(event) => onBookPointerDown(event, book.id, sectionId)}
              onKeyDown={(event) => onBookKeyDown(event, book.id, sectionId)}
            />
          );
        })}

        {isDropTarget ? (
          <div
            aria-hidden
            className="pointer-events-none absolute bottom-0 rounded-full bg-accent"
            style={{
              left: drag.caretX - 1.5,
              width: 3,
              height: Math.min(opening - 6, 132),
              transform: "translateZ(60px)",
              boxShadow: "0 0 10px 2px color-mix(in oklab, var(--accent) 60%, transparent)",
            }}
          />
        ) : null}
      </div>

      <div className="absolute inset-x-0 bottom-0" style={{ height: metrics.board, transformStyle: "preserve-3d" }}>
        <div
          className="wood absolute"
          style={
            {
              top: "50%",
              left: "50%",
              width: "100%",
              height: metrics.board,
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
            height: metrics.depth,
            transform: `translate(-50%, -50%) rotateX(90deg) translateZ(${metrics.board / 2}px)`,
          }}
        />
      </div>
    </div>
  );
};
