import { eq } from "drizzle-orm";
import { db } from "@/db";
import { user } from "@/db/schema";
import { auth } from "@/auth/server";

/** `pnpm db:seed` — creates a demo admin you can sign in with. */
export async function seed() {
  const email = "admin@example.com";
  const existing = await db.query.user.findFirst({ where: eq(user.email, email) });
  if (!existing) {
    await auth.api.signUpEmail({ body: { email, password: "password123", name: "Admin User" } });
  }
  await db.update(user).set({ role: "admin", emailVerified: true }).where(eq(user.email, email));
  console.log(`✔ seeded admin: ${email} / password123`);
}
