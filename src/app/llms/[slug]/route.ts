import { getEntry } from "@/lib/content";
import { docToMarkdown, markdownHeaders } from "@/lib/llms";

/** One docs page as Markdown. Public URL: /docs/<slug>.md (see rewrites in next.config.ts). */
export async function GET(_: Request, { params }: RouteContext<"/llms/[slug]">) {
  const doc = await getEntry("docs", (await params).slug);
  if (!doc) return new Response("Not found", { status: 404 });
  return new Response(docToMarkdown(doc), { headers: markdownHeaders });
}
