import type {
  AggregateRating,
  Category,
  ChangelogEntry,
  ClientStory,
  ContentRef,
  DocArticle,
  FaqItem,
  Locale,
  Paginated,
  Partner,
  Post,
  PostTermKind,
  Review,
} from "./types";

/**
 * The CMS contract (docs/PLAN.md §7).
 *
 * Phase 3 ships a fixture-backed implementation. Phase 9 adds an HTTP
 * implementation of this same interface against the client's CMS — pages keep
 * working untouched because they only ever depend on this shape.
 *
 * Every method takes a `locale`: dynamic content arrives already-localized from
 * the CMS (§8), and implementations must fall back to English when a locale is
 * missing so pages never render empty.
 */

export type ListPostsParams = {
  locale: Locale;
  page?: number;
  perPage?: number;
  /** Category slug filter, for /blog/category/[category]. */
  category?: string;
  /** Industry slug filter, for /blog/industry/[industry]. Blog posts only. */
  industry?: string;
  /** Topic slug filter, for /blog/topic/[topic]. Blog posts only. */
  topic?: string;
};

export interface CmsAdapter {
  // ---- Blog -------------------------------------------------------------
  listPosts(params: ListPostsParams): Promise<Paginated<Post>>;
  getPost(params: { locale: Locale; slug: string }): Promise<Post | null>;
  /**
   * Locales a post has a REAL translation in (always includes `en`). Drives
   * accurate blog hreflang/canonical so a fallback locale isn't advertised as its
   * own alternate. Cheap at scale: the per-locale list fetches it reads are shared
   * across every post via Next's data cache.
   */
  getPostLocales(params: { slug: string }): Promise<Locale[]>;
  listRelatedPosts(params: {
    locale: Locale;
    slug: string;
    limit?: number;
  }): Promise<Post[]>;
  listCategories(params: { locale: Locale }): Promise<Category[]>;
  /**
   * Industries or topics with at least one published post, in CMS order, each
   * with its total `count`. Empty when there are none.
   */
  listPostTerms(params: { locale: Locale; kind: PostTermKind }): Promise<Category[]>;

  // ---- Recipe Contents ("Setup Pantry", served at RECIPES_PATH) -----------
  // The CMS's second blog-style stream: same shape and behaviour as posts,
  // own data and categories. Never padded with demo fixtures — an empty CMS
  // yields an empty list so the page shows its empty state.
  listRecipes(params: ListPostsParams): Promise<Paginated<Post>>;
  getRecipe(params: { locale: Locale; slug: string }): Promise<Post | null>;
  /** Locales a recipe has a REAL translation in (always includes `en`). */
  getRecipeLocales(params: { slug: string }): Promise<Locale[]>;
  listRelatedRecipes(params: {
    locale: Locale;
    slug: string;
    limit?: number;
  }): Promise<Post[]>;
  listRecipeCategories(params: { locale: Locale }): Promise<Category[]>;

  // ---- Docs -------------------------------------------------------------
  listDocs(params: { locale: Locale }): Promise<DocArticle[]>;
  getDoc(params: { locale: Locale; slug: string }): Promise<DocArticle | null>;
  /** Locales a doc has a REAL translation in (always includes `en`) — the docs
   * counterpart of `getPostLocales`. Docs are English-only today, so this returns
   * `["en"]` until the CMS starts translating them, at which point localized doc
   * URLs auto-flow into the sitemap + hreflang with no further change. */
  getDocLocales(params: { slug: string }): Promise<Locale[]>;

  // ---- FAQ --------------------------------------------------------------
  /** `limit` powers the FAQ teasers on Home/Pricing/About/Contact. */
  listFaqs(params: {
    locale: Locale;
    category?: string;
    limit?: number;
  }): Promise<FaqItem[]>;
  /** FAQ categories (name + slug) for the /faq page grouping. */
  listFaqCategories(params: {
    locale: Locale;
  }): Promise<Array<{ slug: string; name: string }>>;

  // ---- Client showcase --------------------------------------------------
  /** Case studies, newest first. Never padded with demo data — an empty CMS
   * yields an empty list so the page shows its empty state, not fake clients. */
  listClients(params: {
    locale: Locale;
    page?: number;
    perPage?: number;
    tag?: string;
  }): Promise<Paginated<ClientStory>>;
  getClient(params: { locale: Locale; slug: string }): Promise<ClientStory | null>;
  /** Locales a client story is REALLY translated in (always includes `en`). */
  getClientLocales(params: { slug: string }): Promise<Locale[]>;

  // ---- Changelog --------------------------------------------------------
  listChangelog(params: { locale: Locale }): Promise<ChangelogEntry[]>;

  // ---- Partners ---------------------------------------------------------
  listPartners(params: { locale: Locale }): Promise<Partner[]>;

  // ---- Reviews ----------------------------------------------------------
  listReviews(params: { locale: Locale; limit?: number }): Promise<Review[]>;
  getAggregateRating(): Promise<AggregateRating>;

  // ---- Sitemap ----------------------------------------------------------
  /**
   * Every CMS-driven path with its lastmod, so `app/sitemap.ts` stays
   * self-updating without knowing about individual collections (§4.3).
   */
  listAllContentRefs(params: { locale: Locale }): Promise<ContentRef[]>;
}
