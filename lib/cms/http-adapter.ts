import type { CmsAdapter, ListPostsParams } from "./adapter";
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
  Review,
} from "./types";
import { POST_TERM_FIELD } from "./types";
import { cmsFetch } from "./http/client";
import {
  categoriesFromPosts,
  mapChangelog,
  mapClient,
  mapDoc,
  mapDocs,
  mapFaqs,
  mapPartner,
  mapPost,
  mapPostTerm,
  mapReview,
} from "./http/mappers";
import { fixtureAdapter, DEFAULT_PER_PAGE } from "./fixture-adapter";
import { site, RECIPES_PATH } from "@/lib/site-config";
import { locales } from "@/i18n/config";

/**
 * HTTP CMS adapter (docs/PLAN.md §7, Phase 9) — the efoli storefront API.
 *
 * Resilience (the brief + the nextjs-seo-website skill require it): every list
 * method falls back to the fixtures on error OR empty, so a CMS outage — or an
 * as-yet-unpopulated site — never yields an empty page or an empty sitemap.
 * Single-item lookups fall back to fixtures so demo slugs still resolve.
 *
 * The locale is passed straight to the API (`?locale=`), which returns
 * translated content where it exists and English otherwise (its own fallback).
 */

/** API `locale`: English is the base and takes no locale param. */
const apiLocale = (locale: Locale) => (locale === "en" ? undefined : locale);

// ---- API envelope reading -------------------------------------------------
const numeric = (v: unknown): number | undefined =>
  typeof v === "number" && Number.isFinite(v) ? v : undefined;

/**
 * Read a paginated list response tolerantly. The array may live under a named
 * key (`posts`, `data`, `items`, `results`, `docs`…) or be the bare top-level
 * array; pagination metadata may use `total`/`totalCount`/`count`,
 * `totalPages`/`pageCount`/`pages`, `page`/`currentPage`, `limit`/`perPage`/`pageSize`.
 * This keeps us on the LIVE data instead of silently falling back to fixtures
 * when a CMS deployment shapes its envelope differently.
 */
function readListEnvelope(
  raw: unknown,
  primaryKey: string,
): {
  items: unknown[];
  total?: number;
  totalPages?: number;
  page?: number;
  limit?: number;
} {
  if (Array.isArray(raw)) return { items: raw };
  const o = (raw ?? {}) as Record<string, unknown>;
  const items =
    (Array.isArray(o[primaryKey]) && (o[primaryKey] as unknown[])) ||
    (Array.isArray(o.data) && (o.data as unknown[])) ||
    (Array.isArray(o.items) && (o.items as unknown[])) ||
    (Array.isArray(o.results) && (o.results as unknown[])) ||
    (Array.isArray(o.docs) && (o.docs as unknown[])) ||
    [];
  return {
    items,
    total: numeric(o.total) ?? numeric(o.totalCount) ?? numeric(o.count),
    totalPages:
      numeric(o.totalPages) ?? numeric(o.pageCount) ?? numeric(o.pages),
    page: numeric(o.page) ?? numeric(o.currentPage),
    limit: numeric(o.limit) ?? numeric(o.perPage) ?? numeric(o.pageSize),
  };
}

/**
 * Every item of a paginated list endpoint, not just the first page. Lists that
 * feed the sitemap, hreflang and category archives must stay complete past
 * one page (the API caps `limit` at 100; push-bundle had 90 posts in Oct 2026).
 */
async function cmsFetchAll(
  path: string,
  key: string,
  params: Record<string, string | number | undefined> = {},
): Promise<unknown[]> {
  const page = (n: number) =>
    cmsFetch<unknown>(path, { limit: 100, ...params, ...(n > 1 && { page: n }) });
  const first = readListEnvelope(await page(1), key);
  const pages = Math.min(first.totalPages ?? 1, 50);
  const rest = await Promise.all(
    Array.from({ length: pages - 1 }, async (_, i) =>
      readListEnvelope(await page(i + 2), key).items,
    ),
  );
  return [first.items, ...rest].flat();
}

/**
 * Fold a set of per-locale item lists into canonical sitemap refs: a slug is
 * listed in `en` (the base) plus every non-English locale where it's truly
 * translated. Shared by blog posts and docs so both stay translation-aware.
 */
type Translatable = { slug: string; updatedAt: string; isTranslated?: boolean };
function refsFromPerLocale(
  perLocale: ReadonlyArray<readonly [Locale, Translatable[]]>,
  pathFor: (slug: string) => string,
): ContentRef[] {
  const bySlug = new Map<string, { updatedAt: string; locales: Locale[] }>();
  for (const [l, items] of perLocale) {
    for (const it of items) {
      // English is the base; other locales count only when truly translated.
      if (l !== "en" && it.isTranslated !== true) continue;
      const existing = bySlug.get(it.slug);
      if (existing) {
        if (!existing.locales.includes(l)) existing.locales.push(l);
        if (l === "en") existing.updatedAt = it.updatedAt;
      } else {
        bySlug.set(it.slug, { updatedAt: it.updatedAt, locales: [l] });
      }
    }
  }
  const out: ContentRef[] = [];
  for (const [slug, info] of bySlug) {
    const locs = info.locales.includes("en")
      ? info.locales
      : ["en" as Locale, ...info.locales];
    out.push({ path: pathFor(slug), updatedAt: info.updatedAt, locales: locs });
  }
  return out;
}

export const httpAdapter: CmsAdapter = {
  // ---- Blog ---------------------------------------------------------------
  async listPosts({
    locale,
    page = 1,
    perPage = DEFAULT_PER_PAGE,
    category,
    industry,
    topic,
  }: ListPostsParams) {
    const fallback = () =>
      fixtureAdapter.listPosts({ locale, page, perPage, category, industry, topic });
    try {
      const raw = await cmsFetch<unknown>("/api/public/posts", {
        page,
        limit: perPage,
        category,
        industry,
        topic,
        locale: apiLocale(locale),
      });
      const { items: rawPosts, total, totalPages, page: gotPage, limit } =
        readListEnvelope(raw, "posts");
      if (!rawPosts.length) return fallback();
      const resolvedTotal = total ?? rawPosts.length;
      const resolvedPerPage = limit ?? perPage;
      return {
        items: rawPosts.map((p) => mapPost(p as Parameters<typeof mapPost>[0], locale)),
        page: gotPage ?? page,
        perPage: resolvedPerPage,
        total: resolvedTotal,
        // Derive totalPages when the CMS omits it, so pagination reflects the
        // real corpus size instead of collapsing to a single page.
        totalPages:
          totalPages ?? Math.max(1, Math.ceil(resolvedTotal / resolvedPerPage)),
      } satisfies Paginated<Post>;
    } catch {
      return fallback();
    }
  },

  async getPost({ locale, slug }) {
    try {
      const p = await cmsFetch<Parameters<typeof mapPost>[0]>(
        `/api/public/posts/${slug}`,
        { locale: apiLocale(locale) },
      );
      return mapPost(p, locale);
    } catch {
      // Not in the CMS → maybe a fixture demo slug.
      return fixtureAdapter.getPost({ locale, slug });
    }
  },

  async getPostLocales({ slug }): Promise<Locale[]> {
    // Probe the per-locale post LISTS (not per-slug endpoints): every post page
    // requests the identical `?limit=100&locale=xx` URLs, so Next's data cache
    // serves them — the whole build hits each locale's list at most once.
    const nonEn = locales.filter((l) => l !== "en");
    const translated = await Promise.all(
      nonEn.map(async (l): Promise<Locale | null> => {
        try {
          const items = (await cmsFetchAll("/api/public/posts", "posts", {
            locale: apiLocale(l),
          })) as Array<{ slug: string; isTranslated?: boolean }>;
          return items.find((p) => p.slug === slug)?.isTranslated === true ? l : null;
        } catch {
          return null;
        }
      }),
    );
    return ["en", ...translated.filter((l): l is Locale => l !== null)];
  },

  async listRelatedPosts({ locale, slug, limit = 3 }) {
    try {
      const current = await this.getPost({ locale, slug });
      if (!current) return [];
      const { items } = await this.listPosts({
        locale,
        perPage: limit + 1,
        category: current.category,
      });
      const related = items.filter((p) => p.slug !== slug).slice(0, limit);
      return related.length ? related : fixtureAdapter.listRelatedPosts({ locale, slug, limit });
    } catch {
      return fixtureAdapter.listRelatedPosts({ locale, slug, limit });
    }
  },

  async listCategories({ locale }): Promise<Category[]> {
    try {
      const items = await cmsFetchAll("/api/public/posts", "posts", {
        locale: apiLocale(locale),
      });
      if (!items.length) return fixtureAdapter.listCategories({ locale });
      return categoriesFromPosts(items as Parameters<typeof categoriesFromPosts>[0]);
    } catch {
      return fixtureAdapter.listCategories({ locale });
    }
  },

  async listPostTerms({ kind }): Promise<Category[]> {
    // Its own endpoint, in the order arranged in the CMS. A term with nothing
    // published is dropped, so it never becomes an empty archive.
    const key = POST_TERM_FIELD[kind];
    try {
      const { items } = readListEnvelope(await cmsFetch<unknown>(`/api/public/${key}`), key);
      return items
        .map((t) => mapPostTerm(t as Parameters<typeof mapPostTerm>[0]))
        .filter((t) => t.count > 0);
    } catch {
      return [];
    }
  },

  // ---- Recipe Contents ("Setup Pantry") -------------------------------------
  // Mirrors the blog methods on /api/public/recipes, with one difference: like
  // the client showcase these NEVER fall back to fixtures — an empty or failed
  // CMS response yields an empty list / null, so no demo blog posts can ever
  // appear under Setup Pantry.
  async listRecipes({ locale, page = 1, perPage = DEFAULT_PER_PAGE, category }: ListPostsParams) {
    const empty: Paginated<Post> = { items: [], page: 1, perPage, total: 0, totalPages: 1 };
    try {
      const raw = await cmsFetch<unknown>("/api/public/recipes", {
        page,
        limit: perPage,
        category,
        locale: apiLocale(locale),
      });
      const { items, total, totalPages, page: gotPage, limit } = readListEnvelope(raw, "recipes");
      if (!items.length) return empty;
      const resolvedTotal = total ?? items.length;
      const resolvedPerPage = limit ?? perPage;
      return {
        items: items.map((r) => mapPost(r as Parameters<typeof mapPost>[0], locale)),
        page: gotPage ?? page,
        perPage: resolvedPerPage,
        total: resolvedTotal,
        totalPages:
          totalPages ?? Math.max(1, Math.ceil(resolvedTotal / resolvedPerPage)),
      } satisfies Paginated<Post>;
    } catch {
      return empty;
    }
  },

  async getRecipe({ locale, slug }) {
    try {
      const r = await cmsFetch<Parameters<typeof mapPost>[0]>(
        `/api/public/recipes/${slug}`,
        { locale: apiLocale(locale) },
      );
      return mapPost(r, locale);
    } catch {
      return null;
    }
  },

  async getRecipeLocales({ slug }): Promise<Locale[]> {
    // Same cached per-locale list probe as getPostLocales.
    const nonEn = locales.filter((l) => l !== "en");
    const translated = await Promise.all(
      nonEn.map(async (l): Promise<Locale | null> => {
        try {
          const items = (await cmsFetchAll("/api/public/recipes", "recipes", {
            locale: apiLocale(l),
          })) as Array<{ slug: string; isTranslated?: boolean }>;
          return items.find((r) => r.slug === slug)?.isTranslated === true ? l : null;
        } catch {
          return null;
        }
      }),
    );
    return ["en", ...translated.filter((l): l is Locale => l !== null)];
  },

  async listRelatedRecipes({ locale, slug, limit = 3 }) {
    try {
      const current = await this.getRecipe({ locale, slug });
      if (!current) return [];
      const { items } = await this.listRecipes({
        locale,
        perPage: limit + 1,
        category: current.category,
      });
      return items.filter((r) => r.slug !== slug).slice(0, limit);
    } catch {
      return [];
    }
  },

  async listRecipeCategories({ locale }): Promise<Category[]> {
    try {
      const items = await cmsFetchAll("/api/public/recipes", "recipes", {
        locale: apiLocale(locale),
      });
      return categoriesFromPosts(items as Parameters<typeof categoriesFromPosts>[0]);
    } catch {
      return [];
    }
  },

  // ---- Docs ---------------------------------------------------------------
  async listDocs({ locale }): Promise<DocArticle[]> {
    try {
      const data = await cmsFetch<Parameters<typeof mapDocs>[0]>("/api/public/docs", {
        locale: apiLocale(locale),
      });
      const docs = mapDocs(data, locale);
      return docs.length ? docs : fixtureAdapter.listDocs({ locale });
    } catch {
      return fixtureAdapter.listDocs({ locale });
    }
  },

  async getDoc({ locale, slug }) {
    try {
      const d = await cmsFetch<Parameters<typeof mapDoc>[0]>(
        `/api/public/docs/${slug}`,
        { locale: apiLocale(locale) },
      );
      return mapDoc(d, undefined, undefined, locale);
    } catch {
      return fixtureAdapter.getDoc({ locale, slug });
    }
  },

  async getDocLocales({ slug }): Promise<Locale[]> {
    // Mirrors getPostLocales: probe each non-English docs list (shared, cached
    // fetches) for a real translation of this slug.
    const nonEn = locales.filter((l) => l !== "en");
    const translated = await Promise.all(
      nonEn.map(async (l): Promise<Locale | null> => {
        try {
          const list = await this.listDocs({ locale: l });
          return list.find((d) => d.slug === slug)?.isTranslated === true ? l : null;
        } catch {
          return null;
        }
      }),
    );
    return ["en", ...translated.filter((l): l is Locale => l !== null)];
  },

  // ---- FAQ ----------------------------------------------------------------
  async listFaqs({ locale, category, limit }): Promise<FaqItem[]> {
    try {
      const data = await cmsFetch<Parameters<typeof mapFaqs>[0]>("/api/public/faqs", { category });
      const { items } = mapFaqs(data);
      if (!items.length) return fixtureAdapter.listFaqs({ locale, category, limit });
      const filtered = category ? items.filter((f) => f.category === category) : items;
      return limit ? filtered.slice(0, limit) : filtered;
    } catch {
      return fixtureAdapter.listFaqs({ locale, category, limit });
    }
  },

  async listFaqCategories({ locale }) {
    try {
      const data = await cmsFetch<Parameters<typeof mapFaqs>[0]>("/api/public/faqs");
      const { categories } = mapFaqs(data);
      return categories.length ? categories : fixtureAdapter.listFaqCategories({ locale });
    } catch {
      return fixtureAdapter.listFaqCategories({ locale });
    }
  },

  // ---- Client showcase ----------------------------------------------------
  // Unlike the other collections these never fall back to fixtures: padding a
  // real client showcase with demo "customers" would be misleading, so an empty
  // or failed CMS response yields an empty list (the page shows an empty state).
  async listClients({ locale, page = 1, perPage = 12, tag }) {
    const empty: Paginated<ClientStory> = { items: [], page: 1, perPage, total: 0, totalPages: 1 };
    try {
      const raw = await cmsFetch<unknown>("/api/public/clients", {
        page,
        limit: perPage,
        tag,
        locale: apiLocale(locale),
      });
      const { items, total, totalPages, page: gotPage, limit } = readListEnvelope(raw, "clients");
      if (!items.length) return empty;
      const resolvedTotal = total ?? items.length;
      const resolvedPerPage = limit ?? perPage;
      return {
        items: items.map((c) => mapClient(c as Parameters<typeof mapClient>[0], locale)),
        page: gotPage ?? page,
        perPage: resolvedPerPage,
        total: resolvedTotal,
        totalPages: totalPages ?? Math.max(1, Math.ceil(resolvedTotal / resolvedPerPage)),
      };
    } catch {
      return empty;
    }
  },

  async getClient({ locale, slug }) {
    try {
      const c = await cmsFetch<Parameters<typeof mapClient>[0]>(
        `/api/public/clients/${slug}`,
        { locale: apiLocale(locale) },
      );
      return mapClient(c, locale);
    } catch {
      return null;
    }
  },

  async getClientLocales({ slug }): Promise<Locale[]> {
    // Same shared-list probe as getPostLocales (Next dedupes the identical URLs).
    const nonEn = locales.filter((l) => l !== "en");
    const translated = await Promise.all(
      nonEn.map(async (l): Promise<Locale | null> => {
        try {
          const items = (await cmsFetchAll("/api/public/clients", "clients", {
            locale: apiLocale(l),
          })) as Array<{ slug: string; isTranslated?: boolean | null }>;
          return items.find((c) => c.slug === slug)?.isTranslated === true ? l : null;
        } catch {
          return null;
        }
      }),
    );
    return ["en", ...translated.filter((l): l is Locale => l !== null)];
  },

  // ---- Changelog ----------------------------------------------------------
  async listChangelog({ locale }): Promise<ChangelogEntry[]> {
    try {
      // Fetch the full history — the page paginates client-side, so the API
      // default page size would otherwise truncate older entries.
      // `locale` returns translated entries where they exist, English otherwise.
      const items = await cmsFetchAll("/api/public/changelogs", "changelogs", {
        locale: apiLocale(locale),
      });
      const entries = items.map((c) =>
        mapChangelog(c as Parameters<typeof mapChangelog>[0], locale),
      );
      return entries.length ? entries : fixtureAdapter.listChangelog({ locale });
    } catch {
      return fixtureAdapter.listChangelog({ locale });
    }
  },

  // ---- Partners -----------------------------------------------------------
  async listPartners({ locale }): Promise<Partner[]> {
    try {
      const raw = await cmsFetch<unknown>("/api/public/partners");
      const { items } = readListEnvelope(raw, "partners");
      const partners = items.map((p) => mapPartner(p as Parameters<typeof mapPartner>[0]));
      return partners.length ? partners : fixtureAdapter.listPartners({ locale });
    } catch {
      return fixtureAdapter.listPartners({ locale });
    }
  },

  // ---- Reviews ------------------------------------------------------------
  async listReviews({ locale, limit }): Promise<Review[]> {
    try {
      const raw = await cmsFetch<unknown>("/api/public/opinions");
      const { items } = readListEnvelope(raw, "opinions");
      const reviews = items.map((o) => mapReview(o as Parameters<typeof mapReview>[0]));
      if (!reviews.length) return fixtureAdapter.listReviews({ locale, limit });
      return limit ? reviews.slice(0, limit) : reviews;
    } catch {
      return fixtureAdapter.listReviews({ locale, limit });
    }
  },

  /** No CMS endpoint — the Shopify App Store rating is the source of truth. */
  async getAggregateRating(): Promise<AggregateRating> {
    return { score: site.rating.score, count: site.rating.count };
  },

  // ---- Sitemap ------------------------------------------------------------
  async listAllContentRefs({ locale }): Promise<ContentRef[]> {
    try {
      // Posts + docs across EVERY locale so each URL is listed only in the locales
      // it's really translated in (a fallback would be a non-canonical duplicate).
      const [perLocalePosts, perLocaleDocs, categories, industries, topics] = await Promise.all([
        Promise.all(
          locales.map(async (l): Promise<readonly [Locale, Translatable[]]> => {
            try {
              const items = (await cmsFetchAll("/api/public/posts", "posts", {
                locale: apiLocale(l),
              })) as Array<{
                slug: string;
                updatedAt?: string;
                publishedAt: string;
                isTranslated?: boolean;
              }>;
              return [
                l,
                items.map((p) => ({
                  slug: p.slug,
                  updatedAt: p.updatedAt ?? p.publishedAt,
                  isTranslated: p.isTranslated,
                })),
              ];
            } catch {
              return [l, []];
            }
          }),
        ),
        Promise.all(
          locales.map(async (l): Promise<readonly [Locale, Translatable[]]> => {
            try {
              const list = await this.listDocs({ locale: l });
              return [
                l,
                list.map((d) => ({
                  slug: d.slug,
                  updatedAt: d.updatedAt,
                  isTranslated: d.isTranslated,
                })),
              ];
            } catch {
              return [l, []];
            }
          }),
        ),
        this.listCategories({ locale }),
        this.listPostTerms({ locale, kind: "industry" }),
        this.listPostTerms({ locale, kind: "topic" }),
      ]);

      // Client stories, translation-aware like posts/docs. A separate await so a
      // clients hiccup can never drop the posts/docs refs gathered above.
      const perLocaleClients = await Promise.all(
        locales.map(async (l): Promise<readonly [Locale, Translatable[]]> => {
          try {
            const items = (await cmsFetchAll("/api/public/clients", "clients", {
              locale: apiLocale(l),
            })) as Array<{
              slug: string;
              updatedAt?: string;
              publishedAt: string;
              isTranslated?: boolean | null;
            }>;
            return [
              l,
              items.map((c) => ({
                slug: c.slug,
                updatedAt: c.updatedAt ?? c.publishedAt,
                isTranslated: c.isTranslated === true,
              })),
            ];
          } catch {
            return [l, []];
          }
        }),
      );

      // Recipe Contents (Setup Pantry), translation-aware like posts. Its own
      // await + catch so a recipes hiccup never drops the refs gathered above.
      const perLocaleRecipes = await Promise.all(
        locales.map(async (l): Promise<readonly [Locale, Translatable[]]> => {
          try {
            const items = (await cmsFetchAll("/api/public/recipes", "recipes", {
              locale: apiLocale(l),
            })) as Array<{
              slug: string;
              updatedAt?: string;
              publishedAt: string;
              isTranslated?: boolean;
            }>;
            return [
              l,
              items.map((r) => ({
                slug: r.slug,
                updatedAt: r.updatedAt ?? r.publishedAt,
                isTranslated: r.isTranslated,
              })),
            ];
          } catch {
            return [l, []];
          }
        }),
      );
      const recipeCategories = await this.listRecipeCategories({ locale });

      const refs: ContentRef[] = [
        ...refsFromPerLocale(perLocalePosts, (s) => `/blog/${s}`),
        ...refsFromPerLocale(perLocaleRecipes, (s) => `${RECIPES_PATH}/${s}`),
        ...refsFromPerLocale(perLocaleDocs, (s) => `/docs/${s}`),
        ...refsFromPerLocale(perLocaleClients, (s) => `/clients-showcase/${s}`),
      ];
      // Blog category archives are localized list pages → all locales (default).
      for (const c of categories) refs.push({ path: `/blog/category/${c.slug}`, updatedAt: "" });
      for (const t of industries) refs.push({ path: `/blog/industry/${t.slug}`, updatedAt: "" });
      for (const t of topics) refs.push({ path: `/blog/topic/${t.slug}`, updatedAt: "" });
      for (const c of recipeCategories) {
        refs.push({ path: `${RECIPES_PATH}/category/${c.slug}`, updatedAt: "" });
      }
      // Docs topic pages, likewise (the cached English list has every doc).
      const docTopics = new Set(
        (await this.listDocs({ locale: "en" })).map((d) => d.category),
      );
      for (const c of docTopics) refs.push({ path: `/docs/category/${c}`, updatedAt: "" });

      return refs.length ? refs : fixtureAdapter.listAllContentRefs({ locale });
    } catch {
      return fixtureAdapter.listAllContentRefs({ locale });
    }
  },
};
