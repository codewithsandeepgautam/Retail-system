import { redirect } from "next/navigation";
import { SuiteShell } from "@/components/layout/SuiteShell";
import { requireAuth } from "@/lib/api-handler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function SuiteLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let user;
  try {
    user = await requireAuth();
  } catch {
    redirect("/login");
  }

  return <SuiteShell user={user}>{children}</SuiteShell>;
}
