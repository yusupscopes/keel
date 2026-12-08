import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { admin, organization } from "better-auth/plugins";
import { getCurrentAdapter } from "@better-auth/core/context";
import { env } from "@/env";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { mail } from "@/kit/mail";
import VerifyEmail from "@/emails/verify-email";
import ResetPasswordEmail from "@/emails/reset-password";
import TeamInvitationEmail from "@/emails/team-invitation";
import { ac, roles } from "./permissions";
import { ensurePersonalTeam } from "./teams";

const socialProviders = {
  ...(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET
    ? { github: { clientId: env.GITHUB_CLIENT_ID, clientSecret: env.GITHUB_CLIENT_SECRET } }
    : {}),
  ...(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
    ? { google: { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET } }
    : {}),
};

export const enabledSocialProviders = Object.keys(socialProviders) as ("github" | "google")[];

export const auth = betterAuth({
  appName: env.APP_NAME,
  baseURL: env.APP_URL,
  secret: env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, { provider: "pg", schema, usePlural: false }),

  emailAndPassword: {
    enabled: true,
    requireEmailVerification: false,
    async sendResetPassword({ user, url }) {
      await mail.queue({
        to: user.email,
        subject: "Reset your password",
        react: <ResetPasswordEmail name={user.name} url={url} />,
      });
    },
  },

  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    async sendVerificationEmail({ user, url }) {
      await mail.queue({
        to: user.email,
        subject: "Verify your email address",
        react: <VerifyEmail name={user.name} url={url} />,
      });
    },
  },

  socialProviders,

  session: {
    cookieCache: { enabled: true, maxAge: 5 * 60 },
  },

  rateLimit: { enabled: true, window: 60, max: 100 },

  databaseHooks: {
    user: {
      create: {
        async after(user) {
          const { userRegistered } = await import("@/events");
          await userRegistered.emit({ userId: user.id, email: user.email, name: user.name });
        },
      },
    },
    session: {
      create: {
        async before(session, ctx) {
          // Every user gets a personal team (so billing/RBAC always has a home),
          // and every session starts in the user's first team. Runs inside the
          // sign-up transaction, so it uses Better Auth's current adapter.
          if (!ctx) return { data: session };
          const adapter = await getCurrentAdapter(ctx.context.adapter);
          const organizationId = await ensurePersonalTeam(adapter, session.userId);
          return { data: { ...session, activeOrganizationId: organizationId } };
        },
      },
    },
  },

  plugins: [
    organization({
      ac,
      roles,
      teams: { enabled: false },
      async sendInvitationEmail(data) {
        const url = `${env.APP_URL}/accept-invitation/${data.id}`;
        await mail.queue({
          to: data.email,
          subject: `Join ${data.organization.name} on ${env.APP_NAME}`,
          react: (
            <TeamInvitationEmail
              inviterName={data.inviter.user.name}
              teamName={data.organization.name}
              role={data.role}
              url={url}
            />
          ),
        });
      },
    }),
    // Global (site-wide) roles: "admin" can access /admin, ban & impersonate users.
    admin({ defaultRole: "user", adminRoles: ["admin"] }),
    nextCookies(), // must be last
  ],
});

export type Session = typeof auth.$Infer.Session;
