import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy Policy" };

export default function Page() {
  return (
    <article className="prose prose-neutral dark:prose-invert mx-auto max-w-3xl px-4 py-20">
      <h1>Privacy Policy</h1>
      <p>Replace this placeholder with your own Privacy Policy before launching.</p>
    </article>
  );
}
