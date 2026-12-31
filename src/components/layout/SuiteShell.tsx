"use client";

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { signOut } from "next-auth/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  FiBox,
  FiChevronDown,
  FiClock,
  FiExternalLink,
  FiGrid,
  FiLayers,
  FiLogOut,
  FiMapPin,
  FiMenu,
  FiMessageSquare,
  FiShoppingBag,
  FiUsers,
  FiX,
} from "react-icons/fi";
import { RoleBadge } from "@/components/common/status-badge";
import { cn } from "@/lib/cn";
import type { AuthContext } from "@/types/domain";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  matchPrefix?: string;
}

const SUITE_NAV: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: FiGrid },
  { label: "Orders", href: "/orders", icon: FiShoppingBag, matchPrefix: "/orders" },
  { label: "Products", href: "/inventory/products", icon: FiBox },
  { label: "Warehouses", href: "/inventory/warehouses", icon: FiMapPin },
  { label: "Stock history", href: "/inventory/stock-history", icon: FiClock },
  { label: "Customers", href: "/customers", icon: FiUsers },
  { label: "Assistant", href: "/assistant", icon: FiMessageSquare },
];

const APP_SWITCHER_ITEMS = [
  {
    name: "Operations Dashboard",
    description: "Metrics, trends and top SKUs",
    href: "/dashboard",
  },
  {
    name: "Inventory Hub",
    description: "Products, warehouses and ledger",
    href: "/inventory/products",
  },
  {
    name: "Order Desk",
    description: "Draft, approve and fulfill orders",
    href: "/orders",
  },
  {
    name: "AI Assistant",
    description: "Role-scoped read-only insights",
    href: "/assistant",
  },
];

export function SuiteShell({
  user,
  children,
}: {
  user: AuthContext;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isActive = (item: NavItem) => {
    if (item.matchPrefix) {
      return pathname === item.matchPrefix || pathname.startsWith(`${item.matchPrefix}/`);
    }
    return pathname === item.href;
  };

  const renderNavLinks = (onNavigate?: () => void) => (
    <nav aria-label="Workspace navigation" className="space-y-1 px-3">
      {SUITE_NAV.map((item) => {
        const Icon = item.icon;
        const active = isActive(item);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            className={cn(
              "flex items-center gap-2.5 rounded-[6px] px-2.5 py-2 text-[13px] font-medium transition-colors",
              active
                ? "bg-[#eef2fc] text-[#2c4396]"
                : "text-[#475569] hover:bg-[#f1f3f7] hover:text-[#182233]",
            )}
          >
            <Icon className={cn("h-4 w-4 shrink-0", active ? "text-[#3652b3]" : "text-[#64748b]")} />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#f7f8fa] text-[#182233]">
      {/* Desktop Sidebar */}
      <aside className="hidden md:fixed md:inset-y-0 md:left-0 md:z-30 md:flex md:w-[224px] md:flex-col border-r border-[#e3e7ee] bg-white">
        <div className="flex h-14 items-center gap-2.5 border-b border-[#e3e7ee] px-4">
          <span className="flex h-7 w-7 items-center justify-center rounded-[6px] bg-[#182233] text-white">
            <FiLayers className="h-3.5 w-3.5" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold leading-tight text-[#182233]">
              Stockora
            </p>
            <p className="truncate text-[11px] text-[#64748b]">{user.tenantName}</p>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto py-4">{renderNavLinks()}</div>

        <div className="border-t border-[#e3e7ee] p-3 space-y-2">
          <Link
            href="/brand"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between rounded-[6px] px-2.5 py-2 text-xs font-medium text-[#475569] hover:bg-[#f1f3f7] hover:text-[#182233]"
          >
            <span>Public brand site</span>
            <FiExternalLink className="h-3.5 w-3.5 text-[#64748b]" />
          </Link>
          <button
            type="button"
            onClick={() => signOut({ callbackUrl: "/login" })}
            className="flex w-full items-center gap-2 rounded-[6px] px-2.5 py-2 text-xs font-medium text-[#64748b] hover:bg-[#fef2f2] hover:text-[#991b1b] cursor-pointer"
          >
            <FiLogOut className="h-3.5 w-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            className="fixed inset-0 bg-[#101828]/40"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 left-0 flex w-[256px] max-w-[85vw] flex-col bg-white shadow-xl">
            <div className="flex h-14 items-center justify-between border-b border-[#e3e7ee] px-4">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#182233]">Stockora</p>
                <p className="truncate text-[11px] text-[#64748b]">{user.tenantName}</p>
              </div>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileOpen(false)}
                className="rounded-[6px] p-1.5 text-[#64748b] hover:bg-[#f1f3f7]"
              >
                <FiX className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto py-4">
              {renderNavLinks(() => setMobileOpen(false))}
            </div>
            <div className="border-t border-[#e3e7ee] p-3 space-y-2">
              <Link
                href="/brand"
                onClick={() => setMobileOpen(false)}
                className="flex items-center justify-between rounded-[6px] px-2.5 py-2 text-xs font-medium text-[#475569] hover:bg-[#f1f3f7]"
              >
                <span>AUREN brand page</span>
                <FiExternalLink className="h-3.5 w-3.5" />
              </Link>
              <button
                type="button"
                onClick={() => signOut({ callbackUrl: "/login" })}
                className="flex w-full items-center gap-2 rounded-[6px] px-2.5 py-2 text-xs font-medium text-[#991b1b] hover:bg-[#fef2f2]"
              >
                <FiLogOut className="h-3.5 w-3.5" />
                <span>Sign out</span>
              </button>
            </div>
          </aside>
        </div>
      ) : null}

      {/* Main Column */}
      <div className="md:pl-[224px] flex min-h-screen flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-[#e3e7ee] bg-white px-4 md:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileOpen(true)}
              className="md:hidden rounded-[6px] p-2 text-[#475569] hover:bg-[#f1f3f7]"
            >
              <FiMenu className="h-4 w-4" />
            </button>

            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#e3e7ee] bg-[#fafbfc] px-2.5 py-1.5 text-xs font-medium text-[#182233] hover:bg-[#f1f3f7] cursor-pointer"
                >
                  <FiGrid className="h-3.5 w-3.5 text-[#3652b3]" />
                  <span className="hidden sm:inline">Suite apps</span>
                  <FiChevronDown className="h-3.5 w-3.5 text-[#64748b]" />
                </button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content
                  align="start"
                  sideOffset={6}
                  className="z-50 w-64 rounded-[8px] border border-[#e3e7ee] bg-white p-1.5 shadow-lg"
                >
                  {APP_SWITCHER_ITEMS.map((app) => (
                    <DropdownMenu.Item key={app.href} asChild>
                      <Link
                        href={app.href}
                        className="block rounded-[6px] px-3 py-2 outline-none hover:bg-[#f1f3f7] focus:bg-[#f1f3f7]"
                      >
                        <p className="text-xs font-medium text-[#182233]">{app.name}</p>
                        <p className="text-[11px] text-[#64748b]">{app.description}</p>
                      </Link>
                    </DropdownMenu.Item>
                  ))}
                  <DropdownMenu.Separator className="my-1 h-px bg-[#e3e7ee]" />
                  <DropdownMenu.Item asChild>
                    <Link
                      href="/brand"
                      className="flex items-center justify-between rounded-[6px] px-3 py-2 text-xs font-medium text-[#3652b3] outline-none hover:bg-[#eef2fc]"
                    >
                      <span>AUREN Public Brand</span>
                      <FiExternalLink className="h-3 w-3" />
                    </Link>
                  </DropdownMenu.Item>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>

            <span className="hidden sm:inline text-xs text-[#64748b] truncate">
              {user.tenantName}
            </span>
          </div>

          <div className="flex items-center gap-2.5 min-w-0">
            <RoleBadge role={user.role} />
            <div className="hidden sm:block text-right min-w-0">
              <p className="truncate text-xs font-medium text-[#182233] leading-tight">
                {user.name}
              </p>
              <p className="truncate text-[11px] text-[#64748b] leading-tight">
                {user.email}
              </p>
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 py-5 md:px-6 md:py-6 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
