"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  Phone,
  Clock,
  Plus,
  Link2,
  Users,
  RefreshCw,
  SkipForward,
  Play,
  Pause,
  RotateCcw,
  Copy,
  UserCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { CallLogForm } from "@/components/calls/call-log-form";
import {
  CallQueueItem,
  CallStatsCard,
  QuickActionButton,
  CALL_SCRIPTS,
} from "@/components/calls/call-queue";
import { LeadStatusBadge } from "@/components/leads/lead-status-badge";
import { useToast } from "@/components/ui/toast";
import { cn, formatDuration } from "@/lib/utils";
import { Skeleton, SkeletonCard, SkeletonTableRow, SkeletonText } from "@/components/ui/skeleton";

interface LeadForCall {
  id: string;
  name: string;
  company: string | null;
  title: string | null;
  phone: string | null;
  email: string | null;
  linkedinUrl: string | null;
  source: string | null;
  status: string;
  lastCall?: {
    outcome: string;
    calledAt: string;
  } | null;
}

interface RecentCall {
  id: string;
  outcome: string;
  notes: string | null;
  duration: number | null;
  calledAt: string;
  lead: {
    id: string;
    name: string;
    company: string | null;
  };
}

interface QueueResponse {
  lead: LeadForCall | null;
  queue: LeadForCall[];
  queueTotal: number;
  recentCalls: RecentCall[];
  message?: string;
  stats: {
    todayCalls: number;
    totalCalls: number;
    connectedCalls: number;
  };
}

export default function CallsPage() {
  const router = useRouter();
  const { data: session } = useSession();
  const { toast } = useToast();

  const [queue, setQueue] = React.useState<LeadForCall[]>([]);
  const [queueTotal, setQueueTotal] = React.useState(0);
  const [recentCalls, setRecentCalls] = React.useState<RecentCall[]>([]);
  const [activeLead, setActiveLead] = React.useState<LeadForCall | null>(null);
  const [skipIds, setSkipIds] = React.useState<string[]>([]);
  const [queueStats, setQueueStats] = React.useState<{
    todayCalls: number;
    totalCalls: number;
    connectedCalls: number;
  } | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [showLogForm, setShowLogForm] = React.useState(true);
  const [callLogLoading, setCallLogLoading] = React.useState(false);
  const [selectedScript, setSelectedScript] = React.useState<string>("cold-intro");

  // Live Call Stopwatch
  const [timerRunning, setTimerRunning] = React.useState(false);
  const [elapsedSeconds, setElapsedSeconds] = React.useState(0);

  React.useEffect(() => {
    if (!timerRunning) return;
    const interval = setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [timerRunning]);

  const fetchQueue = React.useCallback(
    async (skipped: string[] = skipIds) => {
      try {
        const params = new URLSearchParams();
        if (skipped.length > 0) params.set("skipIds", skipped.join(","));

        const res = await fetch(`/api/calls/queue?${params.toString()}`);
        if (!res.ok) return;
        const data: QueueResponse = await res.json();
        setQueue(data.queue || []);
        setQueueTotal(data.queueTotal || 0);
        setRecentCalls(data.recentCalls || []);
        setActiveLead(data.lead || null);
        setQueueStats(data.stats);
      } catch {
        toast({ type: "error", title: "Failed to load call queue" });
      } finally {
        setLoading(false);
      }
    },
    [skipIds, toast]
  );

  // Single fetch effect - the fetchQueue callback above handles all data loading
  // This effect is intentionally minimal; fetchQueue handles the actual API call

  const handleCallLogged = async (callData: {
    outcome: string;
    notes: string;
    duration: number | null;
    calledAt: Date;
  }) => {
    if (!activeLead) return;

    setCallLogLoading(true);
    setTimerRunning(false);
    try {
      const res = await fetch("/api/calls", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leadId: activeLead.id,
          outcome: callData.outcome,
          notes: callData.notes,
          duration: callData.duration ?? (elapsedSeconds > 0 ? elapsedSeconds : null),
          calledAt: callData.calledAt,
        }),
      });

      const data = await res.json();
      if (res.ok) {
        toast({
          type: "success",
          title: "Call logged",
          description:
            data.createdFollowUpsCount > 0
              ? `Saved outcome & auto-scheduled ${data.createdFollowUpsCount} follow-up(s).`
              : `Saved ${callData.outcome.toLowerCase()} for ${activeLead.name}.`,
        });
        setElapsedSeconds(0);
        await fetchQueue();
      } else {
        toast({
          type: "error",
          title: "Failed to log call",
          description: data.error || "Please try again.",
        });
      }
    } catch {
      toast({ type: "error", title: "Network error logging call" });
    } finally {
      setCallLogLoading(false);
    }
  };

  const handleSkipLead = () => {
    if (!activeLead) return;
    const nextSkipped = [...skipIds, activeLead.id];
    setSkipIds(nextSkipped);
    setElapsedSeconds(0);
    setTimerRunning(false);
    void fetchQueue(nextSkipped);
  };

  const handleResetSkipped = () => {
    setSkipIds([]);
    void fetchQueue([]);
  };

  const getInterpolatedScript = () => {
    const script = CALL_SCRIPTS.find((s) => s.id === selectedScript);
    if (!script || !activeLead) return "";
    const firstName = activeLead.name.split(" ")[0] || activeLead.name;
    const repName = session?.user?.name || "your rep";
    const lastContact = activeLead.lastCall
      ? new Date(activeLead.lastCall.calledAt).toLocaleDateString()
      : "recently";

    return script.script
      .replaceAll("{firstName}", firstName)
      .replaceAll("{repName}", repName)
      .replaceAll("{company}", "our team")
      .replaceAll("{leadCompany}", activeLead.company || "your team")
      .replaceAll("{lastContact}", lastContact)
      .replaceAll("{phoneNumber}", activeLead.phone || "");
  };

  const connectRate =
    queueStats && queueStats.todayCalls > 0
      ? Math.round((queueStats.connectedCalls / queueStats.todayCalls) * 100)
      : 0;

  if (loading) {
    return (
      <div className="space-y-6">
        <SkeletonCard className="h-20" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <SkeletonCard className="h-64" />
          </div>
          <div className="lg:col-span-5">
            <SkeletonCard className="h-40" />
            <SkeletonCard className="h-64 mt-6" />
          </div>
        </div>
        {recentCalls.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Recent Calls</CardTitle>
            </CardHeader>
            <CardContent>
              {[1, 2, 3].map((i) => (
                <SkeletonTableRow key={i} />
              ))}
            </CardContent>
          </Card>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Power Dialer &amp; Call Queue</h1>
          <p className="text-sm text-muted-foreground">
            Work through prioritized outbound calls with live timer and scripts
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {skipIds.length > 0 && (
            <Button variant="outline" size="sm" onClick={handleResetSkipped}>
              Restore {skipIds.length} skipped
            </Button>
          )}
          <Button variant="outline" onClick={() => void fetchQueue()}>
            <RefreshCw className="h-4 w-4" />
            Refresh Queue
          </Button>
        </div>
      </div>

      {/* Daily Progress */}
      <Card>
        <CardContent className="p-5">
          <CallStatsCard
            todayCalls={queueStats?.todayCalls ?? 0}
            targetCalls={20}
            connectRate={connectRate}
          />
        </CardContent>
      </Card>

      {activeLead ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Active Lead Card & Scripts */}
          <div className="space-y-6 lg:col-span-7">
            <Card className="overflow-hidden">
              <div className="h-1 w-full bg-gradient-to-r from-[oklch(60%_.118_184.704)] to-[#0084d1]" />
              <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle className="text-xl">{activeLead.name}</CardTitle>
                    <LeadStatusBadge status={activeLead.status} />
                  </div>
                  <CardDescription className="mt-1">
                    {activeLead.company || "No company"}
                    {activeLead.title ? ` • ${activeLead.title}` : ""}
                  </CardDescription>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {activeLead.phone && (
                    <Button
                      variant="gradient"
                      onClick={() => {
                        setTimerRunning(true);
                        window.location.href = `tel:${activeLead.phone}`;
                      }}
                    >
                      <Phone className="h-4 w-4" />
                      Dial Now
                    </Button>
                  )}
                  <Button variant="outline" onClick={handleSkipLead}>
                    <SkipForward className="h-4 w-4" />
                    Skip
                  </Button>
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                {/* Live Call Stopwatch */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-secondary/40 p-3.5">
                  <div className="flex items-center gap-3">
                    <Clock className="h-5 w-5 text-brand-sky" />
                    <div>
                      <p className="text-xs font-medium text-muted-foreground">
                        Call Timer
                      </p>
                      <p className="font-mono text-lg font-bold tracking-wider">
                        {formatDuration(elapsedSeconds)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant={timerRunning ? "outline" : "sky"}
                      onClick={() => setTimerRunning((r) => !r)}
                    >
                      {timerRunning ? (
                        <>
                          <Pause className="h-3.5 w-3.5" />
                          Pause
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5" />
                          Start
                        </>
                      )}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setTimerRunning(false);
                        setElapsedSeconds(0);
                      }}
                      aria-label="Reset timer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                {/* Contact Info */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="flex items-center justify-between rounded-xl border border-border bg-background/70 p-3">
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Phone
                      </p>
                      <p className="truncate text-sm font-medium">
                        {activeLead.phone ? (
                          <a
                            href={`tel:${activeLead.phone}`}
                            className="text-brand-sky hover:underline"
                          >
                            {activeLead.phone}
                          </a>
                        ) : (
                          <span className="text-muted-foreground">No phone number</span>
                        )}
                      </p>
                    </div>
                    {activeLead.phone && (
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => {
                          void navigator.clipboard.writeText(activeLead.phone!);
                          toast({ type: "info", title: "Phone number copied" });
                        }}
                        aria-label="Copy phone number"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>

                  <div className="rounded-xl border border-border bg-background/70 p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Source
                    </p>
                    <p className="text-sm font-medium">{activeLead.source || "—"}</p>
                  </div>
                </div>

                {activeLead.lastCall && (
                  <div className="rounded-xl border border-border bg-muted/40 p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Previous Call
                    </p>
                    <div className="mt-1 flex items-center gap-2 text-sm">
                      <Badge variant="outline">
                        {activeLead.lastCall.outcome.replace(/_/g, " ")}
                      </Badge>
                      <span className="text-xs text-muted-foreground">
                        on {new Date(activeLead.lastCall.calledAt).toLocaleString()}
                      </span>
                    </div>
                  </div>
                )}

                {/* Call Scripts */}
                <div className="border-t border-border pt-4">
                  <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Interactive Call Scripts
                  </p>
                  <div className="flex gap-2 overflow-x-auto pb-2">
                    {CALL_SCRIPTS.map((script) => (
                      <button
                        key={script.id}
                        type="button"
                        onClick={() => setSelectedScript(script.id)}
                        className={cn(
                          "rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer",
                          selectedScript === script.id
                            ? "border-transparent bg-primary text-primary-foreground"
                            : "border-border bg-background text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {script.title}
                      </button>
                    ))}
                  </div>
                  <div className="mt-2 whitespace-pre-line rounded-xl border border-border bg-background/80 p-3.5 text-sm leading-relaxed text-foreground">
                    {getInterpolatedScript()}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <QuickActionButton
                    icon={UserCheck}
                    label="Open Lead Profile"
                    onClick={() => router.push(`/dashboard/leads/${activeLead.id}`)}
                  />
                  <QuickActionButton
                    icon={Link2}
                    label="Open LinkedIn"
                    onClick={() => {
                      const target =
                        activeLead.linkedinUrl ||
                        `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(
                          `${activeLead.name} ${activeLead.company || ""}`
                        )}`;
                      window.open(target, "_blank", "noopener,noreferrer");
                    }}
                  />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Right Panel: Log Form + Upcoming Queue */}
          <div className="space-y-6 lg:col-span-5">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-3">
                <div>
                  <CardTitle className="text-base">Log Call Outcome</CardTitle>
                  <CardDescription>
                    Updates lead status &amp; triggers follow-up rules
                  </CardDescription>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setShowLogForm((v) => !v)}
                >
                  {showLogForm ? "Hide" : "Show"}
                </Button>
              </CardHeader>
              {showLogForm && (
                <CardContent>
                  <CallLogForm
                    key={activeLead.id}
                    lead={activeLead}
                    initialDuration={elapsedSeconds}
                    onSubmit={handleCallLogged}
                    loading={callLogLoading}
                  />
                </CardContent>
              )}
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">Up Next in Queue</CardTitle>
                  <Badge variant="secondary">{queueTotal} waiting</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-2.5 max-h-80 overflow-y-auto">
                {queue.map((item) => (
                  <CallQueueItem
                    key={item.id}
                    lead={item}
                    active={item.id === activeLead.id}
                    onSelect={(leadId) => {
                      const found = queue.find((q) => q.id === leadId);
                      if (found) {
                        setActiveLead(found);
                        setElapsedSeconds(0);
                        setTimerRunning(false);
                      }
                    }}
                    onCall={(leadId) => {
                      const found = queue.find((q) => q.id === leadId);
                      if (found) {
                        setActiveLead(found);
                        setShowLogForm(true);
                      }
                    }}
                  />
                ))}
              </CardContent>
            </Card>
          </div>
        </div>
      ) : (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-16 text-center">
            <Clock className="mb-4 h-12 w-12 text-primary" />
            <h2 className="text-xl font-semibold">No leads in your call queue</h2>
            <p className="mt-2 max-w-md text-sm text-muted-foreground">
              You&apos;re all caught up! Import new leads or browse your pipeline to add more prospects.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <Button variant="gradient" asChild>
                <Link href="/dashboard/import">
                  <Plus className="h-4 w-4" />
                  Import Leads
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/dashboard/leads">
                  <Users className="h-4 w-4" />
                  Browse Leads
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Recent Call History */}
      {recentCalls.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recent Calls</CardTitle>
            <CardDescription>Your latest logged conversations</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="divide-y divide-border/60">
              {recentCalls.map((call) => (
                <div
                  key={call.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/dashboard/leads/${call.lead.id}`}
                      className="font-semibold hover:text-brand-sky"
                    >
                      {call.lead.name}
                    </Link>
                    <span className="text-muted-foreground">
                      {call.lead.company ? ` • ${call.lead.company}` : ""}
                    </span>
                    {call.notes && (
                      <p className="truncate text-xs text-muted-foreground">
                        {call.notes}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge variant="outline">
                      {call.outcome.replace(/_/g, " ")}
                    </Badge>
                    {call.duration !== null && (
                      <span className="font-mono text-xs text-muted-foreground">
                        {formatDuration(call.duration)}
                      </span>
                    )}
                    <time className="text-xs text-muted-foreground">
                      {new Date(call.calledAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </time>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
