import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { parse } from "dotenv";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DeployError, ENV_FILE, envTemplate, init, readDeployConfig, shq } from "../scripts/deploy";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), "keel-deploy-test-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("deploy env template", () => {
  it("is a complete, consistent production env", () => {
    const env = parse(envTemplate("app.example.com", "root@203.0.113.10", "Acme CRM"));

    expect(env).toMatchObject({
      DEPLOY_HOST: "root@203.0.113.10",
      DEPLOY_PATH: "/srv/acme-crm",
      APP_DOMAIN: "app.example.com",
      APP_URL: "https://app.example.com",
      NEXT_PUBLIC_APP_URL: "https://app.example.com",
      QUEUE_DRIVER: "redis",
      CACHE_DRIVER: "redis",
      PUSHER_HOST: "realtime",
      NEXT_PUBLIC_PUSHER_HOST: "app.example.com",
      NEXT_PUBLIC_PUSHER_PORT: "443",
    });
    // The values that must agree with each other do.
    expect(env.DATABASE_URL).toBe(`postgres://keel:${env.POSTGRES_PASSWORD}@postgres:5432/keel`);
    expect(env.NEXT_PUBLIC_PUSHER_APP_KEY).toBe(env.PUSHER_APP_KEY);
    expect(env.BETTER_AUTH_SECRET.length).toBeGreaterThanOrEqual(32);
  });

  it("generates different secrets every time", () => {
    const a = parse(envTemplate("a.test", "root@a"));
    const b = parse(envTemplate("a.test", "root@a"));
    for (const key of ["POSTGRES_PASSWORD", "BETTER_AUTH_SECRET", "PUSHER_APP_SECRET", "CRON_SECRET"]) {
      expect(a[key]).not.toBe(b[key]);
    }
  });
});

describe("deploy config", () => {
  it("init writes a private file once and readDeployConfig loads it", () => {
    init(dir, "app.example.com", "deploy@server");
    expect(() => init(dir, "app.example.com", "deploy@server")).toThrow(DeployError);

    const config = readDeployConfig(dir);
    expect(config).toMatchObject({ host: "deploy@server", path: "/srv/keel", domain: "app.example.com", project: "keel" });
  });

  it("rejects a missing file, missing keys and unsafe paths", () => {
    expect(() => readDeployConfig(dir)).toThrow(/deploy:init/);

    writeFileSync(path.join(dir, ENV_FILE), 'DEPLOY_HOST="root@x"\nDEPLOY_PATH="/srv/app"\n');
    expect(() => readDeployConfig(dir)).toThrow(/APP_DOMAIN/);

    for (const bad of ["/", "srv/app"]) {
      writeFileSync(path.join(dir, ENV_FILE), envTemplate("a.test", "root@x").replace(/^DEPLOY_PATH=.*$/m, `DEPLOY_PATH="${bad}"`));
      expect(() => readDeployConfig(dir)).toThrow(/absolute folder/);
    }
  });
});

describe("shq", () => {
  it("survives a real shell", () => {
    for (const value of ["plain", "it's", `a "b" $HOME \`id\` \\ ; rm -rf`, "two\nlines"]) {
      const out = execFileSync("sh", ["-c", `printf %s ${shq(value)}`]).toString("utf8");
      expect(out).toBe(value);
    }
  });
});
