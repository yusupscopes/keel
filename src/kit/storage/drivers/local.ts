import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { env } from "@/env";
import { sign } from "../signing";
import type { StorageDriver } from "../types";

/** Stores files under ./storage/app. Served by src/app/api/files/[...path]. */
export function localDriver(): StorageDriver {
  const resolve = (key: string) => {
    const clean = path.posix.normalize(key.replace(/\\/g, "/"));
    if (clean.startsWith("..") || path.posix.isAbsolute(clean) || clean.includes("\0")) {
      throw new Error("Invalid storage path");
    }
    // Statically scoped to ./storage/app so the bundler only traces that folder.
    return path.join(process.cwd(), "storage", "app", clean);
  };
  return {
    async put(key, body) {
      const full = resolve(key);
      await mkdir(path.dirname(full), { recursive: true });
      await writeFile(full, body);
    },
    async get(key) {
      const full = resolve(key);
      try {
        return await readFile(full);
      } catch {
        return null;
      }
    },
    async exists(key) {
      const full = resolve(key);
      try {
        await stat(full);
        return true;
      } catch {
        return false;
      }
    },
    async delete(key) {
      await rm(resolve(key), { force: true });
    },
    publicUrl(key) {
      return `${env.APP_URL}/api/files/${key}`;
    },
    async signedUrl(key, expiresIn) {
      const expires = Math.floor(Date.now() / 1000) + expiresIn;
      return `${env.APP_URL}/api/files/${key}?expires=${expires}&signature=${sign(key, expires)}`;
    },
  };
}
