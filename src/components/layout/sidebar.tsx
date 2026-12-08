"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard,
  Phone,
  CheckCircle,
  Users,
  BarChart3,
  Clock,
  Link2,
  LogOut,
  Settings,
  Plus,
  Upload,
  Sparkles,
  X,
  Mail,
  Zap,
  GitBranch,
  FileText,
  FolderKanban,
  ShieldCheck,
} from "lucide-react";

const navigation = [
  { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { name: "Leads", href: "/dashboard/leads", icon: Users },
  { name: "Call Queue", href: "/dashboard/calls", icon: Phone },
  { name: "Follow-ups", href: "/dashboard/follow-ups", icon: Clock },
  { name: "LinkedIn", href: "/dashboard/linkedin", icon: Link2 },
  { name: "Tasks", href: "/dashboard/tasks", icon: CheckCircle },
  { name: "Import CSV", href: "/dashboard/import", icon: Upload },
  { name: "Reports", href: "/dashboard/reports", icon: BarChart3 },
  { name: "Email", href: "/dashboard/emails", icon: Mail },
  { name: "Automations", href: "/dashboard/automations", icon: Zap },
  { name: "Sequences", href: "/dashboard/sequences", icon: GitBranch },
  { name: "AI Assistant", href: "/dashboard/ai", icon: Sparkles },
  { name: "Proposals", href: "/dashboard/proposals", icon: FileText },
  { name: "Projects", href: "/dashboard/projects", icon: FolderKanban },
  { name: "Security & Audit", href: "/dashboard/security", icon: ShieldCheck },
];

interface SidebarProps {
  open?: boolean;
  onClose?: () => void;
  onQuickAddLead?: () => void;
}

export function Sidebar({ open = false, onClose, onQuickAddLead }: SidebarProps) {
  const pathname = usePathname();

  const handleSignOut = () => {
    signOut({ callbackUrl: "/auth/signin" });
  };

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/50 backdrop-blur-xs lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={cn(
          "fixed left-0 top-0 z-40 flex h-screen w-64 flex-col border-r border-border bg-card transition-transform duration-200 lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full"
        )}
      >
        {/* Brand Header */}
        <div className="flex h-16 items-center justify-between border-b border-border px-5">
          <Link
            href="/dashboard"
            onClick={onClose}
            className="flex items-center gap-2.5"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-[oklch(60%_.118_184.704)] to-[#0084d1] text-white shadow-sm">
              <Sparkles className="h-4 w-4" />
            </div>
            <div className="flex flex-col">
              <span className="text-base font-bold tracking-tight text-foreground">
                PulseCRM
              </span>
              <span className="text-[10px] font-medium uppercase tracking-wider text-brand-sky">
                Outbound Sales
              </span>
            </div>
          </Link>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close sidebar"
              className="rounded-lg p-1.5 text-muted-foreground hover:bg-accent hover:text-accent-foreground lg:hidden cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Quick Add CTA */}
        <div className="p-4 pb-2">
          <QuickAddButton
            onClick={() => {
              onClose?.();
              onQuickAddLead?.();
            }}
          />
        </div>

        {/* Main Navigation */}
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2">
          {navigation.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.href === "/dashboard"
                ? pathname === "/dashboard"
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.name}
                href={item.href}
                onClick={onClose}
                className={cn(
                  "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all",
                  isActive
                    ? "bg-gradient-to-r from-[oklch(60%_.118_184.704)] to-[#0084d1] text-white shadow-sm"
                    : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                )}
              >
                <Icon
                  className={cn(
                    "h-4 w-4 shrink-0 transition-transform group-hover:scale-105",
                    isActive ? "text-white" : "text-muted-foreground group-hover:text-brand-sky"
                  )}
                />
                <span>{item.name}</span>
              </Link>
            );
          })}
        </nav>

        {/* Footer Actions */}
        <div className="border-t border-border p-3 space-y-1">
          <Link
            href="/dashboard/settings"
            onClick={onClose}
            className={cn(
              "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
              pathname.startsWith("/dashboard/settings")
                ? "bg-secondary text-secondary-foreground"
                : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
            )}
          >
            <Settings className="h-4 w-4" />
            <span>Settings</span>
          </Link>
          <button
            type="button"
            onClick={handleSignOut}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>
    </>
  );
}

export function QuickAddButton({ onClick }: { onClick?: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[oklch(60%_.118_184.704)] to-[#0084d1] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:brightness-105 active:scale-[0.98] cursor-pointer"
    >
      <Plus className="h-4 w-4" />
      <span>Quick Add Lead</span>
    </button>
  );
}
