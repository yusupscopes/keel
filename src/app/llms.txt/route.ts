import { llmsIndex, markdownHeaders } from "@/lib/llms";

export async function GET() {
  return new Response(await llmsIndex(), { headers: markdownHeaders });
}
