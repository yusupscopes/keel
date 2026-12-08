import { redirect } from "next/navigation";
import { getEntries } from "@/lib/content";

export default async function DocsIndex() {
  const [first] = await getEntries("docs");
  redirect(`/docs/${first?.slug ?? "getting-started"}`);
}
