import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mergePackageJson, upgrade, UpgradeError } from "../scripts/upgrade";

let tmp: string;
let upstream: string;
let project: string;

function git(cwd: string, ...args: string[]) {
  return execFileSync(
    "git",
    ["-c", "user.name=test", "-c", "user.email=test@example.com", "-c", "commit.gpgsign=false", ...args],
    { cwd, stdio: ["ignore", "pipe", "pipe"] },
  )
    .toString("utf8")
    .trim();
}

function write(root: string, file: string, content: string) {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), content);
}

const read = (root: string, file: string) => readFileSync(path.join(root, file), "utf8");

function commit(root: string, message: string) {
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", message);
  return git(root, "rev-parse", "HEAD");
}

const pkg = (extra: Record<string, unknown> = {}) =>
  `${JSON.stringify({ name: "keel", dependencies: { next: "16.0.0", zod: "^4.0.0" }, scripts: { dev: "next dev" }, ...extra }, null, 2)}\n`;

const lines = (...l: string[]) => `${l.join("\n")}\n`;

/** An upstream Keel repo with one commit, and a project copied from it without history (like a GitHub template). */
beforeEach(() => {
  tmp = mkdtempSync(path.join(os.tmpdir(), "keel-upgrade-test-"));
  upstream = path.join(tmp, "upstream");
  project = path.join(tmp, "project");

  mkdirSync(upstream);
  git(upstream, "init", "-q", "-b", "main");
  write(upstream, "keel.json", JSON.stringify({ upstream, version: "0.1.0" }));
  write(upstream, "package.json", pkg());
  write(upstream, "src/kit/cache.ts", lines("// cache", "export const a = 1;", "", "", "", "export const z = 1;"));
  write(upstream, "src/kit/mail.ts", lines("export const mail = 1;"));
  write(upstream, "src/kit/old.ts", lines("export const old = 1;"));
  write(upstream, "src/app/page.tsx", lines("export default function Page() {}"));
  write(upstream, "src/db/migrations/0000_init.sql", lines("create table a();"));
  commit(upstream, "init");

  cpSync(upstream, project, { recursive: true, filter: (src) => !src.includes(`${path.sep}.git`) });
  git(project, "init", "-q", "-b", "main");
  commit(project, "from template");
});

afterEach(() => rmSync(tmp, { recursive: true, force: true }));

describe("keel upgrade", () => {
  it("applies upstream kit changes and keeps the project's own edits", () => {
    // The project renames itself, adds a dependency and edits the end of a kit file.
    write(project, "package.json", pkg({ name: "client-app", dependencies: { next: "16.0.0", zod: "^4.0.0", stripe: "^1.0.0" } }));
    write(project, "src/kit/cache.ts", lines("// cache", "export const a = 1;", "", "", "", "export const z = 99;"));
    write(project, "src/app/page.tsx", lines("export default function ClientHome() {}"));
    commit(project, "client work");

    // Upstream edits the start of the same kit file, updates, adds and removes others.
    write(upstream, "keel.json", JSON.stringify({ upstream, version: "0.2.0" }));
    write(upstream, "package.json", pkg({ dependencies: { next: "16.1.0", zod: "^4.0.0", croner: "^9.0.0" } }));
    write(upstream, "src/kit/cache.ts", lines("// cache", "export const a = 2;", "", "", "", "export const z = 1;"));
    write(upstream, "src/kit/mail.ts", lines("export const mail = 2;"));
    write(upstream, "src/kit/flags.ts", lines("export const flags = 1;"));
    rmSync(path.join(upstream, "src/kit/old.ts"));
    write(upstream, "src/app/page.tsx", lines("export default function NewMarketing() {}"));
    write(upstream, "src/channels.ts", lines("export const channels = 1;"));
    write(upstream, "src/db/migrations/0001_more.sql", lines("create table b();"));
    const target = commit(upstream, "0.2.0");

    const result = upgrade(project);

    expect(result.baseSource).toBe("detected");
    expect(result.upToDate).toBe(false);
    expect(Object.fromEntries(result.files.map((f) => [f.path, f.status]))).toEqual({
      "src/channels.ts": "added",
      "src/kit/cache.ts": "merged",
      "src/kit/flags.ts": "added",
      "src/kit/mail.ts": "updated",
      "src/kit/old.ts": "deleted",
    });
    expect(read(project, "src/kit/cache.ts")).toBe(lines("// cache", "export const a = 2;", "", "", "", "export const z = 99;"));
    expect(read(project, "src/kit/mail.ts")).toContain("mail = 2");
    expect(existsSync(path.join(project, "src/kit/old.ts"))).toBe(false);

    // Existing app code is only reported, new app files are added, migrations are ignored.
    expect(read(project, "src/app/page.tsx")).toContain("ClientHome");
    expect(result.notApplied).toEqual(["src/app/page.tsx"]);
    expect(existsSync(path.join(project, "src/db/migrations/0001_more.sql"))).toBe(false);

    const merged = JSON.parse(read(project, "package.json"));
    expect(merged.name).toBe("client-app");
    expect(merged.dependencies).toEqual({ croner: "^9.0.0", next: "16.1.0", stripe: "^1.0.0", zod: "^4.0.0" });

    const config = JSON.parse(read(project, "keel.json"));
    expect(config).toMatchObject({ commit: target, version: "0.2.0" });

    // The recorded commit makes the next run a no-op.
    commit(project, "upgrade keel");
    const again = upgrade(project);
    expect(again.upToDate).toBe(true);
    expect(again.baseSource).toBe("keel.json");
  });

  it("leaves conflict markers when both sides changed the same lines", () => {
    write(project, "src/kit/mail.ts", lines("export const mail = 'mine';"));
    commit(project, "local fix");
    write(upstream, "src/kit/mail.ts", lines("export const mail = 'theirs';"));
    commit(upstream, "upstream fix");

    const result = upgrade(project);

    expect(result.files).toEqual([{ path: "src/kit/mail.ts", status: "conflict", note: "1 conflict to resolve" }]);
    const content = read(project, "src/kit/mail.ts");
    expect(content).toContain("<<<<<<< yours");
    expect(content).toContain("'mine'");
    expect(content).toContain("'theirs'");
  });

  it("keeps files the project changed or deleted when upstream removes or edits them", () => {
    write(project, "src/kit/old.ts", lines("export const old = 'still used here';"));
    rmSync(path.join(project, "src/kit/mail.ts"));
    commit(project, "local changes");
    rmSync(path.join(upstream, "src/kit/old.ts"));
    write(upstream, "src/kit/mail.ts", lines("export const mail = 2;"));
    commit(upstream, "upstream changes");

    const result = upgrade(project);

    expect(Object.fromEntries(result.files.map((f) => [f.path, f.status]))).toEqual({
      "src/kit/mail.ts": "skipped",
      "src/kit/old.ts": "kept",
    });
    expect(read(project, "src/kit/old.ts")).toContain("still used here");
    expect(existsSync(path.join(project, "src/kit/mail.ts"))).toBe(false);
  });

  it("writes nothing on a dry run", () => {
    write(upstream, "src/kit/mail.ts", lines("export const mail = 2;"));
    commit(upstream, "upstream fix");

    const result = upgrade(project, { dryRun: true });

    expect(result.files).toEqual([{ path: "src/kit/mail.ts", status: "updated", note: undefined }]);
    expect(read(project, "src/kit/mail.ts")).toContain("mail = 1");
    expect(JSON.parse(read(project, "keel.json")).commit).toBeUndefined();
  });

  it("refuses to run over uncommitted kit changes unless forced", () => {
    write(project, "src/kit/mail.ts", lines("export const mail = 'wip';"));
    expect(() => upgrade(project)).toThrow(UpgradeError);
    expect(() => upgrade(project, { force: true })).not.toThrow();
  });

  it("respects exclude in keel.json", () => {
    write(project, "keel.json", JSON.stringify({ upstream, version: "0.1.0", exclude: ["src/kit/mail.ts"] }));
    commit(project, "exclude mail");
    write(upstream, "src/kit/mail.ts", lines("export const mail = 2;"));
    commit(upstream, "upstream fix");

    const result = upgrade(project);

    expect(result.files).toEqual([]);
    expect(read(project, "src/kit/mail.ts")).toContain("mail = 1");
  });
});

describe("mergePackageJson", () => {
  it("only touches keys upstream changed and the project left alone", () => {
    const base = { dependencies: { a: "1", b: "1", c: "1" }, scripts: { dev: "x", gone: "y" } };
    const target = { dependencies: { a: "2", b: "2", d: "1" }, scripts: { dev: "x", worker: "w" } };
    const local = { name: "app", dependencies: { a: "1", b: "1.5", c: "1", mine: "1" }, scripts: { dev: "custom", gone: "y" } };

    const { merged, changes, conflicts } = mergePackageJson(local, base, target);

    expect(merged).toEqual({
      name: "app",
      dependencies: { a: "2", b: "1.5", d: "1", mine: "1" },
      scripts: { dev: "custom", worker: "w" },
    });
    expect(changes).toHaveLength(5);
    expect(conflicts).toEqual(["dependencies.b: yours 1.5, keel 2"]);
  });
});
