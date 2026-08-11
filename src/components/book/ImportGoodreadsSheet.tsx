import { useEffect, useRef, useState } from "react";
import { CheckCircle2, ExternalLink, TriangleAlert, Upload } from "lucide-react";
import type { IncomingBook } from "@/lib/library";
import { useLibrary } from "@/lib/library";
import { enrichFromOpenLibrary, type EnrichProgress } from "@/lib/enrich";
import {
  GoodreadsFormatError,
  parseGoodreadsCsv,
  prettyShelfName,
  summarize,
  type GoodreadsBook,
  type GoodreadsSummary,
} from "@/lib/goodreads";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { Segmented } from "@/components/ui/Segmented";
import { Sheet } from "@/components/ui/Sheet";
import { Switch } from "@/components/ui/Switch";
import { pluralize } from "@/lib/utils";

type Stage = "pick" | "preview" | "working" | "done";
type ShelfSource = "status" | "goodreads";

interface Outcome {
  added: number;
  updated: number;
  shelvesCreated: number;
  enriched: number;
  enrichSkipped: number;
}

/** Where each book lands, given how the reader chose to organise the import. */
const shelfNameFor = (book: GoodreadsBook, source: ShelfSource) => {
  if (source === "status") return book.statusShelf;
  // Goodreads allows a book on several shelves; this app gives it one home, so
  // the first shelf wins and the rest are reachable through the Status view.
  return book.shelves[0] ? prettyShelfName(book.shelves[0]) : book.statusShelf;
};

export const ImportGoodreadsSheet = ({ open, onClose }: { open: boolean; onClose: () => void }) => {
  const { mergeBooks, patchBooks, books } = useLibrary();

  const [stage, setStage] = useState<Stage>("pick");
  const [error, setError] = useState<string | null>(null);
  const [parsed, setParsed] = useState<GoodreadsBook[]>([]);
  const [summary, setSummary] = useState<GoodreadsSummary | null>(null);
  const [shelfSource, setShelfSource] = useState<ShelfSource>("status");
  const [enrich, setEnrich] = useState(true);
  const [progress, setProgress] = useState<EnrichProgress | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  const fileInput = useRef<HTMLInputElement>(null);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    if (open) return;
    // Reset once the sheet has closed, so reopening starts clean.
    abort.current?.abort();
    setStage("pick");
    setError(null);
    setParsed([]);
    setSummary(null);
    setProgress(null);
    setOutcome(null);
  }, [open]);

  useEffect(() => () => abort.current?.abort(), []);

  const readFile = async (file: File) => {
    setError(null);
    try {
      const text = await file.text();
      const found = parseGoodreadsCsv(text);
      setParsed(found);
      setSummary(summarize(found));
      setStage("preview");
    } catch (cause) {
      setError(
        cause instanceof GoodreadsFormatError
          ? cause.message
          : "That file could not be read. It should be the CSV Goodreads emails you."
      );
    }
  };

  const run = async () => {
    setStage("working");
    setProgress(null);

    const incoming: IncomingBook[] = parsed.map((book) => ({
      goodreadsId: book.goodreadsId,
      isbn: book.isbn,
      title: book.title,
      authors: book.authors,
      firstPublishYear: book.firstPublishYear,
      pageCount: book.pageCount,
      status: book.status,
      rating: book.rating,
      notes: book.notes,
      addedAt: book.addedAt,
      shelfName: shelfNameFor(book, shelfSource),
    }));

    const merged = mergeBooks(incoming);
    const result: Outcome = { ...merged, enriched: 0, enrichSkipped: 0 };

    if (!enrich) {
      setOutcome(result);
      setStage("done");
      return;
    }

    /*
     * `touched` comes back in the order it was given, so entry i belongs to
     * parsed[i] — which is where the ISBN lives. `books` here is the pre-merge
     * snapshot, and that is exactly what makes it the right thing to test: a
     * book that already had subjects before this import does not need fetching
     * again, and a brand-new one is absent from it and so always qualifies.
     */
    const candidates = merged.touched
      .map((id, index) => ({ id, source: parsed[index] }))
      .filter(({ id, source }) => source && (books[id]?.subjects.length ?? 0) === 0)
      .map(({ id, source }) => ({ id, title: source.title, authors: source.authors, isbn: source.isbn }));

    if (candidates.length === 0) {
      setOutcome(result);
      setStage("done");
      return;
    }

    const controller = new AbortController();
    abort.current = controller;

    const final = await enrichFromOpenLibrary(candidates, {
      onPatches: patchBooks,
      onProgress: setProgress,
      signal: controller.signal,
    });

    setOutcome({ ...result, enriched: final.matched, enrichSkipped: final.skipped });
    setStage("done");
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Import from Goodreads"
      description={stage === "pick" ? "Bring your shelves, ratings and reviews across." : undefined}
      size="lg"
      footer={
        stage === "preview" ? (
          <div className="flex items-center justify-between gap-3">
            <Button size="sm" variant="ghost" onClick={() => setStage("pick")}>
              Choose another file
            </Button>
            <Button size="sm" onClick={run}>
              Import {summary ? pluralize(summary.total, "book") : ""}
            </Button>
          </div>
        ) : stage === "working" ? (
          <div className="flex items-center justify-end">
            <Button size="sm" variant="secondary" onClick={() => abort.current?.abort()}>
              Stop fetching artwork
            </Button>
          </div>
        ) : stage === "done" ? (
          <div className="flex items-center justify-end">
            <Button size="sm" onClick={onClose}>
              Done
            </Button>
          </div>
        ) : null
      }
    >
      {stage === "pick" ? (
        <div className="space-y-4">
          <ol className="space-y-2.5 text-sm leading-relaxed text-ink-soft">
            <li className="flex gap-2.5">
              <span className="grid size-5 shrink-0 place-items-center rounded-full bg-surface-3 text-[11px] font-semibold">
                1
              </span>
              <span>
                On Goodreads, open{" "}
                <a
                  href="https://www.goodreads.com/review/import"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
                >
                  My Books → Import and export
                  <ExternalLink className="size-3" />
                </a>{" "}
                and press <strong className="font-medium text-ink">Export Library</strong>.
              </span>
            </li>
            <li className="flex gap-2.5">
              <span className="grid size-5 shrink-0 place-items-center rounded-full bg-surface-3 text-[11px] font-semibold">
                2
              </span>
              <span>Wait for the link to appear on that page, then download the CSV.</span>
            </li>
            <li className="flex gap-2.5">
              <span className="grid size-5 shrink-0 place-items-center rounded-full bg-surface-3 text-[11px] font-semibold">
                3
              </span>
              <span>Pick that file here. On an iPhone it will be in Files, under Downloads.</span>
            </li>
          </ol>

          {error ? (
            <p className="flex items-start gap-2 rounded-xl border border-clay/40 bg-clay/10 px-3.5 py-3 text-sm text-ink-soft">
              <TriangleAlert className="mt-0.5 size-4 shrink-0 text-clay" />
              <span className="text-pretty">{error}</span>
            </p>
          ) : null}

          <Button className="w-full" onClick={() => fileInput.current?.click()}>
            <Upload className="size-4" />
            Choose the Goodreads CSV
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void readFile(file);
              event.target.value = "";
            }}
          />

          <p className="text-pretty text-xs leading-relaxed text-ink-muted">
            Goodreads retired its public API in 2020, so nothing can connect to your account directly. The export is the
            supported route — and re-importing a fresh one later updates what is already here instead of duplicating it.
          </p>
        </div>
      ) : null}

      {stage === "preview" && summary ? (
        <div className="space-y-5">
          <div>
            <p className="font-display text-2xl tracking-tight">{pluralize(summary.total, "book")}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {summary.byStatus.map((entry) => (
                <Chip key={entry.status} tone={entry.status === "read" ? "moss" : "outline"}>
                  {entry.count} {entry.label.toLowerCase()}
                </Chip>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-2 text-sm font-medium text-ink-soft">Shelve them by</p>
            <Segmented
              label="Shelve them by"
              value={shelfSource}
              onChange={setShelfSource}
              options={[
                { value: "status", label: "Reading status" },
                { value: "goodreads", label: "My shelves" },
              ]}
            />
            <p className="mt-2 text-xs leading-relaxed text-ink-muted">
              {shelfSource === "status"
                ? "Completed, Reading now, Want to read and Did not finish."
                : summary.shelves.length > 0
                  ? `${pluralize(summary.shelves.length, "shelf", "shelves")} from Goodreads: ${summary.shelves
                      .slice(0, 6)
                      .map(prettyShelfName)
                      .join(", ")}${summary.shelves.length > 6 ? "…" : ""}. A book on several shelves goes on the first.`
                  : "This export has no custom shelves, so reading status will be used."}
            </p>
          </div>

          <Switch
            checked={enrich}
            onChange={setEnrich}
            label="Fetch covers and subjects"
            description={`A Goodreads export has no subjects, and subjects are what give a spine its colour. Without this, ${summary.total > 1 ? "these books" : "this book"} would be coloured at random. ${summary.withIsbn} of ${summary.total} have an ISBN to look up.`}
          />
        </div>
      ) : null}

      {stage === "working" ? (
        <div className="space-y-4 py-4">
          <p className="text-sm text-ink-soft">
            {progress ? "Fetching covers and subjects from Open Library…" : "Shelving your books…"}
          </p>
          {progress ? (
            <>
              <div className="h-2 w-full overflow-hidden rounded-full bg-surface-3">
                <div
                  className="h-full rounded-full bg-accent transition-[width] duration-300"
                  style={{ width: `${Math.round((progress.done / Math.max(1, progress.total)) * 100)}%` }}
                />
              </div>
              <p className="text-xs text-ink-muted">
                {progress.done} of {progress.total} · {progress.matched} matched
              </p>
              <p className="text-pretty text-xs leading-relaxed text-ink-muted">
                You can stop at any point — everything already shelved stays, and the rest simply keep their generated
                artwork.
              </p>
            </>
          ) : null}
        </div>
      ) : null}

      {stage === "done" && outcome ? (
        <div className="space-y-4 py-2">
          <p className="flex items-center gap-2 font-display text-xl tracking-tight">
            <CheckCircle2 className="size-5 text-moss" />
            Imported
          </p>
          <ul className="space-y-1.5 text-sm text-ink-soft">
            <li>{pluralize(outcome.added, "book")} added</li>
            {outcome.updated > 0 ? <li>{pluralize(outcome.updated, "book")} already here, updated in place</li> : null}
            {outcome.shelvesCreated > 0 ? (
              <li>{pluralize(outcome.shelvesCreated, "shelf", "shelves")} created</li>
            ) : null}
            {enrich ? <li>{pluralize(outcome.enriched, "book")} matched to covers and subjects</li> : null}
            {outcome.enrichSkipped > 0 ? (
              <li className="text-ink-muted">
                {outcome.enrichSkipped} without an ISBN were left with generated artwork
              </li>
            ) : null}
          </ul>
          <p className="text-pretty text-xs leading-relaxed text-ink-muted">
            Export from Goodreads again whenever you like and import it here — books you already have will be updated
            rather than duplicated, and anything you arranged by hand stays where you put it.
          </p>
        </div>
      ) : null}
    </Sheet>
  );
};
