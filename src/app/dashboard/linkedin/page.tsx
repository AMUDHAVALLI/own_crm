"use client";

import * as React from "react";
import { Plus, Activity, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  LinkedInActivityItem,
  LinkedInLimitsTracker,
  LinkedInFunnelStep,
  type LinkedInActivityRecord,
} from "@/components/linkedin/linkedin-activity-item";
import { useToast } from "@/components/ui/toast";
import { toLocalDateTimeInput } from "@/lib/utils";

interface LinkedInResponse {
  activities: LinkedInActivityRecord[];
  total: number;
  limits: {
    dailyLimit: number;
    weeklyLimit: number;
    dailyUsed: number;
    weeklyUsed: number;
  };
  funnel: {
    requestsSent: number;
    accepted: number;
    replied: number;
    acceptanceRate: number;
    replyRate: number;
  };
}

interface LeadOption {
  id: string;
  name: string;
  company: string | null;
}

export default function LinkedInPage() {
  const { toast } = useToast();
  const [activities, setActivities] = React.useState<LinkedInActivityRecord[]>([]);
  const [limits, setLimits] = React.useState({
    dailyLimit: 100,
    weeklyLimit: 500,
    dailyUsed: 0,
    weeklyUsed: 0,
  });
  const [funnel, setFunnel] = React.useState({
    requestsSent: 0,
    accepted: 0,
    replied: 0,
    acceptanceRate: 0,
    replyRate: 0,
  });
  const [loading, setLoading] = React.useState(true);
  const [typeFilter, setTypeFilter] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("");

  // Form modal
  const [leads, setLeads] = React.useState<LeadOption[]>([]);
  const [openForm, setOpenForm] = React.useState(false);
  const [editingActivity, setEditingActivity] =
    React.useState<LinkedInActivityRecord | null>(null);
  const [leadId, setLeadId] = React.useState("");
  const [activityType, setActivityType] = React.useState("CONNECTION_REQUEST");
  const [activityStatus, setActivityStatus] = React.useState("SENT");
  const [activityDate, setActivityDate] = React.useState(() =>
    toLocalDateTimeInput(new Date())
  );
  const [saving, setSaving] = React.useState(false);

  const [deleteTarget, setDeleteTarget] =
    React.useState<LinkedInActivityRecord | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const fetchActivities = React.useCallback(async () => {
    try {
      const params = new URLSearchParams();
      params.set("pageSize", "50");
      if (typeFilter) params.set("type", typeFilter);
      if (statusFilter) params.set("status", statusFilter);

      const res = await fetch(`/api/linkedin-activities?${params.toString()}`);
      if (!res.ok) return;
      const data: LinkedInResponse = await res.json();
      setActivities(data.activities || []);
      if (data.limits) setLimits(data.limits);
      if (data.funnel) setFunnel(data.funnel);
    } catch {
      toast({ type: "error", title: "Failed to load LinkedIn activities" });
    } finally {
      setLoading(false);
    }
  }, [typeFilter, statusFilter, toast]);

  React.useEffect(() => {
    void fetchActivities();
  }, [fetchActivities]);

  React.useEffect(() => {
    fetch("/api/leads?pageSize=100")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.leads) setLeads(data.leads);
      })
      .catch(() => {});
  }, []);

  const openCreateModal = () => {
    setEditingActivity(null);
    setLeadId(leads[0]?.id || "");
    setActivityType("CONNECTION_REQUEST");
    setActivityStatus("SENT");
    setActivityDate(toLocalDateTimeInput(new Date()));
    setOpenForm(true);
  };

  const openEditModal = (activity: LinkedInActivityRecord) => {
    setEditingActivity(activity);
    setLeadId(activity.lead?.id || activity.leadId || "");
    setActivityType(activity.type);
    setActivityStatus(activity.status);
    setActivityDate(toLocalDateTimeInput(activity.date));
    setOpenForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingActivity && !leadId) {
      toast({ type: "error", title: "Please select a lead" });
      return;
    }

    setSaving(true);
    try {
      const payload = {
        leadId,
        type: activityType,
        status: activityStatus,
        date: activityDate ? new Date(activityDate) : new Date(),
      };

      const url = editingActivity
        ? `/api/linkedin-activities/${editingActivity.id}`
        : "/api/linkedin-activities";
      const method = editingActivity ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        toast({
          type: "success",
          title: editingActivity
            ? "LinkedIn activity updated"
            : "LinkedIn activity logged",
        });
        setOpenForm(false);
        setEditingActivity(null);
        await fetchActivities();
      } else {
        const err = await res.json().catch(() => ({}));
        toast({
          type: "error",
          title: "Could not save activity",
          description: err.error,
        });
      }
    } catch {
      toast({ type: "error", title: "Network error" });
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/linkedin-activities/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        toast({ type: "success", title: "Activity deleted" });
        setDeleteTarget(null);
        await fetchActivities();
      } else {
        toast({ type: "error", title: "Failed to delete activity" });
      }
    } catch {
      toast({ type: "error", title: "Network error" });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">LinkedIn Outreach</h1>
          <p className="text-sm text-muted-foreground">
            Manually track connection requests, messages, and replies while staying compliant
          </p>
        </div>
        <Button variant="gradient" onClick={openCreateModal}>
          <Plus className="h-4 w-4" />
          Log Activity
        </Button>
      </div>

      {/* Limits Tracker */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Daily &amp; Weekly Limits</CardTitle>
          <CardDescription>
            Stay within LinkedIn&apos;s recommended thresholds to protect your account
          </CardDescription>
        </CardHeader>
        <CardContent>
          <LinkedInLimitsTracker
            dailyLimit={limits.dailyLimit}
            weeklyLimit={limits.weeklyLimit}
            dailyUsed={limits.dailyUsed}
            weeklyUsed={limits.weeklyUsed}
          />
        </CardContent>
      </Card>

      {/* Funnel */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Connection-to-Reply Funnel</CardTitle>
          <CardDescription>
            Track how LinkedIn outreach converts to conversations
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <LinkedInFunnelStep
            label="Connection Requests Sent"
            value={funnel.requestsSent}
            conversionRate={funnel.requestsSent > 0 ? 100 : 0}
          />
          <LinkedInFunnelStep
            label="Accepted"
            value={funnel.accepted}
            conversionRate={funnel.acceptanceRate}
          />
          <LinkedInFunnelStep
            label="Replies Received"
            value={funnel.replied}
            conversionRate={funnel.replyRate}
          />
        </CardContent>
      </Card>

      {/* Activity Log */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base">Activity Log</CardTitle>
            <CardDescription>
              {activities.length} LinkedIn activit{activities.length === 1 ? "y" : "ies"} shown
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Select
              value={typeFilter}
              onChange={(e) => {
                setLoading(true);
                setTypeFilter(e.target.value);
              }}
              className="h-9 w-44 text-xs"
            >
              <option value="">All Types</option>
              <option value="CONNECTION_REQUEST">Connection Request</option>
              <option value="MESSAGE">Message</option>
              <option value="COMMENT">Comment</option>
              <option value="PROFILE_VIEW">Profile View</option>
            </Select>
            <Select
              value={statusFilter}
              onChange={(e) => {
                setLoading(true);
                setStatusFilter(e.target.value);
              }}
              className="h-9 w-36 text-xs"
            >
              <option value="">All Statuses</option>
              <option value="SENT">Sent</option>
              <option value="ACCEPTED">Accepted</option>
              <option value="REPLIED">Replied</option>
              <option value="IGNORED">Ignored</option>
              <option value="FAILED">Failed</option>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex h-48 items-center justify-center">
              <p className="text-sm text-muted-foreground">Loading activities...</p>
            </div>
          ) : activities.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 text-center">
              <Activity className="mb-3 h-12 w-12 text-primary/70" />
              <h3 className="text-base font-semibold">No LinkedIn activities yet</h3>
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                Log your manual LinkedIn outreach to measure acceptance and reply rates.
              </p>
              <Button variant="gradient" onClick={openCreateModal} className="mt-4">
                <Plus className="h-4 w-4" />
                Log First Activity
              </Button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {activities.map((activity) => (
                <LinkedInActivityItem
                  key={activity.id}
                  activity={activity}
                  onEdit={openEditModal}
                  onDelete={(a) => setDeleteTarget(a)}
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Compliance Notice */}
      <Card className="border-amber-200 bg-amber-50/80 dark:border-amber-900 dark:bg-amber-950/30">
        <CardContent className="flex items-start gap-3 p-4">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
          <div>
            <h3 className="text-sm font-semibold text-amber-900 dark:text-amber-200">
              Compliance Notice
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-amber-800 dark:text-amber-300">
              This CRM only supports <strong>manual</strong> LinkedIn activity logging.
              Avoid automated scraping, bots, or browser extensions that automate LinkedIn
              interactions, as that violates LinkedIn&apos;s Terms of Service.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Create / Edit Modal */}
      <Modal
        open={openForm}
        onClose={() => {
          setOpenForm(false);
          setEditingActivity(null);
        }}
        title={
          editingActivity ? "Edit LinkedIn Activity" : "Log LinkedIn Activity"
        }
        description="Record manual LinkedIn outreach against a lead."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
              Lead
            </label>
            <Select
              value={leadId}
              onChange={(e) => setLeadId(e.target.value)}
              disabled={Boolean(editingActivity)}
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

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Activity Type
              </label>
              <Select
                value={activityType}
                onChange={(e) => setActivityType(e.target.value)}
              >
                <option value="CONNECTION_REQUEST">Connection Request</option>
                <option value="MESSAGE">Message</option>
                <option value="COMMENT">Comment</option>
                <option value="PROFILE_VIEW">Profile View</option>
              </Select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Status
              </label>
              <Select
                value={activityStatus}
                onChange={(e) => setActivityStatus(e.target.value)}
              >
                <option value="SENT">Sent</option>
                <option value="ACCEPTED">Accepted</option>
                <option value="REPLIED">Replied</option>
                <option value="IGNORED">Ignored</option>
                <option value="FAILED">Failed</option>
              </Select>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
              Date &amp; Time
            </label>
            <Input
              type="datetime-local"
              value={activityDate}
              onChange={(e) => setActivityDate(e.target.value)}
              required
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setOpenForm(false);
                setEditingActivity(null);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" variant="gradient" disabled={saving}>
              {saving
                ? "Saving..."
                : editingActivity
                ? "Update Activity"
                : "Save Activity"}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title="Delete LinkedIn activity?"
        description={`Remove the ${deleteTarget?.type.replace(/_/g, " ").toLowerCase() || ""} record for ${deleteTarget?.lead.name || ""}?`}
        confirmLabel="Delete"
      />
    </div>
  );
}
