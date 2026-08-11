/**
 * A CSV reader that follows RFC 4180 properly.
 *
 * This exists because `line.split(",")` cannot read a Goodreads export. Reviews
 * and private notes routinely contain commas, quotation marks and hard line
 * breaks, all of which are legal inside a quoted field — and a naive split does
 * not fail loudly on them, it silently shifts every later column by one and
 * imports a library of nonsense.
 */
export const parseCsv = (input: string): string[][] => {
  // Excel writes a BOM; left in place it becomes part of the first header name.
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;

  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  let index = 0;

  while (index < text.length) {
    const char = text[index];

    if (quoted) {
      if (char === '"') {
        // A doubled quote inside a quoted field is one literal quote.
        if (text[index + 1] === '"') {
          field += '"';
          index += 2;
          continue;
        }
        quoted = false;
        index += 1;
        continue;
      }
      field += char;
      index += 1;
      continue;
    }

    if (char === '"') {
      quoted = true;
      index += 1;
      continue;
    }

    if (char === ",") {
      row.push(field);
      field = "";
      index += 1;
      continue;
    }

    if (char === "\r") {
      index += 1;
      continue;
    }

    if (char === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      index += 1;
      continue;
    }

    field += char;
    index += 1;
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((entry) => entry.length > 1 || entry[0]?.trim());
};

/**
 * Reads a CSV into objects keyed by header name, matched case- and
 * space-insensitively so a column renamed "Book Id" vs "BookId" still lands.
 */
export const parseCsvRows = (input: string): Record<string, string>[] => {
  const [header, ...body] = parseCsv(input);
  if (!header) return [];

  const keys = header.map((name) => name.trim().toLowerCase().replace(/\s+/g, " "));

  return body.map((cells) => {
    const record: Record<string, string> = {};
    keys.forEach((key, position) => {
      record[key] = (cells[position] ?? "").trim();
    });
    return record;
  });
};

/**
 * Goodreads wraps identifiers as `="9780441013593"` so spreadsheets do not
 * strip the leading zeros of an ISBN-10. Unwrap that, and treat the empty
 * wrapper `=""` as no value at all.
 */
export const unwrapCsvValue = (value: string) => {
  const match = /^="(.*)"$/.exec(value.trim());
  return (match ? match[1] : value).trim();
};
