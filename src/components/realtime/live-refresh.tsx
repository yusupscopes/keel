"use client";

import { useRefreshOn } from "@/kit/realtime/client";

/**
 * Drop into a server-rendered page to re-render it when an event arrives:
 *   <LiveRefresh channel={realtime.team(team.id)} events="file.uploaded" />
 */
export function LiveRefresh({ channel, events }: { channel: string; events: string | string[] }) {
  useRefreshOn(channel, events);
  return null;
}
