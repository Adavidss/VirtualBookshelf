import type { Book } from "@/types";
import { searchBooks } from "@/lib/openLibrary";

/**
 * Filling in what a Goodreads export leaves out.
 *
 * The export has no subjects, and subjects are what a spine's colour is derived
 * from — so without this step an imported library is a wall of randomly hued
 * books, which is precisely the thing the generator exists to avoid. Covers and
 * a canonical page count come along for free.
 *
 * ISBNs go through Open Library's Books API, which takes many bibkeys at once:
 * a 500-book import is roughly a dozen requests rather than five hundred.
 * Anything without an ISBN falls back to a title search, one request each,
 * which is why that phase is capped and runs last.
 */

const BATCH_SIZE = 40;
/** Open Library is free and unauthenticated; do not hammer it. */
const BATCH_PAUSE_MS = 220;
const SEARCH_PAUSE_MS = 320;
/** Title-search fallback is one request per book, so it is bounded. */
const MAX_TITLE_LOOKUPS = 150;

export interface EnrichCandidate {
  id: string;
  title: string;
  authors: string[];
  isbn?: string;
}

export interface EnrichPatch {
  id: string;
  patch: Partial<Book>;
}

export interface EnrichProgress {
  done: number;
  total: number;
  matched: number;
  /** Books skipped because the title-search budget ran out. */
  skipped: number;
}

interface BooksApiRecord {
  title?: string;
  number_of_pages?: number;
  publish_date?: string;
  cover?: { small?: string; medium?: string; large?: string };
  subjects?: { name?: string }[];
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const normalizeTitle = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/**
 * Guards the title-search fallback. An ISBN is an exact identifier, but a
 * search just returns the best guess for the words it was given — and the top
 * hit for a common title can easily be a different book. Attaching someone
 * else's cover and subjects to a book is worse than leaving it with the art the
 * generator drew, so a match has to actually look like the book asked for.
 */
const titlesAgree = (asked: string, found: string) => {
  const a = normalizeTitle(asked);
  const b = normalizeTitle(found);
  if (!a || !b) return false;
  if (a === b || a.startsWith(b) || b.startsWith(a)) return true;

  const askedWords = new Set(a.split(" ").filter((word) => word.length > 2));
  const foundWords = b.split(" ").filter((word) => word.length > 2);
  if (askedWords.size === 0 || foundWords.length === 0) return false;

  const shared = foundWords.filter((word) => askedWords.has(word)).length;
  return shared / Math.min(askedWords.size, foundWords.length) >= 0.6;
};

/** Covers come back as URLs; the app stores the numeric id behind them. */
const coverIdFrom = (cover: BooksApiRecord["cover"]) => {
  const url = cover?.large ?? cover?.medium ?? cover?.small;
  const match = url ? /\/b\/id\/(\d+)-/.exec(url) : null;
  return match ? Number(match[1]) : undefined;
};

const yearFrom = (publishDate: string | undefined) => {
  const match = publishDate ? /(\d{4})/.exec(publishDate) : null;
  return match ? Number(match[1]) : undefined;
};

/**
 * Only ever fills gaps. The reader's own Goodreads data — their page count,
 * their publication year — outranks a guess from an edition record we picked.
 */
const patchFrom = (record: BooksApiRecord, existing: EnrichCandidate): Partial<Book> | null => {
  const subjects = (record.subjects ?? [])
    .map((subject) => subject.name)
    .filter((name): name is string => Boolean(name))
    .slice(0, 24);

  const patch: Partial<Book> = {};
  if (subjects.length > 0) patch.subjects = subjects;

  const coverId = coverIdFrom(record.cover);
  if (coverId) patch.coverId = coverId;

  if (record.number_of_pages) patch.pageCount = record.number_of_pages;
  const year = yearFrom(record.publish_date);
  if (year) patch.firstPublishYear = year;

  void existing;
  return Object.keys(patch).length > 0 ? patch : null;
};

export const enrichFromOpenLibrary = async (
  candidates: EnrichCandidate[],
  {
    onPatches,
    onProgress,
    signal,
  }: {
    onPatches: (patches: EnrichPatch[]) => void;
    onProgress: (progress: EnrichProgress) => void;
    signal: AbortSignal;
  }
): Promise<EnrichProgress> => {
  const withIsbn = candidates.filter((candidate) => candidate.isbn);
  const withoutIsbn = candidates.filter((candidate) => !candidate.isbn);

  const progress: EnrichProgress = { done: 0, total: candidates.length, matched: 0, skipped: 0 };

  for (let start = 0; start < withIsbn.length; start += BATCH_SIZE) {
    if (signal.aborted) return progress;

    const batch = withIsbn.slice(start, start + BATCH_SIZE);
    const bibkeys = batch.map((candidate) => `ISBN:${candidate.isbn}`).join(",");

    try {
      const response = await fetch(
        `https://openlibrary.org/api/books?bibkeys=${encodeURIComponent(bibkeys)}&format=json&jscmd=data`,
        { signal }
      );
      if (response.ok) {
        const payload = (await response.json()) as Record<string, BooksApiRecord>;
        const patches: EnrichPatch[] = [];

        for (const candidate of batch) {
          // Unknown ISBNs are simply absent from the response.
          const record = payload[`ISBN:${candidate.isbn}`];
          if (!record) continue;
          const patch = patchFrom(record, candidate);
          if (patch) patches.push({ id: candidate.id, patch });
        }

        progress.matched += patches.length;
        if (patches.length > 0) onPatches(patches);
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return progress;
      // A failed batch is not a failed import — those books keep their
      // generated art and can be enriched again later.
    }

    progress.done += batch.length;
    onProgress({ ...progress });
    if (start + BATCH_SIZE < withIsbn.length) await sleep(BATCH_PAUSE_MS);
  }

  const lookups = withoutIsbn.slice(0, MAX_TITLE_LOOKUPS);
  progress.skipped = withoutIsbn.length - lookups.length;

  for (const candidate of lookups) {
    if (signal.aborted) return progress;

    try {
      const query = [candidate.title, candidate.authors[0]].filter(Boolean).join(" ");
      const [best] = await searchBooks(query, { limit: 1, signal });
      if (best && titlesAgree(candidate.title, best.title)) {
        const patch: Partial<Book> = { workKey: best.workKey };
        if (best.subjects.length > 0) patch.subjects = best.subjects;
        if (best.coverId) patch.coverId = best.coverId;
        if (best.pageCount) patch.pageCount = best.pageCount;
        if (best.firstPublishYear) patch.firstPublishYear = best.firstPublishYear;
        progress.matched += 1;
        onPatches([{ id: candidate.id, patch }]);
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return progress;
    }

    progress.done += 1;
    onProgress({ ...progress });
    await sleep(SEARCH_PAUSE_MS);
  }

  progress.done += progress.skipped;
  onProgress({ ...progress });
  return progress;
};
