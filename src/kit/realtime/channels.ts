/**
 * Channel name helpers, shared by server and browser code.
 *
 *   publicChannel  "announcements"        anyone can listen
 *   privateChannel "user.123"   → "private-user.123"   authorized in src/channels.ts
 *   presenceChannel "team.abc"  → "presence-team.abc"  authorized, and members see who else is there
 */
/** A public channel is just its name: anyone can subscribe. */
export const publicChannel = (name: string) => name;
export const privateChannel = (name: string) => `private-${name}`;
export const presenceChannel = (name: string) => `presence-${name}`;

/** A member of a presence channel, as the browser sees it. */
export type PresenceMember<Info = Record<string, unknown>> = { id: string; info: Info };

/** Built-in event names the kit publishes. */
export const kitEvents = {
  notification: "notification",
} as const;
