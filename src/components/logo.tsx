import Link from "next/link";
import { BoxesIcon } from "lucide-react";
import { site } from "@/config/site";

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2 font-semibold tracking-tight">
      <span className="bg-primary text-primary-foreground grid size-7 place-items-center rounded-md">
        <BoxesIcon className="size-4" />
      </span>
      {site.name}
    </Link>
  );
}
