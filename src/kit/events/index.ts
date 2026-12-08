import { logger } from "@/kit/logger";

/**
 * Event bus. Define events in src/events, attach listeners in src/listeners.
 *
 *   // src/events/index.ts
 *   export const orderShipped = defineEvent<{ orderId: string }>("order.shipped")
 *
 *   // src/listeners/index.ts
 *   listen(orderShipped, async ({ orderId }) => { ... })                // inline
 *   listen(orderShipped, notifyCustomer, { queue: true, name: "notify" }) // via queue
 *
 *   // anywhere
 *   await orderShipped.emit({ orderId })
 */
export type Listener<P> = (payload: P) => Promise<void> | void;

type Registered = {
  id: string;
  event: string;
  handler: Listener<any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  queue: boolean;
};

const g = globalThis as unknown as { __kitListeners?: Map<string, Registered[]> };
const listeners = (g.__kitListeners ??= new Map<string, Registered[]>());

let loaded: Promise<unknown> | null = null;
/** Lazily import src/listeners so registration happens in every runtime. */
export function loadListeners() {
  loaded ??= import("@/listeners");
  return loaded;
}

export type AppEvent<P> = {
  name: string;
  emit(payload: P): Promise<void>;
};

export function defineEvent<P = void>(name: string): AppEvent<P> {
  return {
    name,
    async emit(payload: P) {
      await loadListeners();
      const list = listeners.get(name) ?? [];
      for (const l of list) {
        if (l.queue) {
          const { eventListenerJob } = await import("./job");
          await eventListenerJob.dispatch({ listenerId: l.id, payload });
          continue;
        }
        try {
          await l.handler(payload);
        } catch (e) {
          // One failing listener must not break the caller or other listeners.
          logger.error(`[events] listener ${l.id} failed`, { error: String(e) });
        }
      }
    },
  };
}

export function listen<P>(
  event: AppEvent<P>,
  handler: Listener<P>,
  options: { queue?: boolean; name?: string } = {},
) {
  const list = listeners.get(event.name) ?? [];
  const id = `${event.name}:${options.name ?? (handler.name || list.length)}`;
  if (list.some((l) => l.id === id)) return; // idempotent across HMR
  list.push({ id, event: event.name, handler, queue: options.queue ?? false });
  listeners.set(event.name, list);
}

export function findListener(id: string) {
  for (const list of listeners.values()) {
    const found = list.find((l) => l.id === id);
    if (found) return found;
  }
  return undefined;
}

/** Remove all listeners (tests). */
export function clearListeners() {
  listeners.clear();
}
