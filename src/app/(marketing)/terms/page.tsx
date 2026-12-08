import type { Metadata } from "next";

export const metadata: Metadata = { title: "Terms of Service" };

export default function Page() {
  return (
    <article className="prose prose-neutral dark:prose-invert mx-auto max-w-3xl px-4 py-20">
      <h1>Terms of Service</h1>
      <p>Replace this placeholder with your own Terms of Service before launching.</p>
    </article>
  );
}
