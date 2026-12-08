import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Mdx } from "@/components/mdx";
import { getEntries, getEntry } from "@/lib/content";
import { site } from "@/config/site";

export async function generateStaticParams() {
  return (await getEntries("blog")).map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: PageProps<"/blog/[slug]">): Promise<Metadata> {
  const post = await getEntry("blog", (await params).slug);
  if (!post) return {};
  return {
    title: post.title,
    description: post.description,
    openGraph: { type: "article", title: post.title, description: post.description, publishedTime: post.date ?? undefined },
  };
}

export default async function PostPage({ params }: PageProps<"/blog/[slug]">) {
  const post = await getEntry("blog", (await params).slug);
  if (!post) notFound();
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: post.description,
    datePublished: post.date,
    author: { "@type": "Person", name: post.author ?? site.name },
  };
  return (
    <article className="mx-auto max-w-3xl px-4 py-20">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <time className="text-muted-foreground text-sm">{post.date?.slice(0, 10)}</time>
      <h1 className="mt-2 mb-10 text-4xl font-bold tracking-tight">{post.title}</h1>
      <Mdx source={post.body} />
    </article>
  );
}
