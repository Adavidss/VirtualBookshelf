import { useEffect, useState } from "react";
import { ExternalLink, RotateCcw, Star, Trash2 } from "lucide-react";
import type { Book, ReadingStatus } from "@/types";
import { READING_STATUSES } from "@/types";
import { coverUrl, fetchWork, workUrl } from "@/lib/openLibrary";
import { designSpine, genreLabel } from "@/lib/spine";
import { useLibrary } from "@/lib/library";
import { useSettings } from "@/lib/settings";
import { useToast } from "@/components/ui/Toast";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { Field, Select, Textarea } from "@/components/ui/Field";
import { Sheet } from "@/components/ui/Sheet";
import { Skeleton } from "@/components/ui/Skeleton";
import { cn, formatDate, pluralize } from "@/lib/utils";

/** Cuts at the last sentence or word boundary, never mid-word. */
const shorten = (text: string, limit: number) => {
  if (text.length <= limit) return text;
  const clipped = text.slice(0, limit);
  const sentence = Math.max(clipped.lastIndexOf(". "), clipped.lastIndexOf("! "), clipped.lastIndexOf("? "));
  if (sentence > limit * 0.6) return clipped.slice(0, sentence + 1);
  return `${clipped.slice(0, clipped.lastIndexOf(" ")).trimEnd()}…`;
};

/**
 * `book` is held by the caller for the length of the close transition, so the
 * sheet keeps its contents while it animates out instead of emptying first.
 */
export const BookDetailSheet = ({ book, open, onClose }: { book: Book | null; open: boolean; onClose: () => void }) => (
  <Sheet
    open={open && Boolean(book)}
    onClose={onClose}
    title={book?.title ?? ""}
    description={book?.authors.join(", ") || undefined}
    size="lg"
    footer={
      <div className="flex justify-end">
        <Button size="sm" variant="secondary" onClick={onClose}>
          Done
        </Button>
      </div>
    }
  >
    {book ? <BookDetail book={book} onClose={onClose} /> : null}
  </Sheet>
);

const BookDetail = ({ book, onClose }: { book: Book; onClose: () => void }) => {
  const { shelves, shelfOfBook, updateBook, removeBook, moveBook } = useLibrary();
  const { settings } = useSettings();
  const { toast } = useToast();

  const [description, setDescription] = useState<string | null>(null);
  const [loadingDescription, setLoadingDescription] = useState(false);
  const [coverFailed, setCoverFailed] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const { workKey } = book;

  useEffect(() => {
    setDescription(null);
    setCoverFailed(false);
    setConfirmRemove(false);
    if (!workKey) return;

    const controller = new AbortController();
    setLoadingDescription(true);
    fetchWork(workKey, { signal: controller.signal })
      .then((work) => setDescription(work.description ?? ""))
      // A missing description is not worth an error state; the panel simply
      // shows what it does have.
      .catch(() => setDescription(""))
      .finally(() => setLoadingDescription(false));

    return () => controller.abort();
  }, [workKey]);

  const design = designSpine(book);
  const shelf = shelfOfBook(book.id);

  return (
    <>
      <div className="flex gap-4">
        <div
          className="grid h-40 shrink-0 place-items-center overflow-hidden rounded-lg shadow-md"
          style={{ background: design.base, width: 108 }}
        >
          {settings.showCovers && book.coverId && !coverFailed ? (
            <img
              src={coverUrl(book.coverId, "L")}
              alt={`Cover of ${book.title}`}
              onError={() => setCoverFailed(true)}
              className="size-full object-cover"
            />
          ) : (
            <span className="px-2 text-center font-display text-sm leading-tight" style={{ color: design.ink }}>
              {book.title}
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-2 text-sm">
          <div className="flex flex-wrap gap-1.5">
            <Chip tone="accent">{genreLabel(design.genre)}</Chip>
            {shelf ? <Chip>{shelf.name}</Chip> : null}
          </div>
          <dl className="space-y-1 text-ink-muted">
            {book.firstPublishYear ? (
              <div className="flex gap-2">
                <dt className="w-28 shrink-0">First published</dt>
                <dd className="text-ink-soft">{book.firstPublishYear}</dd>
              </div>
            ) : null}
            {book.pageCount ? (
              <div className="flex gap-2">
                <dt className="w-28 shrink-0">Length</dt>
                <dd className="text-ink-soft">≈ {pluralize(book.pageCount, "page")}</dd>
              </div>
            ) : null}
            <div className="flex gap-2">
              <dt className="w-28 shrink-0">Added</dt>
              <dd className="text-ink-soft">{formatDate(book.addedAt)}</dd>
            </div>
          </dl>
          {book.workKey ? (
            <a
              href={workUrl(book.workKey)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-accent underline-offset-2 hover:underline"
            >
              Open Library record
              <ExternalLink className="size-3.5" />
            </a>
          ) : null}
        </div>
      </div>

      {/* Why the spine looks the way it does. The shelf is readable as data,
          and that only works if the reading is explained somewhere. */}
      <p className="mt-4 rounded-lg border border-line bg-surface-2/60 px-3 py-2.5 text-xs leading-relaxed text-ink-muted">
        This spine is {design.thickness}px thick because the book runs{" "}
        {book.pageCount ? `about ${book.pageCount} pages` : "an unrecorded number of pages"}, and its colour comes from{" "}
        {design.genre === "unknown"
          ? "no subject match, so it was drawn from the title instead"
          : genreLabel(design.genre).toLowerCase()}
        .
      </p>

      {loadingDescription ? (
        <div className="mt-4 space-y-2">
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-11/12" />
          <Skeleton className="h-3 w-4/5" />
        </div>
      ) : description ? (
        <p className="mt-4 text-pretty text-sm leading-relaxed text-ink-soft">{shorten(description, 700)}</p>
      ) : null}

      {book.subjects.length ? (
        <div className="mt-4">
          <h3 className="mb-2 text-xs font-semibold tracking-[0.12em] text-ink-muted uppercase">Subjects</h3>
          <div className="flex flex-wrap gap-1.5">
            {book.subjects.slice(0, 10).map((subject) => (
              <Chip key={subject} tone="outline">
                {subject}
              </Chip>
            ))}
          </div>
        </div>
      ) : null}

      <div className="mt-6 space-y-4 border-t border-line pt-5">
        {/* A select, not a segmented control: "Did not finish" and "Want to
            read" are too long to sit in a row of four on a phone. */}
        <Field label="Reading status" hint="Drives the Status grouping on the bookcase.">
          {(id) => (
            <Select
              id={id}
              value={book.status}
              onChange={(event) => updateBook(book.id, { status: event.target.value as ReadingStatus })}
            >
              {READING_STATUSES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          )}
        </Field>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm font-medium text-ink-soft">Your rating</span>
          <div className="flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((value) => (
              <button
                key={value}
                type="button"
                aria-label={`Rate ${value} out of 5`}
                aria-pressed={book.rating === value}
                onClick={() => updateBook(book.id, { rating: book.rating === value ? undefined : value })}
                className="press grid size-8 place-items-center rounded-md text-ink-faint transition-colors hover:text-accent"
              >
                <Star className={cn("size-5", (book.rating ?? 0) >= value && "fill-accent text-accent")} />
              </button>
            ))}
          </div>
        </div>

        <Field label="Shelf">
          {(id) => (
            <Select
              id={id}
              value={shelf?.id ?? ""}
              onChange={(event) => {
                const to = shelves.find((item) => item.id === event.target.value);
                if (to) moveBook(book.id, to.id, to.bookIds.length);
              }}
            >
              {shelves.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </Select>
          )}
        </Field>

        <Field label="Notes" hint="Only ever stored in this browser.">
          {(id) => (
            <Textarea
              id={id}
              value={book.notes ?? ""}
              onChange={(event) => updateBook(book.id, { notes: event.target.value })}
              placeholder="What you thought, who lent it to you, where you were."
            />
          )}
        </Field>

        <div className="rounded-xl border border-line bg-surface-2/50 p-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium">Turn face out</p>
              <p className="mt-0.5 text-xs text-ink-muted">Show the cover instead of the spine.</p>
            </div>
            <Button
              size="sm"
              variant={book.spine?.faceOut ? "accent" : "secondary"}
              onClick={() => updateBook(book.id, { spine: { ...book.spine, faceOut: !book.spine?.faceOut } })}
            >
              {book.spine?.faceOut ? "Facing out" : "Turn out"}
            </Button>
          </div>

          <div className="mt-4">
            <div className="flex items-center justify-between">
              <label htmlFor="spine-hue" className="text-sm font-medium text-ink-soft">
                Spine colour
              </label>
              {book.spine?.hue !== undefined ? (
                <button
                  type="button"
                  onClick={() => updateBook(book.id, { spine: { ...book.spine, hue: undefined } })}
                  className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
                >
                  <RotateCcw className="size-3" />
                  Reset
                </button>
              ) : null}
            </div>
            <input
              id="spine-hue"
              type="range"
              min={0}
              max={359}
              value={Math.round(book.spine?.hue ?? 0)}
              onChange={(event) => updateBook(book.id, { spine: { ...book.spine, hue: Number(event.target.value) } })}
              className="mt-2 w-full accent-[var(--accent)]"
            />
            <p className="mt-1 text-xs text-ink-muted">
              {book.spine?.hue === undefined ? "Generated from this book's subjects." : "Overridden by hand."}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-xl border border-clay/30 bg-clay/5 p-3.5">
          {confirmRemove ? (
            <>
              <p className="text-sm text-ink-soft">Remove this book from your library?</p>
              <div className="flex shrink-0 gap-2">
                <Button size="sm" variant="secondary" onClick={() => setConfirmRemove(false)}>
                  Keep
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => {
                    removeBook(book.id);
                    toast(`${book.title} removed.`);
                    onClose();
                  }}
                >
                  Remove
                </Button>
              </div>
            </>
          ) : (
            <>
              <div className="min-w-0">
                <p className="text-sm font-medium">Remove from library</p>
                <p className="mt-0.5 text-xs text-ink-muted">Takes the book off its shelf for good.</p>
              </div>
              <Button size="sm" variant="secondary" onClick={() => setConfirmRemove(true)}>
                <Trash2 className="size-4" />
                Remove
              </Button>
            </>
          )}
        </div>
      </div>
    </>
  );
};
