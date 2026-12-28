import type { Metadata } from "next";
import { TermArchive, termArchiveMetadata } from "@/components/blog/term-archive";

type Props = { params: Promise<{ lang: string; industry: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, industry } = await params;
  return termArchiveMetadata({ kind: "industry", lang, slug: industry });
}

/** Blog industry archive — mirrors /blog/category/[category]. */
export default async function BlogIndustryPage({ params }: Props) {
  const { lang, industry } = await params;
  return <TermArchive kind="industry" lang={lang} slug={industry} />;
}
