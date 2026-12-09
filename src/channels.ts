import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { member } from "@/db/schema";
import { defineChannel } from "@/kit/realtime";

/**
 * Who may listen to which private and presence channel (Laravel's routes/channels.php).
 * Patterns omit the "private-"/"presence-" prefix. Return false to deny; on presence
 * channels, return an object to choose what other members see about this user.
 * Channels that match no pattern are denied.
 */

// A user's own channel: notifications, job results. realtime.user(id)
defineChannel("user.{userId}", (user, { userId }) => user.id === userId);

// A team's channel, for members only. realtime.team(id) and realtime.teamPresence(id)
defineChannel("team.{teamId}", async (user, { teamId }) => {
  const [row] = await db
    .select({ role: member.role })
    .from(member)
    .where(and(eq(member.organizationId, teamId), eq(member.userId, user.id)))
    .limit(1);
  return row ? { name: user.name, image: user.image ?? null, role: row.role } : false;
});
