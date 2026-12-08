import Link from "next/link";
import { getEntries } from "@/lib/content";

export default async function DocsLayout({ children }: LayoutProps<"/docs">) {
  const docs = await getEntries("docs");
  return (
    <div className="mx-auto flex max-w-6xl gap-10 px-4 py-12">
      <aside className="hidden w-52 shrink-0 md:block">
        <nav className="sticky top-20 flex flex-col gap-1 text-sm">
          <span className="mb-2 font-semibold">Documentation</span>
          {docs.map((d) => (
            <Link key={d.slug} href={`/docs/${d.slug}`} className="text-muted-foreground hover:text-foreground py-1">
              {d.title}
            </Link>
          ))}
          <span className="mt-6 mb-2 font-semibold">For AI agents</span>
          <a href="/llms.txt" className="text-muted-foreground hover:text-foreground py-1 font-mono text-xs">
            /llms.txt
          </a>
          <a href="/llms-full.txt" className="text-muted-foreground hover:text-foreground py-1 font-mono text-xs">
            /llms-full.txt
          </a>
        </nav>
      </aside>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
