import type { DefaultSession } from "next-auth";
import type { Role } from "@/types/domain";

declare module "next-auth" {
  interface User {
    id: string;
    tenantId: string;
    tenantName: string;
    tenantSlug: string;
    role: Role;
  }

  interface Session {
    user: {
      id: string;
      tenantId: string;
      tenantName: string;
      tenantSlug: string;
      role: Role;
    } & DefaultSession["user"];
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    userId?: string;
    tenantId?: string;
    tenantName?: string;
    tenantSlug?: string;
    role?: Role;
  }
}
