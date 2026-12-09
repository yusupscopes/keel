/**
 * `pnpm keel deploy`: ship this app to one server over SSH.
 *
 * The server only needs Docker. Each deploy uploads the committed source and `.env.deploy`,
 * builds the image there, runs migrations and restarts the stack in docker-compose.prod.yml.
 * Layout on the server (DEPLOY_PATH):
 *
 *   app/        the source of the current release
 *   .env        the uploaded .env.deploy plus RELEASE=<commit>
 *   .env.prev   the previous one, used by deploy:rollback
 *   backups/    daily database dumps
 *   releases    one line per successful deploy
 */
import { execFileSync, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { parse } from "dotenv";

export const ENV_FILE = ".env.deploy";

export class DeployError extends Error {}

export type DeployConfig = {
  /** SSH target (`user@host`), or `localhost` to run the stack on this machine. */
  host: string;
  /** Folder on the server that holds everything for this app. */
  path: string;
  domain: string;
  /** Docker Compose project name, from the folder name. */
  project: string;
  env: Record<string, string>;
  raw: string;
};

/** Single-quote a string for a POSIX shell. */
export function shq(value: string) {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

const secret = (bytes = 24) => randomBytes(bytes).toString("hex");

/** A complete production env file for docker-compose.prod.yml, with fresh secrets. */
export function envTemplate(domain: string, host: string, appName = "Keel") {
  const slug = appName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "keel";
  const dbPassword = secret();
  const pusherKey = secret(12);
  return `# Production settings for \`pnpm keel deploy\`. Never commit this file (it is gitignored).
# It is uploaded to the server as its .env on every deploy.

# ─── Where to deploy ──────────────────────────────────────────────────
DEPLOY_HOST="${host}"          # ssh target, e.g. root@203.0.113.10
DEPLOY_PATH="/srv/${slug}"
APP_DOMAIN="${domain}"         # DNS must point at the server; Caddy gets the certificate

# ─── App ──────────────────────────────────────────────────────────────
NODE_ENV="production"
APP_NAME="${appName}"
APP_URL="https://${domain}"
NEXT_PUBLIC_APP_URL="https://${domain}"

# ─── Database and Redis (containers on the server) ────────────────────
POSTGRES_PASSWORD="${dbPassword}"
DATABASE_URL="postgres://keel:${dbPassword}@postgres:5432/keel"
REDIS_URL="redis://redis:6379"
QUEUE_DRIVER="redis"
CACHE_DRIVER="redis"
BACKUP_KEEP_DAYS="14"

# ─── Auth ─────────────────────────────────────────────────────────────
BETTER_AUTH_SECRET="${secret(32)}"
GITHUB_CLIENT_ID=""
GITHUB_CLIENT_SECRET=""
GOOGLE_CLIENT_ID=""
GOOGLE_CLIENT_SECRET=""

# ─── Mail: log | smtp | resend ────────────────────────────────────────
# "log" only prints emails to the worker log. Set a real driver before inviting users.
MAIL_DRIVER="log"
MAIL_FROM="${appName} <hello@${domain}>"
RESEND_API_KEY=""
SMTP_HOST=""
SMTP_PORT="587"
SMTP_USER=""
SMTP_PASSWORD=""

# ─── Storage: local (a Docker volume on the server) | s3 ──────────────
STORAGE_DRIVER="local"
S3_ENDPOINT=""
S3_REGION="auto"
S3_BUCKET=""
S3_ACCESS_KEY_ID=""
S3_SECRET_ACCESS_KEY=""
S3_PUBLIC_URL=""
S3_FORCE_PATH_STYLE="false"

# ─── Realtime (Soketi container, reached through Caddy on /app/*) ─────
REALTIME_DRIVER="pusher"
PUSHER_APP_ID="${slug}"
PUSHER_APP_KEY="${pusherKey}"
PUSHER_APP_SECRET="${secret()}"
PUSHER_HOST="realtime"
PUSHER_PORT="6001"
PUSHER_SCHEME="http"
NEXT_PUBLIC_PUSHER_APP_KEY="${pusherKey}"
NEXT_PUBLIC_PUSHER_HOST="${domain}"
NEXT_PUBLIC_PUSHER_PORT="443"
NEXT_PUBLIC_PUSHER_SCHEME="https"

# ─── AI: fake | anthropic | openai | gateway ──────────────────────────
AI_PROVIDER="fake"
ANTHROPIC_API_KEY=""
OPENAI_API_KEY=""
AI_GATEWAY_API_KEY=""

# ─── Billing ──────────────────────────────────────────────────────────
BILLING_DRIVER="stripe"
STRIPE_SECRET_KEY=""
STRIPE_WEBHOOK_SECRET=""
STRIPE_PRICE_PRO_MONTHLY=""
STRIPE_PRICE_PRO_YEARLY=""

CRON_SECRET="${secret()}"
`;
}

export function readDeployConfig(root: string): DeployConfig {
  const file = path.join(root, ENV_FILE);
  if (!existsSync(file)) {
    throw new DeployError(`${ENV_FILE} not found. Create it with: pnpm keel deploy:init <domain> <user@host>`);
  }
  const raw = readFileSync(file, "utf8");
  const env = parse(raw);
  const missing = ["DEPLOY_HOST", "DEPLOY_PATH", "APP_DOMAIN", "POSTGRES_PASSWORD", "BETTER_AUTH_SECRET"].filter((k) => !env[k]);
  if (missing.length) throw new DeployError(`${ENV_FILE} is missing: ${missing.join(", ")}`);
  if (!path.posix.isAbsolute(env.DEPLOY_PATH) || env.DEPLOY_PATH === "/") {
    throw new DeployError("DEPLOY_PATH must be an absolute folder on the server, like /srv/my-app.");
  }
  const deployPath = env.DEPLOY_PATH.replace(/\/+$/, "");
  const project = path.posix.basename(deployPath).toLowerCase().replace(/[^a-z0-9_-]/g, "-");
  return { host: env.DEPLOY_HOST, path: deployPath, domain: env.APP_DOMAIN, project, env, raw };
}

const isLocal = (host: string) => host === "localhost" || host === "local";

/** One SSH connection is shared by the calls of a command. */
const sshOptions = () => [
  "-o", "ControlMaster=auto",
  "-o", `ControlPath=${path.join(os.homedir(), ".ssh", "keel-%C")}`,
  "-o", "ControlPersist=60",
];

/** Run a bash script on the server (or here, for DEPLOY_HOST=localhost). Output goes to the terminal. */
export function remote(config: DeployConfig, script: string, options: { input?: Buffer | string; capture?: boolean } = {}) {
  const command = `bash -euo pipefail -c ${shq(script)}`;
  const [bin, args] = isLocal(config.host)
    ? ["bash", ["-euo", "pipefail", "-c", script]]
    : ["ssh", [...sshOptions(), config.host, command]];
  const result = spawnSync(bin, args, {
    input: options.input,
    stdio: [options.input === undefined ? "inherit" : "pipe", options.capture ? "pipe" : "inherit", "inherit"],
    maxBuffer: 1024 * 1024 * 1024,
  });
  if (result.error) throw new DeployError(`Could not run ${bin}: ${result.error.message}`);
  if (result.status !== 0) throw new DeployError(`A step failed on ${config.host} (exit ${result.status ?? "signal"}).`);
  return options.capture ? result.stdout.toString("utf8") : "";
}

/** Shell lines that put a script in the release folder with `dc` ready to use. */
function compose(config: DeployConfig) {
  return [
    `cd ${shq(`${config.path}/app`)}`,
    `export COMPOSE_PROJECT_NAME=${shq(config.project)} ENV_FILE=../.env BACKUP_DIR=../backups`,
    `dc() { docker compose -f docker-compose.prod.yml --env-file ../.env "$@"; }`,
  ].join("\n");
}

const step = (message: string) => console.log(`\n▸ ${message}`);

export function init(root: string, domain: string, host: string) {
  const file = path.join(root, ENV_FILE);
  if (existsSync(file)) throw new DeployError(`${ENV_FILE} already exists. Edit it, or delete it to start over.`);
  const local = existsSync(path.join(root, ".env")) ? parse(readFileSync(path.join(root, ".env"), "utf8")) : {};
  writeFileSync(file, envTemplate(domain, host, local.APP_NAME || "Keel"), { mode: 0o600 });
}

export function deploy(root: string, options: { ref?: string } = {}) {
  const config = readDeployConfig(root);
  const ref = options.ref ?? "HEAD";
  const git = (...args: string[]) => execFileSync("git", args, { cwd: root, maxBuffer: 1024 * 1024 * 1024 });

  const release = git("rev-parse", "--short=12", `${ref}^{commit}`).toString("utf8").trim();
  const dirty = git("status", "--porcelain").toString("utf8").trim();
  if (dirty) console.warn("! Uncommitted changes are not deployed: only committed code is uploaded.");

  step(`Deploying ${release} to ${config.host}:${config.path} (https://${config.domain})`);
  remote(
    config,
    `if ! command -v docker >/dev/null 2>&1; then
  if [ "$(id -u)" != 0 ]; then echo "Docker is not installed. Install it, or deploy as root once so it can be installed." >&2; exit 1; fi
  echo "Installing Docker…"
  curl -fsSL https://get.docker.com | sh
fi
docker compose version >/dev/null
mkdir -p ${shq(`${config.path}/backups`)}`,
  );

  step("Uploading source");
  const root_ = shq(config.path);
  remote(config, `cd ${root_} && rm -rf app.new && mkdir app.new && tar -x -C app.new`, { input: git("archive", "--format=tar", ref) });
  remote(config, `cd ${root_} && umask 077 && cat > .env.new`, { input: `${config.raw.trimEnd()}\n\nRELEASE="${release}"\n` });

  step("Building, migrating and restarting (the first build takes a few minutes)");
  remote(
    config,
    `cd ${root_}
if [ -f .env ]; then cp -p .env .env.prev; fi
rm -rf app.old
if [ -d app ]; then mv app app.old; fi
mv app.new app && rm -rf app.old
mv .env.new .env
${compose(config)}
# Until the new release starts, a failure puts .env back so it describes what is still running.
abort() { if [ -f ../.env.prev ]; then cp -p ../.env.prev ../.env; fi; exit 1; }
dc build web || abort
dc up -d --wait postgres redis || abort
dc run --rm migrate || abort
if ! dc up -d --remove-orphans --wait --wait-timeout 240; then
  dc ps
  dc logs --tail 60 web
  echo "The new release did not become healthy. Fix and deploy again, or run: pnpm keel deploy:rollback" >&2
  exit 1
fi
echo "${release} $(date -u +%Y-%m-%dT%H:%M:%SZ)" >> ../releases
# Keep the images of the last three releases.
keep=" $(tail -n 3 ../releases | cut -d' ' -f1 | tr '\\n' ' ')"
for tag in $(docker images --format '{{.Tag}}' "$COMPOSE_PROJECT_NAME-app"); do
  case "$keep" in *" $tag "*) ;; *) docker rmi "$COMPOSE_PROJECT_NAME-app:$tag" >/dev/null 2>&1 || true ;; esac
done
docker image prune -f >/dev/null
dc ps --format 'table {{.Service}}\\t{{.Status}}'`,
  );

  return { config, release };
}

/** Ask the public URL for /api/health. False usually means DNS or the certificate is not ready yet. */
export async function checkHealth(domain: string, attempts = 10): Promise<boolean> {
  for (let i = 0; i < attempts; i++) {
    try {
      const response = await fetch(`https://${domain}/api/health`, { signal: AbortSignal.timeout(5000) });
      if (response.ok) return true;
    } catch {
      // not reachable yet
    }
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
  return false;
}

export function rollback(root: string) {
  const config = readDeployConfig(root);
  step(`Rolling back ${config.host}:${config.path}`);
  remote(
    config,
    `cd ${shq(config.path)}
if [ ! -f .env.prev ]; then echo "No previous release to roll back to." >&2; exit 1; fi
if cmp -s .env .env.prev; then echo "The previous release is the one already running." >&2; exit 1; fi
cp -p .env .env.rollback && cp -p .env.prev .env && mv .env.rollback .env.prev
${compose(config)}
echo "Starting release $(grep '^RELEASE=' ../.env | cut -d'"' -f2)"
dc up -d --no-build --remove-orphans --wait --wait-timeout 240
dc ps --format 'table {{.Service}}\\t{{.Status}}'`,
  );
  console.log("\n✔ Rolled back. Database migrations are not reverted. Run deploy:rollback again to go forward.");
}

export function status(root: string) {
  const config = readDeployConfig(root);
  remote(
    config,
    `${compose(config)}
echo "Release: $(grep '^RELEASE=' ../.env | cut -d'"' -f2)   (last deploys: $(tail -n 3 ../releases 2>/dev/null | cut -d' ' -f1 | tr '\\n' ' '))"
dc ps --format 'table {{.Service}}\\t{{.Status}}'
echo
echo "Disk: $(df -h ${shq(config.path)} | awk 'NR==2 {print $4 " free of " $2}')   Backups: $(ls ../backups 2>/dev/null | wc -l) file(s), newest $(ls -t ../backups 2>/dev/null | head -n 1)"`,
  );
  return config;
}

export function logs(root: string, service: string | undefined, options: { follow?: boolean; tail?: string }) {
  const config = readDeployConfig(root);
  const args = ["--tail", shq(options.tail ?? "100"), ...(options.follow ? ["-f"] : []), ...(service ? [shq(service)] : [])];
  remote(config, `${compose(config)}\ndc logs ${args.join(" ")}`);
}

/** Run a command in the web container, e.g. `pnpm keel user:admin me@example.com`. */
export function run(root: string, command: string[]) {
  const config = readDeployConfig(root);
  remote(config, `${compose(config)}\ndc exec -T web ${command.map(shq).join(" ")}`);
}

/** Take a database dump now and copy it to storage/backups on this machine. */
export function backup(root: string) {
  const config = readDeployConfig(root);
  step("Dumping the database");
  remote(config, `${compose(config)}\ndc exec -T backup /bin/sh /backup.sh now`);
  const name = remote(config, `ls -t ${shq(`${config.path}/backups`)} | head -n 1`, { capture: true }).trim();
  if (!/^db-[\w-]+\.sql\.gz$/.test(name)) throw new DeployError("The backup ran, but no dump file was found on the server.");

  const dir = path.join(root, "storage", "backups");
  mkdirSync(dir, { recursive: true });
  const local = path.join(dir, name);
  // Binary download: capture stdout as a Buffer rather than a string.
  const dump = spawnSync(
    isLocal(config.host) ? "cat" : "ssh",
    isLocal(config.host) ? [`${config.path}/backups/${name}`] : [...sshOptions(), config.host, `cat ${shq(`${config.path}/backups/${name}`)}`],
    { stdio: ["ignore", "pipe", "inherit"], maxBuffer: 8 * 1024 * 1024 * 1024 },
  );
  if (dump.status !== 0) throw new DeployError("Could not download the backup.");
  writeFileSync(local, dump.stdout, { mode: 0o600 });
  console.log(`\n✔ Saved ${path.relative(root, local)} (${(dump.stdout.length / 1024).toFixed(0)} KB)`);
}

/** Replace the production database with a dump made by deploy:backup. */
export function restore(root: string, file: string) {
  const config = readDeployConfig(root);
  if (!existsSync(file)) throw new DeployError(`${file} not found.`);
  step(`Restoring ${path.basename(file)} into the database on ${config.host}`);
  remote(
    config,
    `${compose(config)}
dc stop web worker
gunzip -c | dc exec -T postgres psql -q -v ON_ERROR_STOP=1 -U keel keel >/dev/null
dc run --rm migrate
dc start web worker`,
    { input: readFileSync(file) },
  );
  console.log("\n✔ Restored.");
}
