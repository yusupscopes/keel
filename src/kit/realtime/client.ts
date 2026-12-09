"use client";

import Pusher from "pusher-js";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { PresenceMember } from "./channels";

/**
 * Browser side of realtime (Laravel Echo's job). Hooks subscribe while a component
 * is mounted and unsubscribe when the last one using a channel unmounts.
 *
 *   useEvent(realtime.user(userId), "notification", (n) => toast(n.title))
 *   useRefreshOn(realtime.team(teamId), "file.uploaded")   // re-render server components
 *   const { members } = usePresence(realtime.teamPresence(teamId))
 *
 * Live updates are off when NEXT_PUBLIC_PUSHER_APP_KEY is empty; the hooks then do nothing.
 */
export {
  privateChannel,
  presenceChannel,
  publicChannel,
  kitEvents,
  type PresenceMember,
} from "./channels";

type Channel = ReturnType<Pusher["subscribe"]>;

let client: Pusher | null | undefined;

/** The shared connection, or null on the server and when realtime is off. */
export function getRealtimeClient(): Pusher | null {
  if (typeof window === "undefined") return null;
  if (client !== undefined) return client;
  const key = process.env.NEXT_PUBLIC_PUSHER_APP_KEY;
  if (!key) return (client = null);

  const host = process.env.NEXT_PUBLIC_PUSHER_HOST;
  const port = process.env.NEXT_PUBLIC_PUSHER_PORT;
  const tls = (process.env.NEXT_PUBLIC_PUSHER_SCHEME ?? "https") === "https";
  client = new Pusher(key, {
    cluster: process.env.NEXT_PUBLIC_PUSHER_APP_CLUSTER ?? "mt1",
    ...(host
      ? {
          wsHost: host,
          wsPort: Number(port ?? 80),
          wssPort: Number(port ?? 443),
          forceTLS: tls,
          enabledTransports: ["ws", "wss"],
        }
      : {}),
    channelAuthorization: { endpoint: "/api/broadcasting/auth", transport: "ajax" },
  });
  return client;
}

const refs = new Map<string, number>();

function acquire(name: string): Channel | null {
  const c = getRealtimeClient();
  if (!c) return null;
  refs.set(name, (refs.get(name) ?? 0) + 1);
  return c.subscribe(name);
}

function release(name: string) {
  const left = (refs.get(name) ?? 1) - 1;
  if (left > 0) return void refs.set(name, left);
  refs.delete(name);
  client?.unsubscribe(name);
}

/** Run `handler` whenever `event` (or any of several events) arrives on `channel`. Pass null to pause. */
export function useEvent<T = unknown>(
  channel: string | null | undefined,
  event: string | string[],
  handler: (data: T, event: string) => void,
) {
  const latest = useRef(handler);
  useEffect(() => {
    latest.current = handler;
  });
  const events = [event].flat().join(",");

  useEffect(() => {
    if (!channel) return;
    const ch = acquire(channel);
    if (!ch) return;
    const bound = events.split(",").map((name) => {
      const listener = (data: T) => latest.current(data, name);
      ch.bind(name, listener);
      return [name, listener] as const;
    });
    return () => {
      for (const [name, listener] of bound) ch.unbind(name, listener);
      release(channel);
    };
  }, [channel, events]);
}

/**
 * Re-render the page's server components when `event` arrives: the simplest way to
 * make a server-rendered list live. A burst of events within `debounceMs` causes one refresh.
 */
export function useRefreshOn(channel: string | null | undefined, event: string | string[], debounceMs = 300) {
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  useEvent(channel, event, () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => router.refresh(), debounceMs);
  });
}

/** Who is on a presence channel right now, including you. */
export function usePresence<Info = Record<string, unknown>>(channel: string | null | undefined) {
  const [members, setMembers] = useState<PresenceMember<Info>[]>([]);
  const [me, setMe] = useState<PresenceMember<Info> | null>(null);

  useEffect(() => {
    if (!channel) return;
    const ch = acquire(channel);
    if (!ch) return;
    type Members = { each(cb: (m: PresenceMember<Info>) => void): void; me: PresenceMember<Info> | null };
    const sync = (all: Members) => {
      const list: PresenceMember<Info>[] = [];
      all.each((m) => list.push({ id: m.id, info: m.info }));
      setMembers(list);
      setMe(all.me);
    };
    const added = (m: PresenceMember<Info>) =>
      setMembers((list) => (list.some((x) => x.id === m.id) ? list : [...list, { id: m.id, info: m.info }]));
    const removed = (m: PresenceMember<Info>) => setMembers((list) => list.filter((x) => x.id !== m.id));

    ch.bind("pusher:subscription_succeeded", sync);
    ch.bind("pusher:member_added", added);
    ch.bind("pusher:member_removed", removed);
    // Another component may have joined first; its subscription_succeeded has already fired.
    const existing = (ch as unknown as { subscribed: boolean; members: Members }).subscribed
      ? (ch as unknown as { members: Members }).members
      : null;
    if (existing) queueMicrotask(() => sync(existing));

    return () => {
      ch.unbind("pusher:subscription_succeeded", sync);
      ch.unbind("pusher:member_added", added);
      ch.unbind("pusher:member_removed", removed);
      release(channel);
      setMembers([]);
    };
  }, [channel]);

  return { members, me, count: members.length };
}

/** This browser's socket id: send it as `except` so the sender skips its own update. */
export function getSocketId(): string | undefined {
  return getRealtimeClient()?.connection.socket_id;
}
