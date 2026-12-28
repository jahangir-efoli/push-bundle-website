/**
 * CMS content models (docs/PLAN.md §7).
 *
 * These types are the contract between pages and the CMS. Pages import ONLY
 * from here and `lib/cms` — never from a specific adapter — so the real API
 * can replace the fixtures without touching a single page.
 */

export type Locale = "en" | "de" | "fr" | "es" | "it" | "ja" | "zh";

/** Per-item SEO overrides; pages fall back to generated values (§7). */
export type Seo = {
  metaTitle?: string;
  metaDescription?: string;
  ogImage?: string;
};

export type Person = {
  name: string;
  role?: string;
  avatar?: string;
  /** Short author bio for the "About the author" block. */
  bio?: string;
};

export type Category = {
  slug: string;
  name: string;
  /** Number of posts in this category, for archive pages. */
  count?: number;
};

/**
 * The two extra category-style groups on blog posts. Same behaviour as
 * categories (own list per site, several per post), served at
 * `/blog/industry/{slug}` and `/blog/topic/{slug}`.
 */
export type PostTermKind = "industry" | "topic";

/** The `Post` field each group is stored under. */
export const POST_TERM_FIELD = {
  industry: "industries",
  topic: "topics",
} as const satisfies Record<PostTermKind, keyof Post>;

/** Blog post (docs/PLAN.md §5.7). */
export type Post = {
  slug: string;
  title: string;
  excerpt: string;
  /** Rich text/HTML from the CMS. */
  body: string;
  coverImage?: string;
  /** Alt text for the cover image; pages fall back to the title when empty. */
  coverImageAlt?: string;
  category: string;
  /** Blog posts only — recipes and the fixtures have neither. */
  industries?: Category[];
  topics?: Category[];
  tags: string[];
  /** E-E-A-T: posts carry both an author and a reviewer. */
  author: Person;
  reviewedBy?: Person;
  publishedAt: string;
  updatedAt: string;
  readingMinutes: number;
  locale: Locale;
  /**
   * True when the CMS served a real translation for the requested locale, false
   * when it fell back to English. Undefined for the English base. Used to point
   * the canonical back to English when a localized URL is only a fallback.
   */
  isTranslated?: boolean;
  seo?: Seo;
};

/**
 * A video/walkthrough embed lifted out of a doc body — the CMS's custom HTML
 * section iframe. Exactly one of `src` (hosted player, e.g. YouTube) or
 * `srcdoc` (inline HTML, rendered sandboxed) is set.
 */
export type DocEmbed = {
  src?: string;
  srcdoc?: string;
  title?: string;
  width?: number;
  height?: number;
};

/** Documentation article (docs/PLAN.md §5.8). */
export type DocArticle = {
  slug: string;
  title: string;
  body: string;
  /** Category slug; grouped on the docs home. */
  category: string;
  categoryName: string;
  /** CMS category description, when the editor has written one. */
  categoryDescription?: string;
  /** Sort order within its category. */
  order: number;
  updatedAt: string;
  excerpt?: string;
  readingTimeMinutes?: number;
  /** First iframe in the body, shown in the article's video slot. */
  embed?: DocEmbed;
  locale: Locale;
  /**
   * True when the CMS served a real translation for the requested locale, false
   * when it fell back to English. Undefined for the English base or when the CMS
   * doesn't report it. Mirrors `Post.isTranslated` — used to canonical a fallback
   * doc back to English.
   */
  isTranslated?: boolean;
  seo?: Seo;
};

/** FAQ entry (docs/PLAN.md §5.5). Single source for /faq and all teasers. */
export type FaqItem = {
  slug: string;
  question: string;
  answer: string;
  category: string;
  order: number;
  locale: Locale;
  /** True while the live answer is still placeholder copy (§9 #3). */
  needsRealAnswer?: boolean;
};

export type ChangelogCategory =
  | "New Feature"
  | "Improved"
  | "Fixed"
  | "Recognition"
  | "Launch";

/** Changelog entry (docs/PLAN.md §5.9). */
export type ChangelogEntry = {
  slug: string;
  title: string;
  body: string;
  /**
   * The CMS label exactly as entered (e.g. "NEW FEATURE" — casing kept).
   * Absent when the editor set no label; the page then shows no badge rather
   * than inventing one. Fixtures use the `ChangelogCategory` names.
   */
  category?: ChangelogCategory | (string & {});
  /** The label's CMS colour (`#rgb`/`#rrggbb`), used as the badge background. */
  labelColor?: string;
  /** Release version as entered in the CMS (e.g. "2.4.0"); absent when unset. */
  version?: string;
  date: string;
  image?: string;
  locale: Locale;
};

/** Ecosystem partner (docs/PLAN.md §5.6). */
export type Partner = {
  slug: string;
  name: string;
  description: string;
  url: string;
  logo?: string;
  locale: Locale;
};

/**
 * Client showcase / case study (cms.md "Clients"). Translatable like posts:
 * `title`, `excerpt`, `body`, `coverImageAlt` and `seo` come back per locale;
 * `name`, `logo`, `coverImage`, `link`, `tags` and `author` are shared.
 */
export type ClientStory = {
  slug: string;
  /** Card title — the store/brand (`clientName`), falling back to `title`. */
  name: string;
  /** Showcase headline — the detail page H1. */
  title: string;
  excerpt: string;
  /** Sanitized HTML; empty on list items (only the single endpoint has it). */
  body: string;
  logo?: string;
  coverImage?: string;
  coverImageAlt?: string;
  /** The customer's own site. */
  link?: string;
  tags: Array<{ slug: string; name: string }>;
  author?: Person;
  publishedAt: string;
  updatedAt: string;
  readingMinutes: number;
  locale: Locale;
  /** True = real translation; false/undefined = English fallback. */
  isTranslated?: boolean;
  seo?: Seo & { noIndex?: boolean };
};

/** Merchant review (docs/PLAN.md §5.1). Powers Review/AggregateRating JSON-LD. */
export type Review = {
  slug: string;
  author: string;
  /** Store or company name. */
  store?: string;
  country?: string;
  rating: number;
  quote: string;
  source?: "Shopify App Store" | "Direct";
  date?: string;
  locale: Locale;
};

export type AggregateRating = {
  score: number;
  count: number;
};

/** Paginated list result (docs/PLAN.md §5.7 blog pagination). */
export type Paginated<T> = {
  items: T[];
  page: number;
  perPage: number;
  total: number;
  totalPages: number;
};

/** Minimal shape the sitemap needs from every collection (§4.3). */
export type ContentRef = {
  path: string;
  updatedAt: string;
  /**
   * Locales this URL is CANONICAL in — the sitemap emits one `<loc>` per locale
   * here. Omitted for fully-translated paths (the sitemap then expands all
   * locales). Set to a subset for partially-translated content (e.g. `["en"]`
   * for English-only docs) so the sitemap never lists a non-canonical duplicate.
   */
  locales?: Locale[];
};

/**
 * A CMS landing page, served at the site root (`/<slug>`), English only. The
 * shape the API returns (`/api/public/landing-pages/{slug}`), normalized by
 * `lib/cms/landing.ts`. `content` is the editor's HTML (Raw HTML blocks with
 * their own sections, styles, forms, iframes and scripts) and is rendered
 * exactly as received.
 */
export type LandingPage = {
  id: string;
  title: string;
  slug: string;
  content: string;
  /** Render this site's header (and promo bar) above the content. */
  showHeader: boolean;
  /** Render this site's footer below the content. */
  showFooter: boolean;
  metaTitle: string | null;
  metaDescription: string | null;
  ogImage: string | null;
  canonicalUrl: string | null;
  noIndex: boolean;
  publishedAt: string | null;
  updatedAt: string | null;
  /** Draft preview only (`x-preview-token` accepted). */
  status?: string;
  isPreview?: boolean;
};

/** Sitemap row from the landing-page list endpoint (no content). */
export type LandingPageRef = {
  title: string;
  slug: string;
  noIndex: boolean;
  publishedAt: string | null;
  updatedAt: string | null;
};
