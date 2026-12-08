import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: {
    environment: "node",
    include: ["tests/**/*.test.{ts,tsx}"],
    env: { MAIL_DRIVER: "log", QUEUE_DRIVER: "sync", CACHE_DRIVER: "memory", STORAGE_DRIVER: "local", AI_PROVIDER: "anthropic" },
  },
});
