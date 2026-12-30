import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { cms, DEFAULT_LOCALE } from "@/lib/cms";
import { listLandingPages } from "@/lib/cms/landing";
import { SITE_URL } from "@/lib/seo/site";
import { RECIPES_PATH } from "@/lib/site-config";
import { locales, localizePath, type Locale } from "@/i18n/config";

/**
 * XML sitemap (docs/PLAN.md §4.3). A plain `app/sitemap.ts` so browsers render
 * their own native XML tree view (matching multivariants) — deliberately WITHOUT
 * sitemap-level `alternates.languages`, whose `<xhtml:link>` tags make Chrome
 * refuse to pretty-print and drop to flat text. hreflang is still delivered on
 * every page's `<head>` (see `localeAlternates`), so nothing is lost for search.
 *
 * A sitemap must list only CANONICAL URLs. Static + fully-translated paths expand
 * to one `<url>` per locale; CMS refs that carry their own `locales` (English-only
 * docs, or a blog post's real translated locales) expand to only those, so a
 * localized fallback URL — which canonicals back to English — is never listed.
 * Live CMS content is pulled in (fetch tag "cms" → busted by /api/revalidate); a
 * CMS blip falls back to the static routes.
 *
 * Built on request (`connection()`): Vercel serves a prerendered sitemap.xml as a
 * fixed file until the next deploy, whatever `revalidate` says, so new CMS content
 * would be missing from it. The CMS answers themselves are still cached.
 */

const STATIC_PATHS: Array<{
  path: string;
  priority: number;
  changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"];
}> = [
  { path: "/", priority: 1, changeFrequency: "weekly" },
  { path: "/features", priority: 0.9, changeFrequency: "weekly" },
  { path: "/pricing", priority: 0.9, changeFrequency: "weekly" },
  { path: "/about-us", priority: 0.6, changeFrequency: "monthly" },
  { path: "/contact-us", priority: 0.6, changeFrequency: "monthly" },
  { path: "/faq", priority: 0.7, changeFrequency: "monthly" },
  { path: "/partner", priority: 0.5, changeFrequency: "monthly" },
  { path: "/clients-showcase", priority: 0.6, changeFrequency: "weekly" },
  { path: "/blog", priority: 0.8, changeFrequency: "weekly" },
  { path: RECIPES_PATH, priority: 0.7, changeFrequency: "weekly" },
  { path: "/docs", priority: 0.7, changeFrequency: "weekly" },
  { path: "/changelog", priority: 0.5, changeFrequency: "weekly" },
  { path: "/privacy-policy", priority: 0.3, changeFrequency: "yearly" },
];

/** Absolute URL for a bare path in a locale (no trailing slash on the home). */
function absUrl(barePath: string, locale: (typeof locales)[number]): string {
  const p = localizePath(barePath, locale);
  return `${SITE_URL}${p === "/" ? "" : p}`;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  // The site's own pages change only with a deploy (set in next.config.ts).
  const builtAt = new Date(process.env.SITE_BUILT_AT ?? Date.now());

  const entries: Array<{
    path: string;
    lastModified: Date;
    changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"];
    priority: number;
    /** Canonical locales for this path; undefined → all locales. */
    locales?: Locale[];
  }> = STATIC_PATHS.map((p) => ({
    path: p.path,
    lastModified: builtAt,
    changeFrequency: p.changeFrequency,
    priority: p.priority,
  }));

  try {
    const refs = await cms.listAllContentRefs({ locale: DEFAULT_LOCALE });
    for (const ref of refs) {
      entries.push({
        path: ref.path,
        lastModified: ref.updatedAt ? new Date(ref.updatedAt) : builtAt,
        changeFrequency: "monthly",
        priority: 0.5,
        locales: ref.locales,
      });
    }
  } catch {
    // Resilience: a CMS blip shouldn't drop the static routes.
  }

  // CMS landing pages: root URLs, English only, and never the noIndex ones.
  try {
    for (const p of await listLandingPages()) {
      if (p.noIndex || !p.slug) continue;
      entries.push({
        path: `/${p.slug}`,
        lastModified: new Date(p.updatedAt ?? p.publishedAt ?? builtAt),
        changeFrequency: "weekly",
        priority: 0.6,
        locales: ["en"],
      });
    }
  } catch {
    // Same resilience: a landing-page list failure keeps everything else.
  }

  // Expand each path into one canonical `<url>` per locale it actually exists in.
  return entries.flatMap((e) =>
    (e.locales ?? locales).map((locale) => ({
      url: absUrl(e.path, locale),
      lastModified: e.lastModified,
      changeFrequency: e.changeFrequency,
      priority: e.priority,
    })),
  );
}
