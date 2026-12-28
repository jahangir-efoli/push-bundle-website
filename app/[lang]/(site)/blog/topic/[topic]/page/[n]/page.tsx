import type { Metadata } from "next";
import { TermArchive, termArchiveMetadata } from "@/components/blog/term-archive";

type Props = { params: Promise<{ lang: string; topic: string; n: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, topic, n } = await params;
  return termArchiveMetadata({ kind: "topic", lang, slug: topic, n });
}

/** Numbered pagination for a blog topic archive. */
export default async function BlogTopicPaginatedPage({ params }: Props) {
  const { lang, topic, n } = await params;
  return <TermArchive kind="topic" lang={lang} slug={topic} n={n} />;
}
