/**
 * The keel CLI — Laravel's `artisan` for this starter.
 * Run `pnpm keel --help` to see every command.
 */
import "dotenv/config";
import { existsSync } from "node:fs";
import { appendFile, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { Command } from "commander";
import { camel, kebab, stubs } from "./stubs";

const root = process.cwd();
const src = (...p: string[]) => path.join(root, "src", ...p);
const program = new Command("keel").description("Keel command line");

async function create(file: string, content: string) {
  if (existsSync(file)) {
    console.error(`✖ ${path.relative(root, file)} already exists`);
    process.exit(1);
  }
  await writeFile(file, content);
  console.log(`✔ created ${path.relative(root, file)}`);
}

async function appendExport(barrel: string, module: string) {
  await appendFile(barrel, `export * from "./${module}";\n`);
  console.log(`✔ exported from ${path.relative(root, barrel)}`);
}

async function exit(code = 0) {
  // Close shared connections so the process can end.
  const g = globalThis as { __kitRedis?: { quit(): Promise<unknown> }; __kitPg?: { end(): Promise<unknown> } };
  await g.__kitRedis?.quit().catch(() => {});
  await g.__kitPg?.end().catch(() => {});
  process.exit(code);
}

// ─── Generators ──────────────────────────────────────────────────────
program
  .command("make:job <name>")
  .description("Create a queued job in src/jobs")
  .action(async (name: string) => {
    await create(src("jobs", `${kebab(name)}.ts`), stubs.job(name));
    await appendExport(src("jobs", "index.ts"), kebab(name));
    console.log(`  dispatch it: await ${camel(name)}.dispatch({ ... })`);
  });

program
  .command("make:mail <name>")
  .description("Create a React Email template in src/emails")
  .action(async (name: string) => {
    await create(src("emails", `${kebab(name)}.tsx`), stubs.mail(name));
  });

program
  .command("make:notification <name>")
  .description("Create a notification in src/notifications")
  .action(async (name: string) => {
    await create(src("notifications", `${kebab(name)}.ts`), stubs.notification(name));
    await appendExport(src("notifications", "index.ts"), kebab(name));
    console.log(`  send it: await notify(user, ${camel(name)}, { message: "…" })`);
  });

program
  .command("make:event <name>")
  .description("Add an event to src/events/index.ts")
  .action(async (name: string) => {
    await appendFile(src("events", "index.ts"), stubs.event(name));
    console.log(`✔ added ${camel(name)} to src/events/index.ts`);
  });

program
  .command("make:listener <event> <name>")
  .description("Add a listener for <event> to src/listeners/index.ts")
  .action(async (event: string, name: string) => {
    const file = src("listeners", "index.ts");
    let code = await readFile(file, "utf8");
    if (!code.includes(camel(event))) {
      const name = camel(event);
      const patched = code.replace(/import \{([^}]*)\} from "@\/events";/, (_, names: string) => {
        const list = names.split(",").map((n) => n.trim()).filter(Boolean);
        return `import { ${[...list, name].join(", ")} } from "@/events";`;
      });
      code = patched === code ? `import { ${name} } from "@/events";\n${code}` : patched;
      await writeFile(file, code);
    }
    await appendFile(file, stubs.listener(event, name));
    console.log(`✔ added listener ${camel(name)} for ${camel(event)}`);
  });

program
  .command("make:resource <name> [fields...]")
  .description("Scaffold a team-scoped CRUD feature, e.g. make:resource invoice title:string amount:integer due:date? status:enum:draft,sent")
  .option("--plural <name>", "plural form, when adding an s is wrong (person → people)")
  .addHelpText("after", "\nFields are name:type, with a trailing ? for optional. Types: string, text, integer, number, boolean, date, enum:a,b,c.\nWith no fields, the resource gets a single name:string.")
  .action(async (name: string, fields: string[], options: { plural?: string }) => {
    const { makeResource, parseResource, ResourceError } = await import("./resource");
    try {
      const resource = parseResource(name, fields, options);
      const result = makeResource(root, resource);
      for (const file of result.created) console.log(`✔ created ${file}`);
      for (const file of result.updated) console.log(`✔ updated ${file}`);
      for (const todo of result.manual) console.log(`! by hand, ${todo}`);
      console.log(`\nNext:\n  pnpm db:generate && pnpm db:migrate\n  pnpm dev   →  /${resource.slug}`);
      console.log("  Members can create and update, admins and owners can also delete (src/auth/permissions.ts).");
    } catch (error) {
      if (!(error instanceof ResourceError)) throw error;
      console.error(`✖ ${error.message}`);
      process.exit(1);
    }
  });

// ─── Queue ───────────────────────────────────────────────────────────
program
  .command("queue:failed")
  .description("List failed jobs")
  .action(async () => {
    const { db } = await import("@/db");
    const { failedJob } = await import("@/db/schema");
    const { desc } = await import("drizzle-orm");
    const rows = await db.select().from(failedJob).orderBy(desc(failedJob.failedAt)).limit(50);
    if (!rows.length) console.log("No failed jobs 🎉");
    console.table(rows.map((r) => ({ id: r.id, name: r.name, failedAt: r.failedAt, error: r.error.split("\n")[0] })));
    await exit();
  });

program
  .command("queue:retry <id>")
  .description('Retry a failed job by id, or "all"')
  .action(async (id: string) => {
    const { retryFailedJobs } = await import("@/kit/queue/failed");
    const count = await retryFailedJobs(id === "all" ? undefined : id);
    console.log(`✔ re-dispatched ${count} job(s)`);
    await exit();
  });

program
  .command("queue:flush")
  .description("Delete all failed jobs")
  .action(async () => {
    const { db } = await import("@/db");
    const { failedJob } = await import("@/db/schema");
    await db.delete(failedJob);
    console.log("✔ failed jobs flushed");
    await exit();
  });

// ─── Scheduler ───────────────────────────────────────────────────────
program
  .command("schedule:list")
  .description("List scheduled tasks")
  .action(async () => {
    const { schedule, loadSchedule } = await import("@/kit/scheduler");
    await loadSchedule();
    console.table(
      schedule.tasks().map((t) => ({ name: t.name, cron: t.expression, next: t.nextRun()?.toISOString() })),
    );
    await exit();
  });

program
  .command("schedule:run")
  .description("Run tasks due this minute (call from cron every minute)")
  .action(async () => {
    const { runDueTasks } = await import("@/kit/scheduler");
    const ran = await runDueTasks();
    console.log(ran.length ? `✔ ran ${ran.join(", ")}` : "No tasks due.");
    await exit();
  });

program
  .command("schedule:test <name>")
  .description("Run one scheduled task now, regardless of its schedule")
  .action(async (name: string) => {
    const { schedule, loadSchedule } = await import("@/kit/scheduler");
    await loadSchedule();
    const task = schedule.tasks().find((t) => t.name === name);
    if (!task) {
      console.error(`✖ no task named "${name}"`);
      await exit(1);
    }
    await task!.run();
    console.log(`✔ ran ${name}`);
    await exit();
  });

// ─── Misc ────────────────────────────────────────────────────────────
program
  .command("db:seed")
  .description("Seed the database (src/db/seed.ts)")
  .action(async () => {
    const { seed } = await import("@/db/seed");
    await seed();
    await exit();
  });

program
  .command("user:admin <email>")
  .description("Grant the site-wide admin role to a user")
  .action(async (email: string) => {
    const { db } = await import("@/db");
    const { user } = await import("@/db/schema");
    const { eq } = await import("drizzle-orm");
    const res = await db.update(user).set({ role: "admin" }).where(eq(user.email, email)).returning();
    console.log(res.length ? `✔ ${email} is now an admin` : `✖ no user with email ${email}`);
    await exit(res.length ? 0 : 1);
  });

program
  .command("mail:test <to>")
  .description("Send a test email with the configured driver")
  .action(async (to: string) => {
    const { mail } = await import("@/kit/mail");
    const { env } = await import("@/env");
    await mail.send({ to, subject: `Test email from ${env.APP_NAME}`, text: "It works! 🎉", html: "<p>It works! 🎉</p>" });
    console.log(`✔ sent via ${env.MAIL_DRIVER}`);
    await exit();
  });

program
  .command("realtime:ping [channel]")
  .description('Publish a "ping" event to a channel (default: public "keel-ping") to check the realtime connection')
  .action(async (channel = "keel-ping") => {
    const { publishOrThrow } = await import("@/kit/realtime");
    const { env } = await import("@/env");
    try {
      await publishOrThrow([channel], "ping", { at: new Date().toISOString() });
      console.log(`✔ published "ping" to ${channel} via ${env.REALTIME_DRIVER}`);
      await exit();
    } catch (error) {
      console.error(`✖ ${env.REALTIME_DRIVER} driver failed: ${String(error)}`);
      await exit(1);
    }
  });

program
  .command("cache:clear")
  .description("Flush the application cache")
  .action(async () => {
    const { cache } = await import("@/kit/cache");
    await cache.flush();
    console.log("✔ cache cleared");
    await exit();
  });

program
  .command("storage:setup")
  .description("Create the S3 bucket and make the public/ prefix readable (STORAGE_DRIVER=s3)")
  .action(async () => {
    const { env } = await import("@/env");
    const { S3Client, CreateBucketCommand, HeadBucketCommand, PutBucketPolicyCommand } = await import(
      "@aws-sdk/client-s3"
    );
    const client = new S3Client({
      region: env.S3_REGION,
      endpoint: env.S3_ENDPOINT,
      forcePathStyle: env.S3_FORCE_PATH_STYLE,
      credentials: { accessKeyId: env.S3_ACCESS_KEY_ID ?? "", secretAccessKey: env.S3_SECRET_ACCESS_KEY ?? "" },
    });
    const Bucket = env.S3_BUCKET;
    try {
      await client.send(new HeadBucketCommand({ Bucket }));
      console.log(`✔ bucket "${Bucket}" exists`);
    } catch {
      await client.send(new CreateBucketCommand({ Bucket }));
      console.log(`✔ created bucket "${Bucket}"`);
    }
    await client.send(
      new PutBucketPolicyCommand({
        Bucket,
        Policy: JSON.stringify({
          Version: "2012-10-17",
          Statement: [
            {
              Effect: "Allow",
              Principal: { AWS: ["*"] },
              Action: ["s3:GetObject"],
              Resource: [`arn:aws:s3:::${Bucket}/public/*`],
            },
          ],
        }),
      }),
    );
    console.log("✔ public/* is publicly readable");
    await exit();
  });

program
  .command("upgrade")
  .description("Merge kit updates from upstream Keel into this project (see keel.json)")
  .option("--to <ref>", "upstream branch, tag or commit to upgrade to (default: the branch in keel.json)")
  .option("--base <commit>", "the Keel commit this project is on, if it was never recorded")
  .option("--dry-run", "show what would change without writing anything")
  .option("--force", "run even with uncommitted changes in kit files")
  .action(async (options: { to?: string; base?: string; dryRun?: boolean; force?: boolean }) => {
    const { upgrade, printResult, UpgradeError } = await import("./upgrade");
    try {
      const result = upgrade(root, options);
      printResult(result);
      process.exit(result.files.some((f) => f.status === "conflict") ? 1 : 0);
    } catch (error) {
      if (!(error instanceof UpgradeError)) throw error;
      console.error(`✖ ${error.message}`);
      process.exit(1);
    }
  });

// ─── Deploy (one server over SSH, see docker-compose.prod.yml) ───────
async function deployCommand(action: (d: typeof import("./deploy")) => unknown) {
  const d = await import("./deploy");
  try {
    await action(d);
  } catch (error) {
    if (!(error instanceof d.DeployError)) throw error;
    console.error(`✖ ${error.message}`);
    process.exit(1);
  }
}

program
  .command("deploy:init <domain> <host>")
  .description("Create .env.deploy with fresh secrets, e.g. deploy:init app.example.com root@203.0.113.10")
  .action((domain: string, host: string) =>
    deployCommand((d) => {
      d.init(root, domain, host);
      console.log(`✔ created ${d.ENV_FILE} (gitignored). Review it, set a mail driver, then run: pnpm keel deploy`);
    }),
  );

program
  .command("deploy")
  .description("Build and release the committed code on the server in .env.deploy")
  .option("--ref <ref>", "commit, branch or tag to deploy (default: HEAD)")
  .action((options: { ref?: string }) =>
    deployCommand(async (d) => {
      const { config, release } = d.deploy(root, options);
      console.log(`\n✔ Release ${release} is running.`);
      if (config.domain === "localhost") return;
      console.log(`  Checking https://${config.domain}/api/health …`);
      if (await d.checkHealth(config.domain)) console.log(`✔ https://${config.domain} is live.`);
      else {
        console.log(`! The stack is healthy on the server, but https://${config.domain} did not answer from here.`);
        console.log("  Check that DNS points at the server and ports 80 and 443 are open; the certificate can take a minute.");
      }
    }),
  );

program
  .command("deploy:rollback")
  .description("Switch back to the previous release (migrations are not reverted)")
  .action(() => deployCommand((d) => d.rollback(root)));

program
  .command("deploy:status")
  .description("Show the running release, containers, disk and backups on the server")
  .action(() => deployCommand((d) => void d.status(root)));

program
  .command("deploy:logs [service]")
  .description("Show server logs (web, worker, caddy, postgres, redis, realtime, backup)")
  .option("-f, --follow", "keep streaming")
  .option("--tail <lines>", "lines to show", "100")
  .action((service: string | undefined, options: { follow?: boolean; tail?: string }) =>
    deployCommand((d) => d.logs(root, service, options)),
  );

program
  .command("deploy:run <command...>")
  .description("Run a command in the web container, e.g. deploy:run pnpm keel user:admin me@example.com")
  .allowUnknownOption()
  .action((command: string[]) => deployCommand((d) => d.run(root, command)));

program
  .command("deploy:backup")
  .description("Dump the production database now and download it to storage/backups")
  .action(() => deployCommand((d) => d.backup(root)));

program
  .command("deploy:restore <file>")
  .description("Replace the production database with a dump from deploy:backup")
  .option("--yes", "confirm that the current production data will be overwritten")
  .action((file: string, options: { yes?: boolean }) =>
    deployCommand((d) => {
      if (!options.yes) throw new d.DeployError("This overwrites the production database. Run deploy:backup first, then repeat with --yes.");
      d.restore(root, file);
    }),
  );

program
  .command("about")
  .description("Show the kit version and configured drivers")
  .action(async () => {
    const { env } = await import("@/env");
    const kit = existsSync(path.join(root, "keel.json"))
      ? (JSON.parse(await readFile(path.join(root, "keel.json"), "utf8")) as { version?: string; commit?: string })
      : {};
    console.table({
      keel: [kit.version, kit.commit?.slice(0, 7)].filter(Boolean).join(" @ ") || "unknown",
      app: env.APP_NAME,
      url: env.APP_URL,
      queue: env.QUEUE_DRIVER,
      cache: env.CACHE_DRIVER,
      mail: env.MAIL_DRIVER,
      storage: env.STORAGE_DRIVER,
      billing: env.STRIPE_SECRET_KEY ? env.BILLING_DRIVER : "disabled",
      realtime: env.REALTIME_DRIVER,
      ai: env.AI_PROVIDER,
    });
  });

program.parseAsync();
