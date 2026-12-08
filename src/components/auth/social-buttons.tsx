"use client";

import { Button } from "@/components/ui/button";
import { signIn } from "@/auth/client";

const labels = { github: "GitHub", google: "Google" } as const;

export function SocialButtons({ providers, callbackURL }: { providers: (keyof typeof labels)[]; callbackURL: string }) {
  if (!providers.length) return null;
  return (
    <div className="space-y-3">
      <div className="grid gap-2">
        {providers.map((p) => (
          <Button key={p} variant="outline" type="button" onClick={() => signIn.social({ provider: p, callbackURL })}>
            Continue with {labels[p]}
          </Button>
        ))}
      </div>
      <div className="text-muted-foreground flex items-center gap-3 text-xs">
        <span className="bg-border h-px flex-1" /> or <span className="bg-border h-px flex-1" />
      </div>
    </div>
  );
}
