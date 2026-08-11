import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { BookPlus, Hand, LibraryBig, Plus, ShieldAlert, Sparkles, Upload, X } from "lucide-react";
import type { GroupMode, ZoomLevel } from "@/types";
import { useLibrary } from "@/lib/library";
import { useSettings } from "@/lib/settings";
import { fetchStarterBooks } from "@/lib/sampleShelf";
import { readLastBackup } from "@/lib/backup";
import { GROUP_MODES, buildSections } from "@/lib/sections";
import { classifyGenre } from "@/lib/spine";
import { Bookcase } from "@/components/shelf/Bookcase";
import { AddBookSheet } from "@/components/book/AddBookSheet";
import { ImportGoodreadsSheet } from "@/components/book/ImportGoodreadsSheet";
import { BookDetailSheet } from "@/components/book/BookDetailSheet";
import { ShelfMenuSheet } from "@/components/shelf/ShelfMenuSheet";
import { Button } from "@/components/ui/Button";
import { Segmented } from "@/components/ui/Segmented";
import { useToast } from "@/components/ui/Toast";
import { EmptyState, useDocumentMeta } from "@/components/shared/Page";
import { pluralize } from "@/lib/utils";

/** Sheets keep their contents while they animate shut. */
const CLOSE_MS = 320;

/** Small enough that losing it would not really hurt. */
const NUDGE_AFTER_BOOKS = 5;
const NUDGE_SNOOZE_DAYS = 14;
const NUDGE_KEY = "vb.backupNudgeSnoozed";

const nudgeSnoozed = () => {
  try {
    const raw = localStorage.getItem(NUDGE_KEY);
    if (!raw) return false;
    return Date.now() - Date.parse(raw) < NUDGE_SNOOZE_DAYS * 86400000;
  } catch {
    return false;
  }
};

const ZOOMS: { value: ZoomLevel; label: string }[] = [
  { value: "near", label: "Near" },
  { value: "mid", label: "Mid" },
  { value: "far", label: "Far" },
  { value: "all", label: "All" },
];

const BookcasePage = () => {
  useDocumentMeta(
    "Your bookcase",
    "A bookcase rendered in 3D. Every book you add gets a spine sized by its page count and coloured by its subject."
  );

  const { library, shelves, books, allBooks, addShelf, addBook, moveBook, recovered, dismissRecovered } = useLibrary();
  const { settings, update } = useSettings();
  const { toast } = useToast();
  const navigate = useNavigate();

  // Storage came back empty and a restore point rebuilt it. Worth saying out
  // loud, because the alternative reading is "the app lost my library".
  useEffect(() => {
    if (recovered === null) return;
    toast(`Recovered ${pluralize(recovered, "book")} from a restore point.`, {
      tone: "success",
      action: { label: "Back up", onClick: () => navigate("/settings") },
    });
    dismissRecovered();
  }, [recovered, dismissRecovered, toast, navigate]);

  const [addShelfId, setAddShelfId] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [menuShelfId, setMenuShelfId] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [arrangeMode, setArrangeMode] = useState(false);
  const [loadingSample, setLoadingSample] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [nudgeDismissed, setNudgeDismissed] = useState(false);

  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, []);

  const defer = (action: () => void) => {
    timers.current.push(setTimeout(action, CLOSE_MS));
  };

  const groupMode = settings.groupMode;
  const editable = groupMode === "shelves";

  const sections = useMemo(
    () => buildSections(library, groupMode, (book) => classifyGenre(book.subjects)),
    [library, groupMode]
  );

  const openDetail = useCallback((bookId: string) => {
    setDetailId(bookId);
    setDetailOpen(true);
  }, []);

  const openShelfMenu = useCallback((shelfId: string) => {
    setMenuShelfId(shelfId);
    setMenuOpen(true);
  }, []);

  const setGroupMode = (mode: GroupMode) => {
    update({ groupMode: mode });
    // Arranging is meaningless in a derived view, so leaving shelves turns it off.
    if (mode !== "shelves") setArrangeMode(false);
  };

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
  const showBackupNudge =
    !nudgeDismissed &&
    allBooks.length >= NUDGE_AFTER_BOOKS &&
    readLastBackup() === null &&
    !nudgeSnoozed();
  const detailBook = detailId ? (books[detailId] ?? null) : null;
  const menuShelf = menuShelfId ? (shelves.find((shelf) => shelf.id === menuShelfId) ?? null) : null;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
      <header className="mb-5">
        <p className="mb-1.5 text-xs font-semibold tracking-[0.14em] text-accent uppercase">Your library</p>
        <h1 className="font-display text-3xl tracking-tight sm:text-4xl">The bookcase</h1>
        <p className="mt-2 text-pretty leading-relaxed text-ink-muted">
          {empty
            ? "Nothing on the shelves yet."
            : `${pluralize(allBooks.length, "book")} across ${pluralize(sections.length, "section")}.`}
        </p>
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
              <Button variant="secondary" onClick={() => setImportOpen(true)}>
                <Upload className="size-4" />
                Import from Goodreads
              </Button>
              <Button variant="subtle" loading={loadingSample} onClick={loadSample}>
                {loadingSample ? null : <Sparkles className="size-4" />}
                Fill a starter shelf
              </Button>
            </div>
          }
        />
      ) : (
        <>
          <div className="mb-4 space-y-3">
            {/* Wraps rather than scrolls: two segmented controls do not fit a
                375px screen side by side, and a scrolled-off control is one
                nobody finds. */}
            <div className="flex flex-wrap items-center gap-2">
              <Segmented
                label="Group the bookcase by"
                value={groupMode}
                onChange={setGroupMode}
                options={GROUP_MODES}
              />
              <Segmented label="Distance" value={settings.zoom} onChange={(zoom) => update({ zoom })} options={ZOOMS} />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {editable ? (
                <Button
                  variant={arrangeMode ? "accent" : "secondary"}
                  size="sm"
                  onClick={() => setArrangeMode((value) => !value)}
                  aria-pressed={arrangeMode}
                >
                  <Hand className="size-4" />
                  {arrangeMode ? "Arranging" : "Arrange"}
                </Button>
              ) : null}
              {editable ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    const id = addShelf("New shelf");
                    openShelfMenu(id);
                  }}
                >
                  <Plus className="size-4" />
                  {/* Icon-only on phones so the three actions share one row and
                      the case is not pushed below the fold. */}
                  <span className="max-sm:sr-only">New shelf</span>
                </Button>
              ) : null}
              <Button size="sm" onClick={() => setAddShelfId(shelves[0]?.id ?? null)}>
                <BookPlus className="size-4" />
                Add book
              </Button>
            </div>
          </div>

          {showBackupNudge ? (
            <div className="mb-3 flex items-start gap-3 rounded-xl border border-accent/40 bg-accent/10 px-3.5 py-3">
              <ShieldAlert className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">No backup saved yet</p>
                <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
                  Your shelves live only in this browser. Save a file to iCloud Drive and they survive a wipe or a new
                  phone.{" "}
                  <Link to="/settings" className="font-medium text-accent underline-offset-2 hover:underline">
                    Back up now
                  </Link>
                </p>
              </div>
              <button
                type="button"
                aria-label="Dismiss the backup reminder"
                onClick={() => {
                  try {
                    localStorage.setItem(NUDGE_KEY, new Date().toISOString());
                  } catch {
                    /* Dismissal just will not stick. */
                  }
                  setNudgeDismissed(true);
                }}
                className="press -mt-1 -mr-1 grid size-8 shrink-0 place-items-center rounded-lg text-ink-muted transition-colors hover:bg-surface-2 hover:text-ink"
              >
                <X className="size-4" />
              </button>
            </div>
          ) : null}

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
              sections={sections}
              books={books}
              zoom={settings.zoom}
              showCovers={settings.showCovers}
              // Tipping books out is charming up close and noise from across the
              // room, where the whole point is to read the shelf as a mass.
              lively={settings.livelyShelves && settings.zoom === "near"}
              arrangeMode={arrangeMode}
              editable={editable}
              selectedBookId={detailOpen ? detailId : null}
              onOpenBook={openDetail}
              onAddBook={(sectionId) => setAddShelfId(editable ? sectionId : (shelves[0]?.id ?? null))}
              onSectionMenu={openShelfMenu}
              onMoveBook={moveBook}
            />
          </div>

          <p className="mt-3 text-pretty text-center text-xs leading-relaxed text-ink-muted">
            {settings.zoom === "all" ? (
              <>
                The whole library on one screen, sized to fit. Switch to{" "}
                <strong className="font-medium text-ink-soft">Near</strong> to read the spines.
              </>
            ) : !editable ? (
              <>
                Grouped by {groupMode === "status" ? "reading status" : "genre"}, which the books sort themselves into.
                Switch to <strong className="font-medium text-ink-soft">Shelves</strong> to rearrange them by hand.
              </>
            ) : arrangeMode ? (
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

      <ImportGoodreadsSheet open={importOpen} onClose={() => setImportOpen(false)} />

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
