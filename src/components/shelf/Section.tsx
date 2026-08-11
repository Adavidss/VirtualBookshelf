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

export const SIDE_WIDTH = 16;
export const TOP_THICKNESS = 20;

/** Below this the rails shrink to a sliver and drop their controls. */
export const COMPACT_RAIL_BELOW = 0.16;
const RAIL_FULL = 32;
const RAIL_COMPACT = 16;

export const railHeight = (scale: number) => (scale < COMPACT_RAIL_BELOW ? RAIL_COMPACT : RAIL_FULL);

/**
 * The case is drawn in real pixels rather than scaled with a CSS transform,
 * because `transform: scale()` on the perspective child would distort the
 * projection and blur the type. Every dimension is therefore derived here.
 *
 * The floors are small on purpose. Anything larger stops the case shrinking
 * once the scale drops far enough, which silently caps how much of a library
 * the "all" view can ever fit — the furniture would keep its size while only
 * the books got smaller.
 */
export const caseMetrics = (scale: number): CaseMetrics => ({
  scale,
  board: Math.max(2, Math.round(22 * scale)),
  depth: Math.max(10, Math.round(140 * scale)),
  padding: Math.max(3, Math.round(18 * scale)),
  headroom: Math.max(2, Math.round(26 * scale)),
  lift: Math.max(5, Math.round(22 * scale)),
});

/** Scales a spine's geometry without touching the palette or the treatment. */
export const scaleDesign = (design: SpineDesign, scale: number): SpineDesign => {
  if (scale === 1) return design;
  const thickness = Math.max(2, Math.round(design.thickness * scale));
  return {
    ...design,
    thickness,
    height: Math.max(8, Math.round(design.height * scale)),
    narrow: thickness < 24,
    hairline: thickness < 18,
  };
};

/** Shared by the renderer and the fitter, so a measured row is a real row. */
export const rowOpening = (tallest: number, metrics: CaseMetrics) =>
  Math.max(Math.round(46 * metrics.scale) + metrics.headroom, tallest + metrics.headroom);

const availableWidthFor = (frameWidth: number, metrics: CaseMetrics) =>
  Math.max(20, frameWidth - SIDE_WIDTH * 2 - metrics.padding * 2);

/**
 * How tall the whole case would be at a given scale. Simulates the same greedy
 * packing the renderer does rather than estimating from an average width, which
 * is what lets the fitter below be exact instead of approximately right.
 */
export const measureCaseHeight = (
  sections: { books: Book[] }[],
  baseDesigns: Map<string, SpineDesign>,
  scale: number,
  frameWidth: number
) => {
  const metrics = caseMetrics(scale);
  const available = availableWidthFor(frameWidth, metrics);
  const rail = railHeight(scale);
  let total = TOP_THICKNESS;

  for (const section of sections) {
    total += rail;
    let used = 0;
    let tallest = 0;
    let placed = 0;

    for (const book of section.books) {
      const base = baseDesigns.get(book.id);
      if (!base) continue;
      const design = scaleDesign(base, scale);
      const width = bookWidth(design, Boolean(book.spine?.faceOut));
      if (used > 0 && used + width > available) {
        total += rowOpening(tallest, metrics) + metrics.board;
        used = 0;
        tallest = 0;
      }
      used += width;
      tallest = Math.max(tallest, design.height);
      placed += 1;
    }

    if (used > 0) total += rowOpening(tallest, metrics) + metrics.board;
    else if (placed === 0) total += 48;
  }

  return total;
};

const MIN_FIT_SCALE = 0.05;

/**
 * The largest scale at which the whole case fits `targetHeight`. Binary search
 * rather than algebra: row count is a step function of the scale, so the height
 * curve has corners that a closed-form solution would sit on the wrong side of.
 */
export const fitScale = (
  sections: { books: Book[] }[],
  baseDesigns: Map<string, SpineDesign>,
  frameWidth: number,
  targetHeight: number
) => {
  if (frameWidth <= 0 || targetHeight <= 0) return MIN_FIT_SCALE;
  if (measureCaseHeight(sections, baseDesigns, 1, frameWidth) <= targetHeight) return 1;

  let low = MIN_FIT_SCALE;
  let high = 1;
  for (let i = 0; i < 22; i += 1) {
    const mid = (low + high) / 2;
    if (measureCaseHeight(sections, baseDesigns, mid, frameWidth) <= targetHeight) low = mid;
    else high = mid;
  }
  return low;
};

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
  const rows = packRows(standing, widthOf, Math.max(20, availableWidth));
  const compact = metrics.scale < COMPACT_RAIL_BELOW;

  let cursor = 0;
  const rowStarts = rows.map((row) => {
    const start = cursor;
    cursor += row.length;
    return start;
  });

  return (
    <section aria-label={section.name} style={{ transformStyle: "preserve-3d" }}>
      {/* Label rail across the case. Compact once the case is small enough that
          a full-height rail would cost more room than the books it labels. */}
      <div
        className={cn(
          "relative flex items-center gap-2 border-y border-black/25 bg-black/25",
          compact ? "py-0.5" : "py-1.5"
        )}
        style={{ paddingLeft: metrics.padding, paddingRight: metrics.padding, height: railHeight(metrics.scale) }}
      >
        <h2
          className={cn(
            "rounded-[3px] font-semibold tracking-[0.16em] uppercase",
            compact ? "px-1 py-0 text-[7px]" : "px-2 py-[3px] text-[10px]"
          )}
          style={{
            background: "linear-gradient(180deg, oklch(0.82 0.1 88), oklch(0.68 0.1 84))",
            color: "oklch(0.28 0.04 80)",
            boxShadow: "0 1px 2px rgb(0 0 0 / 0.45), inset 0 1px 0 rgb(255 255 255 / 0.5)",
          }}
        >
          {section.name}
        </h2>
        <span className={cn("font-medium text-white/45", compact ? "text-[7px]" : "text-[10px]")}>
          {pluralize(section.books.length, "book")}
        </span>

        {section.editable && !compact ? (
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
  const opening = rowOpening(tallest, metrics);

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
