import { tool } from "ai";
import { z } from "zod";
import { and, desc, eq, ilike } from "drizzle-orm";
import { db } from "@/db";
import { file } from "@/db/schema";

/**
 * Tools the assistant can call. Each tool is a plain AI SDK `tool()`.
 *
 * Tools that touch team data declare `contextSchema: teamContext`. The agent fills it
 * from the signed-in user on every request (see prepareCall in ./assistant.ts), so a
 * tool can never be steered into another team's data by the prompt.
 *
 * Add a tool: define it here, add it to `assistantTools`, and (optionally) render its
 * `tool-<name>` part in src/app/(app)/chat/[id]/chat-view.tsx.
 */
export const teamContext = z.object({ organizationId: z.string(), userId: z.string() });

export const currentTime = tool({
  description: "Get the current date and time, optionally in a given IANA time zone (e.g. Asia/Jakarta).",
  inputSchema: z.object({ timeZone: z.string().optional().describe("IANA time zone name") }),
  execute: async ({ timeZone }) => {
    const now = new Date();
    try {
      return { timeZone: timeZone ?? "UTC", iso: now.toISOString(), local: now.toLocaleString("en-US", { timeZone: timeZone ?? "UTC", dateStyle: "full", timeStyle: "long" }) };
    } catch {
      return { iso: now.toISOString(), error: `Unknown time zone "${timeZone}"` };
    }
  },
});

export const listTeamFiles = tool({
  description: "List files uploaded by the user's team, newest first. Optionally filter by a name fragment.",
  inputSchema: z.object({
    query: z.string().optional().describe("Case-insensitive part of the file name"),
    limit: z.number().int().min(1).max(50).default(10),
  }),
  contextSchema: teamContext,
  execute: async ({ query, limit }, { context }) => {
    const rows = await db
      .select({ name: file.name, size: file.size, visibility: file.visibility, uploadedAt: file.createdAt })
      .from(file)
      .where(and(eq(file.organizationId, context.organizationId), query ? ilike(file.name, `%${query}%`) : undefined))
      .orderBy(desc(file.createdAt))
      .limit(limit);
    return { count: rows.length, files: rows };
  },
});

export const assistantTools = { currentTime, listTeamFiles };
