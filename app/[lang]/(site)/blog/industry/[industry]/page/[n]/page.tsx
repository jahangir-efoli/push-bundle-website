import type { Metadata } from "next";
import { TermArchive, termArchiveMetadata } from "@/components/blog/term-archive";

type Props = { params: Promise<{ lang: string; industry: string; n: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, industry, n } = await params;
  return termArchiveMetadata({ kind: "industry", lang, slug: industry, n });
}

/** Numbered pagination for a blog industry archive. */
export default async function BlogIndustryPaginatedPage({ params }: Props) {
  const { lang, industry, n } = await params;
  return <TermArchive kind="industry" lang={lang} slug={industry} n={n} />;
}
