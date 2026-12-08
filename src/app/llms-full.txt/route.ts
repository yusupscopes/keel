import { llmsFull, markdownHeaders } from "@/lib/llms";

export async function GET() {
  return new Response(await llmsFull(), { headers: markdownHeaders });
}
