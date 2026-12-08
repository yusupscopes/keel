import type { Metadata } from "next";
import Link from "next/link";
import { getEntries } from "@/lib/content";

export const metadata: Metadata = { title: "Blog", description: "News, guides and updates." };

export default async function BlogPage() {
  const posts = await getEntries("blog");
  return (
    <section className="mx-auto max-w-3xl px-4 py-20">
      <h1 className="text-4xl font-bold tracking-tight">Blog</h1>
      <div className="mt-10 divide-y">
        {posts.map((post) => (
          <Link key={post.slug} href={`/blog/${post.slug}`} className="group block py-6">
            <time className="text-muted-foreground text-xs">{post.date?.slice(0, 10)}</time>
            <h2 className="mt-1 text-xl font-semibold group-hover:underline">{post.title}</h2>
            <p className="text-muted-foreground mt-1">{post.description}</p>
          </Link>
        ))}
      </div>
    </section>
  );
}
