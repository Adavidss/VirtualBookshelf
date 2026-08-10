export type ReadingStatus = "unread" | "reading" | "read";

export const READING_STATUSES: { value: ReadingStatus; label: string }[] = [
  { value: "unread", label: "Unread" },
  { value: "reading", label: "Reading" },
  { value: "read", label: "Read" },
];

export interface Book {
  id: string;
  /** Open Library work key, e.g. "/works/OL59863W". Absent for manual entries. */
  workKey?: string;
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

export interface Settings {
  theme: Theme;
  /** Off means no request ever reaches the Open Library cover CDN. */
  showCovers: boolean;
  /** Books lean into gaps and tilt on hover. Off is calmer and cheaper. */
  livelyShelves: boolean;
}
