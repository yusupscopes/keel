import { env } from "@/env";
import { redis } from "@/kit/redis";

/**
 * Laravel-style cache facade.
 *
 *   await cache.set("stats", data, 60)            // ttl in seconds
 *   await cache.get<Stats>("stats")
 *   await cache.remember("stats", 60, () => compute())
 *   await cache.forget("stats")
 *
 * Driver is chosen by CACHE_DRIVER (memory | redis).
 */
export interface CacheStore {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T, ttlSeconds?: number): Promise<void>;
  forget(key: string): Promise<void>;
  /** Atomically increment a counter. Sets ttl when the key is created. */
  increment(key: string, by?: number, ttlSeconds?: number): Promise<number>;
  flush(): Promise<void>;
}

export class MemoryStore implements CacheStore {
  private items = new Map<string, { value: unknown; expiresAt: number | null }>();

  private alive(key: string) {
    const item = this.items.get(key);
    if (!item) return undefined;
    if (item.expiresAt !== null && item.expiresAt <= Date.now()) {
      this.items.delete(key);
      return undefined;
    }
    return item;
  }

  async get<T>(key: string) {
    return (this.alive(key)?.value as T) ?? null;
  }
  async set<T>(key: string, value: T, ttlSeconds?: number) {
    this.items.set(key, {
      value,
      expiresAt: ttlSeconds ? Date.now() + ttlSeconds * 1000 : null,
    });
  }
  async forget(key: string) {
    this.items.delete(key);
  }
  async increment(key: string, by = 1, ttlSeconds?: number) {
    const item = this.alive(key);
    if (!item) {
      await this.set(key, by, ttlSeconds);
      return by;
    }
    const next = Number(item.value) + by;
    item.value = next;
    return next;
  }
  async flush() {
    this.items.clear();
  }
}

export class RedisStore implements CacheStore {
  constructor(private prefix = "cache:") {}

  async get<T>(key: string) {
    const raw = await redis().get(this.prefix + key);
    return raw === null ? null : (JSON.parse(raw) as T);
  }
  async set<T>(key: string, value: T, ttlSeconds?: number) {
    const raw = JSON.stringify(value);
    if (ttlSeconds) await redis().set(this.prefix + key, raw, "EX", ttlSeconds);
    else await redis().set(this.prefix + key, raw);
  }
  async forget(key: string) {
    await redis().del(this.prefix + key);
  }
  async increment(key: string, by = 1, ttlSeconds?: number) {
    const k = this.prefix + key;
    const [[, value]] = (await redis()
      .multi()
      .incrby(k, by)
      .exec()) as [[unknown, number]];
    if (ttlSeconds && value === by) await redis().expire(k, ttlSeconds);
    return value;
  }
  async flush() {
    const keys = await redis().keys(this.prefix + "*");
    if (keys.length) await redis().del(...keys);
  }
}

const g = globalThis as unknown as { __kitCache?: CacheStore };

function store(): CacheStore {
  if (!g.__kitCache) {
    g.__kitCache = env.CACHE_DRIVER === "redis" ? new RedisStore() : new MemoryStore();
  }
  return g.__kitCache;
}

export const cache = {
  get: <T>(key: string) => store().get<T>(key),
  set: <T>(key: string, value: T, ttlSeconds?: number) => store().set(key, value, ttlSeconds),
  forget: (key: string) => store().forget(key),
  increment: (key: string, by?: number, ttl?: number) => store().increment(key, by, ttl),
  flush: () => store().flush(),

  /** Return the cached value, or compute + store it. */
  async remember<T>(key: string, ttlSeconds: number, fn: () => Promise<T> | T): Promise<T> {
    const hit = await store().get<T>(key);
    if (hit !== null) return hit;
    const value = await fn();
    await store().set(key, value, ttlSeconds);
    return value;
  },

  /** Swap the underlying store (useful in tests). */
  use(custom: CacheStore) {
    g.__kitCache = custom;
  },
};
