/**
 * `pnpm keel make:resource <name> [field:type…]`: scaffold a team-scoped CRUD feature.
 *
 *   pnpm keel make:resource invoice title:string amount:integer paid:boolean due:date? status:enum:draft,sent,paid
 *
 * Writes the table, validation, server actions, list/new/edit pages and a test, and wires up the
 * permission, the nav item and the proxy's protected routes. Everything it writes is ordinary
 * app code that follows the conventions in the keel skill: edit it freely afterwards.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { camel, kebab, pascal } from "./stubs";

export class ResourceError extends Error {}

export const FIELD_TYPES = ["string", "text", "integer", "number", "boolean", "date", "enum"] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

export type Field = {
  /** camelCase property and form field name. */
  name: string;
  type: FieldType;
  optional: boolean;
  /** Allowed values, for enum fields. */
  values: string[];
  /** "Due date" */
  label: string;
};

export type Resource = {
  /** invoice, lineItem: the table export, permission key and variable name. */
  singular: string;
  /** invoices, lineItems */
  plural: string;
  /** Invoice, LineItem */
  pascal: string;
  /** Invoices, LineItems */
  pascalPlural: string;
  /** invoices, line-items: the route and file name. */
  slug: string;
  /** invoice, line_item: the table name. */
  table: string;
  /** "invoice", "line item" */
  words: string;
  /** "invoices", "line items" */
  wordsPlural: string;
  fields: Field[];
};

const RESERVED = ["id", "organizationId", "createdById", "createdAt", "updatedAt"];

export function pluralize(word: string) {
  if (/[^aeiou]y$/i.test(word)) return `${word.slice(0, -1)}ies`;
  if (/(s|x|z|ch|sh)$/i.test(word)) return `${word}es`;
  return `${word}s`;
}

const words = (name: string) => kebab(name).replace(/-/g, " ");
const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export function parseField(spec: string): Field {
  const [rawName, rawType = "string", ...rest] = spec.split(":");
  const optional = spec.endsWith("?");
  const strip = (s: string) => s.replace(/\?$/, "");
  const name = camel(strip(rawName));
  const type = strip(rawType) as FieldType;

  if (!/^[a-z][a-zA-Z0-9]*$/.test(name)) throw new ResourceError(`"${rawName}" is not a valid field name.`);
  if (RESERVED.includes(name)) throw new ResourceError(`"${name}" is added to every resource already; pick another field name.`);
  if (!FIELD_TYPES.includes(type)) {
    throw new ResourceError(`Unknown type "${rawType}" for field "${name}". Use one of: ${FIELD_TYPES.join(", ")}.`);
  }

  const values = type === "enum" ? strip(rest.join(":")).split(",").map((v) => v.trim()).filter(Boolean) : [];
  if (type === "enum") {
    if (values.length < 2) throw new ResourceError(`Enum field "${name}" needs its values, like ${name}:enum:draft,sent,paid`);
    const bad = values.find((v) => !/^[a-zA-Z0-9_-]+$/.test(v));
    if (bad) throw new ResourceError(`Enum value "${bad}" may only contain letters, digits, "-" and "_".`);
  }
  return { name, type, optional, values, label: sentence(words(name)) };
}

export function parseResource(name: string, fieldSpecs: string[], options: { plural?: string } = {}): Resource {
  const singular = camel(name);
  if (!/^[a-z][a-zA-Z0-9]*$/.test(singular)) throw new ResourceError(`"${name}" is not a valid resource name. Use a singular noun, like invoice.`);
  const plural = options.plural ? camel(options.plural) : pluralize(singular);
  if (plural === singular) throw new ResourceError(`The plural of "${singular}" must differ from it. Pass --plural <name>.`);

  const fields = (fieldSpecs.length ? fieldSpecs : ["name:string"]).map(parseField);
  const duplicate = fields.find((f, i) => fields.findIndex((g) => g.name === f.name) !== i);
  if (duplicate) throw new ResourceError(`Field "${duplicate.name}" is listed twice.`);

  return {
    singular,
    plural,
    pascal: pascal(singular),
    pascalPlural: pascal(plural),
    slug: kebab(plural),
    table: kebab(singular).replace(/-/g, "_"),
    words: words(singular),
    wordsPlural: words(plural),
    fields,
  };
}

// ─── Templates ───────────────────────────────────────────────────────

const union = (f: Field) => f.values.map((v) => `"${v}"`).join(" | ");
const enumConst = (r: Resource, f: Field) => `${r.singular}${pascal(pluralize(f.name))}`;

function column(f: Field): string {
  const required = f.optional ? "" : ".notNull()";
  switch (f.type) {
    case "string":
    case "text":
      return `text()${required}`;
    case "integer":
      return `integer()${required}`;
    case "number":
      return `doublePrecision()${required}`;
    case "boolean":
      return "boolean().notNull().default(false)";
    case "date":
      return `date({ mode: "string" })${required}`;
    case "enum":
      return `text().$type<${union(f)}>()${f.optional ? "" : `.notNull().default("${f.values[0]}")`}`;
  }
}

function tableFile(r: Resource) {
  const builders = new Set(["index", "pgTable", "text", "timestamp"]);
  for (const f of r.fields) {
    if (f.type === "integer") builders.add("integer");
    if (f.type === "number") builders.add("doublePrecision");
    if (f.type === "boolean") builders.add("boolean");
    if (f.type === "date") builders.add("date");
  }
  return `import { ${[...builders].sort().join(", ")} } from "drizzle-orm/pg-core";
import { organization, user } from "./auth";

/** ${sentence(r.wordsPlural)}, owned by a team. */
export const ${r.singular} = pgTable(
  "${r.table}",
  {
    id: text()
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    organizationId: text()
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    createdById: text().references(() => user.id, { onDelete: "set null" }),
${r.fields.map((f) => `    ${f.name}: ${column(f)},`).join("\n")}
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp({ withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (t) => [index("${r.table}_org_idx").on(t.organizationId, t.createdAt)],
);

export type ${r.pascal} = typeof ${r.singular}.$inferSelect;
`;
}

function validator(r: Resource, f: Field): string {
  const nullable = f.optional ? ".nullable()" : "";
  switch (f.type) {
    case "string":
    case "text": {
      const max = f.type === "string" ? 200 : 5000;
      return f.optional
        ? `z.string().trim().max(${max}).nullable()`
        : `z.string("${f.label} is required").trim().min(1, "${f.label} is required").max(${max})`;
    }
    case "integer":
      return `z.coerce.number("${f.label} must be a number").int("${f.label} must be a whole number")${nullable}`;
    case "number":
      return `z.coerce.number("${f.label} must be a number")${nullable}`;
    case "boolean":
      return "z.boolean()";
    case "date":
      return `z.iso.date("${f.label} must be a date")${nullable}`;
    case "enum":
      return `z.enum(${enumConst(r, f)}, "Choose a ${f.label.toLowerCase()}")${nullable}`;
  }
}

function schemaFile(r: Resource) {
  const enums = r.fields.filter((f) => f.type === "enum");
  const read = (f: Field) => {
    if (f.type === "boolean") return `formData.get("${f.name}") === "on"`;
    // A blank required field must fail validation, so it is passed as undefined (null would be coerced to 0).
    return f.optional ? `value("${f.name}")` : `value("${f.name}") ?? undefined`;
  };
  return `import { z } from "zod";

/**
 * Validation for ${r.wordsPlural}, shared by the server actions and the form.
 * Keep it in step with the table in src/db/schema/${r.slug}.ts.
 */
${enums.map((f) => `export const ${enumConst(r, f)} = [${f.values.map((v) => `"${v}"`).join(", ")}] as const;\n`).join("")}
export const ${r.singular}Schema = z.object({
${r.fields.map((f) => `  ${f.name}: ${validator(r, f)},`).join("\n")}
});

export type ${r.pascal}Input = z.infer<typeof ${r.singular}Schema>;

/** What the form actions return: \`values\` lets the form keep what was typed when validation fails. */
export type ${r.pascal}FormState = { ok: true } | { error: string; values: Record<string, string> } | null;

/** Read a submitted form into the schema's shape: blank optional fields become null, checkboxes booleans. */
export function parse${r.pascal}Form(formData: FormData) {
  const value = (name: string) => {
    const raw = formData.get(name);
    return typeof raw === "string" && raw.trim() !== "" ? raw : null;
  };
  return ${r.singular}Schema.safeParse({
${r.fields.map((f) => `    ${f.name}: ${read(f)},`).join("\n")}
  });
}
`;
}

function actionsFile(r: Resource) {
  const { singular: s, pascal: P, slug } = r;
  return `"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { ${s} } from "@/db/schema";
import { authorize, ForbiddenError, requireTeam } from "@/auth/session";
import { audit } from "@/kit/audit";
import { realtime } from "@/kit/realtime";
import { parse${P}Form, type ${P}FormState } from "./schema";

/** The permission check as a form error (null when allowed) instead of a crash. */
async function refusal(action: "create" | "update" | "delete") {
  try {
    await authorize({ ${s}: [action] });
    return null;
  } catch (error) {
    if (error instanceof ForbiddenError) return error.message;
    throw error;
  }
}

function typed(formData: FormData) {
  const values: Record<string, string> = {};
  for (const [key, value] of formData) if (typeof value === "string") values[key] = value;
  return values;
}

export async function create${P}(_: ${P}FormState, formData: FormData): Promise<${P}FormState> {
  const { user, team } = await requireTeam();
  const denied = await refusal("create");
  if (denied) return { error: denied, values: typed(formData) };

  const parsed = parse${P}Form(formData);
  if (!parsed.success) return { error: parsed.error.issues[0].message, values: typed(formData) };

  const [row] = await db
    .insert(${s})
    .values({ ...parsed.data, organizationId: team.id, createdById: user.id })
    .returning({ id: ${s}.id });
  await audit.log("${s}.created", { actorId: user.id, organizationId: team.id, subject: { type: "${s}", id: row.id } });
  await realtime.publish(realtime.team(team.id), "${s}.changed", { id: row.id });
  revalidatePath("/${slug}");
  return { ok: true };
}

export async function update${P}(id: string, _: ${P}FormState, formData: FormData): Promise<${P}FormState> {
  const { user, team } = await requireTeam();
  const denied = await refusal("update");
  if (denied) return { error: denied, values: typed(formData) };

  const parsed = parse${P}Form(formData);
  if (!parsed.success) return { error: parsed.error.issues[0].message, values: typed(formData) };

  // Always scope by team: never trust an id from the client on its own.
  const [row] = await db
    .update(${s})
    .set(parsed.data)
    .where(and(eq(${s}.id, id), eq(${s}.organizationId, team.id)))
    .returning({ id: ${s}.id });
  if (!row) return { error: "This ${r.words} no longer exists.", values: typed(formData) };

  await audit.log("${s}.updated", { actorId: user.id, organizationId: team.id, subject: { type: "${s}", id } });
  await realtime.publish(realtime.team(team.id), "${s}.changed", { id });
  revalidatePath("/${slug}");
  return { ok: true };
}

export async function delete${P}(id: string) {
  const { user, team } = await requireTeam();
  await authorize({ ${s}: ["delete"] });
  const [row] = await db
    .delete(${s})
    .where(and(eq(${s}.id, id), eq(${s}.organizationId, team.id)))
    .returning({ id: ${s}.id });
  if (row) {
    await audit.log("${s}.deleted", { actorId: user.id, organizationId: team.id, subject: { type: "${s}", id } });
    await realtime.publish(realtime.team(team.id), "${s}.changed", { id });
  }
  revalidatePath("/${slug}");
}
`;
}

function control(r: Resource, f: Field): string {
  const required = f.optional ? "" : " required";
  const initial = `defaultValue={initial("${f.name}")}`;
  const field = (input: string) => `      <div className="grid gap-2">
        <Label htmlFor="${f.name}">${f.label}</Label>
        ${input}
      </div>`;
  switch (f.type) {
    case "string":
      return field(`<Input id="${f.name}" name="${f.name}" ${initial} maxLength={200}${required} />`);
    case "text":
      return field(`<Textarea id="${f.name}" name="${f.name}" ${initial} rows={4} maxLength={5000}${required} />`);
    case "integer":
      return field(`<Input id="${f.name}" name="${f.name}" type="number" step="1" ${initial}${required} />`);
    case "number":
      return field(`<Input id="${f.name}" name="${f.name}" type="number" step="any" ${initial}${required} />`);
    case "date":
      return field(`<Input id="${f.name}" name="${f.name}" type="date" ${initial} className="w-fit"${required} />`);
    case "boolean":
      return `      <Label htmlFor="${f.name}">
        <input id="${f.name}" name="${f.name}" type="checkbox" defaultChecked={checked("${f.name}")} className="size-4" />
        ${f.label}
      </Label>`;
    case "enum":
      return field(`<select id="${f.name}" name="${f.name}" ${initial} className="bg-background h-8 w-fit rounded-lg border px-2 text-sm">
${f.optional ? `          <option value="">None</option>\n` : ""}          {${enumConst(r, f)}.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>`);
  }
}

function formFile(r: Resource) {
  const { singular: s, pascal: P, slug } = r;
  const enums = r.fields.filter((f) => f.type === "enum");
  const hasBoolean = r.fields.some((f) => f.type === "boolean");
  const uses = (type: FieldType) => r.fields.some((f) => f.type === type);
  const usesInput = uses("string") || uses("integer") || uses("number") || uses("date");
  return `"use client";

import { useActionState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { ${P} } from "@/db/schema";
import { SubmitButton } from "@/components/app/submit-button";
import { buttonVariants } from "@/components/ui/button";
${usesInput ? `import { Input } from "@/components/ui/input";\n` : ""}import { Label } from "@/components/ui/label";
${uses("text") ? `import { Textarea } from "@/components/ui/textarea";\n` : ""}import { create${P}, update${P} } from "./actions";
${enums.length ? `import { ${enums.map((f) => enumConst(r, f)).join(", ")} } from "./schema";\n` : ""}
/** Create form, or edit form when given the ${r.words} to change. */
export function ${P}Form({ ${s} }: { ${s}?: ${P} }) {
  const router = useRouter();
  const [state, action] = useActionState(${s} ? update${P}.bind(null, ${s}.id) : create${P}, null);
  const saved = ${s} ? "${sentence(r.words)} saved" : "${sentence(r.words)} created";

  useEffect(() => {
    if (!state) return;
    if ("error" in state) toast.error(state.error);
    else {
      toast.success(saved);
      router.push("/${slug}");
    }
  }, [state, saved, router]);

  // After a failed submit, show what was typed; otherwise the saved values (or nothing, when creating).
  const typed = state && "error" in state ? state.values : null;
  const initial = (name: keyof ${P} & string) => (typed ? (typed[name] ?? "") : String(${s}?.[name] ?? ""));
${hasBoolean ? `  const checked = (name: keyof ${P} & string) => (typed ? typed[name] === "on" : Boolean(${s}?.[name]));\n` : ""}
  return (
    // The key remounts the fields after each submit, so they pick up the values above.
    <form action={action} key={JSON.stringify(typed)} className="grid max-w-xl gap-5">
${r.fields.map((f) => control(r, f)).join("\n")}
      <div className="flex gap-2">
        <SubmitButton>{${s} ? "Save changes" : "Create ${r.words}"}</SubmitButton>
        <Link href="/${slug}" className={buttonVariants({ variant: "ghost" })}>
          Cancel
        </Link>
      </div>
    </form>
  );
}
`;
}

function cell(f: Field, row: string): string {
  const value = `${row}.${f.name}`;
  switch (f.type) {
    case "boolean":
      return `{${value} ? "Yes" : "No"}`;
    case "enum":
      return f.optional ? `{${value} && <Badge variant="secondary">{${value}}</Badge>}` : `<Badge variant="secondary">{${value}}</Badge>`;
    default:
      return `{${value}}`;
  }
}

function listPage(r: Resource) {
  const { singular: s, plural, pascal: P, pascalPlural, slug } = r;
  // The first column links to the edit page; long text is left for the form.
  const short = r.fields.filter((f) => f.type !== "text").slice(0, 5);
  const columns = short.length ? short : r.fields.slice(0, 1);
  const [first, ...others] = columns;
  const usesBadge = columns.some((f) => f.type === "enum");
  return `import type { Metadata } from "next";
import Link from "next/link";
import { count, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { ${s} } from "@/db/schema";
import { can, requireTeam } from "@/auth/session";
import { realtime } from "@/kit/realtime";
import { PageHeader } from "@/components/app/page-header";
import { SubmitButton } from "@/components/app/submit-button";
import { LiveRefresh } from "@/components/realtime/live-refresh";
${usesBadge ? `import { Badge } from "@/components/ui/badge";\n` : ""}import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { delete${P} } from "./actions";

export const metadata: Metadata = { title: "${sentence(r.wordsPlural)}" };

const PAGE_SIZE = 25;

export default async function ${pascalPlural}Page({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const { team } = await requireTeam();
  const page = Math.max(1, Number((await searchParams).page) || 1);
  const [${plural}, [{ total }], canCreate, canDelete] = await Promise.all([
    db
      .select()
      .from(${s})
      .where(eq(${s}.organizationId, team.id))
      .orderBy(desc(${s}.createdAt))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
    db.select({ total: count() }).from(${s}).where(eq(${s}.organizationId, team.id)),
    can({ ${s}: ["create"] }),
    can({ ${s}: ["delete"] }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <>
      <PageHeader title="${sentence(r.wordsPlural)}" description={\`\${total} in \${team.name}\`}>
        {canCreate && (
          <Link href="/${slug}/new" className={buttonVariants()}>
            New ${r.words}
          </Link>
        )}
      </PageHeader>
      <LiveRefresh channel={realtime.team(team.id)} events="${s}.changed" />
      <Card className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
${columns.map((f) => `              <TableHead>${f.label}</TableHead>`).join("\n")}
              <TableHead>Created</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {${plural}.length === 0 && (
              <TableRow>
                <TableCell colSpan={${columns.length + 2}} className="text-muted-foreground py-8 text-center">
                  No ${r.wordsPlural} yet.
                </TableCell>
              </TableRow>
            )}
            {${plural}.map((row) => (
              <TableRow key={row.id}>
                <TableCell>
                  <Link href={\`/${slug}/\${row.id}\`} className="font-medium hover:underline">
                    ${cell(first, "row")}
                  </Link>
                </TableCell>
${others.map((f) => `                <TableCell>${cell(f, "row")}</TableCell>`).join("\n")}
                <TableCell className="text-muted-foreground">{row.createdAt.toLocaleDateString()}</TableCell>
                <TableCell className="text-right">
                  {canDelete && (
                    <form action={delete${P}.bind(null, row.id)}>
                      <SubmitButton variant="ghost" size="sm">
                        Delete
                      </SubmitButton>
                    </form>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
      {pages > 1 && (
        <div className="text-muted-foreground mt-4 flex items-center justify-between text-sm">
          <span>
            Page {page} of {pages}
          </span>
          <div className="flex gap-2">
            {page > 1 && (
              <Link href={\`/${slug}?page=\${page - 1}\`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                Previous
              </Link>
            )}
            {page < pages && (
              <Link href={\`/${slug}?page=\${page + 1}\`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                Next
              </Link>
            )}
          </div>
        </div>
      )}
    </>
  );
}
`;
}

function newPage(r: Resource) {
  return `import type { Metadata } from "next";
import { authorize, requireTeam } from "@/auth/session";
import { PageHeader } from "@/components/app/page-header";
import { ${r.pascal}Form } from "../${kebab(r.singular)}-form";

export const metadata: Metadata = { title: "New ${r.words}" };

export default async function New${r.pascal}Page() {
  await requireTeam();
  await authorize({ ${r.singular}: ["create"] });
  return (
    <>
      <PageHeader title="New ${r.words}" />
      <${r.pascal}Form />
    </>
  );
}
`;
}

function editPage(r: Resource) {
  const { singular: s, pascal: P } = r;
  return `import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { ${s} } from "@/db/schema";
import { requireTeam } from "@/auth/session";
import { PageHeader } from "@/components/app/page-header";
import { ${P}Form } from "../${kebab(s)}-form";

export const metadata: Metadata = { title: "Edit ${r.words}" };

export default async function Edit${P}Page({ params }: { params: Promise<{ id: string }> }) {
  const { team } = await requireTeam();
  const { id } = await params;
  // Scoped by team, so another team's id is a 404, not a leak.
  const [row] = await db
    .select()
    .from(${s})
    .where(and(eq(${s}.id, id), eq(${s}.organizationId, team.id)))
    .limit(1);
  if (!row) notFound();

  return (
    <>
      <PageHeader title="Edit ${r.words}" />
      <${P}Form ${s}={row} />
    </>
  );
}
`;
}

/** A valid value for a field, as the browser would submit it. */
function sample(f: Field): string {
  switch (f.type) {
    case "string":
    case "text":
      return `Example ${f.label.toLowerCase()}`;
    case "integer":
      return "42";
    case "number":
      return "12.5";
    case "boolean":
      return "on";
    case "date":
      return "2026-01-31";
    case "enum":
      return f.values[0];
  }
}

function expected(f: Field): string {
  if (f.type === "integer" || f.type === "number") return sample(f);
  if (f.type === "boolean") return "true";
  return `"${sample(f)}"`;
}

function testFile(r: Resource) {
  const { pascal: P, slug } = r;
  // A required field whose absence must be rejected (a blank checkbox just means false).
  const required = r.fields.find((f) => !f.optional && f.type !== "boolean");
  const optional = r.fields.filter((f) => f.optional);
  return `import { describe, expect, it } from "vitest";
import { parse${P}Form } from "@/app/(app)/${slug}/schema";

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

const valid = {
${r.fields.map((f) => `  ${f.name}: "${sample(f)}",`).join("\n")}
};

describe("${r.words} form", () => {
  it("accepts a valid submission and returns typed values", () => {
    const parsed = parse${P}Form(form(valid));
    expect(parsed.success).toBe(true);
    expect(parsed.data).toEqual({
${r.fields.map((f) => `      ${f.name}: ${expected(f)},`).join("\n")}
    });
  });
${
  required
    ? `
  it("rejects a blank ${required.label.toLowerCase()}", () => {
    const parsed = parse${P}Form(form({ ...valid, ${required.name}: "  " }));
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0].path).toEqual(["${required.name}"]);
  });
`
    : ""
}${
    optional.length
      ? `
  it("stores blank optional fields as null", () => {
    const parsed = parse${P}Form(form({ ...valid, ${optional.map((f) => `${f.name}: ""`).join(", ")} }));
    expect(parsed.data).toMatchObject({ ${optional.map((f) => `${f.name}: ${f.type === "boolean" ? "false" : "null"}`).join(", ")} });
  });
`
      : ""
  }});
`;
}

const LOADING = `export { default } from "@/components/app/loading";\n`;

/** Every new file of the scaffold, relative to the project root. */
export function resourceFiles(r: Resource): { path: string; content: string }[] {
  const route = `src/app/(app)/${r.slug}`;
  return [
    { path: `src/db/schema/${r.slug}.ts`, content: tableFile(r) },
    { path: `${route}/schema.ts`, content: schemaFile(r) },
    { path: `${route}/actions.ts`, content: actionsFile(r) },
    { path: `${route}/${kebab(r.singular)}-form.tsx`, content: formFile(r) },
    { path: `${route}/page.tsx`, content: listPage(r) },
    { path: `${route}/loading.tsx`, content: LOADING },
    { path: `${route}/new/page.tsx`, content: newPage(r) },
    { path: `${route}/new/loading.tsx`, content: LOADING },
    { path: `${route}/[id]/page.tsx`, content: editPage(r) },
    { path: `${route}/[id]/loading.tsx`, content: LOADING },
    { path: `tests/${r.slug}.test.ts`, content: testFile(r) },
  ];
}

// ─── Edits to existing files ─────────────────────────────────────────
// Each returns the new source, or null when the file no longer looks the way the edit expects
// (the caller then prints the change to make by hand).

export function patchSchemaIndex(source: string, r: Resource) {
  const line = `export * from "./${r.slug}";`;
  return source.includes(line) ? source : `${source.trimEnd()}\n${line}\n`;
}

/** Declare the permission and grant it: members create and update, admins and owners also delete. */
export function patchPermissions(source: string, r: Resource): string | null {
  const key = new RegExp(`^\\s*${r.singular}:\\s*\\[`, "m");
  if (key.test(source)) return source;
  const all = `["create", "update", "delete"]`;
  const edits: [RegExp, string][] = [
    [/(\.\.\.defaultStatements,\n)/, `  ${r.singular}: ${all},\n`],
    [/(\.\.\.memberAc\.statements,\n)/, `  ${r.singular}: ["create", "update"],\n`],
    [/(\.\.\.adminAc\.statements,\n)/, `  ${r.singular}: ${all},\n`],
    [/(\.\.\.ownerAc\.statements,\n)/, `  ${r.singular}: ${all},\n`],
  ];
  let out = source;
  for (const [anchor, line] of edits) {
    if (!anchor.test(out)) return null;
    out = out.replace(anchor, `$1${line}`);
  }
  return out;
}

/** Add a sidebar link at the end of the first nav group. */
export function patchNav(source: string, r: Resource): string | null {
  if (source.includes(`href: "/${r.slug}"`)) return source;
  const group = /(const appNav[^=]*=\s*\[\s*\{\s*items:\s*\[\n(?:.*\n)*?)(\s*\],)/;
  if (!group.test(source)) return null;
  let out = source.replace(group, `$1      { href: "/${r.slug}", label: "${sentence(r.wordsPlural)}", icon: BoxIcon },\n$2`);
  if (!/\bBoxIcon,/.test(out)) {
    const lucide = /(import \{\n)((?:.*\n)*?\} from "lucide-react";)/;
    if (!lucide.test(out)) return null;
    out = out.replace(lucide, `$1  BoxIcon,\n$2`);
  }
  return out;
}

/** Send signed-out visitors of the new pages to sign-in. */
export function patchProxy(source: string, r: Resource): string | null {
  if (source.includes(`"/${r.slug}"`)) return source;
  const list = /(const protectedPrefixes = \[[^\]]*?)(\];)/;
  if (!list.test(source)) return null;
  return source.replace(list, (_, head: string, tail: string) => `${head.trimEnd().replace(/,$/, "")}, "/${r.slug}"${tail}`);
}

export type MakeResult = { created: string[]; updated: string[]; manual: string[] };

export function makeResource(root: string, r: Resource): MakeResult {
  const files = resourceFiles(r);
  const clash = files.find((f) => existsSync(path.join(root, f.path)));
  if (clash) throw new ResourceError(`${clash.path} already exists.`);

  // A table export with the same name would silently shadow or clash in src/db/schema/index.ts.
  const schemaDir = path.join(root, "src/db/schema");
  for (const file of existsSync(schemaDir) ? readdirSync(schemaDir).filter((f) => f.endsWith(".ts")) : []) {
    if (new RegExp(`export const ${r.singular}\\b`).test(readFileSync(path.join(schemaDir, file), "utf8"))) {
      throw new ResourceError(`src/db/schema/${file} already exports "${r.singular}". Pick another name.`);
    }
  }

  const result: MakeResult = { created: [], updated: [], manual: [] };
  for (const file of files) {
    const full = path.join(root, file.path);
    mkdirSync(path.dirname(full), { recursive: true });
    writeFileSync(full, file.content);
    result.created.push(file.path);
  }

  const edits: [string, (source: string) => string | null, string][] = [
    ["src/db/schema/index.ts", (s) => patchSchemaIndex(s, r), `add: export * from "./${r.slug}";`],
    [
      "src/auth/permissions.ts",
      (s) => patchPermissions(s, r),
      `add ${r.singular}: ["create", "update", "delete"] to \`statement\` and grant it to each role`,
    ],
    ["src/components/app/nav.tsx", (s) => patchNav(s, r), `add a nav item for /${r.slug}`],
    ["src/proxy.ts", (s) => patchProxy(s, r), `add "/${r.slug}" to protectedPrefixes`],
  ];
  for (const [file, patch, instruction] of edits) {
    const full = path.join(root, file);
    const source = existsSync(full) ? readFileSync(full, "utf8") : null;
    const next = source === null ? null : patch(source);
    if (next === null) result.manual.push(`${file}: ${instruction}`);
    else if (next !== source) {
      writeFileSync(full, next);
      result.updated.push(file);
    }
  }
  return result;
}
