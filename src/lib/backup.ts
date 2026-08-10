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
