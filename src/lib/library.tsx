import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Book, Library, ReadingStatus, Shelf } from "@/types";
import { latestSnapshot, requestPersistence, saveSnapshot } from "@/lib/snapshots";
import { clamp, uid } from "@/lib/utils";

const STORAGE_KEY = "vb.library";

export interface NewBookInput {
  workKey?: string;
  title: string;
  subtitle?: string;
  authors?: string[];
  firstPublishYear?: number;
  pageCount?: number;
  coverId?: number;
  subjects?: string[];
  status?: ReadingStatus;
}

const emptyLibrary = (): Library => ({
  version: 1,
  shelves: [
    { id: uid(), name: "Reading now", bookIds: [] },
    { id: uid(), name: "Favourites", bookIds: [] },
    { id: uid(), name: "To read", bookIds: [] },
  ],
  books: {},
});

/**
 * Repairs anything structurally impossible: dangling ids, books belonging to no
 * shelf or to two, a library with no shelves at all. Runs on load AND on import,
 * because a hand-edited backup file is exactly as untrusted as corrupt storage.
 */
const sanitize = (input: unknown): Library => {
  if (!input || typeof input !== "object") return emptyLibrary();
  const raw = input as Partial<Library>;

  const books: Record<string, Book> = {};
  for (const [id, book] of Object.entries(raw.books ?? {})) {
    if (!book || typeof book !== "object" || typeof book.title !== "string") continue;
    books[id] = {
      ...book,
      id,
      authors: Array.isArray(book.authors) ? book.authors : [],
      subjects: Array.isArray(book.subjects) ? book.subjects : [],
      status: book.status ?? "unread",
      addedAt: book.addedAt ?? new Date().toISOString(),
    };
  }

  const seen = new Set<string>();
  const shelves: Shelf[] = (Array.isArray(raw.shelves) ? raw.shelves : [])
    .filter((shelf): shelf is Shelf => Boolean(shelf && typeof shelf.name === "string"))
    .map((shelf) => ({
      id: shelf.id || uid(),
      name: shelf.name,
      bookIds: (Array.isArray(shelf.bookIds) ? shelf.bookIds : []).filter((id) => {
        if (!books[id] || seen.has(id)) return false;
        seen.add(id);
        return true;
      }),
    }));

  if (shelves.length === 0) shelves.push({ id: uid(), name: "My shelf", bookIds: [] });

  // A book that exists but sits on no shelf would be invisible and unreachable.
  const orphans = Object.keys(books).filter((id) => !seen.has(id));
  if (orphans.length) shelves[0].bookIds.push(...orphans);

  return { version: 1, shelves, books };
};

const read = (): Library => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyLibrary();
    return sanitize(JSON.parse(raw));
  } catch {
    return emptyLibrary();
  }
};

interface LibraryContextValue {
  library: Library;
  shelves: Shelf[];
  books: Record<string, Book>;
  allBooks: Book[];
  booksOnShelf: (shelfId: string) => Book[];
  shelfOfBook: (bookId: string) => Shelf | undefined;
  findByWorkKey: (workKey: string) => Book | undefined;

  addShelf: (name: string) => string;
  renameShelf: (id: string, name: string) => void;
  /** Books move to `moveBooksTo` when given, and are deleted otherwise. */
  removeShelf: (id: string, moveBooksTo?: string) => void;
  moveShelf: (id: string, direction: -1 | 1) => void;

  /** Returns the new book id, or null when the work is already shelved. */
  addBook: (input: NewBookInput, shelfId: string) => string | null;
  updateBook: (id: string, patch: Partial<Book>) => void;
  removeBook: (id: string) => void;
  moveBook: (bookId: string, toShelfId: string, toIndex: number) => void;

  replaceLibrary: (next: unknown) => void;
  resetLibrary: () => void;

  /** Set once when a wiped localStorage was rebuilt from a restore point. */
  recovered: number | null;
  dismissRecovered: () => void;
  /** False when IndexedDB is unavailable, so restore points are not running. */
  snapshotsWorking: boolean;
}

const LibraryContext = createContext<LibraryContextValue | null>(null);

export const useLibrary = () => {
  const context = useContext(LibraryContext);
  if (!context) throw new Error("useLibrary must be used inside <LibraryProvider>");
  return context;
};

export const LibraryProvider = ({ children }: { children: ReactNode }) => {
  const [library, setLibrary] = useState<Library>(read);
  const [recovered, setRecovered] = useState<number | null>(null);
  const [snapshotsWorking, setSnapshotsWorking] = useState(true);

  /*
   * Whether the key was missing entirely, captured during render — before the
   * persist effect below runs and creates it. "Missing" is the signal that
   * storage was wiped; a deliberate Reset leaves the key present but empty, so
   * this cannot undo one.
   */
  const [bootedWithoutStorage] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) === null;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(library));
    } catch {
      // Quota exceeded or storage blocked — the session keeps working in memory.
    }
  }, [library]);

  useEffect(() => {
    void requestPersistence();
  }, []);

  // Rebuild from the newest restore point when localStorage came up empty.
  useEffect(() => {
    if (!bootedWithoutStorage) return;
    let cancelled = false;

    void latestSnapshot().then((snapshot) => {
      if (cancelled || !snapshot || snapshot.books === 0) return;
      setLibrary(sanitize(snapshot.library));
      setRecovered(snapshot.books);
    });

    return () => {
      cancelled = true;
    };
  }, [bootedWithoutStorage]);

  // Debounced so a burst of edits writes one restore point once it settles.
  const lastSnapshot = useRef<string | null>(null);
  useEffect(() => {
    if (Object.keys(library.books).length === 0) return;
    const json = JSON.stringify(library);
    if (json === lastSnapshot.current) return;

    const timer = setTimeout(() => {
      lastSnapshot.current = json;
      void saveSnapshot(library).then((ok) => setSnapshotsWorking(ok));
    }, 4000);

    return () => clearTimeout(timer);
  }, [library]);

  const booksOnShelf = useCallback(
    (shelfId: string) => {
      const shelf = library.shelves.find((item) => item.id === shelfId);
      if (!shelf) return [];
      return shelf.bookIds.map((id) => library.books[id]).filter(Boolean);
    },
    [library]
  );

  const shelfOfBook = useCallback(
    (bookId: string) => library.shelves.find((shelf) => shelf.bookIds.includes(bookId)),
    [library.shelves]
  );

  const findByWorkKey = useCallback(
    (workKey: string) => Object.values(library.books).find((book) => book.workKey === workKey),
    [library.books]
  );

  const addShelf = useCallback((name: string) => {
    const id = uid();
    setLibrary((current) => ({
      ...current,
      shelves: [...current.shelves, { id, name: name.trim() || "New shelf", bookIds: [] }],
    }));
    return id;
  }, []);

  const renameShelf = useCallback((id: string, name: string) => {
    setLibrary((current) => ({
      ...current,
      shelves: current.shelves.map((shelf) => (shelf.id === id ? { ...shelf, name: name.trim() || shelf.name } : shelf)),
    }));
  }, []);

  const removeShelf = useCallback((id: string, moveBooksTo?: string) => {
    setLibrary((current) => {
      // The last shelf stays: books need somewhere to land.
      if (current.shelves.length <= 1) return current;
      const target = current.shelves.find((shelf) => shelf.id === id);
      if (!target) return current;

      const books = { ...current.books };
      let shelves = current.shelves.filter((shelf) => shelf.id !== id);

      if (moveBooksTo && moveBooksTo !== id && shelves.some((shelf) => shelf.id === moveBooksTo)) {
        shelves = shelves.map((shelf) =>
          shelf.id === moveBooksTo ? { ...shelf, bookIds: [...shelf.bookIds, ...target.bookIds] } : shelf
        );
      } else {
        for (const bookId of target.bookIds) delete books[bookId];
      }

      return { ...current, shelves, books };
    });
  }, []);

  const moveShelf = useCallback((id: string, direction: -1 | 1) => {
    setLibrary((current) => {
      const index = current.shelves.findIndex((shelf) => shelf.id === id);
      if (index === -1) return current;
      const to = clamp(index + direction, 0, current.shelves.length - 1);
      if (to === index) return current;
      const shelves = current.shelves.slice();
      const [moved] = shelves.splice(index, 1);
      shelves.splice(to, 0, moved);
      return { ...current, shelves };
    });
  }, []);

  const addBook = useCallback<LibraryContextValue["addBook"]>((input, shelfId) => {
    const id = uid();
    let added = false;

    setLibrary((current) => {
      if (input.workKey && Object.values(current.books).some((book) => book.workKey === input.workKey)) {
        return current;
      }
      const shelf = current.shelves.find((item) => item.id === shelfId) ?? current.shelves[0];
      if (!shelf) return current;

      added = true;
      const book: Book = {
        id,
        workKey: input.workKey,
        title: input.title,
        subtitle: input.subtitle,
        authors: input.authors ?? [],
        firstPublishYear: input.firstPublishYear,
        pageCount: input.pageCount,
        coverId: input.coverId,
        subjects: input.subjects ?? [],
        status: input.status ?? "unread",
        addedAt: new Date().toISOString(),
      };

      return {
        ...current,
        books: { ...current.books, [id]: book },
        shelves: current.shelves.map((item) =>
          item.id === shelf.id ? { ...item, bookIds: [...item.bookIds, id] } : item
        ),
      };
    });

    return added ? id : null;
  }, []);

  const updateBook = useCallback((id: string, patch: Partial<Book>) => {
    setLibrary((current) => {
      const book = current.books[id];
      if (!book) return current;
      return { ...current, books: { ...current.books, [id]: { ...book, ...patch, id } } };
    });
  }, []);

  const removeBook = useCallback((id: string) => {
    setLibrary((current) => {
      if (!current.books[id]) return current;
      const books = { ...current.books };
      delete books[id];
      return {
        ...current,
        books,
        shelves: current.shelves.map((shelf) => ({ ...shelf, bookIds: shelf.bookIds.filter((item) => item !== id) })),
      };
    });
  }, []);

  /**
   * `toIndex` is the position the book should END UP in — an index into the
   * shelf as it looks once the book has been lifted out of wherever it was.
   * Defining it that way removes the off-by-one that a same-shelf move to a
   * later slot otherwise needs, and it matches how a drop target is measured:
   * against the books still standing on the shelf, not counting the one in hand.
   */
  const moveBook = useCallback((bookId: string, toShelfId: string, toIndex: number) => {
    setLibrary((current) => {
      if (!current.books[bookId]) return current;
      if (!current.shelves.some((shelf) => shelf.id === toShelfId)) return current;

      const stripped = current.shelves.map((shelf) =>
        shelf.bookIds.includes(bookId)
          ? { ...shelf, bookIds: shelf.bookIds.filter((id) => id !== bookId) }
          : shelf
      );

      return {
        ...current,
        shelves: stripped.map((shelf) => {
          if (shelf.id !== toShelfId) return shelf;
          const at = clamp(toIndex, 0, shelf.bookIds.length);
          return { ...shelf, bookIds: [...shelf.bookIds.slice(0, at), bookId, ...shelf.bookIds.slice(at)] };
        }),
      };
    });
  }, []);

  const replaceLibrary = useCallback((next: unknown) => setLibrary(sanitize(next)), []);
  const resetLibrary = useCallback(() => setLibrary(emptyLibrary()), []);

  const allBooks = useMemo(() => Object.values(library.books), [library.books]);

  const value = useMemo<LibraryContextValue>(
    () => ({
      library,
      shelves: library.shelves,
      books: library.books,
      allBooks,
      booksOnShelf,
      shelfOfBook,
      findByWorkKey,
      addShelf,
      renameShelf,
      removeShelf,
      moveShelf,
      addBook,
      updateBook,
      removeBook,
      moveBook,
      replaceLibrary,
      resetLibrary,
      recovered,
      dismissRecovered: () => setRecovered(null),
      snapshotsWorking,
    }),
    [
      recovered,
      snapshotsWorking,
      library,
      allBooks,
      booksOnShelf,
      shelfOfBook,
      findByWorkKey,
      addShelf,
      renameShelf,
      removeShelf,
      moveShelf,
      addBook,
      updateBook,
      removeBook,
      moveBook,
      replaceLibrary,
      resetLibrary,
    ]
  );

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>;
};
