# Virtual Bookshelf conventions

Read this before writing a component. Everything here already exists — do not rebuild it.

## Imports

Always use the `@/` alias (`@/components/...`, `@/lib/...`, `@/types`).
`verbatimModuleSyntax` is on: type-only imports **must** use `import type { … }`.
Strict TypeScript with `noUnusedLocals` and `noUnusedParameters` — an unused import fails the build.

## Design tokens (Tailwind v4, defined in `src/index.css`)

Colours are semantic. Never write a raw hex in a component, and never use Tailwind's stock
palette (`gray-500`, `amber-600`, …) — those are not theme-aware and break dark mode.

| Token | Use |
| --- | --- |
| `bg-bg`, `bg-bg-sunk` | page backgrounds |
| `bg-surface`, `bg-surface-2`, `bg-surface-3` | cards, insets, raised chips |
| `text-ink`, `text-ink-soft`, `text-ink-muted`, `text-ink-faint` | text, descending emphasis |
| `border-line`, `border-line-strong` | hairlines and stronger dividers |
| `bg-primary` / `text-primary-ink` | primary actions |
| `text-accent` / `bg-accent` / `text-accent-ink` | brass — the highlight, used sparingly |
| `text-walnut`, `text-oak`, `text-brass`, `text-gilt`, `text-inkblue`, `text-moss`, `text-clay`, `text-plum` | brand accents |
| `rounded-card` (1.25rem), `rounded-xl2` (1.75rem) | card radii |
| `shadow-xs/sm/md/lg/xl` | brown-tinted elevation |
| `font-display` | Fraunces, headings only |

**The `--wood-*` tokens are furniture, not theme.** They only dim between light and dark, as
if the room light went down. A bookcase does not invert, and neither do the books on it: spine
colours are identical in both themes by design.

Utilities: `grain`, `lift`, `press`, `glass`, `no-scrollbar`, `skeleton`, `text-balance`,
`text-pretty`, `wood`, `wood-top`, `scene`, `preserve-3d`.

## The 3D case — rules that are easy to break

1. **`preserve-3d` must be unbroken** from the perspective root down to every face. Any
   ancestor in that chain with `overflow` other than `visible`, a filter, or `opacity < 1`
   flattens the whole subtree. The horizontal scroller therefore sits *above* the case and
   holds the `perspective`; it is never inside it.
2. **Faces use the centred-cube construction**: `translate(-50%, -50%) <rotate> translateZ(half)`.
   The box is then pushed back by half its depth so its front face lands on `z = 0`.
3. **Gradient direction depends on the rotation.** `rotateX(90deg)` swings an element's bottom
   edge towards the viewer, so 0% ends up at the *back* of the case. Getting this backwards puts
   a bright rim along the back of every shelf.
4. **Backfaces stay visible.** Shelves above the camera are seen from below, where a book's top
   face viewed from behind is what reads as its underside.
5. **Anything attached to the front of a board needs real z separation** (~20px). Shelves below
   the camera show their own board's top surface, which projects up across the front edge and
   will otherwise cover a name plate.
6. **Book geometry is proportional, never absolute.** Depth and cover width are fractions of the
   book's height. Fixed pixel bounds look fine at the near zoom and fall apart at the far one —
   a 92px depth floor on a 43px-tall book turned every page block into a white spike above the
   boards.
7. **The case never scrolls sideways.** Sections pack their books into rows that fit the frame
   (`packRows`), each row getting its own board. Seeing the whole library at once is the point.
8. **`measureCaseHeight` must stay in step with what `Section` renders.** The `All` zoom binary
   searches it to find a scale that fits, so if the renderer and the measurer disagree about a
   row's height the fit is silently wrong. `rowOpening` and `railHeight` are shared for exactly
   this reason — do not inline either of them.
9. **Metric floors stay small.** `caseMetrics` floors that look harmless cap how far the case can
   shrink, which quietly limits how much `All` can ever fit: the furniture stops shrinking while
   only the books carry on.

## Components that already exist

```
@/components/ui/Button      Button (variant: primary|accent|secondary|subtle|ghost|outline|danger,
                            size: xs|sm|md|lg|icon|icon-sm, loading), buttonClasses() for links
@/components/ui/Card        Card (interactive), CardHeader, CardTitle, CardDescription, CardBody
@/components/ui/Chip        Chip (tone: neutral|outline|accent|moss|clay|inkblue|plum|brass), FilterChip
@/components/ui/Field       Input, Textarea, Select, Field (renders a real <label for>)
@/components/ui/Segmented   Segmented<T> — a radiogroup, arrow keys included
@/components/ui/Sheet       Sheet — native <dialog>, so focus trapping and Esc come free
@/components/ui/Skeleton    Skeleton, SearchResultSkeleton
@/components/ui/Switch      Switch (label + description built in)
@/components/ui/Toast       useToast() -> { toast(message, { tone, action }) }

@/components/shared/Page    Container, PageHeader, SectionHeader, EmptyState, useDocumentMeta
@/components/layout/AppShell  Header, nav and footer. Never add your own.
@/components/shelf/Bookcase   The case: frame, sections, zoom, drag ghost, keyboard moves
@/components/shelf/Section    One heading and the rows beneath it; packRows(), caseMetrics()
@/components/shelf/BookSpine  One book in 3D. The visual heart of the app.
@/components/book/AddBookSheet, BookDetailSheet
```

## Data and state

```
@/lib/library      useLibrary() — shelves, books, allBooks, booksOnShelf, shelfOfBook,
                   findByWorkKey, addShelf, renameShelf, removeShelf, moveShelf,
                   addBook, updateBook, removeBook, moveBook, replaceLibrary, resetLibrary
@/lib/settings     useSettings() — settings, resolvedTheme, update, setTheme
@/lib/spine        designSpine, fitSpineText, classifyGenre, genreLabel, textureLayer
@/lib/openLibrary  searchBooks, fetchWork, coverUrl, workUrl
@/lib/useShelfDrag useShelfDrag({ onDrop, touchEnabled })
@/lib/backup       exportJson, exportCsv, readJsonFile
@/lib/csv          parseCsv, parseCsvRows, unwrapCsvValue — RFC4180, not split(",")
@/lib/goodreads    parseGoodreadsCsv, summarize, prettyShelfName
@/lib/enrich       enrichFromOpenLibrary — batched ISBN lookup, guarded title fallback
@/lib/utils        cn, clamp, mapRange, hashString, seededRandom, uid, pluralize, formatDate, …
```

`useLibrary` sanitises on load **and on import** — a hand-edited backup file is exactly as
untrusted as corrupt storage. There is always at least one shelf, and no book is ever orphaned.

`mergeBooks` is the import path and must stay idempotent: running the same file twice adds
nothing the second time. It matches on Goodreads id → ISBN → work key → title+author, updates
in place, and never moves a book that is already shelved. Its counters are reset inside the
updater because React invokes that updater twice in development.

## Rules that matter

1. **Never fabricate.** No invented ratings, blurbs, page counts or subjects. Where Open Library
   has nothing, show nothing. Page counts are medians across editions, so they are always
   presented as approximate.
2. **The spine generator must stay deterministic.** Everything random comes from a hash of the
   book's identity — never `Math.random`, never insertion order. A book that changes colour
   between sessions is a bug.
3. **Mobile first.** Tap targets ≥ 36px. Touch dragging is opt-in via Arrange mode, because a
   full shelf leaves no room to scroll past the books.
4. **Every drag has a keyboard equivalent.** Alt + arrows move a focused book, and moves are
   announced in a live region.
5. **Every empty state is designed** — `EmptyState` with a real next action, never a bare
   "No data".
6. **Every loading state is a skeleton**, not a spinner, wherever the layout is known ahead.
7. **Accessibility**: real buttons for actions and links for navigation, `aria-label` on
   icon-only controls, labels tied to inputs, never colour as the only signal.
8. **No emoji in the UI.** Icons come from `lucide-react`.
9. **Respect `settings.showCovers`.** When it is off, make no image request at all.
10. **No new dependencies.** The bundle carries React, the router, lucide, clsx and
    tailwind-merge — nothing else. framer-motion was removed once it turned out to be 43 kB
    gzipped to animate toasts that CSS handles fine.
