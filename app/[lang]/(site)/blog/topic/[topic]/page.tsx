import type { Metadata } from "next";
import { TermArchive, termArchiveMetadata } from "@/components/blog/term-archive";

type Props = { params: Promise<{ lang: string; topic: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, topic } = await params;
  return termArchiveMetadata({ kind: "topic", lang, slug: topic });
}

/** Blog topic archive — mirrors /blog/category/[category]. */
export default async function BlogTopicPage({ params }: Props) {
  const { lang, topic } = await params;
  return <TermArchive kind="topic" lang={lang} slug={topic} />;
}
