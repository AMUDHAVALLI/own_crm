"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import {
  Bell,
  ChevronDown,
  Menu,
  Moon,
  Search,
  Settings,
  Sun,
  LogOut,
  Clock,
  AlertCircle,
  Users,
  CheckCircle2,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useTheme } from "@/app/providers";
import { cn } from "@/lib/utils";

interface SearchResult {
  leads: Array<{
    id: string;
    name: string;
    company: string | null;
    status: string;
    phone: string | null;
  }>;
  tasks: Array<{
    id: string;
    title: string;
    status: string;
    priority: string;
  }>;
}

interface TopbarProps {
  onOpenSidebar?: () => void;
  onSignOut?: () => void;
}

export function Topbar({ onOpenSidebar, onSignOut }: TopbarProps) {
  const { data: session } = useSession();
  const { theme, toggleTheme } = useTheme();
  const router = useRouter();

  const [query, setQuery] = React.useState("");
  const [results, setResults] = React.useState<SearchResult | null>(null);
  const [searching, setSearching] = React.useState(false);
  const [searchOpen, setSearchOpen] = React.useState(false);

  const [notifOpen, setNotifOpen] = React.useState(false);
  const [profileOpen, setProfileOpen] = React.useState(false);
  const [counts, setCounts] = React.useState({
    overdueTasks: 0,
    overdueFollowUps: 0,
    pendingFollowUps: 0,
  });

  const searchRef = React.useRef<HTMLInputElement>(null);
  const searchContainerRef = React.useRef<HTMLDivElement>(null);
  const notifContainerRef = React.useRef<HTMLDivElement>(null);
  const profileContainerRef = React.useRef<HTMLDivElement>(null);

  // Keyboard shortcut Ctrl+K / Cmd+K for search
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Close popovers on outside click
  React.useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (searchContainerRef.current && !searchContainerRef.current.contains(target)) {
        setSearchOpen(false);
      }
      if (notifContainerRef.current && !notifContainerRef.current.contains(target)) {
        setNotifOpen(false);
      }
      if (profileContainerRef.current && !profileContainerRef.current.contains(target)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  // Load notification counts
  React.useEffect(() => {
    let active = true;
    fetch("/api/dashboard/stats")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) {
          setCounts({
            overdueTasks: data.overdueTasks ?? 0,
            overdueFollowUps: data.overdueFollowUps ?? 0,
            pendingFollowUps: data.pendingFollowUps ?? 0,
          });
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Debounced search
  React.useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`);
        if (res.ok && !cancelled) {
          const data: SearchResult = await res.json();
          setResults(data);
          setSearchOpen(true);
        }
      } catch {
        // ignore transient search errors
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const totalAlerts = counts.overdueTasks + counts.overdueFollowUps;
  const userInitials = (session?.user?.name || session?.user?.email || "U")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  const handleLogout = () => {
    if (onSignOut) onSignOut();
    signOut({ callbackUrl: "/auth/signin" });
  };

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-border bg-card/85 px-4 backdrop-blur-md sm:px-6">
      <div className="flex flex-1 items-center gap-3">
        <button
          type="button"
          onClick={onOpenSidebar}
          aria-label="Open navigation menu"
          className="rounded-lg p-2 text-muted-foreground hover:bg-accent hover:text-accent-foreground lg:hidden cursor-pointer"
        >
          <Menu className="h-5 w-5" />
        </button>

        {/* Global Search */}
        <div ref={searchContainerRef} className="relative w-full max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            ref={searchRef}
            type="search"
            value={query}
            onFocus={() => {
              if (results) setSearchOpen(true);
            }}
            onChange={(e) => {
              const val = e.target.value;
              setQuery(val);
              if (val.trim().length < 2) {
                setResults(null);
                setSearching(false);
              }
            }}
            placeholder="Search leads, companies, tasks... (Ctrl+K)"
            className="h-9 bg-background/70 pl-9 pr-3 text-sm"
          />

          {searchOpen && query.trim().length >= 2 && (
            <div className="absolute left-0 right-0 top-11 z-50 rounded-xl border border-border bg-card p-2 shadow-xl">
              {searching ? (
                <p className="px-3 py-2 text-xs text-muted-foreground">
                  Searching workspace...
                </p>
              ) : !results ||
                (results.leads.length === 0 && results.tasks.length === 0) ? (
                <p className="px-3 py-2 text-xs text-muted-foreground">
                  No matching leads or tasks found.
                </p>
              ) : (
                <div className="max-h-80 space-y-2 overflow-y-auto">
                  {results.leads.length > 0 && (
                    <div>
                      <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Leads
                      </p>
                      {results.leads.map((lead) => (
                        <button
                          key={lead.id}
                          type="button"
                          onClick={() => {
                            setSearchOpen(false);
                            setQuery("");
                            router.push(`/dashboard/leads/${lead.id}`);
                          }}
                          className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-sm hover:bg-accent transition-colors cursor-pointer"
                        >
                          <span className="flex items-center gap-2 truncate">
                            <Users className="h-3.5 w-3.5 text-primary shrink-0" />
                            <span className="font-medium truncate">{lead.name}</span>
                            {lead.company && (
                              <span className="text-xs text-muted-foreground truncate">
                                • {lead.company}
                              </span>
                            )}
                          </span>
                          <Badge variant="secondary" className="text-[10px]">
                            {lead.status}
                          </Badge>
                        </button>
                      ))}
                    </div>
                  )}

                  {results.tasks.length > 0 && (
                    <div>
                      <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Tasks
                      </p>
                      {results.tasks.map((task) => (
                        <button
                          key={task.id}
                          type="button"
                          onClick={() => {
                            setSearchOpen(false);
                            setQuery("");
                            router.push("/dashboard/tasks");
                          }}
                          className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-sm hover:bg-accent transition-colors cursor-pointer"
                        >
                          <span className="flex items-center gap-2 truncate">
                            <CheckCircle2 className="h-3.5 w-3.5 text-[#0084d1] shrink-0" />
                            <span className="truncate">{task.title}</span>
                          </span>
                          <Badge variant="outline" className="text-[10px]">
                            {task.priority}
                          </Badge>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
          className="rounded-lg p-2 text-muted-foreground hover:bg-accent hover:text-accent-foreground transition-colors cursor-pointer"
        >
          {theme === "dark" ? (
            <Sun className="h-4 w-4 text-amber-400" />
          ) : (
            <Moon className="h-4 w-4" />
          )}
        </button>

        {/* Notifications Popover */}
        <div ref={notifContainerRef} className="relative">
          <button
            type="button"
            onClick={() => setNotifOpen((p) => !p)}
            className="relative rounded-lg p-2 text-muted-foreground hover:bg-accent hover:text-accent-foreground transition-colors cursor-pointer"
            aria-label="Notifications"
          >
            <Bell className="h-4 w-4" />
            {totalAlerts > 0 && (
              <span className="absolute right-1.5 top-1.5 flex h-2 w-2 rounded-full bg-destructive ring-2 ring-card" />
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 top-11 z-50 w-72 rounded-xl border border-border bg-card p-3 shadow-xl">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm font-semibold">Reminders</span>
                <Badge variant={totalAlerts > 0 ? "destructive" : "success"}>
                  {totalAlerts > 0 ? `${totalAlerts} due` : "All caught up"}
                </Badge>
              </div>
              <div className="space-y-2 text-sm">
                <Link
                  href="/dashboard/follow-ups"
                  onClick={() => setNotifOpen(false)}
                  className="flex items-center justify-between rounded-lg border border-border bg-background/70 p-2.5 hover:border-brand-sky/50 transition-colors"
                >
                  <span className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-[#0084d1]" />
                    <span>Follow-ups due</span>
                  </span>
                  <span className="font-semibold text-foreground">
                    {counts.pendingFollowUps}
                  </span>
                </Link>
                <Link
                  href="/dashboard/tasks"
                  onClick={() => setNotifOpen(false)}
                  className="flex items-center justify-between rounded-lg border border-border bg-background/70 p-2.5 hover:border-brand-sky/50 transition-colors"
                >
                  <span className="flex items-center gap-2">
                    <AlertCircle
                      className={cn(
                        "h-4 w-4",
                        counts.overdueTasks > 0
                          ? "text-destructive"
                          : "text-primary"
                      )}
                    />
                    <span>Overdue tasks</span>
                  </span>
                  <span className="font-semibold text-foreground">
                    {counts.overdueTasks}
                  </span>
                </Link>
              </div>
            </div>
          )}
        </div>

        {/* Profile Dropdown */}
        <div ref={profileContainerRef} className="relative">
          <button
            type="button"
            onClick={() => setProfileOpen((p) => !p)}
            className="flex items-center gap-2 rounded-xl border border-border bg-background/70 px-2.5 py-1.5 text-sm font-medium text-foreground hover:border-brand-sky/40 hover:bg-accent/50 transition-colors cursor-pointer"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-[oklch(60%_.118_184.704)] to-[#0084d1] text-[11px] font-bold text-white">
              {userInitials}
            </span>
            <span className="hidden sm:inline max-w-[120px] truncate">
              {session?.user?.name || session?.user?.email || "Account"}
            </span>
            <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
          </button>

          {profileOpen && (
            <div className="absolute right-0 top-11 z-50 w-56 rounded-xl border border-border bg-card p-2 shadow-xl">
              <div className="border-b border-border px-2.5 py-2">
                <p className="truncate text-sm font-semibold">
                  {session?.user?.name || "CRM User"}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {session?.user?.email}
                </p>
                <Badge variant="secondary" className="mt-1.5 text-[10px]">
                  {session?.user?.role || "USER"}
                </Badge>
              </div>
              <div className="mt-1 space-y-1">
                <Link
                  href="/dashboard/settings"
                  onClick={() => setProfileOpen(false)}
                  className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-foreground hover:bg-accent transition-colors"
                >
                  <Settings className="h-4 w-4 text-muted-foreground" />
                  <span>Settings</span>
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Sign out</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
