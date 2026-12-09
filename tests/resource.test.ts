import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  makeResource,
  parseField,
  parseResource,
  patchNav,
  patchPermissions,
  patchProxy,
  patchSchemaIndex,
  pluralize,
  resourceFiles,
  ResourceError,
} from "../scripts/resource";

const repo = (file: string) => readFileSync(path.join(__dirname, "..", file), "utf8");

describe("make:resource naming", () => {
  it("derives every form of the name", () => {
    expect(parseResource("LineItem", [])).toMatchObject({
      singular: "lineItem",
      plural: "lineItems",
      pascal: "LineItem",
      pascalPlural: "LineItems",
      slug: "line-items",
      table: "line_item",
      words: "line item",
      wordsPlural: "line items",
    });
    expect(parseResource("person", [], { plural: "people" })).toMatchObject({ plural: "people", slug: "people" });
  });

  it("pluralizes the common endings", () => {
    expect(["invoice", "category", "box", "day", "address"].map(pluralize)).toEqual(["invoices", "categories", "boxes", "days", "addresses"]);
  });

  it("defaults to a single name field", () => {
    expect(parseResource("tag", []).fields).toEqual([{ name: "name", type: "string", optional: false, values: [], label: "Name" }]);
  });
});

describe("make:resource fields", () => {
  it("parses types, optional markers and enum values", () => {
    expect(parseField("due_date:date?")).toEqual({ name: "dueDate", type: "date", optional: true, values: [], label: "Due date" });
    expect(parseField("status:enum:draft,sent,paid")).toMatchObject({ type: "enum", optional: false, values: ["draft", "sent", "paid"] });
    expect(parseField("priority:enum:low,high?")).toMatchObject({ optional: true, values: ["low", "high"] });
    expect(parseField("title")).toMatchObject({ type: "string", optional: false });
  });

  it("rejects bad input with a readable message", () => {
    expect(() => parseField("size:huge")).toThrow(/Unknown type "huge"/);
    expect(() => parseField("status:enum")).toThrow(/needs its values/);
    expect(() => parseField("status:enum:a b,c")).toThrow(/may only contain/);
    expect(() => parseField("createdAt:date")).toThrow(/already/);
    expect(() => parseResource("invoice", ["title", "title:text"])).toThrow(/listed twice/);
    expect(() => parseResource("123", [])).toThrow(ResourceError);
  });
});

describe("make:resource templates", () => {
  const resource = parseResource("invoice", ["title:string", "amount:integer", "total:number?", "paid:boolean", "due:date?", "notes:text?", "status:enum:draft,sent"]);
  const files = Object.fromEntries(resourceFiles(resource).map((f) => [f.path, f.content]));

  it("writes the whole feature", () => {
    expect(Object.keys(files)).toEqual([
      "src/db/schema/invoices.ts",
      "src/app/(app)/invoices/schema.ts",
      "src/app/(app)/invoices/actions.ts",
      "src/app/(app)/invoices/invoice-form.tsx",
      "src/app/(app)/invoices/page.tsx",
      "src/app/(app)/invoices/loading.tsx",
      "src/app/(app)/invoices/new/page.tsx",
      "src/app/(app)/invoices/new/loading.tsx",
      "src/app/(app)/invoices/[id]/page.tsx",
      "src/app/(app)/invoices/[id]/loading.tsx",
      "tests/invoices.test.ts",
    ]);
  });

  it("maps field types to columns", () => {
    const table = files["src/db/schema/invoices.ts"];
    expect(table).toContain(`import { boolean, date, doublePrecision, index, integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";`);
    expect(table).toContain("title: text().notNull(),");
    expect(table).toContain("total: doublePrecision(),");
    expect(table).toContain("paid: boolean().notNull().default(false),");
    expect(table).toContain(`due: date({ mode: "string" }),`);
    expect(table).toContain(`status: text().$type<"draft" | "sent">().notNull().default("draft"),`);
  });

  it("guards and scopes every action by team", () => {
    const actions = files["src/app/(app)/invoices/actions.ts"];
    expect(actions.startsWith(`"use server";`)).toBe(true);
    // One guard per exported action, and every update/delete filters on the team.
    expect(actions.match(/await requireTeam\(\)/g)).toHaveLength(3);
    expect(actions.match(/eq\(invoice\.organizationId, team\.id\)/g)).toHaveLength(2);
    for (const permission of ['refusal("create")', 'refusal("update")', 'authorize({ invoice: ["delete"] })']) {
      expect(actions).toContain(permission);
    }
    // The pages too.
    for (const page of ["page.tsx", "new/page.tsx", "[id]/page.tsx"]) {
      expect(files[`src/app/(app)/invoices/${page}`]).toContain("await requireTeam()");
    }
    expect(files["src/app/(app)/invoices/[id]/page.tsx"]).toContain("eq(invoice.organizationId, team.id)");
  });
});

describe("make:resource edits to existing files", () => {
  const resource = parseResource("invoice", []);

  it("patches this repo's files, and only once", () => {
    const permissions = patchPermissions(repo("src/auth/permissions.ts"), resource)!;
    expect(permissions.match(/invoice: \["create", "update", "delete"\]/g)).toHaveLength(3); // statement, admin, owner
    expect(permissions.match(/invoice: \["create", "update"\],/g)).toHaveLength(1); // member
    expect(patchPermissions(permissions, resource)).toBe(permissions);

    const nav = patchNav(repo("src/components/app/nav.tsx"), resource)!;
    expect(nav).toContain(`{ href: "/invoices", label: "Invoices", icon: BoxIcon },`);
    expect(nav).toMatch(/import \{\n {2}BoxIcon,/);
    // It lands in the first group, before Settings.
    expect(nav.indexOf('href: "/invoices"')).toBeLessThan(nav.indexOf('title: "Settings"'));
    expect(patchNav(nav, resource)).toBe(nav);
    expect(patchNav(nav, parseResource("order", []))!.match(/BoxIcon,/g)).toHaveLength(1);

    const proxy = patchProxy(repo("src/proxy.ts"), resource)!;
    expect(proxy).toMatch(/"\/onboarding", "\/invoices"\];/);
    expect(patchProxy(proxy, resource)).toBe(proxy);

    const index = patchSchemaIndex(repo("src/db/schema/index.ts"), resource);
    expect(index.endsWith(`export * from "./invoices";\n`)).toBe(true);
    expect(patchSchemaIndex(index, resource)).toBe(index);
  });

  it("returns null when a file no longer looks as expected", () => {
    expect(patchPermissions("export const statement = {};", resource)).toBeNull();
    expect(patchNav("export function Nav() {}", resource)).toBeNull();
    expect(patchProxy("export function proxy() {}", resource)).toBeNull();
  });
});

describe("makeResource", () => {
  let root: string;
  beforeEach(() => {
    root = mkdtempSync(path.join(os.tmpdir(), "keel-resource-test-"));
    for (const file of ["src/db/schema/index.ts", "src/auth/permissions.ts", "src/components/app/nav.tsx"]) {
      mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      writeFileSync(path.join(root, file), repo(file));
    }
    writeFileSync(path.join(root, "src/db/schema/app.ts"), "export const file = 1;\n");
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it("creates the files, patches what it can and reports the rest", () => {
    const result = makeResource(root, parseResource("invoice", ["title"]));

    expect(result.created).toHaveLength(11);
    expect(existsSync(path.join(root, "src/app/(app)/invoices/[id]/page.tsx"))).toBe(true);
    expect(result.updated).toEqual(["src/db/schema/index.ts", "src/auth/permissions.ts", "src/components/app/nav.tsx"]);
    // src/proxy.ts does not exist in this fixture.
    expect(result.manual).toEqual([`src/proxy.ts: add "/invoices" to protectedPrefixes`]);
  });

  it("refuses to overwrite a resource or shadow an existing table", () => {
    makeResource(root, parseResource("invoice", []));
    expect(() => makeResource(root, parseResource("invoice", []))).toThrow(/already exists/);
    expect(() => makeResource(root, parseResource("file", []))).toThrow(/already exports "file"/);
  });
});
