/**
 * Stored values are deliberately terse and frozen — they are already written to
 * people's browsers. Only the labels changed when "Did not finish" was added.
 */
export type ReadingStatus = "unread" | "reading" | "read" | "dnf";

export const READING_STATUSES: { value: ReadingStatus; label: string; short: string }[] = [
  { value: "reading", label: "Reading", short: "Reading" },
  { value: "read", label: "Completed", short: "Completed" },
  { value: "unread", label: "Want to read", short: "Want to read" },
  { value: "dnf", label: "Did not finish", short: "Unfinished" },
];

export const statusLabel = (status: ReadingStatus) =>
  READING_STATUSES.find((item) => item.value === status)?.label ?? "Want to read";

export interface Book {
  id: string;
  /** Open Library work key, e.g. "/works/OL59863W". Absent for manual entries. */
  workKey?: string;
  /**
   * Kept so a later Goodreads export can be matched against this book instead
   * of importing a second copy of it. Goodreads has no API to sync against, so
   * re-importing the export is the sync.
   */
  goodreadsId?: string;
  isbn?: string;
  title: string;
  subtitle?: string;
  authors: string[];
  firstPublishYear?: number;
  /** Median across editions. Drives spine thickness, so it is always approximate. */
  pageCount?: number;
  coverId?: number;
  subjects: string[];
  status: ReadingStatus;
  rating?: number;
  notes?: string;
  addedAt: string;
  /**
   * User overrides for the generated spine. Everything here is optional —
   * when absent the value is derived from the book's own metadata.
   */
  spine?: {
    hue?: number;
    thickness?: number;
    height?: number;
    style?: number;
    /** Turned face-out, so the cover shows instead of the spine. */
    faceOut?: boolean;
  };
}

export interface Shelf {
  id: string;
  name: string;
  bookIds: string[];
}

export interface Library {
  version: 1;
  shelves: Shelf[];
  books: Record<string, Book>;
}

export type Theme = "light" | "dark" | "system";

/** How the bookcase is divided into sections. */
export type GroupMode = "shelves" | "status" | "genre";

/**
 * How far back you are standing from the case. "all" has no fixed scale — the
 * case solves for whatever makes the entire library fit the screen, so it keeps
 * working whether there are 40 books or 4000.
 */
export type ZoomLevel = "near" | "mid" | "far" | "all";

/**
 * Far is calibrated, not guessed. On a 375px phone a section has ~297px of
 * usable width, so books-per-row is 297/(27·s) and the row count is
 * 340/(297/(27·s)); at s = 0.22 that puts a 340-book library in 8 rows of about
 * 54px — a little over 500px of case, which fits one screen with the header.
 * At the previous 0.32 the same library needed 13 rows and ran to 1145px, so
 * "see it all at once" quietly became "scroll a bit".
 */
export const ZOOM_SCALE: Record<Exclude<ZoomLevel, "all">, number> = {
  near: 1,
  mid: 0.55,
  far: 0.22,
};

export interface Settings {
  theme: Theme;
  /** Off means no request ever reaches the Open Library cover CDN. */
  showCovers: boolean;
  /** Books lean into gaps and tilt on hover. Off is calmer and cheaper. */
  livelyShelves: boolean;
  groupMode: GroupMode;
  zoom: ZoomLevel;
}
