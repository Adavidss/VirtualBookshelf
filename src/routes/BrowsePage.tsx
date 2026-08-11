import { useMemo, useState } from "react";
import { Rows3, Search } from "lucide-react";
import type { Book } from "@/types";
import { useLibrary } from "@/lib/library";
import { useSettings } from "@/lib/settings";
import { coverUrl } from "@/lib/openLibrary";
import { designSpine, genreLabel, type Genre } from "@/lib/spine";
import { BookDetailSheet } from "@/components/book/BookDetailSheet";
import { Chip, FilterChip } from "@/components/ui/Chip";
import { Input, Select } from "@/components/ui/Field";
import { Container, EmptyState, PageHeader, useDocumentMeta } from "@/components/shared/Page";
import { pluralize, unique } from "@/lib/utils";

type Sort = "added" | "title" | "author" | "pages" | "year";

const SORTS: { value: Sort; label: string }[] = [
  { value: "added", label: "Recently added" },
  { value: "title", label: "Title" },
  { value: "author", label: "Author" },
  { value: "pages", label: "Length" },
  { value: "year", label: "Year published" },
];

const BrowsePage = () => {
  useDocumentMeta("Browse", "Search, filter and sort every book in your library.");

  const { shelves, books, allBooks, shelfOfBook } = useLibrary();
  const { settings } = useSettings();

  const [query, setQuery] = useState("");
  const [shelfFilter, setShelfFilter] = useState<string>("all");
  const [sort, setSort] = useState<Sort>("added");
  const [detailId, setDetailId] = useState<string | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);

  const designs = useMemo(() => new Map(allBooks.map((book) => [book.id, designSpine(book)])), [allBooks]);

  const genres = useMemo(
    () => unique(allBooks.map((book) => designs.get(book.id)!.genre)).sort(),
    [allBooks, designs]
  );
  const [genreFilter, setGenreFilter] = useState<Genre | "all">("all");

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const filtered = allBooks.filter((book) => {
      if (shelfFilter !== "all" && shelfOfBook(book.id)?.id !== shelfFilter) return false;
      if (genreFilter !== "all" && designs.get(book.id)?.genre !== genreFilter) return false;
      if (!needle) return true;
      return (
        book.title.toLowerCase().includes(needle) ||
        book.authors.some((author) => author.toLowerCase().includes(needle))
      );
    });

    return filtered.sort((a, b) => {
      switch (sort) {
        case "title":
          return a.title.localeCompare(b.title);
        case "author":
          return (a.authors[0] ?? "￿").localeCompare(b.authors[0] ?? "￿");
        case "pages":
          return (b.pageCount ?? 0) - (a.pageCount ?? 0);
        case "year":
          return (b.firstPublishYear ?? 0) - (a.firstPublishYear ?? 0);
        case "added":
        default:
          return b.addedAt.localeCompare(a.addedAt);
      }
    });
  }, [allBooks, query, shelfFilter, genreFilter, sort, designs, shelfOfBook]);

  return (
    <Container>
      <PageHeader
        eyebrow="Library"
        title="Browse"
        description={`${pluralize(allBooks.length, "book")} in your library. Everything here lives only in this browser.`}
      />

      {allBooks.length === 0 ? (
        <EmptyState
          icon={<Rows3 className="size-5" />}
          title="Nothing to browse yet"
          description="Add a book to the bookcase and it will show up here, with every field Open Library had for it."
        />
      ) : (
        <>
          <div className="mb-5 space-y-3">
            <div className="flex flex-wrap gap-2">
              <div className="relative min-w-56 flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-faint" />
                <Input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search your shelves"
                  aria-label="Search your library"
                  className="pl-9"
                />
              </div>
              <Select
                value={sort}
                onChange={(event) => setSort(event.target.value as Sort)}
                aria-label="Sort by"
                className="w-auto"
              >
                {SORTS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </div>

            <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
              <FilterChip active={shelfFilter === "all"} onClick={() => setShelfFilter("all")}>
                All shelves
              </FilterChip>
              {shelves.map((shelf) => (
                <FilterChip
                  key={shelf.id}
                  active={shelfFilter === shelf.id}
                  onClick={() => setShelfFilter(shelf.id)}
                >
                  {shelf.name}
                </FilterChip>
              ))}
            </div>

            {genres.length > 1 ? (
              <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
                <FilterChip active={genreFilter === "all"} onClick={() => setGenreFilter("all")}>
                  Every genre
                </FilterChip>
                {genres.map((genre) => (
                  <FilterChip key={genre} active={genreFilter === genre} onClick={() => setGenreFilter(genre)}>
                    {genreLabel(genre)}
                  </FilterChip>
                ))}
              </div>
            ) : null}
          </div>

          {visible.length === 0 ? (
            <EmptyState
              icon={<Search className="size-5" />}
              title="Nothing matches"
              description="No book on these shelves matches that search. Try a different term, or clear the filters."
            />
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {visible.map((book) => (
                <li key={book.id}>
                  <BookRow
                    book={book}
                    showCover={settings.showCovers}
                    shelfName={shelfOfBook(book.id)?.name}
                    onOpen={() => {
                      setDetailId(book.id);
                      setDetailOpen(true);
                    }}
                  />
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <BookDetailSheet
        book={detailId ? (books[detailId] ?? null) : null}
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
      />
    </Container>
  );
};

const BookRow = ({
  book,
  showCover,
  shelfName,
  onOpen,
}: {
  book: Book;
  showCover: boolean;
  shelfName?: string;
  onOpen: () => void;
}) => {
  const design = designSpine(book);
  const [coverFailed, setCoverFailed] = useState(false);

  return (
    <button
      type="button"
      onClick={onOpen}
      className="lift flex w-full items-center gap-3 rounded-card border border-line bg-surface p-3 text-left"
    >
      {/* A miniature of the spine, so the list reads like the shelf does. */}
      <span
        aria-hidden
        className="grid h-20 w-14 shrink-0 place-items-center overflow-hidden rounded-md"
        style={{ background: design.base }}
      >
        {showCover && book.coverId && !coverFailed ? (
          // "S" is only ~35px wide — upscaled into this box it turns to mush.
          <img
            src={coverUrl(book.coverId, "M")}
            alt=""
            loading="lazy"
            onError={() => setCoverFailed(true)}
            className="size-full object-cover"
          />
        ) : (
          <span className="px-1 text-center text-[9px] leading-tight" style={{ color: design.ink }}>
            {book.title.slice(0, 28)}
          </span>
        )}
      </span>

      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{book.title}</span>
        {book.authors[0] ? (
          <span className="mt-0.5 block truncate text-sm text-ink-muted">{book.authors[0]}</span>
        ) : null}
        <span className="mt-1.5 flex flex-wrap items-center gap-1">
          <Chip tone="outline">{genreLabel(design.genre)}</Chip>
          {shelfName ? <Chip>{shelfName}</Chip> : null}
          {book.status === "read" ? <Chip tone="moss">Completed</Chip> : null}
          {book.status === "reading" ? <Chip tone="brass">Reading</Chip> : null}
          {book.status === "dnf" ? <Chip tone="clay">Unfinished</Chip> : null}
        </span>
      </span>
    </button>
  );
};

export default BrowsePage;
