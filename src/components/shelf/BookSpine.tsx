import { memo, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import type { Book } from "@/types";
import { coverUrl } from "@/lib/openLibrary";
import { fitSpineText, textureLayer, type SpineDesign } from "@/lib/spine";
import { clamp, cn } from "@/lib/utils";

/**
 * One book, built out of three CSS 3D faces.
 *
 * Geometry: the box is centred on its own origin, and every face is placed with
 * `translate(-50%,-50%) <rotate> translateZ(half)` — the standard cube
 * construction. The whole box is then pushed back by half its depth so the
 * FRONT face lands exactly on z = 0, which is what lets books sit flush against
 * the front plane of the shelf regardless of how deep they are.
 *
 * Only three faces are ever built: the one facing out, the top (visible because
 * the camera sits above the middle of the case, and more so when a book tips
 * out), and one side. The back and fore-edge can never be seen, so they are not
 * in the DOM — with a hundred books on screen that is three hundred nodes saved.
 */

/**
 * Depth and cover width are proportions of the book's height, never absolute
 * pixels. Fixed bounds here were sized for the near view, and at the far zoom
 * they left every book 92px deep but only 43px tall — the page blocks then
 * projected up over the boards as a row of white spikes.
 */
export const bookDepth = (design: SpineDesign, faceOut: boolean) =>
  faceOut ? design.thickness : Math.max(10, Math.round(design.height * 0.66));

export const bookWidth = (design: SpineDesign, faceOut: boolean) =>
  faceOut ? Math.max(12, Math.round(design.height * 0.64)) : design.thickness;

/**
 * Backfaces stay visible on purpose. Shelves above the camera are seen from
 * below, and the top face viewed from behind is what reads as the underside of
 * the book — hiding it would punch a hole through every book on a high shelf.
 */
const face: CSSProperties = {
  position: "absolute",
  top: "50%",
  left: "50%",
  transformStyle: "preserve-3d",
};

interface BookSpineProps {
  book: Book;
  design: SpineDesign;
  faceOut?: boolean;
  showCover?: boolean;
  lively?: boolean;
  /** Degrees of lean into the gap at the end of a loose shelf. */
  lean?: number;
  /** How far the book tips out of the case on hover, scaled with the zoom. */
  lift?: number;
  selected?: boolean;
  dragging?: boolean;
  onOpen?: () => void;
  onPointerDown?: (event: PointerEvent<HTMLButtonElement>) => void;
  onKeyDown?: (event: KeyboardEvent<HTMLButtonElement>) => void;
}

const SpineArt = ({ book, design }: { book: Book; design: SpineDesign }) => {
  // Seen from across the room the binding is a colour and nothing else. Bailing
  // out here is also what keeps a 300-book case cheap to render: no text, no
  // bands, no nodes at all inside the spine face.
  if (design.thickness < 9) return null;

  const { title, author, fontSize, showAuthor } = fitSpineText(book, design);
  const serif = !design.uppercase;

  const text: CSSProperties = {
    writingMode: "vertical-rl",
    fontSize,
    fontWeight: design.fontWeight,
    letterSpacing: `${design.tracking}em`,
    color: design.ink,
    fontFamily: serif ? "var(--font-display)" : "var(--font-sans)",
    textTransform: design.uppercase ? "uppercase" : "none",
    whiteSpace: "nowrap",
    // The fit is estimated from character counts, so this is the guarantee:
    // a title can never spill past its own binding onto its neighbours.
    maxHeight: "100%",
    overflow: "hidden",
    textOverflow: "ellipsis",
  };

  // Too narrow for type — the binding is drawn, but nothing is set on it.
  if (design.hairline) {
    return (
      <div className="flex h-full flex-col justify-between py-2">
        <div style={{ height: 2, background: design.accent, opacity: 0.75 }} />
        <div style={{ height: 2, background: design.accent, opacity: 0.75 }} />
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col items-center py-2">
      {/* Head of the spine */}
      {design.style === "banded" ? (
        <div className="w-full shrink-0" style={{ height: "13%", background: design.accent, opacity: 0.9 }} />
      ) : null}
      {design.style === "ruled" || design.style === "crest" ? (
        <div className="w-full shrink-0 px-1">
          <div style={{ height: 1.5, background: design.accent, opacity: 0.85 }} />
        </div>
      ) : null}
      {design.style === "crest" ? (
        <div
          className="mt-2 shrink-0 rotate-45"
          style={{
            width: Math.max(4, design.thickness * 0.26),
            height: Math.max(4, design.thickness * 0.26),
            border: `1.5px solid ${design.accent}`,
          }}
        />
      ) : null}

      {/* Title */}
      <div
        className={cn(
          "flex min-h-0 flex-1 items-center justify-center overflow-hidden",
          design.style === "label" && "my-2 w-full"
        )}
        style={
          design.style === "label"
            ? {
                background: `color-mix(in oklab, ${design.ink} 12%, ${design.base})`,
                borderTop: `1px solid ${design.accent}`,
                borderBottom: `1px solid ${design.accent}`,
                padding: "6px 0",
              }
            : undefined
        }
      >
        <span style={text}>{title}</span>
      </div>

      {/* Foot of the spine */}
      {design.style === "blocked" ? (
        <div
          className="flex w-full shrink-0 items-center justify-center"
          style={{ height: "26%", background: design.accent }}
        >
          {author && !design.narrow ? (
            <span
              style={{
                ...text,
                color: `color-mix(in oklab, ${design.base} 82%, black)`,
                fontSize: fontSize * 0.82,
              }}
            >
              {author}
            </span>
          ) : null}
        </div>
      ) : null}

      {design.style === "banded" ? (
        <div className="w-full shrink-0" style={{ height: "13%", background: design.accent, opacity: 0.9 }} />
      ) : null}

      {(design.style === "ruled" || design.style === "crest") && (
        <div className="w-full shrink-0 px-1">
          <div style={{ height: 1.5, background: design.accent, opacity: 0.85 }} />
        </div>
      )}

      {design.style !== "blocked" && showAuthor ? (
        <span className="mt-1.5 shrink-0" style={{ ...text, fontSize: fontSize * 0.78, opacity: 0.75 }}>
          {author}
        </span>
      ) : null}
    </div>
  );
};

const CoverArt = ({ book, design, showCover }: { book: Book; design: SpineDesign; showCover: boolean }) => {
  const [failed, setFailed] = useState(false);
  const author = book.authors[0];

  if (showCover && book.coverId && !failed) {
    return (
      <img
        src={coverUrl(book.coverId, "L")}
        alt=""
        loading="lazy"
        onError={() => setFailed(true)}
        className="size-full object-cover"
      />
    );
  }

  // No cover on file: draw one from the same palette as the spine rather than
  // leaving a hole or borrowing a photo that is not this book's.
  return (
    <div className="flex size-full flex-col justify-between p-3 text-center" style={{ background: design.base }}>
      <div style={{ height: 2, background: design.accent }} />
      <div className="flex min-h-0 flex-1 flex-col justify-center gap-1.5 py-2">
        <span
          className="line-clamp-4 font-display leading-tight"
          style={{ color: design.ink, fontSize: clamp(design.height * 0.075, 9, 14) }}
        >
          {book.title}
        </span>
        {author ? (
          <span
            className="line-clamp-2 leading-tight"
            style={{ color: design.ink, opacity: 0.72, fontSize: clamp(design.height * 0.055, 7.5, 10) }}
          >
            {author}
          </span>
        ) : null}
      </div>
      <div style={{ height: 2, background: design.accent }} />
    </div>
  );
};

export const BookSpine = memo(
  ({
    book,
    design,
    faceOut = false,
    showCover = true,
    lively = true,
    lean = 0,
    lift = 22,
    selected = false,
    dragging = false,
    onOpen,
    onPointerDown,
    onKeyDown,
  }: BookSpineProps) => {
    const width = bookWidth(design, faceOut);
    const depth = bookDepth(design, faceOut);
    const { height } = design;

    const label = `${book.title}${book.authors.length ? `, ${book.authors[0]}` : ""}`;

    return (
      <button
        type="button"
        aria-label={label}
        title={label}
        onClick={onOpen}
        onPointerDown={onPointerDown}
        onKeyDown={onKeyDown}
        data-book-id={book.id}
        className={cn(
          "book relative block shrink-0 cursor-grab overflow-visible p-0",
          "transition-[transform,filter] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
          lively && "book-lively",
          dragging && "pointer-events-none opacity-25"
        )}
        style={{
          width,
          height,
          transformStyle: "preserve-3d",
          // A leaning book pivots on the bottom corner it is actually resting
          // on. Pivoting on the centre would sink its lower corner through the
          // board it is standing on.
          transformOrigin: lean ? "bottom right" : "bottom center",
          transform: lean ? `rotate(${lean}deg)` : undefined,
          filter: selected ? "brightness(1.12)" : undefined,
          // Later books overlap earlier ones, so a leaning book rests ON its
          // neighbour rather than being clipped behind it.
          zIndex: selected ? 5 : undefined,
        }}
      >
        {/* The box, pushed back so its front face sits on z = 0. */}
        <div
          className="book-box"
          style={
            {
              position: "relative",
              width: "100%",
              height: "100%",
              transformStyle: "preserve-3d",
              transformOrigin: "bottom center",
              "--book-back": `${-depth / 2}px`,
              "--book-lift": `${lift}px`,
            } as CSSProperties
          }
        >
          {/* Front face — the spine, or the cover when turned face-out. */}
          <div
            style={{
              ...face,
              width,
              height,
              transform: `translate(-50%, -50%) translateZ(${depth / 2}px)`,
              background: design.base,
              backgroundImage: textureLayer(design),
              // Edges darken where the neighbouring books press against them.
              boxShadow:
                "inset 2px 0 5px -3px rgb(0 0 0 / 0.55), inset -2px 0 5px -3px rgb(0 0 0 / 0.55), inset 0 -8px 10px -8px rgb(0 0 0 / 0.5)",
              overflow: "hidden",
            }}
          >
            {faceOut ? (
              <CoverArt book={book} design={design} showCover={showCover} />
            ) : (
              <SpineArt book={book} design={design} />
            )}
          </div>

          {/* Top face — the page block seen from above. */}
          <div
            style={{
              ...face,
              width,
              height: depth,
              transform: `translate(-50%, -50%) rotateX(90deg) translateZ(${height / 2}px)`,
              background: design.paper,
              backgroundImage:
                "repeating-linear-gradient(90deg, rgb(0 0 0 / 0.16) 0 0.5px, transparent 0.5px 2.5px), linear-gradient(180deg, rgb(0 0 0 / 0.22), transparent 45%)",
            }}
          />

          {/* Right face — the board edge, seen when the book tips or turns. */}
          <div
            style={{
              ...face,
              width: depth,
              height,
              transform: `translate(-50%, -50%) rotateY(90deg) translateZ(${width / 2}px)`,
              background: faceOut ? design.base : design.paper,
              backgroundImage: faceOut
                ? textureLayer(design)
                : "repeating-linear-gradient(180deg, rgb(0 0 0 / 0.14) 0 0.5px, transparent 0.5px 2.5px)",
              boxShadow: "inset 6px 0 12px -8px rgb(0 0 0 / 0.6)",
            }}
          />
        </div>
      </button>
    );
  }
);

BookSpine.displayName = "BookSpine";
