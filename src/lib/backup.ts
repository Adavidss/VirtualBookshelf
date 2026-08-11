import type { Library } from "@/types";

const download = (filename: string, contents: string, type: string) => {
  const url = URL.createObjectURL(new Blob([contents], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
};

const stamp = () => new Date().toISOString().slice(0, 10);

export const exportJson = (library: Library) => {
  download(`virtual-bookshelf-${stamp()}.json`, JSON.stringify(library, null, 2), "application/json");
};

const LAST_BACKUP_KEY = "vb.lastBackup";

export const readLastBackup = (): string | null => {
  try {
    return localStorage.getItem(LAST_BACKUP_KEY);
  } catch {
    return null;
  }
};

const markBackedUp = () => {
  try {
    localStorage.setItem(LAST_BACKUP_KEY, new Date().toISOString());
  } catch {
    // Only affects the "last backed up" label.
  }
};

export class BackupCancelled extends Error {
  constructor() {
    super("Backup cancelled");
    this.name = "BackupCancelled";
  }
}

/**
 * Writes the library out as a file the phone keeps.
 *
 * On iOS this goes through the share sheet, which is the only route to "Save to
 * Files" or iCloud Drive — and iCloud is the one copy that survives the website
 * data being cleared, the app being removed from the Home Screen, or a new
 * phone. Everywhere else it falls back to an ordinary download.
 *
 * Must be called straight from a tap: `navigator.share` requires a user
 * gesture and will reject if it is awaited behind anything else first.
 */
export const saveBackupFile = async (library: Library): Promise<"shared" | "downloaded"> => {
  const name = `virtual-bookshelf-${stamp()}.json`;
  const json = JSON.stringify(library, null, 2);

  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    const file = new File([json], name, { type: "application/json" });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: "Virtual Bookshelf backup" });
        markBackedUp();
        return "shared";
      } catch (error) {
        // Dismissing the share sheet is a decision, not a failure — falling
        // back to a download here would drop a file the reader just declined.
        if (error instanceof DOMException && error.name === "AbortError") throw new BackupCancelled();
      }
    }
  }

  download(name, json, "application/json");
  markBackedUp();
  return "downloaded";
};

const csvCell = (value: string | number | undefined) => {
  const text = value === undefined ? "" : String(value);
  // A title containing a comma, quote or newline has to be quoted, or the
  // whole row shifts by a column when it is read back.
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export const exportCsv = (library: Library) => {
  const shelfOf = new Map<string, string>();
  for (const shelf of library.shelves) {
    for (const id of shelf.bookIds) shelfOf.set(id, shelf.name);
  }

  const header = ["Title", "Authors", "First published", "Pages", "Shelf", "Status", "Rating", "Added", "Notes"];
  const rows = Object.values(library.books).map((book) =>
    [
      csvCell(book.title),
      csvCell(book.authors.join("; ")),
      csvCell(book.firstPublishYear),
      csvCell(book.pageCount),
      csvCell(shelfOf.get(book.id)),
      csvCell(book.status),
      csvCell(book.rating),
      csvCell(book.addedAt.slice(0, 10)),
      csvCell(book.notes),
    ].join(",")
  );

  download(`virtual-bookshelf-${stamp()}.csv`, [header.join(","), ...rows].join("\n"), "text/csv");
};

export const readJsonFile = (file: File): Promise<unknown> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("That file could not be read."));
    reader.onload = () => {
      try {
        resolve(JSON.parse(String(reader.result)));
      } catch {
        reject(new Error("That file is not valid JSON."));
      }
    };
    reader.readAsText(file);
  });
