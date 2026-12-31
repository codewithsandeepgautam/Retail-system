import type { NextAuthConfig } from "next-auth";
import type { Role } from "@/types/domain";

/**
 * Edge-safe Auth.js config (no Mongoose or bcryptjs imports).
 * Server-side route handlers and RSCs re-validate active user/role from DB.
 */
export const authConfig = {
  session: {
    strategy: "jwt",
    maxAge: 60 * 60 * 12,
  },
  pages: {
    signIn: "/login",
  },
  providers: [],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.userId = user.id;
        token.tenantId = user.tenantId;
        token.tenantName = user.tenantName;
        token.tenantSlug = user.tenantSlug;
        token.role = user.role;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = String(token.userId ?? "");
        session.user.tenantId = String(token.tenantId ?? "");
        session.user.tenantName = String(token.tenantName ?? "");
        session.user.tenantSlug = String(token.tenantSlug ?? "");
        session.user.role = token.role as Role;
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
