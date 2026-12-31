import bcrypt from "bcryptjs";
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { z } from "zod";
import { authConfig } from "@/lib/auth.config";
import { connectDB } from "@/lib/db";
import { Company } from "@/modules/tenants/model";
import { User } from "@/modules/users/model";

const loginCredentialsSchema = z.object({
  email: z.string().trim().email().transform((v) => v.toLowerCase()),
  password: z.string().min(1),
});

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(rawCredentials) {
        const parsed = loginCredentialsSchema.safeParse(rawCredentials);
        if (!parsed.success) {
          return null;
        }

        await connectDB();
        const user = await User.findOne({
          email: parsed.data.email,
          active: true,
        })
          .select("+passwordHash tenantId name email role active")
          .lean();

        if (!user) {
          return null;
        }

        const isValid = await bcrypt.compare(parsed.data.password, user.passwordHash);
        if (!isValid) {
          return null;
        }

        const company = await Company.findOne({
          _id: user.tenantId,
          status: "ACTIVE",
        })
          .select("name slug status")
          .lean();

        if (!company) {
          return null;
        }

        return {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          tenantId: company._id.toString(),
          tenantName: company.name,
          tenantSlug: company.slug,
          role: user.role,
        };
      },
    }),
  ],
});
