import { cms, type Locale, type PostTermKind } from "@/lib/cms";
import type { TermFilter } from "@/components/blog/blog-results";

/** The industry and topic chip rows for a blog listing, `active` being the archive shown. */
export async function getTermFilters(
  locale: Locale,
  active?: { kind: PostTermKind; slug: string },
): Promise<TermFilter[]> {
  const kinds: PostTermKind[] = ["industry", "topic"];
  return Promise.all(
    kinds.map(async (kind) => ({
      kind,
      terms: await cms.listPostTerms({ locale, kind }),
      active: active?.kind === kind ? active.slug : undefined,
    })),
  );
}
