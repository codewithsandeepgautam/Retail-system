"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { signIn } from "next-auth/react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useForm } from "react-hook-form";
import { FiArrowRight, FiBox } from "react-icons/fi";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(1, "Enter your password"),
});

type LoginFormValues = z.infer<typeof loginSchema>;

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl") || "/dashboard";
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const onSubmit = async (values: LoginFormValues) => {
    setErrorMsg(null);
    const result = await signIn("credentials", {
      email: values.email.toLowerCase(),
      password: values.password,
      redirect: false,
    });

    if (!result || result.error) {
      setErrorMsg("Invalid email or password, or your account is inactive.");
      return;
    }

    router.push(callbackUrl.startsWith("/") ? callbackUrl : "/dashboard");
    router.refresh();
  };

  return (
    <div className="min-h-screen bg-[#f7f8fa] flex flex-col">
      <header className="flex items-center justify-between px-6 py-4 border-b border-[#e3e7ee] bg-white">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-[6px] bg-[#182233] text-white">
            <FiBox className="h-4 w-4" />
          </span>
          <span className="text-sm font-semibold tracking-tight text-[#182233]">
            Stockora
          </span>
        </div>
        <Link
          href="/brand"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#3f4d63] hover:text-[#182233]"
        >
          AUREN public brand <FiArrowRight className="h-3.5 w-3.5" />
        </Link>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-[400px]">
          <div className="stockora-card p-7">
            <h1 className="text-lg font-semibold text-[#182233]">
              Sign in to Stockora
            </h1>
            <p className="mt-1 text-sm text-[#64748b]">
              Use your company credentials. Access is scoped to your assigned organization and role.
            </p>

            {errorMsg ? (
              <div
                role="alert"
                className="mt-4 rounded-[6px] border border-[#f5c7c4] bg-[#fef2f2] px-3 py-2.5 text-xs text-[#991b1b]"
              >
                {errorMsg}
              </div>
            ) : null}

            <form onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-4" noValidate>
              <div className="space-y-1.5">
                <Label htmlFor="email">Work email</Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="admin@auren.demo"
                  {...register("email")}
                />
                {errors.email ? (
                  <p className="text-xs text-[#b42318]">{errors.email.message}</p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="Enter password"
                  {...register("password")}
                />
                {errors.password ? (
                  <p className="text-xs text-[#b42318]">{errors.password.message}</p>
                ) : null}
              </div>

              <Button type="submit" className="w-full" disabled={isSubmitting}>
                {isSubmitting ? "Signing in..." : "Sign in"}
              </Button>
            </form>
          </div>

          <p className="mt-4 text-center text-xs text-[#64748b]">
            Demo accounts are configured per company via{" "}
            <code className="rounded bg-[#eceff4] px-1 py-0.5 text-[11px] text-[#182233]">
              npm run seed
            </code>
            . Switch roles by signing out and signing back in.
          </p>
        </div>
      </main>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#f7f8fa] flex items-center justify-center text-sm text-[#64748b]">
          Loading sign in...
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
