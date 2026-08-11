import type { ReadingStatus } from "@/types";
import { parseCsvRows, unwrapCsvValue } from "@/lib/csv";
import { titleCase } from "@/lib/utils";

/**
 * Reading a Goodreads library export.
 *
 * Goodreads retired its public API in December 2020 and issues no new keys, so
 * the export file is the only supported way to get a library out. It is also a
 * richer record than the API returned: shelves, ratings, review text, page
 * counts and read dates are all in there.
 *
 * What it has none of is subjects — and subjects are what colour a spine. See
 * `@/lib/enrich`, which fills that in from Open Library afterwards.
 */

export interface GoodreadsBook {
  goodreadsId?: string;
  title: string;
  authors: string[];
  isbn?: string;
  pageCount?: number;
  firstPublishYear?: number;
  /** 1–5. Goodreads writes 0 for "not rated", which is not a rating of zero. */
  rating?: number;
  status: ReadingStatus;
  notes?: string;
  addedAt?: string;
  /** The shelf implied by reading status. */
  statusShelf: string;
  /** The reader's own Goodreads shelves, in the order Goodreads lists them. */
  shelves: string[];
}

export class GoodreadsFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GoodreadsFormatError";
  }
}

const STATUS_SHELF: Record<ReadingStatus, string> = {
  read: "Completed",
  reading: "Reading now",
  unread: "Want to read",
  dnf: "Did not finish",
};

/**
 * Goodreads' "Exclusive Shelf" is one of read / currently-reading / to-read,
 * but a reader can rename or add exclusive shelves, and "did not finish" is the
 * one people overwhelmingly add. Match it by shape rather than exact string.
 */
const readStatus = (exclusive: string): ReadingStatus => {
  const shelf = exclusive.toLowerCase().trim();
  if (/dnf|did.?not.?finish|abandon|unfinish|gave.?up/.test(shelf)) return "dnf";
  if (shelf === "read" || /^(finished|completed)$/.test(shelf)) return "read";
  if (shelf === "currently-reading" || /current|reading/.test(shelf)) return "reading";
  return "unread";
};

const toNumber = (value: string | undefined) => {
  if (!value) return undefined;
  const parsed = Number.parseInt(value.replace(/[^0-9]/g, ""), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
};

/** Goodreads writes dates as YYYY/MM/DD. */
const toIso = (value: string | undefined) => {
  if (!value) return undefined;
  const match = /^(\d{4})\/(\d{2})\/(\d{2})$/.exec(value.trim());
  if (!match) return undefined;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
};

const splitShelves = (value: string | undefined) =>
  (value ?? "")
    .split(",")
    .map((shelf) => shelf.trim())
    .filter(Boolean)
    // These duplicate the exclusive shelf, which is handled separately.
    .filter((shelf) => !["read", "currently-reading", "to-read"].includes(shelf.toLowerCase()));

/** "sci-fi-favourites" reads better on a brass plate as "Sci Fi Favourites". */
export const prettyShelfName = (slug: string) => titleCase(slug.replace(/[-_]+/g, " ").trim());

export const parseGoodreadsCsv = (text: string): GoodreadsBook[] => {
  const rows = parseCsvRows(text);
  if (rows.length === 0) throw new GoodreadsFormatError("That file is empty.");

  const columns = Object.keys(rows[0]);
  if (!columns.includes("title") || !columns.includes("author")) {
    throw new GoodreadsFormatError(
      "That does not look like a Goodreads export — it has no Title and Author columns. Use Goodreads → My Books → Import and export → Export Library."
    );
  }

  const books: GoodreadsBook[] = [];

  for (const row of rows) {
    const title = row["title"];
    if (!title) continue;

    const status = readStatus(row["exclusive shelf"] ?? "");
    const rating = toNumber(row["my rating"]);
    const additional = (row["additional authors"] ?? "")
      .split(",")
      .map((name) => name.trim())
      .filter(Boolean);

    // A review and a private note are different things; keep both, labelled.
    const review = row["my review"]?.trim();
    const priv = row["private notes"]?.trim();
    const notes = [review, priv && `Private note: ${priv}`].filter(Boolean).join("\n\n") || undefined;

    books.push({
      goodreadsId: unwrapCsvValue(row["book id"] ?? "") || undefined,
      title,
      authors: [row["author"], ...additional].filter(Boolean),
      // ISBN-13 first: it is what the Open Library lookup matches best.
      isbn: unwrapCsvValue(row["isbn13"] ?? "") || unwrapCsvValue(row["isbn"] ?? "") || undefined,
      pageCount: toNumber(row["number of pages"]),
      firstPublishYear: toNumber(row["original publication year"]) ?? toNumber(row["year published"]),
      rating: rating && rating > 0 ? Math.min(5, rating) : undefined,
      status,
      notes,
      addedAt: toIso(row["date added"]),
      statusShelf: STATUS_SHELF[status],
      shelves: splitShelves(row["bookshelves"]),
    });
  }

  if (books.length === 0) {
    throw new GoodreadsFormatError("That file has the right columns but no book rows in it.");
  }

  return books;
};

export interface GoodreadsSummary {
  total: number;
  byStatus: { status: ReadingStatus; label: string; count: number }[];
  shelves: string[];
  withIsbn: number;
}

export const summarize = (books: GoodreadsBook[]): GoodreadsSummary => {
  const counts = new Map<ReadingStatus, number>();
  const shelves = new Set<string>();

  for (const book of books) {
    counts.set(book.status, (counts.get(book.status) ?? 0) + 1);
    for (const shelf of book.shelves) shelves.add(shelf);
  }

  return {
    total: books.length,
    byStatus: (["read", "reading", "unread", "dnf"] as ReadingStatus[])
      .filter((status) => counts.has(status))
      .map((status) => ({ status, label: STATUS_SHELF[status], count: counts.get(status)! })),
    shelves: [...shelves].sort(),
    withIsbn: books.filter((book) => book.isbn).length,
  };
};
