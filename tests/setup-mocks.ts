import { vi } from "vitest";

/** Shared in-memory stand-in for the database, so unit tests need no Postgres. */
export const inserted: { table: unknown; values: unknown }[] = [];

vi.mock("@/db", () => ({
  db: {
    insert: (table: unknown) => ({
      values: async (values: unknown) => {
        inserted.push({ table, values });
      },
    }),
  },
}));
