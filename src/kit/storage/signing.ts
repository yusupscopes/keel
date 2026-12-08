import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "@/env";

/** HMAC signatures for local private-file URLs. */
export function sign(key: string, expires: number) {
  return createHmac("sha256", env.BETTER_AUTH_SECRET).update(`${key}:${expires}`).digest("hex");
}

export function verify(key: string, expires: number, signature: string) {
  if (!Number.isFinite(expires) || expires < Date.now() / 1000) return false;
  const expected = Buffer.from(sign(key, expires));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
