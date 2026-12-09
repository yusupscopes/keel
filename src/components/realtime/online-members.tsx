"use client";

import { usePresence } from "@/kit/realtime/client";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

type Info = { name: string; image: string | null };

/** Avatars of teammates who have the app open right now (a presence channel). */
export function OnlineMembers({ channel }: { channel: string }) {
  const { members } = usePresence<Info>(channel);
  if (members.length === 0) return null;

  return (
    <div className="flex items-center gap-2" aria-label={`${members.length} online`}>
      <div className="flex -space-x-2">
        {members.slice(0, 5).map((m) => (
          <Avatar key={m.id} className="border-background size-7 border-2" title={m.info.name}>
            {m.info.image && <AvatarImage src={m.info.image} alt="" />}
            <AvatarFallback className="text-[10px]">{initials(m.info.name)}</AvatarFallback>
          </Avatar>
        ))}
      </div>
      <span className="text-muted-foreground text-xs">
        <span className="mr-1 inline-block size-2 rounded-full bg-emerald-500" />
        {members.length} online
      </span>
    </div>
  );
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
