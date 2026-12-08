import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FileTextIcon } from "lucide-react";
import { Mdx } from "@/components/mdx";
import { getEntries, getEntry } from "@/lib/content";

export async function generateStaticParams() {
  return (await getEntries("docs")).map((d) => ({ slug: d.slug }));
}

export async function generateMetadata({ params }: PageProps<"/docs/[slug]">): Promise<Metadata> {
  const doc = await getEntry("docs", (await params).slug);
  if (!doc) return {};
  return {
    title: doc.title,
    description: doc.description,
    alternates: { types: { "text/markdown": `/docs/${doc.slug}.md` } },
  };
}

export default async function DocPage({ params }: PageProps<"/docs/[slug]">) {
  const doc = await getEntry("docs", (await params).slug);
  if (!doc) notFound();
  return (
    <article>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <h1 className="text-3xl font-bold tracking-tight">{doc.title}</h1>
        <a
          href={`/docs/${doc.slug}.md`}
          className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs"
          title="Plain Markdown version of this page, handy to paste into an AI coding agent"
        >
          <FileTextIcon className="size-3.5" />
          View as Markdown
        </a>
      </div>
      <p className="text-muted-foreground mt-2 mb-8">{doc.description}</p>
      <Mdx source={doc.body} />
    </article>
  );
}
