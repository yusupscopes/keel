import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Mdx } from "@/components/mdx";
import { getEntries, getEntry } from "@/lib/content";

export async function generateStaticParams() {
  return (await getEntries("docs")).map((d) => ({ slug: d.slug }));
}

export async function generateMetadata({ params }: PageProps<"/docs/[slug]">): Promise<Metadata> {
  const doc = await getEntry("docs", (await params).slug);
  return doc ? { title: doc.title, description: doc.description } : {};
}

export default async function DocPage({ params }: PageProps<"/docs/[slug]">) {
  const doc = await getEntry("docs", (await params).slug);
  if (!doc) notFound();
  return (
    <article>
      <h1 className="text-3xl font-bold tracking-tight">{doc.title}</h1>
      <p className="text-muted-foreground mt-2 mb-8">{doc.description}</p>
      <Mdx source={doc.body} />
    </article>
  );
}
