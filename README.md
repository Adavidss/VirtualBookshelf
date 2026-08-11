# Virtual Bookshelf

A bookshelf you can actually look at. Search Open Library for a book you own, and
it arrives on the shelf as a **generated spine** — thickness from its page count,
height from the format its subjects imply, colour from its genre. Arrange the
shelves by hand.

Live at **[kidsdc.org/VirtualBookshelf](https://www.kidsdc.org/VirtualBookshelf/)**.

## What it does

- **A bookcase rendered in CSS 3D.** Books are real DOM elements with three faces
  (spine, page block, board edge) in a shared 3D space. Spine text is real text —
  selectable, searchable, screen-readable, and sharp at any zoom.
- **Every spine is drawn, not photographed.** See [the spine generator](src/lib/spine.ts).
- **Stand back from it.** Near · Mid · Far · All scales the whole case. Far is a
  fixed step; **All** has no fixed scale at all — it solves for the largest size
  at which the entire library still fits the screen, so it works with 40 books
  or 1500. Tested at 1500 across 16 sections: every book on one phone screen.
- **Three ways to group it.** *Shelves* are yours to arrange by hand. *Status*
  and *Genre* are derived views the books sort themselves into, so they are
  read-only: a book is in Completed because it is marked completed, not because
  it was filed there.
- **Named shelves you arrange.** Drag a book along a shelf or onto another one.
  Books tip out when you point at them, and lean into the gap at the end of a
  loose shelf.
- **Open Library for everything factual.** Titles, authors, years, page counts,
  subjects, covers and descriptions. Keyless and CORS-open, so there is no
  backend and no API key.
- **Local only, with a way out.** The library lives in `localStorage`. Nothing is
  uploaded. See [Backups](#backups) — this matters more than it sounds on iOS.

## How a spine is decided

Everything is derived from the book's own metadata, and everything random is
drawn from a hash of the book's identity — so a book looks the same forever, on
every device.

| Property | Comes from |
| --- | --- |
| Thickness | Median page count across editions, on a square-root curve |
| Height | The format its genre implies, plus a hashed jitter |
| Colour | Genre, classified from the subject list; hue varies within the genre's range |
| Binding style | Hashed, from ten treatments — including `hubs` (the raised bands of a sewn binding), `morocco` (a contrasting tooled leather label), `triband` and `deco` |
| Ornament | Hashed: a diamond, ring, lozenge or triple-dot device at the tail |
| Foil | Dark bindings get metallic gilt; pale ones a deeper tone of themselves, because foil on pale cloth just looks muddy |
| Texture | Hashed: cloth, leather, or paper |

Every spine also carries the shading of a rounded spine and darker head and tail
caps. That shading does most of the work — a real spine is a section of a
cylinder, and without it a shelf reads as a bar chart.
| Type size | Fitted to the spine — shrunk to fit before anything is truncated |

Genre classification matches **whole words**, not substrings. This matters more
than it sounds: `"war"` is inside `"award"`, so every Hugo and Nebula winner was
briefly filed under History, and `"logic"` is inside `"biological"`, which sent
*Silent Spring* to Philosophy.

## Backups

Everything is stored on the device, which means it can be lost. There are two
layers, and they protect against different things — the distinction is the whole
point, so the UI states it plainly rather than implying the app is safer than it is.

**Restore points** ([`src/lib/snapshots.ts`](src/lib/snapshots.ts)) are automatic
copies in IndexedDB, kept roughly hourly, twelve deep. If `localStorage` comes
back missing on load, the newest one is restored automatically and the reader is
told. This covers a corrupted value, a failed write, a bad import, an accidental
delete. It does **not** survive clearing website data — IndexedDB is
script-writable storage too, so iOS discards both together.

**A backup file** is the only copy that survives a wipe, a new phone, or Safari
evicting the site's storage. On iOS it goes through the share sheet, so it can
land in Files or iCloud Drive; elsewhere it downloads. Since it can only be made
deliberately, Settings shows when the last one happened and the bookcase nudges
once when a real library has never been backed up.

A deliberate Reset leaves the storage key present but empty, which is what stops
auto-recovery from undoing it.

## Goodreads

Goodreads retired its public API in December 2020 and issues no new keys, so
nothing can connect to a Goodreads account directly. The library export is the
supported route, and it carries more than the API ever did: shelves, ratings,
review text, page counts and read dates.

**Import** — Goodreads → My Books → Import and export → Export Library, then
feed that CSV to Settings → Goodreads.

**"Sync"** — export again whenever and import again. Books already here are
matched on their Goodreads id, then ISBN, then title and author, and are
updated in place. Nothing is duplicated, and a book you arranged by hand stays
exactly where you put it.

What the export lacks is **subjects**, which is what colours a spine — so
without help an imported library is a wall of randomly hued books. The import
therefore offers to enrich from Open Library: ISBNs go through the Books API in
batches of 40, and anything without one falls back to a title search that only
accepts a result whose title actually agrees with the book asked for.

## Running it

```bash
npm install && npm run dev
```

Dev server on port 3150. `npm run build` typechecks and builds; `npm run lint`
runs oxlint.

## Deployment

Pushing to `main` builds and publishes to GitHub Pages via
[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml). The site is a
project site under `/VirtualBookshelf/`, so `vite.config.ts` sets `base` and
`public/404.html` restores deep links.

## Conventions

See [CONVENTIONS.md](CONVENTIONS.md) before writing a component.

## Attribution

Book records, subjects and cover images come from
[Open Library](https://openlibrary.org), a project of the Internet Archive.
No rating, blurb or fact about a book is ever invented — where Open Library has
nothing, the app shows nothing.
