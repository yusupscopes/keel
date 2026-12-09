/**
 * `pnpm keel upgrade`: pull kit changes from upstream Keel into a project built from it.
 *
 * For every kit-owned file that changed upstream since this project's base commit, it does a
 * three-way merge (base = the Keel commit the project is on, theirs = the target Keel commit,
 * yours = the working tree). Your own edits are kept; overlapping edits get conflict markers.
 * Nothing is committed, so `git diff` shows exactly what the upgrade did.
 */
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

/** Files and folders the upgrade merges. Extend or trim per project with `include` / `exclude` in keel.json. */
export const DEFAULT_PATHS = [
  "src/kit",
  "scripts",
  "tests",
  ".claude/skills/keel",
  "content/docs",
  "src/env.ts",
  ".env.example",
  "src/db/index.ts",
  "src/db/schema",
  "src/auth",
  "src/proxy.ts",
  "src/lib",
  "src/components/ui",
  "src/components/ai-elements",
  "src/components/realtime",
  "docker",
  "docker-compose.yml",
  "docker-compose.prod.yml",
  "Dockerfile",
  ".dockerignore",
  "pnpm-workspace.yaml",
  "next.config.ts",
  "tsconfig.json",
  "vitest.config.ts",
  "eslint.config.mjs",
  "drizzle.config.ts",
  "components.json",
];

/** Never merged as text: each project owns its migration history and lockfile; the other two are handled separately. */
const NEVER = ["src/db/migrations", "pnpm-lock.yaml", "package.json", "keel.json"];

const PACKAGE_SECTIONS = ["dependencies", "devDependencies", "scripts"] as const;

export type KeelConfig = {
  /** Git URL (or local path) of the Keel repository to pull from. */
  upstream: string;
  /** Upstream branch to upgrade to. Defaults to "main". */
  branch?: string;
  /** Kit version this project is on. Informational; `commit` is what the merge uses. */
  version?: string;
  /** Upstream commit this project is on. Written by the upgrade. */
  commit?: string;
  /** Extra paths to merge, on top of the defaults. */
  include?: string[];
  /** Paths to leave alone. */
  exclude?: string[];
};

export type UpgradeOptions = { to?: string; base?: string; dryRun?: boolean; force?: boolean };

export type FileStatus = "added" | "updated" | "merged" | "deleted" | "conflict" | "kept" | "skipped";
export type FileChange = { path: string; status: FileStatus; note?: string };

export type UpgradeResult = {
  base: string;
  target: string;
  /** How the base commit was found. */
  baseSource: "flag" | "keel.json" | "history" | "detected";
  fromVersion?: string;
  toVersion?: string;
  upToDate: boolean;
  dryRun: boolean;
  files: FileChange[];
  packageChanges: string[];
  packageConflicts: string[];
  /** Existing app code that changed upstream, outside the merged paths: listed, not applied. */
  notApplied: string[];
  notes: string[];
};

export class UpgradeError extends Error {}

type Tree = Map<string, { sha: string; mode: string }>;
type PackageJson = Record<string, unknown>;

function git(root: string, args: string[]): Buffer {
  return execFileSync("git", args, { cwd: root, stdio: ["ignore", "pipe", "pipe"], maxBuffer: 256 * 1024 * 1024 });
}

function tryGit(root: string, args: string[]): Buffer | null {
  try {
    return git(root, args);
  } catch {
    return null;
  }
}

function under(file: string, paths: string[]) {
  return paths.some((p) => file === p || file.startsWith(`${p}/`));
}

function tree(root: string, commit: string, paths: string[]): Tree {
  const out = git(root, ["ls-tree", "-r", "-z", commit, "--", ...paths]).toString("utf8");
  const map: Tree = new Map();
  for (const entry of out.split("\0")) {
    if (!entry) continue;
    const [meta, file] = entry.split("\t");
    const [mode, type, sha] = meta.split(" ");
    if (type === "blob") map.set(file, { sha, mode });
  }
  return map;
}

function blob(root: string, sha: string): Buffer {
  return git(root, ["cat-file", "blob", sha]);
}

function isBinary(...buffers: Buffer[]) {
  return buffers.some((b) => b.subarray(0, 8000).includes(0));
}

/** Three-way merge with `git merge-file`. Returns the merged text and how many conflicts it holds. */
function mergeFile(yours: Buffer, base: Buffer, theirs: Buffer, label: string): { content: Buffer; conflicts: number } {
  const dir = mkdtempSync(path.join(os.tmpdir(), "keel-merge-"));
  try {
    const files = { yours, base, theirs };
    for (const [name, content] of Object.entries(files)) writeFileSync(path.join(dir, name), content);
    const args = ["merge-file", "-p", "-L", "yours", "-L", "base", "-L", label, "yours", "base", "theirs"];
    try {
      return { content: git(dir, args), conflicts: 0 };
    } catch (error) {
      // Exit status 1-127 is the number of conflicts; the merged text (with markers) is on stdout.
      const { status, stdout } = error as { status: number | null; stdout?: Buffer };
      if (status && status > 0 && status < 128 && stdout) return { content: stdout, conflicts: status };
      throw error;
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Apply upstream's dependency and script changes to a project's package.json.
 * A key is only touched when upstream changed it and the project still has the old value.
 */
export function mergePackageJson(local: PackageJson, base: PackageJson, target: PackageJson) {
  const merged: PackageJson = structuredClone(local);
  const changes: string[] = [];
  const conflicts: string[] = [];

  for (const section of PACKAGE_SECTIONS) {
    const b = (base[section] ?? {}) as Record<string, string>;
    const t = (target[section] ?? {}) as Record<string, string>;
    const out = { ...((merged[section] ?? {}) as Record<string, string>) };
    let touched = false;

    for (const key of new Set([...Object.keys(b), ...Object.keys(t)])) {
      if (b[key] === t[key]) continue;
      const mine = out[key];
      if (mine === t[key]) continue;
      if (mine !== b[key]) {
        conflicts.push(`${section}.${key}: yours ${mine ?? "(removed)"}, keel ${t[key] ?? "(removed)"}`);
        continue;
      }
      if (t[key] === undefined) {
        delete out[key];
        changes.push(`${section}.${key}: removed`);
      } else {
        out[key] = t[key];
        changes.push(`${section}.${key}: ${b[key] ? `${b[key]} → ` : "added "}${t[key]}`);
      }
      touched = true;
    }

    if (!touched) continue;
    // pnpm keeps dependency maps sorted; scripts keep their order.
    merged[section] = section === "scripts" ? out : Object.fromEntries(Object.entries(out).sort(([a], [z]) => a.localeCompare(z)));
  }

  return { merged, changes, conflicts };
}

export function readConfig(root: string): KeelConfig {
  const file = path.join(root, "keel.json");
  if (!existsSync(file)) {
    throw new UpgradeError('keel.json not found. Create one with at least { "upstream": "<git url of Keel>" }.');
  }
  const config = JSON.parse(readFileSync(file, "utf8")) as KeelConfig;
  if (!config.upstream) throw new UpgradeError('keel.json needs an "upstream" git URL.');
  return config;
}

function jsonAt(root: string, commit: string, file: string): PackageJson | null {
  const out = tryGit(root, ["show", `${commit}:${file}`]);
  return out ? (JSON.parse(out.toString("utf8")) as PackageJson) : null;
}

/**
 * Find the upstream commit a project was created from when nothing recorded it (a GitHub
 * "Use this template" copy has no shared history). The project's first commit is normally an
 * untouched copy of Keel, so the upstream commit with the most identical files is the base.
 */
function detectBase(root: string, target: string): string | null {
  const first = tryGit(root, ["rev-list", "--max-parents=0", "HEAD"])?.toString("utf8").trim().split("\n").pop();
  if (!first) return null;
  const local = tree(root, first, []);
  const commits = git(root, ["rev-list", "--max-count=2000", target]).toString("utf8").split("\n").filter(Boolean);

  let best: { commit: string; score: number; size: number } | null = null;
  for (const commit of commits) {
    const candidate = tree(root, commit, []);
    let score = 0;
    for (const [file, { sha }] of candidate) if (local.get(file)?.sha === sha) score++;
    // Newest first, and a tie goes to the older commit: starting too far back costs a redundant
    // merge at worst, while starting too far forward would silently skip updates.
    if (!best || score >= best.score) best = { commit, score, size: candidate.size };
  }
  // Under half the files matching means this is a guess, not a detection.
  return best && best.score > 0 && best.score * 2 >= best.size ? best.commit : null;
}

export function upgrade(root: string, options: UpgradeOptions = {}): UpgradeResult {
  const config = readConfig(root);
  const dryRun = Boolean(options.dryRun);

  if (!tryGit(root, ["rev-parse", "--is-inside-work-tree"])) {
    throw new UpgradeError("Not a git repository. The upgrade needs git to merge and to let you review the result.");
  }

  const exclude = [...NEVER, ...(config.exclude ?? [])];
  const paths = [...new Set([...DEFAULT_PATHS, ...(config.include ?? [])])].filter((p) => !under(p, exclude));

  if (!dryRun && !options.force) {
    const dirty = git(root, ["status", "--porcelain", "--", ...paths, "package.json", "keel.json"]).toString("utf8").trim();
    if (dirty) {
      throw new UpgradeError(
        `Uncommitted changes in files the upgrade may touch:\n${dirty}\nCommit or stash them first (or pass --force).`,
      );
    }
  }

  const ref = options.to ?? config.branch ?? "main";
  try {
    git(root, ["fetch", "--quiet", "--no-tags", config.upstream, ref]);
  } catch (error) {
    const detail = (error as { stderr?: Buffer }).stderr?.toString("utf8").trim();
    throw new UpgradeError(`Could not fetch "${ref}" from ${config.upstream}${detail ? `:\n${detail}` : ""}`);
  }
  const target = git(root, ["rev-parse", "FETCH_HEAD^{commit}"]).toString("utf8").trim();

  const resolve = (rev: string) => tryGit(root, ["rev-parse", "--verify", "--quiet", `${rev}^{commit}`])?.toString("utf8").trim();
  let base: string | undefined;
  let baseSource: UpgradeResult["baseSource"] = "flag";
  if (options.base) {
    base = resolve(options.base);
    if (!base) throw new UpgradeError(`--base ${options.base} is not a commit in ${config.upstream}@${ref}.`);
  } else if (config.commit) {
    base = resolve(config.commit);
    baseSource = "keel.json";
    if (!base) {
      throw new UpgradeError(
        `keel.json records commit ${config.commit}, which is not in ${config.upstream}@${ref}. Pass --base <commit>.`,
      );
    }
  } else {
    base = tryGit(root, ["merge-base", "HEAD", target])?.toString("utf8").trim();
    baseSource = "history";
    if (!base) {
      base = detectBase(root, target) ?? undefined;
      baseSource = "detected";
    }
    if (!base) {
      throw new UpgradeError(
        "Could not work out which Keel commit this project started from. Pass --base <commit> once; it is recorded in keel.json afterwards.",
      );
    }
  }

  const result: UpgradeResult = {
    base,
    target,
    baseSource,
    fromVersion: config.version,
    toVersion: (jsonAt(root, target, "keel.json")?.version as string | undefined) ?? config.version,
    upToDate: base === target,
    dryRun,
    files: [],
    packageChanges: [],
    packageConflicts: [],
    notApplied: [],
    notes: [],
  };

  if (!result.upToDate) {
    const baseTree = tree(root, base, paths);
    const targetTree = tree(root, target, paths);
    const label = `keel ${target.slice(0, 7)}`;
    const writes: { file: string; content: Buffer | null; mode?: string }[] = [];

    for (const file of [...new Set([...baseTree.keys(), ...targetTree.keys()])].sort()) {
      const b = baseTree.get(file);
      const t = targetTree.get(file);
      if (b?.sha === t?.sha || under(file, exclude)) continue;

      const abs = path.join(root, file);
      const mine = existsSync(abs) ? readFileSync(abs) : null;
      const theirs = t ? blob(root, t.sha) : null;
      const original = b ? blob(root, b.sha) : null;
      const record = (status: FileStatus, note?: string) => result.files.push({ path: file, status, note });

      if (!theirs) {
        // Removed upstream.
        if (!mine) continue;
        if (original && mine.equals(original)) {
          writes.push({ file, content: null });
          record("deleted");
        } else record("kept", "removed upstream, but you changed it");
        continue;
      }
      if (mine?.equals(theirs)) continue;
      if (!mine) {
        if (original) record("skipped", "you deleted it");
        else {
          writes.push({ file, content: theirs, mode: t!.mode });
          record("added");
        }
        continue;
      }
      if (original && mine.equals(original)) {
        writes.push({ file, content: theirs, mode: t!.mode });
        record("updated");
        continue;
      }
      if (isBinary(mine, theirs)) {
        record("conflict", "binary file changed on both sides; yours kept");
        continue;
      }
      const merged = mergeFile(mine, original ?? Buffer.alloc(0), theirs, label);
      writes.push({ file, content: merged.content });
      if (merged.conflicts) record("conflict", `${merged.conflicts} conflict${merged.conflicts > 1 ? "s" : ""} to resolve`);
      else record("merged");
    }

    // package.json: merge dependencies and scripts by key, leave the rest (name, version…) alone.
    const pkgFile = path.join(root, "package.json");
    const basePkg = jsonAt(root, base, "package.json");
    const targetPkg = jsonAt(root, target, "package.json");
    if (basePkg && targetPkg && existsSync(pkgFile) && !under("package.json", config.exclude ?? [])) {
      const pkg = mergePackageJson(JSON.parse(readFileSync(pkgFile, "utf8")) as PackageJson, basePkg, targetPkg);
      result.packageChanges = pkg.changes;
      result.packageConflicts = pkg.conflicts;
      if (pkg.changes.length) {
        writes.push({ file: "package.json", content: Buffer.from(`${JSON.stringify(pkg.merged, null, 2)}\n`) });
      }
    }

    // Everything else is app code. Brand-new files are added (a new battery often needs a route
    // or config file to work); files the project already has are only listed.
    const changed = git(root, ["diff", "--name-status", "-z", "--no-renames", base, target]).toString("utf8").split("\0");
    for (let i = 0; i + 1 < changed.length; i += 2) {
      const [status, file] = [changed[i], changed[i + 1]];
      if (under(file, paths) || under(file, exclude)) continue;
      if (status === "A" && !existsSync(path.join(root, file))) {
        writes.push({ file, content: git(root, ["show", `${target}:${file}`]) });
        result.files.push({ path: file, status: "added", note: "new app file" });
      } else result.notApplied.push(file);
    }

    const applied = result.files.filter((f) => !["kept", "skipped"].includes(f.status)).map((f) => f.path);
    if (result.packageChanges.length) result.notes.push("Run `pnpm install` to apply the dependency changes.");
    if (applied.some((f) => under(f, ["src/db/schema"]))) {
      result.notes.push("The database schema changed: run `pnpm db:generate && pnpm db:migrate`.");
    }
    if (applied.some((f) => f === "src/env.ts" || f === ".env.example")) {
      result.notes.push("Environment variables changed: compare `.env.example` with your `.env`.");
    }
    if (result.files.some((f) => f.status === "conflict")) {
      result.notes.push("Resolve the conflict markers (<<<<<<< yours … >>>>>>> keel) before committing.");
    }

    if (!dryRun) {
      for (const { file, content, mode } of writes) {
        const abs = path.join(root, file);
        if (content === null) rmSync(abs);
        else {
          mkdirSync(path.dirname(abs), { recursive: true });
          writeFileSync(abs, content);
          if (mode === "100755") chmodSync(abs, 0o755);
        }
      }
    }
  }

  // Record where the project now stands, so the next upgrade starts from here.
  if (!dryRun && (config.commit !== target || config.version !== result.toVersion)) {
    const next: KeelConfig = { ...config, commit: target };
    if (result.toVersion) next.version = result.toVersion;
    writeFileSync(path.join(root, "keel.json"), `${JSON.stringify(next, null, 2)}\n`);
  }

  return result;
}

const SYMBOL: Record<FileStatus, string> = {
  added: "+",
  updated: "↑",
  merged: "~",
  deleted: "-",
  conflict: "✖",
  kept: "!",
  skipped: "!",
};

export function printResult(r: UpgradeResult, log: (line: string) => void = console.log) {
  const short = (sha: string) => sha.slice(0, 7);
  const version = r.fromVersion && r.toVersion && r.fromVersion !== r.toVersion ? ` (${r.fromVersion} → ${r.toVersion})` : "";

  if (r.upToDate) {
    log(`✔ Already up to date with Keel ${short(r.target)}.`);
    return;
  }
  log(`${r.dryRun ? "Would upgrade" : "Upgraded"} Keel ${short(r.base)} → ${short(r.target)}${version}`);
  if (r.baseSource === "detected") {
    log(`  (no base commit was recorded; ${short(r.base)} is the closest match to this project's first commit. Pass --base to override)`);
  }

  if (!r.files.length && !r.packageChanges.length) log("  No kit files needed changing.");
  for (const f of r.files) log(`  ${SYMBOL[f.status]} ${f.path}${f.note ? `  (${f.note})` : f.status === "merged" ? "  (merged with your changes)" : ""}`);

  if (r.packageChanges.length) {
    log("\npackage.json");
    for (const change of r.packageChanges) log(`  ↑ ${change}`);
  }
  if (r.packageConflicts.length) {
    log("\npackage.json: left as yours, because you changed them too");
    for (const conflict of r.packageConflicts) log(`  ! ${conflict}`);
  }

  if (r.notApplied.length) {
    log(`\nAlso changed upstream, not applied (your app code; port by hand if you want it):`);
    for (const file of r.notApplied.slice(0, 25)) log(`  · ${file}`);
    if (r.notApplied.length > 25) log(`  … and ${r.notApplied.length - 25} more`);
    log(`  See a change: git diff ${short(r.base)} ${short(r.target)} -- <file>`);
  }

  if (r.notes.length) {
    log("\nNext");
    for (const note of r.notes) log(`  → ${note}`);
  }
  if (!r.dryRun) log("\nNothing was committed. Review with `git diff`, then run `pnpm typecheck && pnpm lint && pnpm test`.");
}
