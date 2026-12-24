import "server-only";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { anonymous } from "better-auth/plugins/anonymous";
import { db } from "@/lib/db";
import { mergeGuestData } from "@/server/guest-merge";
import { refreshPlanAfterMerge } from "@/server/plan";
import { isRateLimitEnabled } from "@/server/rate-limit";

/** Google sign-in is offered only when both credentials are configured. */
export const isGoogleEnabled = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

export const auth = betterAuth({
  appName: "SkinBudget",
  database: prismaAdapter(db, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    autoSignIn: true,
  },
  socialProviders: isGoogleEnabled
    ? {
        google: {
          clientId: process.env.GOOGLE_CLIENT_ID!,
          clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
        },
      }
    : {},
  user: {
    deleteUser: { enabled: true },
  },
  session: {
    // Refresh the session expiry at most once a day while the user is active.
    expiresIn: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24,
  },
  // Stored in the database so limits hold across serverless instances. On in production
  // (or when RATE_LIMIT_ENABLED=true); counted per client IP.
  rateLimit: {
    enabled: isRateLimitEnabled(),
    storage: "database",
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
      "/sign-up/email": { window: 60 * 60, max: 10 },
      "/delete-user": { window: 10 * 60, max: 5 },
      "/delete-anonymous-user": { window: 10 * 60, max: 5 },
      "/sign-in/anonymous": { window: 60 * 60, max: 30 },
    },
  },
  advanced: {
    ipAddress: { ipAddressHeaders: ["x-forwarded-for", "x-real-ip"] },
  },
  plugins: [
    anonymous({
      emailDomainName: "guest.skinbudget.invalid",
      generateName: () => "Guest",
      onLinkAccount: async ({ anonymousUser, newUser }) => {
        await mergeGuestData(db, anonymousUser.user.id, newUser.user.id);
        await refreshPlanAfterMerge(db, newUser.user.id);
      },
    }),
    // Must be last: lets server actions set auth cookies.
    nextCookies(),
  ],
});

export type AuthSession = typeof auth.$Infer.Session;
