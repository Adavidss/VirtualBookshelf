import { useCallback, useEffect, useRef, useState } from "react";
import { BookPlus, Hand, LibraryBig, Plus, Sparkles } from "lucide-react";
import { useLibrary } from "@/lib/library";
import { useSettings } from "@/lib/settings";
import { fetchStarterBooks } from "@/lib/sampleShelf";
import { Bookcase } from "@/components/shelf/Bookcase";
import { AddBookSheet } from "@/components/book/AddBookSheet";
import { BookDetailSheet } from "@/components/book/BookDetailSheet";
import { ShelfMenuSheet } from "@/components/shelf/ShelfMenuSheet";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { EmptyState, useDocumentMeta } from "@/components/shared/Page";
import { pluralize } from "@/lib/utils";

/** Sheets keep their contents while they animate shut. */
const CLOSE_MS = 320;

const BookcasePage = () => {
  useDocumentMeta(
    "Your bookcase",
    "A bookcase rendered in 3D. Every book you add gets a spine sized by its page count and coloured by its subject."
  );

  const { shelves, books, allBooks, addShelf, addBook, moveBook } = useLibrary();
  const { settings } = useSettings();
  const { toast } = useToast();

  const [addShelfId, setAddShelfId] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [menuShelfId, setMenuShelfId] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [arrangeMode, setArrangeMode] = useState(false);
  const [loadingSample, setLoadingSample] = useState(false);

  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, []);

  const defer = (action: () => void) => {
    timers.current.push(setTimeout(action, CLOSE_MS));
  };

  const openDetail = useCallback((bookId: string) => {
    setDetailId(bookId);
    setDetailOpen(true);
  }, []);

  const openShelfMenu = useCallback((shelfId: string) => {
    setMenuShelfId(shelfId);
    setMenuOpen(true);
  }, []);

  const loadSample = async () => {
    setLoadingSample(true);
    try {
      const found = await fetchStarterBooks();
      if (found.length === 0) {
        toast("Could not reach Open Library. Check your connection and try again.", { tone: "danger" });
        return;
      }
      const shelfId = shelves[0]?.id;
      if (!shelfId) return;
      for (const result of found) {
        addBook(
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
          shelfId
        );
      }
      toast(`${pluralize(found.length, "book")} shelved. Remove any you do not want.`, { tone: "success" });
    } finally {
      setLoadingSample(false);
    }
  };

  const empty = allBooks.length === 0;
  const detailBook = detailId ? (books[detailId] ?? null) : null;
  const menuShelf = menuShelfId ? (shelves.find((shelf) => shelf.id === menuShelfId) ?? null) : null;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="mb-1.5 text-xs font-semibold tracking-[0.14em] text-accent uppercase">Your library</p>
          <h1 className="font-display text-3xl tracking-tight sm:text-4xl">The bookcase</h1>
          <p className="mt-2 text-pretty leading-relaxed text-ink-muted">
            {empty
              ? "Nothing on the shelves yet."
              : `${pluralize(allBooks.length, "book")} across ${pluralize(shelves.length, "shelf", "shelves")}.`}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button
            variant={arrangeMode ? "accent" : "secondary"}
            size="sm"
            onClick={() => setArrangeMode((value) => !value)}
            aria-pressed={arrangeMode}
          >
            <Hand className="size-4" />
            {arrangeMode ? "Arranging" : "Arrange"}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              const id = addShelf("New shelf");
              openShelfMenu(id);
            }}
          >
            <Plus className="size-4" />
            New shelf
          </Button>
          <Button size="sm" onClick={() => setAddShelfId(shelves[0]?.id ?? null)}>
            <BookPlus className="size-4" />
            Add book
          </Button>
        </div>
      </header>

      {empty ? (
        <EmptyState
          icon={<LibraryBig className="size-5" />}
          title="An empty case"
          description="Search Open Library for something you have read. Every book arrives as a generated spine — thickness from its page count, colour from its subject."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button onClick={() => setAddShelfId(shelves[0]?.id ?? null)}>
                <BookPlus className="size-4" />
                Add your first book
              </Button>
              <Button variant="secondary" loading={loadingSample} onClick={loadSample}>
                {loadingSample ? null : <Sparkles className="size-4" />}
                Fill a starter shelf
              </Button>
            </div>
          }
        />
      ) : (
        <>
          {/* Arrange mode changes what a tap does, so it needs to be visible
              state rather than just a pressed-looking button. */}
          {arrangeMode ? (
            <div className="mb-3 flex items-center justify-between gap-3 rounded-xl border border-accent/40 bg-accent/10 px-3.5 py-2.5">
              <p className="text-sm font-medium text-ink">
                Arranging
                <span className="ml-2 font-normal text-ink-muted">Drag books to move them.</span>
              </p>
              <Button size="xs" variant="accent" onClick={() => setArrangeMode(false)}>
                Done
              </Button>
            </div>
          ) : null}

          <div className="overflow-hidden rounded-card border border-line-strong shadow-xl">
            <Bookcase
              shelves={shelves}
              books={books}
              showCovers={settings.showCovers}
              lively={settings.livelyShelves}
              arrangeMode={arrangeMode}
              selectedBookId={detailOpen ? detailId : null}
              onOpenBook={openDetail}
              onAddBook={(shelfId) => setAddShelfId(shelfId)}
              onShelfMenu={openShelfMenu}
              onMoveBook={moveBook}
            />
          </div>

          <p className="mt-3 text-pretty text-center text-xs leading-relaxed text-ink-muted">
            {arrangeMode ? (
              "Drag a book along its shelf, or onto another one."
            ) : (
              <>
                Tap a book to open it. To rearrange, turn on{" "}
                <strong className="font-medium text-ink-soft">Arrange</strong>
                <span className="hidden sm:inline">
                  {" "}
                  — or on a keyboard, focus a book and hold{" "}
                  <kbd className="rounded border border-line bg-surface-2 px-1 py-0.5 font-sans text-[11px]">Alt</kbd> with
                  the arrow keys
                </span>
                .
              </>
            )}
          </p>
        </>
      )}

      <AddBookSheet
        open={addShelfId !== null}
        shelfId={addShelfId ?? shelves[0]?.id ?? ""}
        onClose={() => setAddShelfId(null)}
      />

      <BookDetailSheet
        book={detailBook}
        open={detailOpen}
        onClose={() => {
          setDetailOpen(false);
          defer(() => setDetailId(null));
        }}
      />

      <ShelfMenuSheet
        shelf={menuShelf}
        open={menuOpen}
        onClose={() => {
          setMenuOpen(false);
          defer(() => setMenuShelfId(null));
        }}
      />
    </div>
  );
};

export default BookcasePage;
