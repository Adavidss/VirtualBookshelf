import { searchBooks, type BookSearchResult } from "@/lib/openLibrary";

/**
 * A starter shelf.
 *
 * An empty bookcase cannot demonstrate a bookcase, so this fills one — but it
 * fabricates nothing. Each title is looked up in Open Library exactly the way a
 * manual search would be, and the top match is shelved with its real metadata.
 * If Open Library is unreachable, nothing is added rather than something invented.
 *
 * The spread is deliberate: these titles land in eight different genre buckets,
 * so the generated palette is visible at a glance.
 */
const STARTER_TITLES = [
  "The Dispossessed Ursula K. Le Guin",
  "Dune Frank Herbert",
  "The Hobbit Tolkien",
  "The Big Sleep Raymond Chandler",
  "Beloved Toni Morrison",
  "The Secret History Donna Tartt",
  "A Brief History of Time Stephen Hawking",
  "Silent Spring Rachel Carson",
  "Gödel, Escher, Bach Hofstadter",
  "SPQR Mary Beard",
  "Leaves of Grass Walt Whitman",
  "Ways of Seeing John Berger",
];

export const fetchStarterBooks = async (signal?: AbortSignal): Promise<BookSearchResult[]> => {
  const settled = await Promise.allSettled(
    STARTER_TITLES.map((title) => searchBooks(title, { limit: 1, signal }))
  );

  const seen = new Set<string>();
  const books: BookSearchResult[] = [];

  for (const outcome of settled) {
    if (outcome.status !== "fulfilled") continue;
    const [first] = outcome.value;
    // Two queries can land on the same work; a shelf with it twice looks broken.
    if (!first || seen.has(first.workKey)) continue;
    seen.add(first.workKey);
    books.push(first);
  }

  return books;
};
