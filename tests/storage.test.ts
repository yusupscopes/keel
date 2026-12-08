import { afterAll, describe, expect, it } from "vitest";
import { rm } from "node:fs/promises";
import path from "node:path";
import { storage } from "@/kit/storage";
import { localDriver } from "@/kit/storage/drivers/local";
import { sign, verify } from "@/kit/storage/signing";

describe("storage (local)", () => {
  storage.use(localDriver());
  const dir = `tests-${Date.now()}`;
  afterAll(async () => {
    await rm(path.join(process.cwd(), "storage", "app", "private", dir), { recursive: true, force: true });
    await rm(path.join(process.cwd(), "storage", "app", "public", dir), { recursive: true, force: true });
  });

  it("puts, reads and deletes private files", async () => {
    const key = await storage.put(`${dir}/hello.txt`, "hi");
    expect(key).toBe(`private/${dir}/hello.txt`);
    expect((await storage.get(key))?.toString()).toBe("hi");
    expect(await storage.exists(key)).toBe(true);
    await storage.delete(key);
    expect(await storage.exists(key)).toBe(false);
  });

  it("gives public URLs only for public files", async () => {
    const key = await storage.put(`${dir}/a.png`, Buffer.from([1]), { visibility: "public" });
    expect(storage.url(key)).toMatch(new RegExp(`/api/files/public/${dir}/a.png$`));
    const priv = await storage.put(`${dir}/b.txt`, "x");
    expect(() => storage.url(priv)).toThrow();
    expect(await storage.temporaryUrl(priv)).toMatch(/expires=\d+&signature=[a-f0-9]+/);
  });

  it("rejects path traversal", async () => {
    await expect(storage.get("../../etc/passwd")).rejects.toThrow("Invalid storage path");
  });

  it("verifies signatures and expiry", () => {
    const future = Math.floor(Date.now() / 1000) + 60;
    expect(verify("k", future, sign("k", future))).toBe(true);
    expect(verify("other", future, sign("k", future))).toBe(false);
    const past = Math.floor(Date.now() / 1000) - 1;
    expect(verify("k", past, sign("k", past))).toBe(false);
  });
});
