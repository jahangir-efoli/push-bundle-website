import type { NextConfig } from "next";
import { defaultLocale, locales } from "./i18n/config";

// Non-default locale prefixes, e.g. "de|fr|es|it|ja|zh" (one source: i18n/config).
const LOCALE_RE = locales.filter((l) => l !== defaultLocale).join("|");

/**
 * Case studies that moved from the blog to the Client Showcase (Oct 2026):
 * [old blog slug, client-story slug]. The old URLs are still linked from
 * posts and were crawled (Ahrefs 404s), so they 301 in every locale.
 */
const MOVED_TO_CLIENTS: Array<[string, string]> = [
  ["coho-with-pushbundle", "coho-online-bakery-pushbundle"],
  ["chameleon-colors-with-pushbundle", "chameleon-colors-with-pushbundle"],
];

const nextConfig: NextConfig = {
  // The URL scheme is no-trailing-slash (docs/PLAN.md §8). Next's built-in
  // trailing-slash normalization emits a 308; we want a 301, so we disable the
  // core redirect here and issue our own 301 in `proxy.ts`.
  skipTrailingSlashRedirect: true,
  // When this version was built: the sitemap's date for the site's own pages.
  env: { SITE_BUILT_AT: new Date().toISOString() },
  images: {
    // Text-heavy UI mockups (hero slider) need sharp output: prefer AVIF, fall
    // back to WebP, then the source. q90 keeps small type legible; Next 16
    // requires every `quality` prop value be allowlisted here.
    formats: ["image/avif", "image/webp"],
    qualities: [75, 95, 100],
    remotePatterns: [
      /**
       * CMS media — blog cover images and author avatars.
       *
       * The live push-bundle corpus serves covers from Vercel Blob
       * (`*.public.blob.vercel-storage.com`). `media.efoli.io` (Cloudflare R2) is
       * the CURRENT/target media host; the Blob hostname stays because posts
       * published before the move still carry blob URLs in their `coverImage`
       * field, and dropping it would break every one of them. `cms.efoli.com` is
       * the API host and may also serve some assets directly.
       *
       * ⚠️ This list is only consulted by `next/image`. Images inside post BODIES
       * are plain `<img>` tags (see blog/[slug]/page.tsx) and render from any host
       * regardless — which is why a missing entry here shows up as "cover broken,
       * in-post images fine" rather than as an obviously global failure.
       */
      { protocol: "https", hostname: "mediadev.efoli.io" },
      { protocol: "https", hostname: "media.efoli.io" },
      { protocol: "https", hostname: "*.public.blob.vercel-storage.com" },
      { protocol: "https", hostname: "cms.efoli.com" },
    ],
  },
  // URL scheme is no-trailing-slash (docs/PLAN.md §8). Next auto-301s old
  // trailing-slash URLs, so only non-trivial legacy redirects live here.
  async redirects() {
    return [
      // Old monthly blog archives → the blog index (§8). We don't build these.
      {
        source: "/blog/:year(\\d{4})/:month(\\d{2})",
        destination: "/blog",
        permanent: true,
      },
      // Defensive: plural partners → the canonical singular slug.
      { source: "/partners", destination: "/partner", permanent: true },
      { source: "/partners/:path*", destination: "/partner", permanent: true },
      // The route briefly shipped as the singular `/client-showcase`; send any
      // stray links to the canonical `/clients-showcase` (the CMS's own path).
      { source: "/client-showcase", destination: "/clients-showcase", permanent: true },
      { source: "/client-showcase/:path*", destination: "/clients-showcase/:path*", permanent: true },
      { source: `/:locale(${LOCALE_RE})/client-showcase`, destination: "/:locale/clients-showcase", permanent: true },
      { source: `/:locale(${LOCALE_RE})/client-showcase/:path*`, destination: "/:locale/clients-showcase/:path*", permanent: true },
      ...MOVED_TO_CLIENTS.flatMap(([from, to]) => [
        { source: `/blog/${from}`, destination: `/clients-showcase/${to}`, permanent: true },
        {
          source: `/:locale(${LOCALE_RE})/blog/${from}`,
          destination: `/:locale/clients-showcase/${to}`,
          permanent: true,
        },
      ]),
    ];
  },
};

export default nextConfig;
