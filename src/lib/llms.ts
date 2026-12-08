import { site } from "@/config/site";
import { getEntries, type Entry } from "@/lib/content";

/**
 * Plain-Markdown views of the docs for coding agents and LLMs (https://llmstxt.org):
 *   /llms.txt         index of every docs page
 *   /llms-full.txt    every docs page in one file
 *   /docs/<slug>.md   one page (rewritten to /llms/<slug> in next.config.ts)
 */
export function docToMarkdown(doc: Entry) {
  const description = doc.description ? `> ${doc.description}\n\n` : "";
  return `# ${doc.title}\n\n${description}${doc.body.trim()}\n`;
}

export async function llmsIndex() {
  const docs = await getEntries("docs");
  const links = docs
    .map((d) => `- [${d.title}](${site.url}/docs/${d.slug}.md)${d.description ? `: ${d.description}` : ""}`)
    .join("\n");
  return `# ${site.name}

> ${site.description}

${site.name} is a Next.js 16 SaaS starter with Laravel-style batteries. Each battery is a facade in
\`src/kit/\` over a driver chosen in \`.env\`. Coding agents working inside the repository should
read \`AGENTS.md\` and \`.claude/skills/nextkit/SKILL.md\` first.

## Docs

${links}

## Optional

- [All docs in one file](${site.url}/llms-full.txt)
`;
}

export async function llmsFull() {
  const docs = await getEntries("docs");
  return docs.map(docToMarkdown).join("\n---\n\n");
}

export const markdownHeaders = {
  "Content-Type": "text/markdown; charset=utf-8",
  "X-Robots-Tag": "noindex",
};
