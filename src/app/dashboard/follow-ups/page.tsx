"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Clock, Plus, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  FollowUpItem,
  FollowUpEmptyState,
  type FollowUpRecord,
} from "@/components/follow-ups/follow-up-item";
import { useToast } from "@/components/ui/toast";
import { cn, toLocalDateTimeInput } from "@/lib/utils";

interface FollowUpsResponse {
  followUps: FollowUpRecord[];
  total: number;
  overdueCount: number;
  counts?: { pending: number; completed: number; skipped: number };
  page: number;
  pageSize: number;
  totalPages: number;
}

interface LeadOption {
  id: string;
  name: string;
  company: string | null;
}

export default function FollowUpsPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [followUps, setFollowUps] = React.useState<FollowUpRecord[]>([]);
  const [total, setTotal] = React.useState(0);
  const [overdueCount, setOverdueCount] = React.useState(0);
  const [counts, setCounts] = React.useState({
    pending: 0,
    completed: 0,
    skipped: 0,
  });
  const [loading, setLoading] = React.useState(true);
  const [filters, setFilters] = React.useState({
    status: "PENDING",
    overdue: false,
    page: 1,
    pageSize: 20,
  });

  // Reschedule modal
  const [rescheduleTarget, setRescheduleTarget] =
    React.useState<FollowUpRecord | null>(null);
  const [rescheduleDate, setRescheduleDate] = React.useState("");
  const [savingReschedule, setSavingReschedule] = React.useState(false);

  // New follow-up modal
  const [createOpen, setCreateOpen] = React.useState(false);
  const [leads, setLeads] = React.useState<LeadOption[]>([]);
  const [newLeadId, setNewLeadId] = React.useState("");
  const [newType, setNewType] = React.useState<"CALL" | "EMAIL" | "LINKEDIN">("CALL");
  const [newDueAt, setNewDueAt] = React.useState(() =>
    toLocalDateTimeInput(new Date(Date.now() + 24 * 60 * 60 * 1000))
  );
  const [creating, setCreating] = React.useState(false);

  const fetchFollowUps = React.useCallback(async () => {
    try {
      const params = new URLSearchParams();
      params.set("status", filters.status);
      if (filters.overdue) params.set("overdue", "true");
      params.set("page", String(filters.page));
      params.set("pageSize", String(filters.pageSize));

      const res = await fetch(`/api/follow-ups?${params.toString()}`);
      if (!res.ok) return;
      const data: FollowUpsResponse = await res.json();
      setFollowUps(data.followUps || []);
      setTotal(data.total || 0);
      setOverdueCount(data.overdueCount || 0);
      if (data.counts) setCounts(data.counts);
    } catch {
      toast({ type: "error", title: "Failed to load follow-ups" });
    } finally {
      setLoading(false);
    }
  }, [filters, toast]);

  React.useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams();
    params.set("status", filters.status);
    if (filters.overdue) params.set("overdue", "true");
    params.set("page", String(filters.page));
    params.set("pageSize", String(filters.pageSize));

    fetch(`/api/follow-ups?${params.toString()}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: FollowUpsResponse | null) => {
        if (!cancelled && data) {
          setFollowUps(data.followUps || []);
          setTotal(data.total || 0);
          setOverdueCount(data.overdueCount || 0);
          if (data.counts) setCounts(data.counts);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [filters]);

  React.useEffect(() => {
    fetch("/api/leads?pageSize=100")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.leads) setLeads(data.leads);
      })
      .catch(() => {});
  }, []);

  const handleStatusChange = async (
    id: string,
    status: "COMPLETED" | "SKIPPED"
  ) => {
    try {
      const res = await fetch(`/api/follow-ups/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (res.ok) {
        toast({
          type: "success",
          title:
            status === "COMPLETED"
              ? "Follow-up completed"
              : "Follow-up skipped",
        });
        await fetchFollowUps();
      } else {
        toast({ type: "error", title: "Failed to update follow-up" });
      }
    } catch {
      toast({ type: "error", title: "Network error" });
    }
  };

  const handleOpenReschedule = (fu: FollowUpRecord) => {
    setRescheduleTarget(fu);
    setRescheduleDate(toLocalDateTimeInput(fu.dueAt));
  };

  const handleSaveReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleTarget || !rescheduleDate) return;
    setSavingReschedule(true);
    try {
      const res = await fetch(`/api/follow-ups/${rescheduleTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dueAt: new Date(rescheduleDate) }),
      });
      if (res.ok) {
        toast({ type: "success", title: "Follow-up rescheduled" });
        setRescheduleTarget(null);
        await fetchFollowUps();
      } else {
        toast({ type: "error", title: "Failed to reschedule" });
      }
    } catch {
      toast({ type: "error", title: "Network error" });
    } finally {
      setSavingReschedule(false);
    }
  };

  const handleCreateFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLeadId || !newDueAt) return;
    setCreating(true);
    try {
      const res = await fetch("/api/follow-ups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leadId: newLeadId,
          type: newType,
          dueAt: new Date(newDueAt),
        }),
      });
      if (res.ok) {
        toast({ type: "success", title: "Follow-up scheduled" });
        setCreateOpen(false);
        setNewLeadId("");
        await fetchFollowUps();
      } else {
        const err = await res.json().catch(() => ({}));
        toast({
          type: "error",
          title: "Could not create follow-up",
          description: err.error,
        });
      }
    } catch {
      toast({ type: "error", title: "Network error" });
    } finally {
      setCreating(false);
    }
  };

  const statusTabs = [
    { key: "PENDING", label: "Pending", count: counts.pending },
    { key: "COMPLETED", label: "Completed", count: counts.completed },
    { key: "SKIPPED", label: "Skipped", count: counts.skipped },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Follow-ups</h1>
          <p className="text-sm text-muted-foreground">
            Stay on top of scheduled calls, emails, and LinkedIn touches
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" asChild>
            <Link href="/dashboard/follow-ups/rules">
              <SlidersHorizontal className="h-4 w-4" />
              Automation Rules
            </Link>
          </Button>
          <Button variant="gradient" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            Schedule Follow-up
          </Button>
        </div>
      </div>

      {/* Overdue Banner */}
      {overdueCount > 0 && (
        <Card className="border-rose-300 bg-rose-50/80 dark:border-rose-900 dark:bg-rose-950/30">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex items-center gap-3">
              <Clock className="h-5 w-5 text-rose-600 dark:text-rose-400" />
              <div>
                <h3 className="text-sm font-semibold text-rose-800 dark:text-rose-200">
                  {overdueCount} Overdue Follow-up{overdueCount !== 1 ? "s" : ""}
                </h3>
                <p className="text-xs text-rose-700 dark:text-rose-300">
                  Past-due outreach waiting for your action.
                </p>
              </div>
            </div>
            <Button
              size="sm"
              variant="destructive"
              onClick={() => {
                setLoading(true);
                setFilters((f) => ({
                  ...f,
                  status: "PENDING",
                  overdue: true,
                  page: 1,
                }));
              }}
            >
              View Overdue
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Filters */}
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
          <div className="flex flex-wrap items-center gap-2">
            {statusTabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setLoading(true);
                  setFilters((f) => ({
                    ...f,
                    status: tab.key,
                    overdue: tab.key === "PENDING" ? f.overdue : false,
                    page: 1,
                  }));
                }}
                className={cn(
                  "inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors cursor-pointer",
                  filters.status === tab.key
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground hover:text-foreground"
                )}
              >
                <span>{tab.label}</span>
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 text-[11px] font-semibold",
                    filters.status === tab.key
                      ? "bg-white/20 text-white"
                      : "bg-background text-foreground"
                  )}
                >
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

          {filters.status === "PENDING" && (
            <Button
              variant={filters.overdue ? "destructive" : "outline"}
              size="sm"
              onClick={() => {
                setLoading(true);
                setFilters((f) => ({ ...f, overdue: !f.overdue, page: 1 }));
              }}
            >
              <Clock className="h-3.5 w-3.5" />
              {filters.overdue ? "Showing Overdue Only" : "Overdue Only"}
            </Button>
          )}
        </CardContent>
      </Card>

      {/* List */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Follow-up Queue</CardTitle>
          <CardDescription>
            {total} task{total !== 1 ? "s" : ""} found
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex h-48 items-center justify-center">
              <p className="text-sm text-muted-foreground">Loading follow-ups...</p>
            </div>
          ) : followUps.length === 0 ? (
            <FollowUpEmptyState
              title="No follow-ups here"
              description={
                filters.status === "PENDING"
                  ? "You are all caught up! Automate follow-ups using outcome rules or schedule one manually."
                  : "No follow-ups match the selected filter."
              }
              actionLabel="Configure Rules"
              onAction={() => router.push("/dashboard/follow-ups/rules")}
            />
          ) : (
            <div className="space-y-2.5">
              {followUps.map((fu) => (
                <FollowUpItem
                  key={fu.id}
                  followUp={fu}
                  onComplete={(id) => handleStatusChange(id, "COMPLETED")}
                  onSkip={(id) => handleStatusChange(id, "SKIPPED")}
                  onReschedule={handleOpenReschedule}
                />
              ))}
            </div>
          )}
        </CardContent>

        {total > 0 && (
          <CardFooter className="flex flex-wrap items-center justify-between gap-4 border-t border-border/60 pt-4">
            <p className="text-sm text-muted-foreground">
              Showing {(filters.page - 1) * filters.pageSize + 1} to{" "}
              {Math.min(filters.page * filters.pageSize, total)} of {total}
            </p>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={filters.page === 1}
                onClick={() => {
                  setLoading(true);
                  setFilters((f) => ({ ...f, page: f.page - 1 }));
                }}
              >
                Previous
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={filters.page >= Math.ceil(total / filters.pageSize)}
                onClick={() => {
                  setLoading(true);
                  setFilters((f) => ({ ...f, page: f.page + 1 }));
                }}
              >
                Next
              </Button>
            </div>
          </CardFooter>
        )}
      </Card>

      {/* Reschedule Modal */}
      <Modal
        open={Boolean(rescheduleTarget)}
        onClose={() => setRescheduleTarget(null)}
        title="Reschedule Follow-up"
        description={rescheduleTarget?.lead.name}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveReschedule} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
              New Due Date &amp; Time
            </label>
            <Input
              type="datetime-local"
              value={rescheduleDate}
              onChange={(e) => setRescheduleDate(e.target.value)}
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setRescheduleTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="gradient"
              disabled={savingReschedule}
            >
              {savingReschedule ? "Saving..." : "Save Date"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Schedule New Follow-up Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Schedule Follow-up"
        description="Create a manual follow-up reminder for a lead."
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleCreateFollowUp} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
              Lead
            </label>
            <Select
              value={newLeadId}
              onChange={(e) => setNewLeadId(e.target.value)}
              required
            >
              <option value="">Select a lead...</option>
              {leads.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                  {l.company ? ` (${l.company})` : ""}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
              Channel
            </label>
            <Select
              value={newType}
              onChange={(e) =>
                setNewType(e.target.value as "CALL" | "EMAIL" | "LINKEDIN")
              }
            >
              <option value="CALL">Call</option>
              <option value="EMAIL">Email</option>
              <option value="LINKEDIN">LinkedIn</option>
            </Select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
              Due Date &amp; Time
            </label>
            <Input
              type="datetime-local"
              value={newDueAt}
              onChange={(e) => setNewDueAt(e.target.value)}
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCreateOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="gradient" disabled={creating}>
              {creating ? "Scheduling..." : "Schedule Follow-up"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
