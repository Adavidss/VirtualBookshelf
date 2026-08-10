import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Book, Library, ReadingStatus, Shelf } from "@/types";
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
}

const LibraryContext = createContext<LibraryContextValue | null>(null);

export const useLibrary = () => {
  const context = useContext(LibraryContext);
  if (!context) throw new Error("useLibrary must be used inside <LibraryProvider>");
  return context;
};

export const LibraryProvider = ({ children }: { children: ReactNode }) => {
  const [library, setLibrary] = useState<Library>(read);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(library));
    } catch {
      // Quota exceeded or storage blocked — the session keeps working in memory.
    }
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

  const moveBook = useCallback((bookId: string, toShelfId: string, toIndex: number) => {
    setLibrary((current) => {
      const from = current.shelves.find((shelf) => shelf.bookIds.includes(bookId));
      const to = current.shelves.find((shelf) => shelf.id === toShelfId);
      if (!from || !to) return current;

      // Removing first shifts every later index down by one, so a same-shelf move
      // to a later slot has to compensate or it lands one place short.
      const fromIndex = from.bookIds.indexOf(bookId);
      const adjusted = from.id === to.id && toIndex > fromIndex ? toIndex - 1 : toIndex;

      const shelves = current.shelves.map((shelf) => {
        if (shelf.id !== from.id && shelf.id !== to.id) return shelf;
        let bookIds = shelf.bookIds;
        if (shelf.id === from.id) bookIds = bookIds.filter((id) => id !== bookId);
        if (shelf.id === to.id) {
          const next = shelf.id === from.id ? bookIds : bookIds.slice();
          const at = clamp(adjusted, 0, next.length);
          bookIds = [...next.slice(0, at), bookId, ...next.slice(at)];
        }
        return { ...shelf, bookIds };
      });

      return { ...current, shelves };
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
    }),
    [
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
