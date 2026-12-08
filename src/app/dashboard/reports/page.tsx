"use client";

import * as React from "react";
import { useSession } from "next-auth/react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
} from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { Download } from "lucide-react";
import { cn, toLocalDateString } from "@/lib/utils";

interface ReportsData {
  period: { startDate: string; endDate: string };
  activity: {
    totalCalls: number;
    connectedCalls: number;
    connectRate: number;
    totalLeads: number;
    wonLeads: number;
    lostLeads: number;
    meetingsBooked: number;
    winRate: number;
  };
  funnel: {
    new: number;
    contacted: number;
    interested: number;
    meeting: number;
    proposal: number;
    won: number;
    lost: number;
  };
  linkedIn: {
    requestsSent: number;
    accepted: number;
    replied: number;
    acceptanceRate: number;
    replyRate: number;
  };
  sources: Array<{
    source: string;
    totalLeads: number;
    converted: number;
    conversionRate: number;
  }>;
  dailyActivity: Array<{ date: string; calls: number; connected: number }>;
  followUps: { pending: number; completed: number; overdue: number };
  tasks: { pending: number; completed: number; overdue: number };
}

interface StatCardProps {
  title: string;
  value: number | string;
  subtitle: string;
  trend?: string;
  variant?: "teal" | "sky" | "success" | "warning";
}

function StatCard({
  title,
  value,
  subtitle,
  trend,
  variant = "teal",
}: StatCardProps) {
  const colorClasses: Record<NonNullable<StatCardProps["variant"]>, string> = {
    teal: "text-primary",
    sky: "text-[#0084d1]",
    success: "text-emerald-600 dark:text-emerald-400",
    warning: "text-amber-600 dark:text-amber-400",
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          {title}
        </CardTitle>
        {trend && (
          <span className={cn("text-xs font-semibold", colorClasses[variant])}>
            {trend}
          </span>
        )}
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold">{value}</div>
        <p className="mt-1 text-xs text-muted-foreground">{subtitle}</p>
      </CardContent>
    </Card>
  );
}

const FUNNEL_COLORS = [
  "#0084d1", // New - Sky Blue
  "#06b6d4", // Contacted - Cyan
  "#0d9488", // Interested - Teal
  "#2563eb", // Meeting - Blue
  "#0284c7", // Proposal - Deep Sky
  "#10b981", // Won - Emerald
  "#f43f5e", // Lost - Rose
];

export default function ReportsPage() {
  const { data: session } = useSession();
  const { toast } = useToast();
  const isAdmin = session?.user?.role === "ADMIN";

  const [data, setData] = React.useState<ReportsData | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [exporting, setExporting] = React.useState(false);
  const [scope, setScope] = React.useState<"mine" | "team">("mine");
  const [dateRange, setDateRange] = React.useState<{ start: string; end: string }>(
    () => {
      const end = new Date();
      const start = new Date();
      start.setDate(end.getDate() - 29);
      return {
        start: toLocalDateString(start),
        end: toLocalDateString(end),
      };
    }
  );

  const fetchReports = React.useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (dateRange.start) params.set("startDate", dateRange.start);
      if (dateRange.end) params.set("endDate", dateRange.end);
      if (isAdmin) params.set("scope", scope);

      const res = await fetch(`/api/reports?${params.toString()}`);
      if (!res.ok) return;
      const result: ReportsData = await res.json();
      setData(result);
    } catch {
      toast({ type: "error", title: "Failed to load reports" });
    } finally {
      setLoading(false);
    }
  }, [dateRange.start, dateRange.end, isAdmin, scope, toast]);

  React.useEffect(() => {
    void fetchReports();
  }, [fetchReports]);

  const applyPreset = (days: number) => {
    setLoading(true);
    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - (days - 1));
    setDateRange({
      start: toLocalDateString(start),
      end: toLocalDateString(end),
    });
  };

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const res = await fetch("/api/export?format=csv&model=leads");
      if (!res.ok) {
        toast({ type: "error", title: "Export failed" });
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `crm_leads_report_${toLocalDateString(new Date())}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toast({ type: "success", title: "CSV report downloaded" });
    } catch {
      toast({ type: "error", title: "Failed to download CSV" });
    } finally {
      setExporting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-[400px] items-center justify-center">
        <p className="text-sm text-muted-foreground">Loading reports...</p>
      </div>
    );
  }

  if (!data) return null;

  const { activity, funnel, linkedIn, sources, dailyActivity, followUps, tasks } =
    data;

  const funnelChartData = [
    { name: "New", value: funnel.new },
    { name: "Contacted", value: funnel.contacted },
    { name: "Interested", value: funnel.interested },
    { name: "Meeting", value: funnel.meeting },
    { name: "Proposal", value: funnel.proposal },
    { name: "Won", value: funnel.won },
    { name: "Lost", value: funnel.lost },
  ].filter((item) => item.value > 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Reports &amp; Analytics
          </h1>
          <p className="text-sm text-muted-foreground">
            Track outbound velocity, pipeline conversion, and source ROI
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-border bg-card p-0.5">
            {[
              { label: "7D", days: 7 },
              { label: "30D", days: 30 },
              { label: "90D", days: 90 },
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => applyPreset(p.days)}
                className="rounded-md px-2.5 py-1 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-accent-foreground cursor-pointer"
              >
                {p.label}
              </button>
            ))}
          </div>

          <Input
            type="date"
            value={dateRange.start}
            onChange={(e) => {
              setLoading(true);
              setDateRange((r) => ({ ...r, start: e.target.value }));
            }}
            className="h-9 w-36 text-xs"
          />
          <span className="text-xs text-muted-foreground">to</span>
          <Input
            type="date"
            value={dateRange.end}
            onChange={(e) => {
              setLoading(true);
              setDateRange((r) => ({ ...r, end: e.target.value }));
            }}
            className="h-9 w-36 text-xs"
          />

          {isAdmin && (
            <Select
              value={scope}
              onChange={(e) => {
                setLoading(true);
                setScope(e.target.value as "mine" | "team");
              }}
              className="h-9 w-32 text-xs"
            >
              <option value="mine">My Activity</option>
              <option value="team">All Team</option>
            </Select>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportCsv}
            disabled={exporting}
          >
            <Download className="h-3.5 w-3.5" />
            {exporting ? "Exporting..." : "Export CSV"}
          </Button>
        </div>
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Calls"
          value={activity.totalCalls}
          subtitle={`${activity.connectedCalls} connected`}
          trend={`${activity.connectRate}% connect rate`}
          variant="sky"
        />
        <StatCard
          title="New Leads"
          value={activity.totalLeads}
          subtitle="Added in selected range"
          trend={`${activity.winRate}% closed win rate`}
          variant="teal"
        />
        <StatCard
          title="Meetings Stage"
          value={activity.meetingsBooked}
          subtitle="Leads currently in meeting"
          variant="sky"
        />
        <StatCard
          title="Deals Won"
          value={activity.wonLeads}
          subtitle={`Lost: ${activity.lostLeads}`}
          variant="success"
        />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Daily Calls AreaChart */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Call Activity Trend</CardTitle>
            <CardDescription>Total vs. connected calls per day</CardDescription>
          </CardHeader>
          <CardContent>
            {dailyActivity.length === 0 ? (
              <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-border text-xs text-muted-foreground">
                No call data recorded in this period.
              </div>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={dailyActivity}>
                    <defs>
                      <linearGradient id="skyCallsGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#0084d1" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#0084d1" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="tealConnGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#0d9488" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#0d9488" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="calls"
                      name="Total Calls"
                      stroke="#0084d1"
                      strokeWidth={2}
                      fill="url(#skyCallsGrad)"
                    />
                    <Area
                      type="monotone"
                      dataKey="connected"
                      name="Connected"
                      stroke="#0d9488"
                      strokeWidth={2}
                      fill="url(#tealConnGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Pipeline Funnel PieChart */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Pipeline Breakdown</CardTitle>
            <CardDescription>Current distribution across stages</CardDescription>
          </CardHeader>
          <CardContent>
            {funnelChartData.length === 0 ? (
              <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-border text-xs text-muted-foreground">
                No leads in pipeline yet.
              </div>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: "12px" }} />
                    <Pie
                      data={funnelChartData}
                      cx="50%"
                      cy="45%"
                      innerRadius={45}
                      outerRadius={78}
                      paddingAngle={3}
                      dataKey="value"
                    >
                      {funnelChartData.map((entry, idx) => (
                        <Cell
                          key={entry.name}
                          fill={FUNNEL_COLORS[idx % FUNNEL_COLORS.length]}
                        />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* LinkedIn Metrics */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">LinkedIn Metrics</CardTitle>
            <CardDescription>Period outreach conversion</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div>
              <div className="mb-1.5 flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Requests Sent</span>
                <span className="font-semibold">{linkedIn.requestsSent}</span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-[#0084d1]"
                  style={{ width: `${linkedIn.acceptanceRate}%` }}
                />
              </div>
              <div className="mt-1.5 flex items-center justify-between text-xs text-muted-foreground">
                <span>{linkedIn.acceptanceRate}% acceptance rate</span>
                <span>{linkedIn.accepted} accepted</span>
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Message Replies</span>
                <span className="font-semibold">{linkedIn.replied}</span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary"
                  style={{ width: `${linkedIn.replyRate}%` }}
                />
              </div>
              <div className="mt-1.5 flex items-center justify-between text-xs text-muted-foreground">
                <span>{linkedIn.replyRate}% reply rate</span>
                <span>{linkedIn.replied} replied</span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Source Performance */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Source Performance</CardTitle>
          <CardDescription>Which lead sources convert best</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-border bg-muted/50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground">
                    Source
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-muted-foreground">
                    Total Leads
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-muted-foreground">
                    Converted
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-muted-foreground">
                    Conversion Rate
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {sources.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-4 py-8 text-center text-muted-foreground"
                    >
                      No source data yet. Import or add leads with a source value.
                    </td>
                  </tr>
                ) : (
                  sources.map((source) => (
                    <tr key={source.source} className="hover:bg-accent/30">
                      <td className="px-4 py-3 font-medium">{source.source}</td>
                      <td className="px-4 py-3 text-right">{source.totalLeads}</td>
                      <td className="px-4 py-3 text-right">{source.converted}</td>
                      <td className="px-4 py-3 text-right">
                        <Badge
                          variant={
                            source.conversionRate >= 25 ? "success" : "outline"
                          }
                        >
                          {source.conversionRate}%
                        </Badge>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Follow-ups & Tasks Summary */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Follow-ups</CardTitle>
            <CardDescription>Pending, completed, and overdue</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Pending</span>
              <span className="font-semibold">{followUps.pending}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Completed</span>
              <span className="font-semibold text-primary">
                {followUps.completed}
              </span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Overdue</span>
              <span className="font-semibold text-destructive">
                {followUps.overdue}
              </span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Tasks</CardTitle>
            <CardDescription>Open, completed, and overdue</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Open</span>
              <span className="font-semibold">{tasks.pending}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Completed</span>
              <span className="font-semibold text-primary">
                {tasks.completed}
              </span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Overdue</span>
              <span className="font-semibold text-destructive">
                {tasks.overdue}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
