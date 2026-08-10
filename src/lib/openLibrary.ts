/**
 * Open Library client.
 *
 * Keyless and CORS-open (`access-control-allow-origin: *`), which is the whole
 * reason this app needs no backend. Nothing here is cached to disk: search is
 * transient, and once a book is shelved every field it needs lives in the
 * library store.
 */

const SEARCH_URL = "https://openlibrary.org/search.json";
const COVER_URL = "https://covers.openlibrary.org/b/id";

const SEARCH_FIELDS = [
  "key",
  "title",
  "subtitle",
  "author_name",
  "first_publish_year",
  "cover_i",
  "number_of_pages_median",
  "subject",
  "edition_count",
  "language",
].join(",");

export interface BookSearchResult {
  workKey: string;
  title: string;
  subtitle?: string;
  authors: string[];
  firstPublishYear?: number;
  pageCount?: number;
  coverId?: number;
  subjects: string[];
  editionCount?: number;
}

interface SearchDoc {
  key?: string;
  title?: string;
  subtitle?: string;
  author_name?: string[];
  first_publish_year?: number;
  cover_i?: number;
  number_of_pages_median?: number;
  subject?: string[];
  edition_count?: number;
}

const toResult = (doc: SearchDoc): BookSearchResult | null => {
  if (!doc.key || !doc.title) return null;
  return {
    workKey: doc.key,
    title: doc.title,
    subtitle: doc.subtitle,
    authors: doc.author_name ?? [],
    firstPublishYear: doc.first_publish_year,
    pageCount: doc.number_of_pages_median,
    coverId: doc.cover_i,
    // The raw subject list runs to hundreds of entries in every language the
    // work was catalogued in; the spine only needs a handful to pick a palette.
    subjects: (doc.subject ?? []).slice(0, 24),
    editionCount: doc.edition_count,
  };
};

export class OpenLibraryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OpenLibraryError";
  }
}

export const searchBooks = async (
  query: string,
  { signal, limit = 18 }: { signal?: AbortSignal; limit?: number } = {}
): Promise<BookSearchResult[]> => {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const url = `${SEARCH_URL}?q=${encodeURIComponent(trimmed)}&limit=${limit}&fields=${SEARCH_FIELDS}`;

  let response: Response;
  try {
    response = await fetch(url, { signal });
  } catch (error) {
    // An abort is the caller superseding this search, not a failure to report.
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new OpenLibraryError("Could not reach Open Library. Check your connection.");
  }

  if (!response.ok) {
    throw new OpenLibraryError(`Open Library returned ${response.status}.`);
  }

  const payload = (await response.json()) as { docs?: SearchDoc[] };
  return (payload.docs ?? []).map(toResult).filter((item): item is BookSearchResult => item !== null);
};

export interface WorkDetail {
  description?: string;
  subjects: string[];
}

const readDescription = (value: unknown): string | undefined => {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && "value" in value) {
    const inner = (value as { value: unknown }).value;
    if (typeof inner === "string") return inner;
  }
  return undefined;
};

/** Work descriptions are not in the search index, so they need a second call. */
export const fetchWork = async (workKey: string, { signal }: { signal?: AbortSignal } = {}): Promise<WorkDetail> => {
  const response = await fetch(`https://openlibrary.org${workKey}.json`, { signal });
  if (!response.ok) throw new OpenLibraryError(`Open Library returned ${response.status}.`);

  const payload = (await response.json()) as { description?: unknown; subjects?: string[] };
  const description = readDescription(payload.description);

  return {
    // Descriptions are user-contributed and often carry a trailing source note.
    description: description?.split(/\r?\n----+/)[0].trim(),
    subjects: payload.subjects ?? [],
  };
};

/**
 * `default=false` makes a missing cover 404 instead of returning Open Library's
 * blank placeholder image — without it every coverless book renders an empty
 * grey rectangle that no `onError` handler can detect.
 */
export const coverUrl = (coverId: number, size: "S" | "M" | "L" = "M") =>
  `${COVER_URL}/${coverId}-${size}.jpg?default=false`;

export const workUrl = (workKey: string) => `https://openlibrary.org${workKey}`;
