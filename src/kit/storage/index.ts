import { randomUUID } from "node:crypto";
import path from "node:path";
import { env } from "@/env";
import { localDriver } from "./drivers/local";
import type { Body, PutOptions, StorageDriver, Visibility } from "./types";

export type { StorageDriver, Visibility } from "./types";

/**
 * File storage facade (STORAGE_DRIVER = local | s3).
 *
 *   const key = await storage.put("avatars/me.png", file, { visibility: "public" })
 *   storage.url(key)                       // public URL
 *   await storage.temporaryUrl(key, 300)   // signed URL for private files
 *   await storage.get(key) / exists / delete
 *   await storage.putFile("invoices", file) // random file name, keeps extension
 *
 * Keys are prefixed with "public/" or "private/" by visibility.
 */
const g = globalThis as unknown as { __kitStorage?: StorageDriver };

async function driver(): Promise<StorageDriver> {
  if (!g.__kitStorage) {
    g.__kitStorage = env.STORAGE_DRIVER === "s3" ? (await import("./drivers/s3")).s3Driver() : localDriver();
  }
  return g.__kitStorage;
}

async function toBuffer(body: Body): Promise<Buffer> {
  if (typeof body === "string") return Buffer.from(body);
  if (body instanceof Blob) return Buffer.from(await body.arrayBuffer());
  return Buffer.from(body);
}

function keyFor(p: string, visibility: Visibility) {
  const clean = p.replace(/^\/+/, "");
  if (clean.startsWith("public/") || clean.startsWith("private/")) return clean;
  return `${visibility}/${clean}`;
}

export const storage = {
  /** Store a file. Returns the full key (e.g. "public/avatars/me.png"). */
  async put(p: string, body: Body, options: PutOptions = {}) {
    const key = keyFor(p, options.visibility ?? "private");
    const contentType = options.contentType ?? (body instanceof Blob ? body.type : undefined);
    await (await driver()).put(key, await toBuffer(body), { contentType });
    return key;
  },

  /** Store an uploaded File under a directory with a random, unique name. */
  async putFile(dir: string, file: File, options: PutOptions = {}) {
    const ext = path.extname(file.name).toLowerCase().replace(/[^.a-z0-9]/g, "");
    return storage.put(`${dir.replace(/\/$/, "")}/${randomUUID()}${ext}`, file, {
      contentType: file.type,
      ...options,
    });
  },

  get: async (key: string) => (await driver()).get(key),
  exists: async (key: string) => (await driver()).exists(key),
  delete: async (key: string) => (await driver()).delete(key),

  /** Public URL. Only works for keys under "public/". */
  url(key: string) {
    if (!key.startsWith("public/")) throw new Error(`"${key}" is private; use temporaryUrl()`);
    return env.STORAGE_DRIVER === "s3"
      ? // sync path for s3: build from env without awaiting the client
        `${(env.S3_PUBLIC_URL ?? `${env.S3_ENDPOINT}/${env.S3_BUCKET}`).replace(/\/$/, "")}/${key}`
      : localDriver().publicUrl(key);
  },

  /** Signed, expiring URL (default 5 minutes). */
  temporaryUrl: async (key: string, expiresInSeconds = 300) =>
    (await driver()).signedUrl(key, expiresInSeconds),

  /** Swap the driver (tests). */
  use(custom: StorageDriver) {
    g.__kitStorage = custom;
  },
};
