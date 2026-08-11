import type { Book } from "@/types";
import { clamp, hashString, mapRange } from "@/lib/utils";

/**
 * The spine generator.
 *
 * Every book on the shelf is drawn, not photographed, so this file decides what
 * the library actually looks like. Two rules govern all of it:
 *
 *   1. Deterministic. The same book must produce the same spine forever, on
 *      every device. Everything random is drawn from a hash of the book's
 *      identity, never from Math.random or the insertion order.
 *   2. Derived from real metadata. Thickness comes from the page count, height
 *      from the format its subject implies, colour from its genre. The shelf is
 *      readable as data, not just decoration — a fat spine really is a long book.
 */

export type Genre =
  | "scifi"
  | "fantasy"
  | "mystery"
  | "horror"
  | "romance"
  | "history"
  | "biography"
  | "science"
  | "philosophy"
  | "poetry"
  | "art"
  | "children"
  | "travel"
  | "business"
  | "reference"
  | "fiction"
  | "unknown";

/**
 * Binding treatments, borrowed from how spines are actually finished:
 * `hubs` are the raised bands of a sewn leather binding, `morocco` the
 * contrasting leather title label glued between them, `triband` the horizontal
 * three-part paperback livery, `deco` a chevron device at head and foot.
 */
export type SpineStyle =
  | "plain"
  | "banded"
  | "ruled"
  | "label"
  | "blocked"
  | "crest"
  | "hubs"
  | "triband"
  | "morocco"
  | "deco";

const SPINE_STYLES: SpineStyle[] = [
  "plain",
  "banded",
  "ruled",
  "label",
  "blocked",
  "crest",
  "hubs",
  "triband",
  "morocco",
  "deco",
];

export type Ornament = "diamond" | "ring" | "dots" | "lozenge";

const ORNAMENTS: Ornament[] = ["diamond", "ring", "dots", "lozenge"];

interface GenreRule {
  genre: Genre;
  label: string;
  /** Matched case-insensitively as substrings of the subject list. */
  keywords: string[];
  /**
   * Subjects containing any of these never count for this rule, however well a
   * keyword matches. Needed wherever one genre's name contains another's:
   * "science" is a substring of "science fiction", so without this every space
   * opera would be filed next to the physics textbooks.
   */
  exclude?: string[];
  hue: [number, number];
  chroma: [number, number];
  lightness: [number, number];
  /** Multiplier on the base spine height — art books are tall, pulp is short. */
  format: number;
}

/**
 * Order matters: the first rule to reach the top score wins ties, so the more
 * specific genres are listed before the broad ones.
 */
const GENRE_RULES: GenreRule[] = [
  {
    genre: "scifi",
    label: "Science fiction",
    keywords: ["science fiction", "sciencefiction", "space opera", "dystopia", "cyberpunk", "time travel", "interplanetary"],
    hue: [230, 256],
    chroma: [0.09, 0.15],
    lightness: [0.42, 0.62],
    format: 0.97,
  },
  {
    genre: "fantasy",
    label: "Fantasy",
    keywords: ["fantasy", "magic", "wizard", "dragon", "mythology", "fairy tale", "epic"],
    hue: [288, 322],
    chroma: [0.09, 0.16],
    lightness: [0.38, 0.58],
    format: 1.02,
  },
  {
    genre: "horror",
    label: "Horror",
    keywords: ["horror", "ghost", "vampire", "supernatural", "gothic"],
    hue: [8, 32],
    chroma: [0.05, 0.12],
    lightness: [0.18, 0.31],
    format: 0.95,
  },
  {
    genre: "mystery",
    label: "Mystery & crime",
    keywords: ["mystery", "detective", "crime", "thriller", "suspense", "noir", "murder"],
    hue: [248, 276],
    chroma: [0.03, 0.08],
    lightness: [0.24, 0.4],
    format: 0.93,
  },
  {
    genre: "romance",
    label: "Romance",
    keywords: ["romance", "love stories", "courtship"],
    hue: [340, 366],
    chroma: [0.08, 0.15],
    lightness: [0.55, 0.72],
    format: 0.92,
  },
  {
    genre: "children",
    label: "Children's",
    keywords: ["juvenile", "children", "picture book", "young adult", "school stories"],
    hue: [40, 102],
    chroma: [0.12, 0.19],
    lightness: [0.62, 0.79],
    format: 1.06,
  },
  {
    genre: "poetry",
    label: "Poetry",
    keywords: ["poetry", "poems", "verse", "sonnet"],
    hue: [72, 96],
    chroma: [0.05, 0.1],
    lightness: [0.62, 0.8],
    format: 0.9,
  },
  {
    genre: "biography",
    label: "Biography",
    keywords: ["biography", "autobiography", "memoir", "correspondence", "diaries", "letters"],
    hue: [118, 152],
    chroma: [0.04, 0.09],
    lightness: [0.42, 0.58],
    format: 1.0,
  },
  {
    genre: "history",
    label: "History",
    keywords: ["history", "historical", "civilization", "war", "revolution", "antiquities", "archaeology"],
    hue: [54, 82],
    chroma: [0.06, 0.12],
    lightness: [0.4, 0.58],
    format: 1.05,
  },
  {
    genre: "philosophy",
    label: "Philosophy",
    keywords: ["philosophy", "ethics", "metaphysics", "logic", "religion", "theology", "spiritual"],
    hue: [198, 232],
    chroma: [0.015, 0.05],
    lightness: [0.3, 0.46],
    format: 1.01,
  },
  {
    genre: "science",
    label: "Science",
    keywords: [
      "science",
      "physics",
      "physicist",
      "mathematics",
      "metamathematics",
      "biology",
      "chemistry",
      "astronomy",
      "cosmology",
      "universe",
      "quantum",
      "relativity",
      "space and time",
      "medicine",
      "nature",
      "ecology",
      "environmental aspects",
      "toxicology",
      "geology",
      "genetics",
      "evolution",
      "computer",
    ],
    exclude: ["science fiction", "science-fiction", "sciencefiction"],
    hue: [178, 206],
    chroma: [0.07, 0.13],
    lightness: [0.4, 0.6],
    format: 1.04,
  },
  {
    genre: "travel",
    label: "Travel",
    keywords: ["travel", "voyages", "description and travel", "guidebook", "geography"],
    hue: [163, 196],
    chroma: [0.1, 0.15],
    lightness: [0.52, 0.68],
    format: 1.03,
  },
  {
    genre: "business",
    label: "Business",
    keywords: ["business", "economics", "management", "finance", "marketing", "self-help", "success"],
    hue: [222, 246],
    chroma: [0.025, 0.07],
    lightness: [0.35, 0.5],
    format: 0.99,
  },
  {
    genre: "art",
    label: "Art & design",
    keywords: ["art", "architecture", "photography", "design", "painting", "music", "film", "cooking", "cookery"],
    hue: [24, 52],
    chroma: [0.08, 0.14],
    lightness: [0.5, 0.66],
    format: 1.12,
  },
  {
    genre: "reference",
    label: "Reference",
    keywords: ["dictionary", "encyclopedia", "handbook", "reference", "textbook", "study guide", "language"],
    hue: [138, 166],
    chroma: [0.04, 0.08],
    lightness: [0.28, 0.43],
    format: 1.08,
  },
];

/**
 * "Fiction" is what you say about a book when you cannot say anything more
 * specific, so it is scored only after every other genre has failed. Scoring it
 * alongside the rest would make it win almost every time: the word "fiction" is
 * a substring of "science fiction", "juvenile fiction" and a dozen other
 * subjects, so the vaguest label would collect the most matches. Dune is the
 * case that proves it — catalogued under "Fiction", "Fiction, science fiction,
 * general" and "Science fiction", it was landing on the generic red binding
 * instead of the science-fiction blue.
 */
const FICTION_RULE: GenreRule = {
  genre: "fiction",
  label: "Fiction",
  keywords: ["fiction", "novel", "literature", "stories", "classic"],
  hue: [4, 42],
  chroma: [0.06, 0.12],
  lightness: [0.35, 0.55],
  format: 1.0,
};

const UNKNOWN_RULE: GenreRule = {
  genre: "unknown",
  label: "Unshelved",
  keywords: [],
  hue: [0, 360],
  chroma: [0.05, 0.11],
  lightness: [0.35, 0.6],
  format: 1.0,
};

const RULE_BY_GENRE = new Map<Genre, GenreRule>(
  [...GENRE_RULES, FICTION_RULE, UNKNOWN_RULE].map((rule) => [rule.genre, rule])
);

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Keywords match whole words, never bare substrings.
 *
 * Getting this wrong is quietly disastrous, because the failures look like
 * plausible shelving rather than bugs. "war" is inside "award", so every
 * Hugo and Nebula winner was being filed under History — which is how
 * The Dispossessed, a novel about anarchists on a moon, ended up next to SPQR.
 * "logic" is inside "biological", which sent Silent Spring to Philosophy.
 *
 * The trailing `s?` keeps simple plurals matching, so "utopia" still catches
 * the subject "Utopias".
 */
const PATTERNS = new Map<Genre, RegExp[]>(
  [...GENRE_RULES, FICTION_RULE].map((rule) => [
    rule.genre,
    rule.keywords.map((keyword) => new RegExp(`\\b${escapeRegExp(keyword)}s?\\b`)),
  ])
);

export const genreLabel = (genre: Genre) => RULE_BY_GENRE.get(genre)?.label ?? "Unshelved";

/**
 * Scores every genre against the subject list. Subjects arrive roughly in
 * relevance order, so an early match counts for more than a late one — that is
 * what stops a novel that merely *mentions* war being filed under History.
 */
export const classifyGenre = (subjects: string[]): Genre => {
  if (subjects.length === 0) return "unknown";
  const haystack = subjects.map((subject) => subject.toLowerCase());

  const score = (rule: GenreRule) => {
    const patterns = PATTERNS.get(rule.genre) ?? [];
    return haystack.reduce((total, subject, index) => {
      if (rule.exclude?.some((term) => subject.includes(term))) return total;
      const hit = patterns.some((pattern) => pattern.test(subject));
      // Open Library returns subjects roughly by relevance, so an early match
      // counts for more than a late one.
      return hit ? total + 1 / (1 + index * 0.25) : total;
    }, 0);
  };

  let best: Genre = "unknown";
  let bestScore = 0;

  for (const rule of GENRE_RULES) {
    const value = score(rule);
    if (value > bestScore) {
      bestScore = value;
      best = rule.genre;
    }
  }

  // One weak hit on a single late subject is noise, not a classification.
  if (bestScore >= 0.5) return best;

  // Nothing specific stuck. Fall back to plain fiction if it is fiction at all.
  return score(FICTION_RULE) >= 0.5 ? "fiction" : "unknown";
};

export interface SpineDesign {
  /** Spine width in px — the book's thickness on the shelf. */
  thickness: number;
  height: number;
  genre: Genre;
  base: string;
  /** A slightly darker edge tone, used where the spine curves away. */
  shade: string;
  ink: string;
  accent: string;
  /** Legible ink for type set ON the accent, which is a different problem. */
  blockInk: string;
  style: SpineStyle;
  ornament: Ornament;
  /** Decoration is stamped metallic foil rather than a tone of the binding. */
  gilt: boolean;
  texture: "cloth" | "leather" | "paper";
  uppercase: boolean;
  fontWeight: number;
  tracking: number;
  /** Page-block colour for the visible fore-edge and top. */
  paper: string;
  /** True when the spine is too narrow to carry an author line as well. */
  narrow: boolean;
  /** True when it is too narrow for legible text at all. */
  hairline: boolean;
}

const HEIGHT_MIN = 118;
const HEIGHT_MAX = 196;
/**
 * The floor is a touch target, not a design choice. A spine is a tall thin
 * strip, so it forgives a narrow width — but below about 16px a thin paperback
 * becomes genuinely hard to hit with a thumb, and this is a phone app first.
 */
const THICK_MIN = 16;
const THICK_MAX = 46;

const oklch = (l: number, c: number, h: number) => `oklch(${l.toFixed(3)} ${c.toFixed(3)} ${((h % 360) + 360) % 360})`;

/** The book's stable identity for hashing — never its position or add order. */
const seedOf = (book: Book) => book.workKey || `${book.title}::${book.authors.join(",")}` || book.id;

export const designSpine = (book: Book): SpineDesign => {
  const seed = seedOf(book);
  const hash = hashString(seed);

  // Independent low-order slices of one hash, so changing one trait does not
  // shift the others.
  const rHue = ((hash >>> 0) % 1000) / 1000;
  const rLight = ((hash >>> 7) % 1000) / 1000;
  const rChroma = ((hash >>> 13) % 1000) / 1000;
  const rHeight = ((hash >>> 17) % 1000) / 1000;
  const rStyle = (hash >>> 21) % SPINE_STYLES.length;
  const rTexture = (hash >>> 24) % 3;
  const rType = (hash >>> 26) % 4;
  const rOrnament = (hash >>> 11) % ORNAMENTS.length;

  const genre = classifyGenre(book.subjects);
  const rule = RULE_BY_GENRE.get(genre) ?? UNKNOWN_RULE;

  const hue = book.spine?.hue ?? rule.hue[0] + rHue * (rule.hue[1] - rule.hue[0]);
  const lightness = rule.lightness[0] + rLight * (rule.lightness[1] - rule.lightness[0]);
  const chroma = rule.chroma[0] + rChroma * (rule.chroma[1] - rule.chroma[0]);

  // Thickness from page count, on a square-root curve: a 900-page book is
  // visibly fatter than a 300-page one, but not three times fatter.
  const thickness =
    book.spine?.thickness ??
    (book.pageCount
      ? Math.round(mapRange(Math.sqrt(clamp(book.pageCount, 40, 1200)), Math.sqrt(40), Math.sqrt(1200), THICK_MIN, THICK_MAX))
      : Math.round(THICK_MIN + 6 + rChroma * 14));

  // Height from the format its genre implies, jittered so no two neighbours
  // line up exactly, then nudged up for very long books.
  const bulk = book.pageCount ? mapRange(book.pageCount, 100, 900, 0, 10) : 4;
  const height =
    book.spine?.height ??
    Math.round(clamp((HEIGHT_MIN + rHeight * (HEIGHT_MAX - HEIGHT_MIN - 14) + bulk) * rule.format, HEIGHT_MIN, HEIGHT_MAX));

  const style = SPINE_STYLES[book.spine?.style ?? rStyle];

  // Contrast is decided against the actual lightness, so text stays legible
  // whichever end of the genre's range this book landed on.
  const dark = lightness < 0.58;
  const ink = dark ? oklch(0.94, 0.02, hue) : oklch(0.22, 0.035, hue);
  // Gilt on dark bindings, a deeper tone of the base on pale ones.
  const accentLightness = dark ? 0.78 : clamp(lightness - 0.24, 0.2, 0.9);
  const accent = dark ? oklch(0.78, 0.11, 88) : oklch(accentLightness, chroma * 0.9, hue);
  // Contrast against the ACCENT, not the binding: a foot block is its own
  // surface, and inking it from the base left pale bindings with a washed-out
  // author line that all but vanished.
  const blockInk = accentLightness > 0.58 ? oklch(0.2, 0.035, hue) : oklch(0.95, 0.02, hue);

  return {
    thickness,
    height,
    genre,
    base: oklch(lightness, chroma, hue),
    shade: oklch(clamp(lightness - 0.09, 0.08, 0.95), chroma, hue),
    ink,
    accent,
    blockInk,
    style,
    ornament: ORNAMENTS[rOrnament],
    // Foil reads as foil against a dark binding; on a pale cloth it just looks
    // muddy, so those get a deeper tone of their own colour instead.
    gilt: dark,
    texture: (["cloth", "leather", "paper"] as const)[rTexture],
    uppercase: rType < 2,
    fontWeight: rType === 3 ? 600 : 500,
    tracking: rType < 2 ? 0.08 : 0.01,
    // Page blocks are cream, warmer on older books.
    paper: book.firstPublishYear && book.firstPublishYear < 1960 ? "oklch(0.88 0.035 85)" : "oklch(0.93 0.018 90)",
    narrow: thickness < 24,
    hairline: thickness < 18,
  };
};

/** Surname only — a spine has no room for "Ursula K. Le Guin". */
export const spineAuthor = (book: Book) => {
  const first = book.authors[0];
  if (!first) return "";
  const parts = first.trim().split(/\s+/);
  return parts.length > 1 ? parts.at(-1)! : first;
};

/** Vertical room left for the title once the style's furniture is subtracted. */
const titleSpace = (design: SpineDesign, authorFont: number, withAuthor: boolean) => {
  let space = design.height - 16; // the spine's own vertical padding

  switch (design.style) {
    case "banded":
      space -= design.height * 0.26;
      break;
    case "blocked":
      space -= design.height * 0.3;
      break;
    case "ruled":
      space -= 11;
      break;
    case "crest":
      space -= 19 + Math.max(4, design.thickness * 0.26);
      break;
    case "label":
      space -= 28;
      break;
    case "triband":
      space -= design.height * 0.36;
      break;
    case "hubs":
      // The raised bands sit at the head and tail, so the type is inset clear
      // of them rather than printed over them.
      space -= design.height * 0.3;
      break;
    case "morocco":
      space -= 26;
      break;
    case "deco":
      space -= 22;
      break;
    default:
      break;
  }

  // "blocked" prints the author inside its foot panel, so it costs nothing extra.
  if (withAuthor && design.style !== "blocked") space -= authorFont * 0.78 + 6;

  return Math.max(28, space);
};

export interface SpineText {
  title: string;
  author: string;
  fontSize: number;
  showAuthor: boolean;
}

/**
 * Fits the title to the spine the way a typesetter would: set it as large as the
 * binding allows, then shrink rather than clip. Only once the type would become
 * unreadably small does it start giving things up — first the author line, then
 * any subtitle, and finally the tail of the title itself.
 *
 * Estimating from character count is approximate, so the component ALSO clips
 * with an ellipsis. This function decides how it looks; that clip guarantees a
 * title can never spill over the books either side of it.
 */
export const fitSpineText = (book: Book, design: SpineDesign): SpineText => {
  const author = spineAuthor(book);
  const maxFont = clamp(design.thickness * 0.42, 7.5, 14);
  // Rotated Latin glyphs advance a little over half an em, plus the tracking.
  const perChar = 0.62 + design.tracking;

  let title = book.title;
  let showAuthor = !design.narrow && Boolean(author);
  const sizeFor = (text: string, withAuthor: boolean) =>
    Math.min(maxFont, titleSpace(design, maxFont, withAuthor) / Math.max(1, text.length * perChar));

  let fontSize = sizeFor(title, showAuthor);

  if (fontSize < 8 && showAuthor) {
    showAuthor = false;
    fontSize = sizeFor(title, false);
  }

  if (fontSize < 7) {
    const head = title.split(/[:;–—]/)[0].trim();
    if (head.length > 3 && head.length < title.length) {
      title = head;
      fontSize = sizeFor(title, showAuthor);
    }
  }

  if (fontSize < 7) {
    const capacity = Math.max(4, Math.floor(titleSpace(design, maxFont, showAuthor) / (7 * perChar)));
    if (title.length > capacity) title = `${title.slice(0, capacity - 1).trimEnd()}…`;
    fontSize = 7;
  }

  return { title, author, fontSize: Math.round(fontSize * 10) / 10, showAuthor };
};

/**
 * Metallic foil, or a deeper tone of the binding when foil would not read.
 * Used as a `background` on rules, bands and ornaments so they catch light
 * across their height the way stamped gold does.
 */
export const decorFill = (design: SpineDesign) =>
  design.gilt
    ? "linear-gradient(180deg, oklch(0.93 0.07 94), oklch(0.75 0.13 84) 42%, oklch(0.88 0.1 90) 68%, oklch(0.67 0.11 80))"
    : design.accent;

/**
 * The whole spine surface: texture, the shading that makes it read as a rounded
 * spine rather than a flat rectangle, and the darker head and tail caps.
 *
 * The curvature is what does most of the work. A real spine is a cylinder
 * section, so it is brightest just off the left edge and falls away to both
 * sides; without it a shelf looks like a bar chart.
 */
export const spineSurface = (design: SpineDesign) =>
  [
    // Head and tail caps.
    "linear-gradient(180deg, rgb(0 0 0 / 0.5) 0 2px, transparent 2px calc(100% - 2px), rgb(0 0 0 / 0.55) calc(100% - 2px))",
    // Curvature.
    "linear-gradient(90deg, rgb(0 0 0 / 0.42) 0%, rgb(255 255 255 / 0.13) 20%, rgb(255 255 255 / 0.05) 48%, rgb(0 0 0 / 0.22) 78%, rgb(0 0 0 / 0.5) 100%)",
    textureLayer(design),
  ].join(", ");

/** The CSS background for a binding texture, layered under the style treatment. */
export const textureLayer = (design: SpineDesign) => {
  switch (design.texture) {
    case "leather":
      return `radial-gradient(120% 60% at 30% 20%, rgb(255 255 255 / 0.1), transparent 60%),
              radial-gradient(90% 40% at 70% 80%, rgb(0 0 0 / 0.16), transparent 70%)`;
    case "paper":
      return `repeating-linear-gradient(180deg, rgb(255 255 255 / 0.045) 0 1px, transparent 1px 3px)`;
    case "cloth":
    default:
      return `repeating-linear-gradient(90deg, rgb(0 0 0 / 0.07) 0 1px, transparent 1px 2px),
              repeating-linear-gradient(180deg, rgb(255 255 255 / 0.05) 0 1px, transparent 1px 2px)`;
  }
};

export const GENRE_ORDER: Genre[] = [
  "fiction",
  "scifi",
  "fantasy",
  "mystery",
  "horror",
  "romance",
  "poetry",
  "children",
  "history",
  "biography",
  "philosophy",
  "science",
  "travel",
  "art",
  "business",
  "reference",
  "unknown",
];
