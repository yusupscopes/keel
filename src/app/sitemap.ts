import type { MetadataRoute } from "next";
import { getEntries } from "@/lib/content";
import { site } from "@/config/site";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [posts, docs] = await Promise.all([getEntries("blog"), getEntries("docs")]);
  const staticPages = ["", "/pricing", "/blog", "/docs"].map((p) => ({ url: `${site.url}${p}` }));
  return [
    ...staticPages,
    ...posts.map((p) => ({ url: `${site.url}/blog/${p.slug}`, lastModified: p.date ?? undefined })),
    ...docs.map((d) => ({ url: `${site.url}/docs/${d.slug}` })),
  ];
}
