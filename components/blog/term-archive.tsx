import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { cms, type PostTermKind } from "@/lib/cms";
import { getBlogContent } from "@/i18n/content";
import { BlogListing } from "@/components/blog/blog-listing";
import { getTermFilters } from "@/components/blog/term-filters";
import { JsonLd } from "@/components/seo/json-ld";
import { breadcrumbLd } from "@/lib/seo/structured-data";
import { localeAlternates, socialCard } from "@/lib/seo/metadata";
import { isLocale, type Locale } from "@/i18n/config";

/**
 * Industry and topic archives (`/blog/industry/{slug}`, `/blog/topic/{slug}` and
 * their `/page/{n}`). They mirror `/blog/category/[category]`; the two groups
 * differ only in `kind`, so the four routes share this file.
 */
type Archive = {
  kind: PostTermKind;
  lang: string;
  slug: string;
  /** Raw `[n]` segment; omitted on the first page. */
  n?: string;
};

const toLocale = (lang: string): Locale => (isLocale(lang) ? lang : "en");

async function getTerm(kind: PostTermKind, slug: string, locale: Locale) {
  const terms = await cms.listPostTerms({ locale, kind });
  return terms.find((t) => t.slug === slug);
}

export async function termArchiveMetadata({ kind, lang, slug, n }: Archive): Promise<Metadata> {
  const locale = toLocale(lang);
  const found = await getTerm(kind, slug, locale);
  if (!found) return {};
  // Page 2+ self-canonicalize (never point back to page 1) per the SEO playbook.
  const path = `/blog/${kind}/${slug}`;
  const alternates = localeAlternates(n ? `${path}/page/${n}` : path, locale);
  const title = `${found.name}${n ? ` — Page ${n}` : ""} | PushBundle Blog`;
  const description = `PushBundle — ${found.name}${n ? `, page ${n}` : ""}.`;
  return {
    title,
    description,
    alternates,
    ...socialCard(alternates.canonical, title, description),
  };
}

export async function TermArchive({ kind, lang, slug, n }: Archive) {
  const path = `/blog/${kind}/${slug}`;
  const page = n === undefined ? 1 : Number(n);

  // Page 1 is the bare archive URL — redirect to keep one canonical URL.
  if (!Number.isInteger(page) || page < 1) notFound();
  if (n !== undefined && page === 1) redirect(path);

  const locale = toLocale(lang);
  const [content, found, categories, termFilters] = await Promise.all([
    getBlogContent(locale),
    getTerm(kind, slug, locale),
    cms.listCategories({ locale }),
    getTermFilters(locale, { kind, slug }),
  ]);
  if (!found) notFound();

  const [result, all] = await Promise.all([
    cms.listPosts({ locale, page, [kind]: slug }),
    cms.listPosts({ locale, perPage: 100, [kind]: slug }),
  ]);

  // Out-of-range page → a real 404. The CMS clamps an over-large page to the last
  // one, so guard on totalPages too, not just an empty list.
  if (page > 1 && (result.items.length === 0 || page > result.totalPages)) notFound();

  return (
    <>
      <JsonLd
        data={breadcrumbLd([
          { name: "Home", path: "/" },
          { name: "Blog", path: "/blog" },
          { name: found.name, path },
        ])}
      />
      <BlogListing
        eyebrow={content.eyebrow}
        title={found.name}
        intro={`${content.categoryIntroPrefix} ${found.name}.`}
        result={result}
        allPosts={all.items}
        categories={categories}
        termFilters={termFilters}
        basePath={path}
        ui={content.ui}
      />
    </>
  );
}
