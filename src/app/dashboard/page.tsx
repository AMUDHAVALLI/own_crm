"use client";

export const dynamic = "force-dynamic";

import * as React from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { CallLogForm } from "@/components/calls/call-log-form";
import { LeadStatusBadge, LEAD_STATUSES } from "@/components/leads/lead-status-badge";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import {
  Skeleton,
  SkeletonCard,
  SkeletonTableRow,
  SkeletonText,
} from "@/components/ui/skeleton";
import {
  Phone,
  Users,
  Clock,
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Upload,
  PhoneCall,
  Sparkles,
} from "lucide-react";

interface DashboardLead {
  id: string;
  name: string;
  company: string | null;
  phone: string | null;
  status: string;
  source: string | null;
  lastCall?: { outcome: string; calledAt: string } | null;
}

interface DashboardFollowUp {
  id: string;
  dueAt: string;
  type: string;
  status: string;
  lead: {
    id: string;
    name: string;
    company: string | null;
    phone: string | null;
  };
}

interface DashboardTask {
  id: string;
  title: string;
  dueDate: string;
  priority: string;
  status: string;
  lead: { id: string; name: string } | null;
}

interface DashboardStatsResponse {
  totalLeads: number;
  todayCalls: number;
  todayConnectedCalls: number;
  pendingFollowUps: number;
  overdueFollowUps: number;
  overdueTasks: number;
  todayTasksCount: number;
  pipelineCounts: Record<string, number>;
  callQueue: DashboardLead[];
  dueFollowUps: DashboardFollowUp[];
  urgentTasks: DashboardTask[];
}

interface StatCardProps {
  title: string;
  value: number | string;
  icon: React.ElementType;
  description: string;
  href: string;
  accent?: "teal" | "sky" | "danger";
}

function StatCard({
  title,
  value,
  icon: Icon,
  description,
  href,
  accent = "teal",
}: StatCardProps) {
  const iconStyles = {
    teal: "bg-primary/12 text-primary",
    sky: "bg-[#0084d1]/12 text-[#0084d1]",
    danger: "bg-rose-500/12 text-rose-600 dark:text-rose-400",
  };

  return (
    <Link href={href} className="group block">
      <Card className="h-full transition-all hover:-translate-y-0.5 hover:border-brand-sky/50 hover:shadow-md">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">
            {title}
          </CardTitle>
          <div className={cn("rounded-lg p-2", iconStyles[accent])}>
            <Icon className="h-4 w-4" />
          </div>
        </CardHeader>
        <CardContent>
          <div className="text-3xl font-bold tracking-tight">{value}</div>
          <p className="mt-1 flex items-center justify-between text-xs text-muted-foreground">
            <span>{description}</span>
            <ArrowRight className="h-3.5 w-3.5 opacity-0 transition-opacity group-hover:opacity-100 text-brand-sky" />
          </p>
        </CardContent>
      </Card>
    </Link>
  );
}

function SkeletonStatCard() {
  return (
    <Card className="h-full">
      <CardHeader className="pb-2">
        <Skeleton width="30%" height="12px" radius="2px" />
      </CardHeader>
      <CardContent>
        <Skeleton width="40%" height="24px" radius="4px" />
        <Skeleton width="100%" height="12px" radius="2px" className="mt-2" />
      </CardContent>
    </Card>
  );
}

export default function DashboardPage() {
  const { data: session } = useSession();
  const { toast } = useToast();
  const [stats, setStats] = React.useState<DashboardStatsResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [activeCallLead, setActiveCallLead] = React.useState<DashboardLead | null>(null);
  const [loggingCall, setLoggingCall] = React.useState(false);

  const loadStats = React.useCallback(async () => {
    try {
      const res = await fetch("/api/dashboard/stats");
      if (res.ok) {
        const data: DashboardStatsResponse = await res.json();
        setStats(data);
      }
    } catch {
      // handled gracefully below
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    fetch("/api/dashboard/stats")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: DashboardStatsResponse | null) => {
        if (!cancelled && data) setStats(data);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    const onRefresh = () => void loadStats();
    window.addEventListener("crm:lead-created", onRefresh);
    return () => {
      cancelled = true;
      window.removeEventListener("crm:lead-created", onRefresh);
    };
  }, [loadStats]);

  const handleLogCall = async (callData: {
    outcome: string;
    notes: string;
    duration: number | null;
    calledAt: Date;
  }) => {
    if (!activeCallLead) return;
    setLoggingCall(true);
    try {
      const res = await fetch("/api/calls", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leadId: activeCallLead.id,
          ...callData,
        }),
      });
      if (res.ok) {
        toast({
          type: "success",
          title: "Call logged",
          description: `Recorded ${callData.outcome.toLowerCase()} for ${activeCallLead.name}.`,
        });
        setActiveCallLead(null);
        await loadStats();
      } else {
        toast({ type: "error", title: "Could not log call" });
      }
    } catch {
      toast({ type: "error", title: "Network error logging call" });
    } finally {
      setLoggingCall(false);
    }
  };

  const handleFollowUpStatus = async (id: string, status: "COMPLETED" | "SKIPPED") => {
    // Optimistic update
    setStats((prev) => {
      if (!prev) return prev;
      const newPending = Math.max(0, prev.pendingFollowUps - 1);
      const newOverdue = Math.max(0, prev.overdueFollowUps - (status === "COMPLETED" ? 1 : 0));
      return { ...prev, pendingFollowUps: newPending, overdueFollowUps: newOverdue };
    });

    try {
      const res = await fetch(`/api/follow-ups/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        await loadStats(); // Revert on failure
      }
    } catch {
      await loadStats(); // Revert on failure
      toast({ type: "error", title: "Failed to update follow-up" });
    }
  };

  const handleToggleTask = async (task: DashboardTask) => {
    const nextStatus = task.status === "DONE" ? "TODO" : "DONE";

    // Optimistic update
    setStats((prev) => {
      if (!prev) return prev;
      if (nextStatus === "DONE") {
        return { ...prev, overdueTasks: Math.max(0, prev.overdueTasks - 1) };
      }
      return prev;
    });

    try {
      const res = await fetch(`/api/tasks/${task.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (!res.ok) {
        await loadStats(); // Revert on failure
      } else {
        toast({ type: "success", title: "Task marked complete" });
      }
    } catch {
      await loadStats(); // Revert on failure
      toast({ type: "error", title: "Failed to update task" });
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        {/* Hero Banner Skeleton */}
        <div className="relative overflow-hidden rounded-2xl border border-border bg-gradient-to-r from-[oklch(60%_.118_184.704)] to-[#0084d1] p-6 text-white shadow-md">
          <SkeletonText lines={3} />
        </div>

        {/* KPI Grid Skeletons */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <SkeletonStatCard key={i} />
          ))}
        </div>

        {/* Pipeline Strip Skeleton */}
        <Card>
          <CardHeader className="pb-3">
            <SkeletonText lines={2} />
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
              {[1, 2, 3, 4, 5, 6, 7].map((i) => (
                <SkeletonCard key={i} />
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Action Queues Skeletons */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Card key={i} className="flex flex-col">
              <CardHeader>
                <SkeletonText lines={2} />
              </CardHeader>
              <CardContent className="space-y-2.5">
                {[1, 2, 3].map((j) => (
                  <SkeletonTableRow key={j} />
                ))}
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  const dailyTarget = 20;
  const callProgress = Math.min(
    Math.round(((stats?.todayCalls ?? 0) / dailyTarget) * 100),
    100
  );

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-border bg-gradient-to-r from-[oklch(60%_.118_184.704)] to-[#0084d1] p-6 text-white shadow-md">
        <div className="relative z-10 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-medium backdrop-blur-xs">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Daily Command Center</span>
            </div>
            <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
              Welcome back{session?.user?.name ? `, ${session.user.name}` : ""}
            </h1>
            <p className="mt-1 text-sm text-white/85">
              {new Date().toLocaleDateString(undefined, {
                weekday: "long",
                month: "long",
                day: "numeric",
              })}{" "}
              • {stats?.todayCalls ?? 0} of {dailyTarget} daily call goal completed ({callProgress}%)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              asChild
              className="bg-white text-slate-900 hover:bg-white/90 shadow-sm"
            >
              <Link href="/dashboard/calls">
                <PhoneCall className="h-4 w-4 text-primary" />
                Start Calling
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              className="border-white/30 bg-white/10 text-white hover:bg-white/20 hover:text-white"
            >
              <Link href="/dashboard/import">
                <Upload className="h-4 w-4" />
                Import CSV
              </Link>
            </Button>
          </div>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Leads"
          value={stats?.totalLeads ?? 0}
          icon={Users}
          description="Active prospects in pipeline"
          href="/dashboard/leads"
          accent="teal"
        />
        <StatCard
          title="Calls Today"
          value={stats?.todayCalls ?? 0}
          icon={Phone}
          description={`${stats?.todayConnectedCalls ?? 0} connected today`}
          href="/dashboard/calls"
          accent="sky"
        />
        <StatCard
          title="Follow-ups Due"
          value={stats?.pendingFollowUps ?? 0}
          icon={Clock}
          description={
            stats?.overdueFollowUps
              ? `${stats.overdueFollowUps} overdue`
              : "Scheduled for today"
          }
          href="/dashboard/follow-ups"
          accent={stats?.overdueFollowUps ? "danger" : "teal"}
        />
        <StatCard
          title="Overdue Tasks"
          value={stats?.overdueTasks ?? 0}
          icon={AlertCircle}
          description={`${stats?.todayTasksCount ?? 0} due today`}
          href="/dashboard/tasks"
          accent={stats?.overdueTasks ? "danger" : "sky"}
        />
      </div>

      {/* Interactive Pipeline Strip */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-base">Pipeline Snapshot</CardTitle>
              <CardDescription>
                Click any stage to filter your leads immediately
              </CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/dashboard/leads">View all leads</Link>
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
            {LEAD_STATUSES.map((stage) => {
              const count = stats?.pipelineCounts?.[stage.value] ?? 0;
              return (
                <Link
                  key={stage.value}
                  href={`/dashboard/leads?status=${stage.value}`}
                  className="group flex flex-col justify-between rounded-xl border border-border bg-background/60 p-3 transition-all hover:border-brand-sky/50 hover:bg-accent/50"
                >
                  <LeadStatusBadge status={stage.value} size="sm" />
                  <div className="mt-2 flex items-baseline justify-between">
                    <span className="text-xl font-bold">{count}</span>
                    <ArrowRight className="h-3.5 w-3.5 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-hover:text-brand-sky" />
                  </div>
                </Link>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Live Action Queues */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Call Queue */}
        <Card className="flex flex-col">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Today's Call Queue</CardTitle>
              <Badge variant="sky">{stats?.callQueue?.length ?? 0} ready</Badge>
            </div>
            <CardDescription>Next prioritized leads to dial</CardDescription>
          </CardHeader>
          <CardContent className="flex-1 space-y-2.5">
            {!stats?.callQueue || stats.callQueue.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                No calls queued right now. Import leads or add one to start calling.
              </div>
            ) : (
              stats.callQueue.map((lead) => (
                <div
                  key={lead.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-border bg-background/70 p-3 transition-colors hover:border-brand-sky/40"
                >
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/dashboard/leads/${lead.id}`}
                      className="block truncate text-sm font-semibold hover:text-brand-sky"
                    >
                      {lead.name}
                    </Link>
                    <p className="truncate text-xs text-muted-foreground">
                      {lead.company || "No company"}
                      {lead.phone ? ` • ${lead.phone}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {lead.phone && (
                      <Button size="sm" variant="outline" asChild>
                        <a href={`tel:${lead.phone}`} aria-label={`Call ${lead.name}`}>
                          <Phone className="h-3.5 w-3.5" />
                        </a>
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="default"
                      onClick={() => setActiveCallLead(lead)}
                    >
                      Log
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
          <CardFooter className="border-t border-border/60 pt-4">
            <Button variant="outline" className="w-full" asChild>
              <Link href="/dashboard/calls">Open Power Dialer</Link>
            </Button>
          </CardFooter>
        </Card>

        {/* Follow-ups Due Today */}
        <Card className="flex flex-col">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Follow-ups Due</CardTitle>
              <Badge variant={stats?.overdueFollowUps ? "destructive" : "success"}>
                {stats?.dueFollowUps?.length ?? 0} due
              </Badge>
            </div>
            <CardDescription>Complete or skip right from here</CardDescription>
          </CardHeader>
          <CardContent className="flex-1 space-y-2.5">
            {!stats?.dueFollowUps || stats.dueFollowUps.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                No follow-ups due today. You&apos;re caught up!
              </div>
            ) : (
              stats.dueFollowUps.map((fu) => {
                const isOverdue = new Date(fu.dueAt) < new Date();
                return (
                  <div
                    key={fu.id}
                    className={cn(
                      "flex items-center justify-between gap-2 rounded-xl border p-3",
                      isOverdue
                        ? "border-rose-300 bg-rose-50/70 dark:border-rose-900 dark:bg-rose-950/30"
                        : "border-border bg-background/70"
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <Badge variant="outline" className="text-[10px]">
                          {fu.type}
                        </Badge>
                        <Link
                          href={`/dashboard/leads/${fu.lead.id}`}
                          className="truncate text-sm font-semibold hover:text-brand-sky"
                        >
                          {fu.lead.name}
                        </Link>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Due {new Date(fu.dueAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        size="sm"
                        variant="default"
                        onClick={() => handleFollowUpStatus(fu.id, "COMPLETED")}
                      >
                        Done
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleFollowUpStatus(fu.id, "SKIPPED")}
                      >
                        Skip
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
          <CardFooter className="border-t border-border/60 pt-4">
            <Button variant="outline" className="w-full" asChild>
              <Link href="/dashboard/follow-ups">Manage Follow-ups</Link>
            </Button>
          </CardFooter>
        </Card>

        {/* Overdue & Today Tasks */}
        <Card className="flex flex-col">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Tasks Requiring Attention</CardTitle>
              <Badge variant={stats?.overdueTasks ? "destructive" : "secondary"}>
                {stats?.urgentTasks?.length ?? 0} open
              </Badge>
            </div>
            <CardDescription>Check off tasks as you finish them</CardDescription>
          </CardHeader>
          <CardContent className="flex-1 space-y-2.5">
            {!stats?.urgentTasks || stats.urgentTasks.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                <CheckCircle2 className="mx-auto mb-2 h-6 w-6 text-primary" />
                All caught up on tasks!
              </div>
            ) : (
              stats.urgentTasks.map((task) => {
                const isOverdue = new Date(task.dueDate) < new Date();
                return (
                  <label
                    key={task.id}
                    className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-background/70 p-3 hover:border-brand-sky/40 transition-colors"
                  >
                    <input
                      type="checkbox"
                      checked={task.status === "DONE"}
                      onChange={() => handleToggleTask(task)}
                      className="mt-0.5 h-4 w-4 rounded border-input accent-primary cursor-pointer"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{task.title}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {task.priority}
                        {task.lead ? ` • ${task.lead.name}` : ""}
                        {isOverdue ? " • Overdue" : ""}
                      </p>
                    </div>
                  </label>
                );
              })
            )}
          </CardContent>
          <CardFooter className="border-t border-border/60 pt-4">
            <Button variant="outline" className="w-full" asChild>
              <Link href="/dashboard/tasks">View All Tasks</Link>
            </Button>
          </CardFooter>
        </Card>
      </div>

      {/* Inline Call Log Modal */}
      <Modal
        open={Boolean(activeCallLead)}
        onClose={() => setActiveCallLead(null)}
        title={activeCallLead ? `Log Call — ${activeCallLead.name}` : "Log Call"}
        description={activeCallLead?.company || undefined}
      >
        {activeCallLead && (
          <CallLogForm
            lead={activeCallLead}
            onSubmit={handleLogCall}
            loading={loggingCall}
          />
        )}
      </Modal>
    </div>
  );
}
