import Link from "next/link";
import { Logo } from "@/components/logo";
import { site } from "@/config/site";

export function MarketingFooter() {
  return (
    <footer className="border-t">
      <div className="text-muted-foreground mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 text-sm md:flex-row md:justify-between">
        <div className="space-y-2">
          <Logo />
          <p className="max-w-xs">{site.description}</p>
        </div>
        <div className="flex gap-12">
          <div className="flex flex-col gap-2">
            <span className="text-foreground font-medium">Product</span>
            <Link href="/pricing">Pricing</Link>
            <Link href="/docs">Docs</Link>
            <Link href="/blog">Blog</Link>
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-foreground font-medium">Company</span>
            <a href={`mailto:${site.supportEmail}`}>Contact</a>
            <Link href="/terms">Terms</Link>
            <Link href="/privacy">Privacy</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
