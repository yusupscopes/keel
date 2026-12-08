import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { cacheLife } from "next/cache";
import matter from "gray-matter";

/**
 * Tiny MDX content loader for /blog and /docs.
 * Add a file to content/<collection>/<slug>.mdx with frontmatter:
 *   ---
 *   title: Hello
 *   description: …
 *   date: 2026-01-01
 *   order: 1          # docs only: sidebar order
 *   ---
 */
export type Entry = {
  slug: string;
  title: string;
  description: string;
  date: string | null;
  order: number;
  author: string | null;
  body: string;
};

type Collection = "blog" | "docs";
const dir = (c: Collection) => path.join(process.cwd(), "content", c);

async function load(collection: Collection, file: string): Promise<Entry> {
  const raw = await readFile(path.join(dir(collection), file), "utf8");
  const { data, content } = matter(raw);
  return {
    slug: file.replace(/\.mdx?$/, ""),
    title: String(data.title ?? file),
    description: String(data.description ?? ""),
    date: data.date ? new Date(data.date).toISOString() : null,
    order: Number(data.order ?? 999),
    author: data.author ? String(data.author) : null,
    body: content,
  };
}

export async function getEntries(collection: Collection): Promise<Entry[]> {
  "use cache";
  cacheLife("max");
  const files = (await readdir(dir(collection))).filter((f) => /\.mdx?$/.test(f));
  const entries = await Promise.all(files.map((f) => load(collection, f)));
  return collection === "blog"
    ? entries.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""))
    : entries.sort((a, b) => a.order - b.order);
}

export async function getEntry(collection: Collection, slug: string) {
  const entries = await getEntries(collection);
  return entries.find((e) => e.slug === slug) ?? null;
}
