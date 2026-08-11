import { memo, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import type { Book } from "@/types";
import { coverUrl } from "@/lib/openLibrary";
import { decorFill, fitSpineText, spineSurface, type SpineDesign } from "@/lib/spine";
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

/** A stamped rule. Inset from the edges, because a spine's decoration is. */
const Rule = ({ design, weight = 1.5, inset = "12%" }: { design: SpineDesign; weight?: number; inset?: string }) => (
  <div className="w-full shrink-0" style={{ paddingLeft: inset, paddingRight: inset }}>
    <div style={{ height: weight, background: decorFill(design), borderRadius: weight / 2 }} />
  </div>
);

/**
 * A small stamped device. Kept abstract on purpose — a spine ornament is
 * decoration, but a volume number or a publisher's name would be a claim about
 * the book, and this app does not invent those.
 */
const Ornament = ({ design, size }: { design: SpineDesign; size: number }) => {
  const fill = decorFill(design);
  const stroke = Math.max(1, Math.round(size * 0.14));

  // Outlines are drawn as a filled shape with a smaller shape of the binding
  // colour on top. `border-image` cannot take a plain colour and `mask-image`
  // is patchy, and both fail by rendering nothing at all — which on a 10px
  // ornament is impossible to notice in review.
  const inner: CSSProperties = {
    position: "absolute",
    inset: stroke,
    background: design.base,
  };

  switch (design.ornament) {
    case "ring":
      return (
        <div className="relative shrink-0 rounded-full" style={{ width: size, height: size, background: fill }}>
          <div style={{ ...inner, borderRadius: "50%" }} />
        </div>
      );
    case "dots":
      return (
        <div className="flex shrink-0 flex-col items-center" style={{ gap: Math.max(1, size * 0.22) }}>
          {[0, 1, 2].map((index) => (
            <div key={index} style={{ width: size * 0.34, height: size * 0.34, borderRadius: "50%", background: fill }} />
          ))}
        </div>
      );
    case "lozenge":
      return <div className="shrink-0 rotate-45" style={{ width: size * 0.8, height: size * 0.8, background: fill }} />;
    case "diamond":
    default:
      return (
        <div className="relative shrink-0 rotate-45" style={{ width: size, height: size, background: fill }}>
          <div style={inner} />
        </div>
      );
  }
};

/** The raised bands of a sewn binding, running across the spine. */
const Hubs = ({ design }: { design: SpineDesign }) => {
  const band = Math.max(3, Math.round(design.height * 0.035));
  return (
    <>
      {[0.14, 0.86].map((position) => (
        <div
          key={position}
          className="pointer-events-none absolute inset-x-0"
          style={{
            top: `${position * 100}%`,
            height: band,
            transform: "translateY(-50%)",
            background: `linear-gradient(180deg, rgb(255 255 255 / 0.22), rgb(0 0 0 / 0.1) 45%, rgb(0 0 0 / 0.42))`,
            boxShadow: "0 1px 0 rgb(255 255 255 / 0.12), 0 -1px 2px rgb(0 0 0 / 0.35)",
          }}
        />
      ))}
    </>
  );
};

const SpineArt = ({ book, design }: { book: Book; design: SpineDesign }) => {
  // Seen from across the room the binding is a colour and nothing else. Bailing
  // out here is also what keeps a 300-book case cheap to render: no text, no
  // bands, no nodes at all inside the spine face.
  if (design.thickness < 9) return null;

  const { title, author, fontSize, showAuthor } = fitSpineText(book, design);
  const serif = !design.uppercase;
  const ornamentSize = Math.max(4, Math.min(design.thickness * 0.3, 11));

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

  // Too narrow for type — the binding is finished, but nothing is set on it.
  if (design.hairline) {
    return (
      <div className="flex h-full flex-col justify-between py-2">
        <Rule design={design} weight={1.5} inset="18%" />
        <Rule design={design} weight={1.5} inset="18%" />
      </div>
    );
  }

  const { style } = design;
  // Stamped type sits slightly into the binding.
  const stamped: CSSProperties = { ...text, textShadow: `0 1px 0 rgb(0 0 0 / ${design.gilt ? 0.5 : 0.25})` };

  const titlePanel: CSSProperties | undefined =
    style === "label"
      ? {
          background: `color-mix(in oklab, ${design.ink} 12%, ${design.base})`,
          borderTop: `1px solid ${design.accent}`,
          borderBottom: `1px solid ${design.accent}`,
          padding: "6px 0",
        }
      : style === "morocco"
        ? {
            // A contrasting leather label, glued on and tooled with a border.
            background: `color-mix(in oklab, black 34%, ${design.base})`,
            outline: `1px solid ${design.accent}`,
            outlineOffset: -3,
            borderRadius: 2,
            padding: "8px 0",
            boxShadow: "inset 0 1px 3px rgb(0 0 0 / 0.45)",
          }
        : style === "triband"
          ? { background: `color-mix(in oklab, white 82%, ${design.base})`, padding: "6px 0" }
          : undefined;

  const titleInk = style === "triband" ? "oklch(0.25 0.03 80)" : design.ink;

  return (
    <div className="relative flex h-full flex-col items-center py-2">
      {style === "hubs" ? <Hubs design={design} /> : null}

      {/* Head of the spine */}
      {style === "banded" || style === "triband" ? (
        <div
          className="w-full shrink-0"
          style={{ height: style === "triband" ? "16%" : "13%", background: design.accent, opacity: 0.92 }}
        />
      ) : null}
      {style === "ruled" || style === "crest" || style === "morocco" ? <Rule design={design} /> : null}
      {style === "deco" ? (
        <div className="flex w-full shrink-0 flex-col items-center gap-[2px] px-[15%]">
          <div style={{ height: 2, width: "100%", background: decorFill(design) }} />
          <div style={{ height: 1, width: "60%", background: decorFill(design) }} />
        </div>
      ) : null}
      {style === "crest" ? <Ornament design={design} size={ornamentSize} /> : null}

      {/* Title */}
      <div
        className={cn(
          "flex min-h-0 flex-1 items-center justify-center overflow-hidden",
          (style === "label" || style === "morocco" || style === "triband") && "my-2 w-full"
        )}
        style={titlePanel}
      >
        <span style={{ ...stamped, color: titleInk }}>{title}</span>
      </div>

      {/* Foot of the spine */}
      {style === "blocked" ? (
        <div
          className="flex w-full shrink-0 items-center justify-center"
          style={{ height: "30%", background: design.accent }}
        >
          {author && !design.narrow ? (
            <span style={{ ...text, color: design.blockInk, fontSize: fontSize * 0.72 }}>{author}</span>
          ) : null}
        </div>
      ) : null}

      {style === "banded" || style === "triband" ? (
        <div
          className="w-full shrink-0"
          style={{ height: style === "triband" ? "16%" : "13%", background: design.accent, opacity: 0.92 }}
        />
      ) : null}

      {style === "ruled" || style === "crest" || style === "morocco" ? <Rule design={design} /> : null}
      {style === "deco" ? (
        <div className="flex w-full shrink-0 flex-col items-center gap-[2px] px-[15%]">
          <div style={{ height: 1, width: "60%", background: decorFill(design) }} />
          <div style={{ height: 2, width: "100%", background: decorFill(design) }} />
        </div>
      ) : null}

      {showAuthor && style !== "blocked" ? (
        <span className="mt-1.5 shrink-0" style={{ ...stamped, fontSize: fontSize * 0.78, opacity: 0.78 }}>
          {author}
        </span>
      ) : null}

      {/* A device at the tail, where a publisher's colophon would sit. */}
      {!design.narrow && (style === "plain" || style === "ruled" || style === "hubs" || style === "morocco") ? (
        <div className="mt-1.5 shrink-0 opacity-90">
          <Ornament design={design} size={ornamentSize * 0.8} />
        </div>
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
              backgroundImage: spineSurface(design),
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
                ? spineSurface(design)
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
