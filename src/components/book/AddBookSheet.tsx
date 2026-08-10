import { useEffect, useRef, useState } from "react";
import { BookPlus, Check, Search, TriangleAlert } from "lucide-react";
import { OpenLibraryError, coverUrl, searchBooks, type BookSearchResult } from "@/lib/openLibrary";
import { useLibrary } from "@/lib/library";
import { useSettings } from "@/lib/settings";
import { useToast } from "@/components/ui/Toast";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select } from "@/components/ui/Field";
import { Sheet } from "@/components/ui/Sheet";
import { SearchResultSkeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/shared/Page";
import { cn } from "@/lib/utils";

export const AddBookSheet = ({
  open,
  onClose,
  shelfId,
}: {
  open: boolean;
  onClose: () => void;
  shelfId: string;
}) => {
  const { shelves, addBook, findByWorkKey, shelfOfBook } = useLibrary();
  const { settings } = useSettings();
  const { toast } = useToast();

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<BookSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [target, setTarget] = useState(shelfId);
  const [manual, setManual] = useState(false);

  useEffect(() => setTarget(shelfId), [shelfId]);

  // Reset between openings so the last search does not linger behind the next.
  useEffect(() => {
    if (!open) {
      setQuery("");
      setResults([]);
      setError(null);
      setManual(false);
    }
  }, [open]);

  const controller = useRef<AbortController | null>(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setError(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    const timer = setTimeout(() => {
      controller.current?.abort();
      const next = new AbortController();
      controller.current = next;

      searchBooks(trimmed, { signal: next.signal })
        .then((found) => {
          setResults(found);
          setError(null);
        })
        .catch((cause: unknown) => {
          if (cause instanceof DOMException && cause.name === "AbortError") return;
          setResults([]);
          setError(cause instanceof OpenLibraryError ? cause.message : "Something went wrong searching Open Library.");
        })
        .finally(() => setLoading(false));
    }, 350);

    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => () => controller.current?.abort(), []);

  const shelfName = shelves.find((shelf) => shelf.id === target)?.name ?? "your shelf";

  const add = (result: BookSearchResult) => {
    const id = addBook(
      {
        workKey: result.workKey,
        title: result.title,
        subtitle: result.subtitle,
        authors: result.authors,
        firstPublishYear: result.firstPublishYear,
        pageCount: result.pageCount,
        coverId: result.coverId,
        subjects: result.subjects,
      },
      target
    );
    if (id) toast(`${result.title} shelved on ${shelfName}.`, { tone: "success" });
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Add a book"
      description="Search Open Library, or enter a book by hand if it is not catalogued."
      size="lg"
      footer={
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setManual((value) => !value)}
            className="text-sm font-medium text-accent underline-offset-2 hover:underline"
          >
            {manual ? "Back to search" : "Enter a book manually"}
          </button>
          <Button variant="secondary" onClick={onClose}>
            Done
          </Button>
        </div>
      }
    >
      <Field label="Shelf" className="mb-4">
        {(id) => (
          <Select id={id} value={target} onChange={(event) => setTarget(event.target.value)}>
            {shelves.map((shelf) => (
              <option key={shelf.id} value={shelf.id}>
                {shelf.name}
              </option>
            ))}
          </Select>
        )}
      </Field>

      {manual ? (
        <ManualEntry
          onSubmit={(input) => {
            const id = addBook(input, target);
            if (id) toast(`${input.title} shelved on ${shelfName}.`, { tone: "success" });
          }}
        />
      ) : (
        <>
          <Field label="Search by title, author or ISBN">
            {(id) => (
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-faint" />
                <Input
                  id={id}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="The Dispossessed"
                  className="pl-9"
                  autoComplete="off"
                  // eslint-disable-next-line jsx-a11y/no-autofocus -- the sheet exists only to be typed into
                  autoFocus
                />
              </div>
            )}
          </Field>

          <div className="mt-4 space-y-2">
            {loading ? (
              Array.from({ length: 4 }, (_, index) => <SearchResultSkeleton key={index} />)
            ) : error ? (
              <EmptyState
                icon={<TriangleAlert className="size-5" />}
                title="Search failed"
                description={error}
                action={
                  <Button variant="secondary" onClick={() => setQuery((value) => `${value} `.trimEnd())}>
                    Try again
                  </Button>
                }
              />
            ) : query.trim().length < 2 ? (
              <p className="px-1 py-6 text-center text-sm text-ink-muted">
                Type at least two characters to search Open Library's catalogue.
              </p>
            ) : results.length === 0 ? (
              <EmptyState
                icon={<Search className="size-5" />}
                title="No matches"
                description={`Open Library has nothing for "${query.trim()}". Try the author's name, or add the book by hand.`}
                action={
                  <Button variant="secondary" onClick={() => setManual(true)}>
                    Enter it manually
                  </Button>
                }
              />
            ) : (
              results.map((result) => {
                const existing = findByWorkKey(result.workKey);
                return (
                  <ResultRow
                    key={result.workKey}
                    result={result}
                    showCover={settings.showCovers}
                    shelvedOn={existing ? shelfOfBook(existing.id)?.name : undefined}
                    onAdd={() => add(result)}
                  />
                );
              })
            )}
          </div>
        </>
      )}
    </Sheet>
  );
};

const ResultRow = ({
  result,
  showCover,
  shelvedOn,
  onAdd,
}: {
  result: BookSearchResult;
  showCover: boolean;
  shelvedOn?: string;
  onAdd: () => void;
}) => {
  const [coverFailed, setCoverFailed] = useState(false);
  const meta = [result.authors[0], result.firstPublishYear, result.pageCount ? `${result.pageCount} pages` : null]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3">
      <div className="grid h-[74px] w-12 shrink-0 place-items-center overflow-hidden rounded-md bg-surface-3">
        {showCover && result.coverId && !coverFailed ? (
          // "S" is only ~35px wide — upscaled into this box it turns to mush.
          <img
            src={coverUrl(result.coverId, "M")}
            alt=""
            loading="lazy"
            onError={() => setCoverFailed(true)}
            className="size-full object-cover"
          />
        ) : (
          <BookPlus className="size-4 text-ink-faint" aria-hidden />
        )}
      </div>

      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{result.title}</p>
        {meta ? <p className="mt-0.5 truncate text-sm text-ink-muted">{meta}</p> : null}
        {shelvedOn ? <p className="mt-1 text-xs text-moss">Already on {shelvedOn}</p> : null}
      </div>

      <Button
        size="sm"
        variant={shelvedOn ? "subtle" : "primary"}
        disabled={Boolean(shelvedOn)}
        onClick={onAdd}
        aria-label={shelvedOn ? `${result.title} is already shelved` : `Add ${result.title}`}
        className={cn("shrink-0", shelvedOn && "cursor-default")}
      >
        {shelvedOn ? <Check className="size-4" /> : "Add"}
      </Button>
    </div>
  );
};

const ManualEntry = ({
  onSubmit,
}: {
  onSubmit: (input: { title: string; authors: string[]; firstPublishYear?: number; pageCount?: number; subjects: string[] }) => void;
}) => {
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [year, setYear] = useState("");
  const [pages, setPages] = useState("");
  const [subjects, setSubjects] = useState("");

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!title.trim()) return;
        onSubmit({
          title: title.trim(),
          authors: author.trim() ? [author.trim()] : [],
          firstPublishYear: year.trim() ? Number(year) : undefined,
          pageCount: pages.trim() ? Number(pages) : undefined,
          subjects: subjects
            .split(",")
            .map((value) => value.trim())
            .filter(Boolean),
        });
        setTitle("");
        setAuthor("");
        setYear("");
        setPages("");
        setSubjects("");
      }}
    >
      <Field label="Title">
        {(id) => <Input id={id} value={title} onChange={(event) => setTitle(event.target.value)} required />}
      </Field>
      <Field label="Author">
        {(id) => <Input id={id} value={author} onChange={(event) => setAuthor(event.target.value)} />}
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="First published" hint="Year">
          {(id) => (
            <Input id={id} value={year} onChange={(event) => setYear(event.target.value)} inputMode="numeric" placeholder="1974" />
          )}
        </Field>
        <Field label="Pages" hint="Sets the spine's thickness">
          {(id) => (
            <Input id={id} value={pages} onChange={(event) => setPages(event.target.value)} inputMode="numeric" placeholder="352" />
          )}
        </Field>
      </div>
      <Field label="Subjects" hint="Comma separated. These choose the spine's colour.">
        {(id) => (
          <Input
            id={id}
            value={subjects}
            onChange={(event) => setSubjects(event.target.value)}
            placeholder="science fiction, utopias"
          />
        )}
      </Field>
      <Button type="submit" disabled={!title.trim()} className="w-full">
        Add to shelf
      </Button>
    </form>
  );
};
