import { db } from "@/db";
import { activityLog } from "@/db/schema";
import { logger } from "@/kit/logger";

/**
 * Audit / activity log.
 *
 *   await audit.log("team.member_invited", {
 *     actorId: user.id, organizationId, subject: { type: "invitation", id }, metadata: { email },
 *   })
 *
 * Never throws: auditing must not break the action being audited.
 */
export const audit = {
  async log(
    action: string,
    opts: {
      actorId?: string | null;
      organizationId?: string | null;
      subject?: { type: string; id: string };
      metadata?: Record<string, unknown>;
      ipAddress?: string | null;
    } = {},
  ) {
    try {
      await db.insert(activityLog).values({
        action,
        actorId: opts.actorId ?? null,
        organizationId: opts.organizationId ?? null,
        subjectType: opts.subject?.type,
        subjectId: opts.subject?.id,
        metadata: opts.metadata,
        ipAddress: opts.ipAddress ?? null,
      });
    } catch (e) {
      logger.error("[audit] failed to write log", { action, error: String(e) });
    }
  },
};
