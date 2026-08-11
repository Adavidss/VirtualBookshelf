import type { Book, GroupMode, Library, ReadingStatus } from "@/types";
import { READING_STATUSES } from "@/types";
import { GENRE_ORDER, genreLabel, type Genre } from "@/lib/spine";

/**
 * A run of books under one heading in the case.
 *
 * Custom shelves are the only sections you can edit: they are the arrangement
 * the reader made by hand, so books stay exactly where they were put. Status
 * and genre sections are derived views of the same books — a book is in
 * Completed because it is marked completed, not because it was filed there — so
 * they are read-only. Dragging inside a derived view would have to either lie
 * about what it did or silently rewrite the book's status, and neither is worth
 * the confusion.
 */
export interface Section {
  id: string;
  name: string;
  books: Book[];
  editable: boolean;
}

/** Reading first, because it is the shelf you look at most. */
const STATUS_ORDER: ReadingStatus[] = ["reading", "read", "unread", "dnf"];

export const buildSections = (
  library: Library,
  mode: GroupMode,
  genreOf: (book: Book) => Genre
): Section[] => {
  if (mode === "shelves") {
    return library.shelves.map((shelf) => ({
      id: shelf.id,
      name: shelf.name,
      books: shelf.bookIds.map((id) => library.books[id]).filter(Boolean),
      editable: true,
    }));
  }

  const books = Object.values(library.books);

  if (mode === "status") {
    return STATUS_ORDER.map((status) => ({
      id: `status:${status}`,
      name: READING_STATUSES.find((item) => item.value === status)!.label,
      books: books.filter((book) => book.status === status),
      editable: false,
    })).filter((section) => section.books.length > 0);
  }

  const byGenre = new Map<Genre, Book[]>();
  for (const book of books) {
    const genre = genreOf(book);
    const bucket = byGenre.get(genre);
    if (bucket) bucket.push(book);
    else byGenre.set(genre, [book]);
  }

  return GENRE_ORDER.filter((genre) => byGenre.has(genre)).map((genre) => ({
    id: `genre:${genre}`,
    name: genreLabel(genre),
    books: byGenre.get(genre)!,
    editable: false,
  }));
};

export const GROUP_MODES: { value: GroupMode; label: string }[] = [
  { value: "shelves", label: "Shelves" },
  { value: "status", label: "Status" },
  { value: "genre", label: "Genre" },
];
