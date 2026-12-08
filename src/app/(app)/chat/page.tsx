import type { Metadata } from "next";
import Link from "next/link";
import { MessageSquareIcon } from "lucide-react";
import { requireTeam } from "@/auth/session";
import { chats } from "@/kit/ai/chats";
import { ai } from "@/kit/ai";
import { billing } from "@/kit/billing";
import { PageHeader } from "@/components/app/page-header";
import { SubmitButton } from "@/components/app/submit-button";
import { Card } from "@/components/ui/card";
import { newChat } from "./actions";

export const metadata: Metadata = { title: "Assistant" };

const fmt = new Intl.NumberFormat("en-US", { notation: "compact" });

export default async function ChatsPage() {
  const { user, team } = await requireTeam();
  const [list, used, plan] = await Promise.all([
    chats.list({ organizationId: team.id, userId: user.id }),
    ai.usage.monthToDate(team.id),
    billing.plan(team.id),
  ]);
  const limit = plan.limits.aiTokensPerMonth;

  return (
    <>
      <PageHeader
        title="Assistant"
        description={`AI chat with access to your team's data. ${fmt.format(used)} of ${limit === Infinity ? "unlimited" : fmt.format(limit)} tokens used this month.`}
      >
        <form action={newChat}>
          <SubmitButton>New chat</SubmitButton>
        </form>
      </PageHeader>
      <Card className="divide-y p-0">
        {list.length === 0 && (
          <p className="text-muted-foreground p-8 text-center text-sm">No chats yet. Start one to talk to the assistant.</p>
        )}
        {list.map((c) => (
          <Link key={c.id} href={`/chat/${c.id}`} className="hover:bg-muted/50 flex items-center gap-3 p-4">
            <MessageSquareIcon className="text-muted-foreground size-4 shrink-0" />
            <span className="flex-1 truncate font-medium">{c.title}</span>
            <span className="text-muted-foreground text-xs">{c.updatedAt.toLocaleDateString()}</span>
          </Link>
        ))}
      </Card>
    </>
  );
}
