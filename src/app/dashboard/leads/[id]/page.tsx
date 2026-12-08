"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  Phone,
  Mail,
  Clock,
  CheckCircle,
  Link2,
  Activity,
  Edit2,
  Trash2,
  ArrowLeft,
  Plus,
  MessageSquarePlus,
  Globe,
  MapPin,
  Copy,
  ExternalLink,
  Target,
  Sparkles,
  ShieldCheck,
  Download,
  Bot,
  FolderKanban,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Select, Textarea } from "@/components/ui/input";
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
  LeadStatusBadge,
  LEAD_STATUSES,
} from "@/components/leads/lead-status-badge";
import { LeadFormModal } from "@/components/leads/lead-form-modal";
import { CallLogForm } from "@/components/calls/call-log-form";
import { TaskForm } from "@/components/tasks/task-form";
import { EmailComposer } from "@/components/email/email-composer";
import { useToast } from "@/components/ui/toast";
import { cn, toLocalDateTimeInput } from "@/lib/utils";

interface LeadDetail {
  id: string;
  name: string;
  company: string | null;
  title: string | null;
  email: string | null;
  phone: string | null;
  linkedinUrl: string | null;
  source: string | null;
  status: string;
  tags: string | null;
  website: string | null;
  address: string | null;
  city: string | null;
  category: string | null;
  socialLinks: string | null;
  buyingSignal: string | null;
  painPoint: string | null;
  whyIcp: string | null;
  outreachOpening: string | null;
  priority: string | null;
  companySourceUrls: string | null;
  contactSourceUrls: string | null;
  verificationStatus: string | null;
  dateVerified: string | null;
  score?: number | null;
  lastContactedAt?: string | null;
  consentStatus?: string | null;
  consentSource?: string | null;
  consentAt?: string | null;
  anonymizedAt?: string | null;
  owner: { id: string; name: string | null; email: string | null } | null;
  createdAt: string;
  updatedAt: string;
  calls: Array<{
    id: string;
    outcome: string;
    notes: string | null;
    duration: number | null;
    calledAt: string;
  }>;
  followUps: Array<{
    id: string;
    dueAt: string;
    type: string;
    status: string;
  }>;
  tasks: Array<{
    id: string;
    title: string;
    dueDate: string;
    priority: string;
    status: string;
  }>;
  linkedIn: Array<{
    id: string;
    type: string;
    status: string;
    date: string;
  }>;
  activityLog: Array<{
    id: string;
    type: string;
    description: string;
    createdAt: string;
    creator: { name: string | null } | null;
  }>;
}

type TimelineFilter = "ALL" | "CALL" | "FOLLOW_UP" | "TASK" | "LINKEDIN" | "NOTE";

export default function LeadDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { toast } = useToast();
  const id = typeof params?.id === "string" ? params.id : "";

  const [lead, setLead] = React.useState<LeadDetail | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [timelineFilter, setTimelineFilter] = React.useState<TimelineFilter>("ALL");

  // Modals
  const [editOpen, setEditOpen] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);
  const [callModalOpen, setCallModalOpen] = React.useState(false);
  const [callSaving, setCallSaving] = React.useState(false);
  const [taskModalOpen, setTaskModalOpen] = React.useState(false);
  const [taskSaving, setTaskSaving] = React.useState(false);
  const [noteModalOpen, setNoteModalOpen] = React.useState(false);
  const [noteSaving, setNoteSaving] = React.useState(false);
  const [noteText, setNoteText] = React.useState("");
  const [noteType, setNoteType] = React.useState<"NOTE" | "EMAIL">("NOTE");
  const [linkedinModalOpen, setLinkedinModalOpen] = React.useState(false);
  const [linkedinSaving, setLinkedinSaving] = React.useState(false);
  const [linkedinType, setLinkedinType] = React.useState("CONNECTION_REQUEST");
  const [linkedinStatus, setLinkedinStatus] = React.useState("SENT");
  const [linkedinDate, setLinkedinDate] = React.useState(() =>
    toLocalDateTimeInput(new Date())
  );
  const [emailOpen, setEmailOpen] = React.useState(false);
  const [aiBusy, setAiBusy] = React.useState<string | null>(null);
  const [aiResult, setAiResult] = React.useState<{
    title: string;
    summary: string;
    points: string[];
    suggestedStage?: string;
  } | null>(null);
  const [scoreSaving, setScoreSaving] = React.useState(false);
  const [privacyOpen, setPrivacyOpen] = React.useState(false);
  const [consentStatus, setConsentStatus] = React.useState("UNKNOWN");
  const [consentSource, setConsentSource] = React.useState("");
  const [consentSaving, setConsentSaving] = React.useState(false);
  const [privacyBusy, setPrivacyBusy] = React.useState(false);
  const [privacyReason, setPrivacyReason] = React.useState("");
  const [converting, setConverting] = React.useState(false);

  const loadLead = React.useCallback(async () => {
    if (!id) return;
    try {
      const res = await fetch(`/api/leads/${id}`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setError(err.error || "Lead not found");
        setLead(null);
        return;
      }
      const data: LeadDetail = await res.json();
      setLead(data);
      setError(null);
    } catch {
      setError("Failed to load lead details");
    } finally {
      setLoading(false);
    }
  }, [id]);

  React.useEffect(() => {
    void loadLead();
  }, [loadLead]);

  const handleStageChange = async (newStatus: string) => {
    if (!lead || lead.status === newStatus) return;
    const prev = lead;
    setLead({ ...lead, status: newStatus });

    try {
      const res = await fetch(`/api/leads/${lead.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      if (!res.ok) {
        setLead(prev);
        toast({ type: "error", title: "Could not update stage" });
        return;
      }
      toast({
        type: "success",
        title: "Pipeline stage updated",
        description: `${lead.name} moved to ${newStatus}.`,
      });
      await loadLead();
    } catch {
      setLead(prev);
      toast({ type: "error", title: "Network error updating stage" });
    }
  };

  const handleDeleteLead = async () => {
    if (!lead) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/leads/${lead.id}`, { method: "DELETE" });
      if (res.ok) {
        toast({ type: "success", title: "Lead deleted" });
        router.push("/dashboard/leads");
      } else {
        toast({ type: "error", title: "Failed to delete lead" });
        setDeleting(false);
      }
    } catch {
      toast({ type: "error", title: "Network error" });
      setDeleting(false);
    }
  };

  const handleLogCall = async (callData: {
    outcome: string;
    notes: string;
    duration: number | null;
    calledAt: Date;
  }) => {
    if (!lead) return;
    setCallSaving(true);
    try {
      const res = await fetch("/api/calls", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leadId: lead.id, ...callData }),
      });
      if (res.ok) {
        toast({ type: "success", title: "Call logged" });
        setCallModalOpen(false);
        await loadLead();
      } else {
        toast({ type: "error", title: "Failed to log call" });
      }
    } catch {
      toast({ type: "error", title: "Network error" });
    } finally {
      setCallSaving(false);
    }
  };

  const handleCreateTask = async (taskData: {
    title: string;
    dueDate: Date;
    priority: string;
    status: string;
    leadId: string | null;
  }) => {
    if (!lead) return;
    setTaskSaving(true);
    try {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...taskData, leadId: lead.id }),
      });
      if (res.ok) {
        toast({ type: "success", title: "Task created" });
        setTaskModalOpen(false);
        await loadLead();
      } else {
        toast({ type: "error", title: "Failed to create task" });
      }
    } catch {
      toast({ type: "error", title: "Network error" });
    } finally {
      setTaskSaving(false);
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lead || !noteText.trim()) return;
    setNoteSaving(true);
    try {
      const res = await fetch(`/api/leads/${lead.id}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: noteType, description: noteText.trim() }),
      });
      if (res.ok) {
        toast({ type: "success", title: "Activity logged" });
        setNoteText("");
        setNoteModalOpen(false);
        await loadLead();
      } else {
        toast({ type: "error", title: "Failed to save note" });
      }
    } catch {
      toast({ type: "error", title: "Network error" });
    } finally {
      setNoteSaving(false);
    }
  };

  const handleLogLinkedIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lead) return;
    setLinkedinSaving(true);
    try {
      const res = await fetch("/api/linkedin-activities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leadId: lead.id,
          type: linkedinType,
          status: linkedinStatus,
          date: linkedinDate ? new Date(linkedinDate) : new Date(),
        }),
      });
      if (res.ok) {
        toast({ type: "success", title: "LinkedIn activity logged" });
        setLinkedinModalOpen(false);
        await loadLead();
      } else {
        toast({ type: "error", title: "Failed to log LinkedIn activity" });
      }
    } catch {
      toast({ type: "error", title: "Network error" });
    } finally {
      setLinkedinSaving(false);
    }
  };

  const handleFollowUpStatus = async (fuId: string, status: "COMPLETED" | "SKIPPED") => {
    try {
      const res = await fetch(`/api/follow-ups/${fuId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (res.ok) {
        toast({
          type: "success",
          title: status === "COMPLETED" ? "Follow-up completed" : "Follow-up skipped",
        });
        await loadLead();
      }
    } catch {
      toast({ type: "error", title: "Failed to update follow-up" });
    }
  };

  const handleRecalculateScore = async () => {
    if (!lead) return;
    setScoreSaving(true);
    try {
      const res = await fetch(`/api/leads/${lead.id}/score`, { method: "POST" });
      const data = await res.json();
      if (res.ok) {
        toast({
          type: "success",
          title: `Lead score: ${data.score}`,
          description: data.reasons?.slice(0, 2).join(" · ") || undefined,
        });
        await loadLead();
      } else {
        toast({ type: "error", title: data.error || "Could not score lead" });
      }
    } catch {
      toast({ type: "error", title: "Network error" });
    } finally {
      setScoreSaving(false);
    }
  };

  const handleSummarizeCall = async () => {
    if (!lead) return;
    const latest = lead.calls[0];
    if (!latest) {
      toast({ type: "info", title: "No calls logged yet", description: "Log a call outcome first." });
      return;
    }
    setAiBusy("summary");
    try {
      const res = await fetch("/api/ai/summarize-call", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leadId: lead.id,
          callNotes: latest.notes || "",
          outcome: latest.outcome,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ type: "error", title: data.error || "Could not summarise call" });
        return;
      }
      setAiResult({
        title: "Call summary",
        summary: data.summary,
        points: data.nextSteps || [],
        suggestedStage: data.suggestedStage,
      });
      toast({ type: "success", title: "Call summarised", description: "Review the suggested next steps." });
    } catch {
      toast({ type: "error", title: "Network error" });
    } finally {
      setAiBusy(null);
    }
  };

  const handleMeetingBrief = async () => {
    if (!lead) return;
    setAiBusy("brief");
    try {
      const res = await fetch("/api/ai/meeting-brief", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leadId: lead.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ type: "error", title: data.error || "Could not build brief" });
        return;
      }
      setAiResult({
        title: "Meeting brief",
        summary: data.brief,
        points: data.talkingPoints || [],
      });
    } catch {
      toast({ type: "error", title: "Network error" });
    } finally {
      setAiBusy(null);
    }
  };

  const applySuggestedStage = async () => {
    if (!aiResult?.suggestedStage) return;
    await handleStageChange(aiResult.suggestedStage);
    setAiResult(null);
  };

  const handleConvertToProject = async () => {
    if (!lead) return;
    if (!window.confirm(`Create a delivery project for ${lead.name}?`)) return;
    setConverting(true);
    try {
      const res = await fetch(`/api/leads/${lead.id}/convert`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ type: "error", title: data.error || "Could not create project" });
        return;
      }
      toast({ type: "success", title: "Project created" });
      router.push(`/dashboard/projects/${data.id}`);
    } finally {
      setConverting(false);
    }
  };

  const openPrivacy = () => {
    if (!lead) return;
    setConsentStatus(lead.consentStatus || "UNKNOWN");
    setConsentSource(lead.consentSource || "");
    setPrivacyReason("");
    setPrivacyOpen(true);
  };

  const handleConsentSave = async () => {
    if (!lead) return;
    setConsentSaving(true);
    try {
      const res = await fetch("/api/privacy/consent", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leadId: lead.id,
          status: consentStatus,
          source: consentSource || null,
        }),
      });
      if (!res.ok) {
        toast({ type: "error", title: "Could not save consent" });
        return;
      }
      toast({ type: "success", title: "Consent updated" });
      await loadLead();
    } finally {
      setConsentSaving(false);
    }
  };

  const handleErase = async (mode: "anonymize" | "delete") => {
    if (!lead) return;
    const message =
      mode === "delete"
        ? `Permanently delete ${lead.name} and every related record? This cannot be undone.`
        : `Anonymize ${lead.name}? Personal data is stripped but history stays.`;
    if (!window.confirm(message)) return;
    setPrivacyBusy(true);
    try {
      const res = await fetch(`/api/privacy/delete-lead/${lead.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, reason: privacyReason || undefined }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ type: "error", title: data.error || "Could not erase data" });
        return;
      }
      toast({
        type: "success",
        title: mode === "delete" ? "Lead deleted" : "Lead anonymized",
      });
      if (mode === "delete") {
        router.push("/dashboard/leads");
      } else {
        setPrivacyOpen(false);
        await loadLead();
      }
    } finally {
      setPrivacyBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-[400px] items-center justify-center">
        <p className="text-sm text-muted-foreground">Loading lead...</p>
      </div>
    );
  }

  if (error || !lead) {
    return (
      <div className="flex h-[400px] flex-col items-center justify-center gap-4 text-center">
        <p className="text-base font-medium text-muted-foreground">
          {error || "Lead not found."}
        </p>
        <Button asChild variant="outline">
          <Link href="/dashboard/leads">
            <ArrowLeft className="h-4 w-4" />
            Back to Leads
          </Link>
        </Button>
      </div>
    );
  }

  const tags = lead.tags
    ? lead.tags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean)
    : [];

  // Deduplicate CALL and LINKEDIN logs because rich Call & LinkedIn records are already shown
  const rawTimeline = [
    ...lead.calls.map((c) => ({
      id: `call-${c.id}`,
      type: "CALL" as const,
      title: `Call: ${c.outcome.replace(/_/g, " ")}`,
      description:
        (c.notes || "No call notes") +
        (c.duration ? ` • ${c.duration}s` : ""),
      date: c.calledAt,
      icon: Phone,
      badgeClass: "bg-sky-100 text-[#0084d1] dark:bg-sky-950/60 dark:text-sky-300",
    })),
    ...lead.followUps.map((f) => ({
      id: `fu-${f.id}`,
      type: "FOLLOW_UP" as const,
      title: `Follow-up: ${f.type}`,
      description: `Status: ${f.status}`,
      date: f.dueAt,
      icon: Clock,
      badgeClass: "bg-teal-100 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300",
    })),
    ...lead.tasks.map((t) => ({
      id: `task-${t.id}`,
      type: "TASK" as const,
      title: t.title,
      description: `Priority: ${t.priority} • Status: ${t.status}`,
      date: t.dueDate,
      icon: CheckCircle,
      badgeClass: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
    })),
    ...lead.linkedIn.map((l) => ({
      id: `li-${l.id}`,
      type: "LINKEDIN" as const,
      title: `LinkedIn: ${l.type.replace(/_/g, " ")}`,
      description: `Status: ${l.status}`,
      date: l.date,
      icon: Link2,
      badgeClass: "bg-cyan-100 text-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-300",
    })),
    ...lead.activityLog
      .filter((a) => a.type !== "CALL" && a.type !== "LINKEDIN" && a.type !== "TASK")
      .map((a) => ({
        id: `log-${a.id}`,
        type: "NOTE" as const,
        title: a.type,
        description: a.description,
        date: a.createdAt,
        icon: Activity,
        badgeClass: "bg-muted text-muted-foreground",
      })),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const timeline =
    timelineFilter === "ALL"
      ? rawTimeline
      : rawTimeline.filter((item) => item.type === timelineFilter);

  const pendingFollowUps = lead.followUps.filter((f) => f.status === "PENDING");

  const handleCopyOpening = async () => {
    if (!lead.outreachOpening) return;
    try {
      await navigator.clipboard.writeText(lead.outreachOpening);
      toast({ type: "success", title: "Opening copied to clipboard" });
    } catch {
      toast({ type: "error", title: "Could not copy to clipboard" });
    }
  };

  const researchFields: Array<{
    label: string;
    value: string;
    href?: string;
    full?: boolean;
  }> = [];

  if (lead.category) {
    researchFields.push({ label: "Category", value: lead.category });
  }
  if (lead.priority) {
    researchFields.push({ label: "Lead priority", value: lead.priority });
  }
  if (lead.verificationStatus) {
    researchFields.push({
      label: "Verification status",
      value: lead.verificationStatus,
      full: lead.verificationStatus.length > 90,
    });
  }
  if (lead.dateVerified) {
    researchFields.push({ label: "Date verified", value: lead.dateVerified });
  }
  if (lead.website) {
    researchFields.push({
      label: "Website",
      value: lead.website.replace(/^https?:\/\//, ""),
      href: lead.website,
    });
  }
  if (lead.address || lead.city) {
    researchFields.push({
      label: "Location",
      value: [lead.address, lead.city].filter(Boolean).join("\n"),
      full: true,
    });
  }
  if (lead.buyingSignal) {
    researchFields.push({
      label: "Buying signal",
      value: lead.buyingSignal,
      full: true,
    });
  }
  if (lead.painPoint) {
    researchFields.push({
      label: "Pain-point hypothesis",
      value: lead.painPoint,
      full: true,
    });
  }
  if (lead.whyIcp) {
    researchFields.push({ label: "Why this company fits ICP", value: lead.whyIcp, full: true });
  }

  const priorityValue = (lead.priority || "").trim().toUpperCase();
  const priorityClass =
    priorityValue === "A" || priorityValue === "HIGH"
      ? "border-rose-200 bg-rose-100 text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
      : priorityValue === "B" || priorityValue === "MEDIUM"
        ? "border-amber-200 bg-amber-100 text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
        : "border-emerald-200 bg-emerald-100 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300";

  const sourceUrlGroups = [
    { label: "Company sources", value: lead.companySourceUrls },
    { label: "Contact sources", value: lead.contactSourceUrls },
    { label: "Social media", value: lead.socialLinks },
  ]
    .map((group) => ({
      label: group.label,
      urls: (group.value || "")
        .split(/[\s,;]+/)
        .map((url) => url.trim())
        .filter(Boolean),
    }))
    .filter((group) => group.urls.length > 0);

  const hasResearch =
    researchFields.length > 0 ||
    Boolean(lead.outreachOpening) ||
    sourceUrlGroups.length > 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Button variant="ghost" size="sm" asChild className="-ml-2">
              <Link href="/dashboard/leads">
                <ArrowLeft className="h-4 w-4" />
                Leads
              </Link>
            </Button>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight">{lead.name}</h1>
            <LeadStatusBadge status={lead.status} />
            {lead.priority && (
              <span
                className={cn(
                  "rounded-full border px-2.5 py-0.5 text-xs font-semibold",
                  priorityClass
                )}
              >
                Priority {lead.priority}
              </span>
            )}
            {tags.map((tag) => (
              <Badge key={tag} variant="secondary">
                {tag}
              </Badge>
            ))}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {lead.company || "No company"} • {lead.title || "No job title"}
            {lead.source ? ` • Source: ${lead.source}` : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => setEditOpen(true)}>
            <Edit2 className="h-4 w-4" />
            Edit
          </Button>
          <Button
            variant="outline"
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
            onClick={() => setDeleteOpen(true)}
          >
            <Trash2 className="h-4 w-4" />
            Delete
          </Button>
        </div>
      </div>

      {/* Interactive Pipeline Stage Stepper */}
      <Card>
        <CardContent className="p-4">
          <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Pipeline Stage (Click to Update)
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
            {LEAD_STATUSES.map((stage) => {
              const isCurrent = lead.status === stage.value;
              return (
                <button
                  key={stage.value}
                  type="button"
                  onClick={() => handleStageChange(stage.value)}
                  className={cn(
                    "rounded-xl border px-3 py-2 text-xs font-semibold transition-all cursor-pointer",
                    isCurrent
                      ? "border-transparent bg-gradient-to-r from-[oklch(60%_.118_184.704)] to-[#0084d1] text-white shadow-sm"
                      : "border-border bg-background/70 text-muted-foreground hover:border-brand-sky/50 hover:text-foreground"
                  )}
                >
                  {stage.label}
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Contact Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Email
            </CardTitle>
          </CardHeader>
          <CardContent>
            {lead.email ? (
              <a
                href={`mailto:${lead.email}`}
                className="text-sm font-medium text-brand-sky hover:underline break-all"
              >
                {lead.email}
              </a>
            ) : (
              <span className="text-sm text-muted-foreground">Not provided</span>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Phone
            </CardTitle>
          </CardHeader>
          <CardContent>
            {lead.phone ? (
              <a
                href={`tel:${lead.phone}`}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
              >
                <Phone className="h-3.5 w-3.5" />
                {lead.phone}
              </a>
            ) : (
              <span className="text-sm text-muted-foreground">Not provided</span>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              LinkedIn
            </CardTitle>
          </CardHeader>
          <CardContent>
            {lead.linkedinUrl ? (
              <a
                href={lead.linkedinUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-sky hover:underline"
              >
                <Link2 className="h-3.5 w-3.5" />
                View Profile
              </a>
            ) : (
              <span className="text-sm text-muted-foreground">Not provided</span>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Owner
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm font-medium">
              {lead.owner?.name || "Unassigned"}
            </p>
            <p className="text-xs text-muted-foreground truncate">
              {lead.owner?.email || "—"}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Research & Qualification */}
      {hasResearch && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Research &amp; Qualification</CardTitle>
            <CardDescription>
              Prospect intelligence captured from your imported lead list.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {researchFields.length > 0 && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {researchFields.map((field) => (
                  <div
                    key={field.label}
                    className={cn(
                      "rounded-xl border border-border bg-background/60 p-3",
                      field.full && "sm:col-span-2 lg:col-span-3"
                    )}
                  >
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {field.label}
                    </p>
                    {field.href ? (
                      <a
                        href={field.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1 inline-flex items-center gap-1.5 text-sm font-medium text-brand-sky hover:underline break-all"
                      >
                        <Globe className="h-3.5 w-3.5 shrink-0" />
                        {field.value}
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                    ) : field.label === "Location" ? (
                      <p className="mt-1 flex items-start gap-1.5 whitespace-pre-line text-sm">
                        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                        {field.value}
                      </p>
                    ) : (
                      <p className="mt-1 whitespace-pre-line text-sm leading-relaxed">
                        {field.value}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}

            {lead.outreachOpening && (
              <div className="rounded-xl border border-primary/20 bg-primary/5 p-3">
                <div className="flex items-start justify-between gap-3">
                  <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-primary">
                    <Target className="h-3.5 w-3.5" />
                    Suggested opening
                  </p>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2"
                    onClick={handleCopyOpening}
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Copy
                  </Button>
                </div>
                <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed">
                  {lead.outreachOpening}
                </p>
              </div>
            )}

            {sourceUrlGroups.length > 0 && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {sourceUrlGroups.map((group) => (
                  <div
                    key={group.label}
                    className="rounded-xl border border-border bg-background/60 p-3"
                  >
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {group.label}
                    </p>
                    <ul className="mt-1.5 space-y-1">
                      {group.urls.map((url, index) => {
                        const href = /^https?:\/\//i.test(url) ? url : `https://${url}`;
                        return (
                          <li key={`${url}-${index}`}>
                            <a
                              href={href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-medium text-brand-sky hover:underline break-all"
                            >
                              <ExternalLink className="h-3 w-3 shrink-0" />
                              {url.replace(/^https?:\/\//, "")}
                            </a>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Main Content */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Timeline */}
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base">Activity Timeline</CardTitle>
              <CardDescription>
                {timeline.length} record{timeline.length !== 1 ? "s" : ""} shown
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(["ALL", "CALL", "NOTE", "FOLLOW_UP", "TASK", "LINKEDIN"] as TimelineFilter[]).map(
                (tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setTimelineFilter(tab)}
                    className={cn(
                      "rounded-lg px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                      timelineFilter === tab
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {tab === "FOLLOW_UP"
                      ? "Follow-ups"
                      : tab.charAt(0) + tab.slice(1).toLowerCase()}
                  </button>
                )
              )}
            </div>
          </CardHeader>
          <CardContent>
            {timeline.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
                No activities match this filter yet. Use the quick actions to log a call, note, or LinkedIn touch.
              </div>
            ) : (
              <div className="divide-y divide-border/60">
                {timeline.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div key={item.id} className="flex gap-3 py-4">
                      <div
                        className={cn(
                          "flex h-9 w-9 shrink-0 items-center justify-center rounded-full",
                          item.badgeClass
                        )}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-semibold">{item.title}</p>
                          <time className="shrink-0 text-xs text-muted-foreground">
                            {new Date(item.date).toLocaleString([], {
                              dateStyle: "medium",
                              timeStyle: "short",
                            })}
                          </time>
                        </div>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {item.description}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Actions & Follow-ups */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Quick Actions</CardTitle>
              <CardDescription>Engage and log touches instantly</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              <Button
                variant="gradient"
                className="w-full justify-start"
                onClick={() => setCallModalOpen(true)}
              >
                <Phone className="h-4 w-4" />
                Log Call Outcome
              </Button>
              <Button
                variant="outline"
                className="w-full justify-start"
                onClick={() => setNoteModalOpen(true)}
              >
                <MessageSquarePlus className="h-4 w-4 text-primary" />
                Add Note / Email Log
              </Button>
              <Button
                variant="outline"
                className="w-full justify-start"
                onClick={() => setTaskModalOpen(true)}
              >
                <Plus className="h-4 w-4 text-[#0084d1]" />
                Create Follow-up Task
              </Button>
              <Button
                variant="outline"
                className="w-full justify-start"
                onClick={() => setLinkedinModalOpen(true)}
              >
                <Link2 className="h-4 w-4 text-[#0084d1]" />
                Log LinkedIn Activity
              </Button>
              {lead.phone && (
                <Button variant="secondary" className="w-full justify-start" asChild>
                  <a href={`tel:${lead.phone}`}>
                    <Phone className="h-4 w-4" />
                    Dial {lead.phone}
                  </a>
                </Button>
              )}
              {lead.email && (
                <Button variant="secondary" className="w-full justify-start" asChild>
                  <a href={`mailto:${lead.email}`}>
                    <Mail className="h-4 w-4" />
                    Send Email
                  </a>
                </Button>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Sparkles className="h-4 w-4 text-primary" />
                Engagement &amp; AI
              </CardTitle>
              <CardDescription>
                Draft, summarise, and prioritise — nothing sends without you
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center justify-between rounded-xl border border-border bg-background/70 p-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Lead score
                  </p>
                  <p className="text-2xl font-bold leading-tight">{lead.score ?? "—"}</p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleRecalculateScore}
                  disabled={scoreSaving}
                >
                  <Target className="h-3.5 w-3.5" />
                  {scoreSaving ? "Scoring..." : "Recalculate"}
                </Button>
              </div>

              <Button
                variant="gradient"
                className="w-full justify-start"
                onClick={() => setEmailOpen(true)}
              >
                <Mail className="h-4 w-4" />
                Compose with templates / AI
              </Button>
              <Button
                variant="outline"
                className="w-full justify-start"
                onClick={handleSummarizeCall}
                disabled={aiBusy !== null || lead.calls.length === 0}
              >
                <Bot className="h-4 w-4 text-primary" />
                {aiBusy === "summary" ? "Summarising..." : "Summarise latest call"}
              </Button>
              <Button
                variant="outline"
                className="w-full justify-start"
                onClick={handleMeetingBrief}
                disabled={aiBusy !== null}
              >
                <Sparkles className="h-4 w-4 text-[#0084d1]" />
                {aiBusy === "brief" ? "Preparing..." : "Meeting prep brief"}
              </Button>
              <Button variant="outline" className="w-full justify-start" onClick={openPrivacy}>
                <ShieldCheck className="h-4 w-4 text-primary" />
                Consent &amp; data privacy
              </Button>
              {lead.status === "WON" && (
                <Button
                  variant="sky"
                  className="w-full justify-start"
                  onClick={handleConvertToProject}
                  disabled={converting}
                >
                  <FolderKanban className="h-4 w-4" />
                  {converting ? "Creating project..." : "Convert to delivery project"}
                </Button>
              )}
              <p className="text-[11px] text-muted-foreground">
                Consent: {lead.consentStatus || "UNKNOWN"}
                {lead.consentSource ? ` (${lead.consentSource})` : ""}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Pending Follow-ups</CardTitle>
              <CardDescription>
                {pendingFollowUps.length} scheduled
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {pendingFollowUps.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No pending follow-ups for this lead.
                </p>
              ) : (
                pendingFollowUps.map((fu) => (
                  <div
                    key={fu.id}
                    className="rounded-xl border border-border bg-background/70 p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <Badge variant="sky">{fu.type}</Badge>
                      <time className="text-xs text-muted-foreground">
                        {new Date(fu.dueAt).toLocaleString([], {
                          dateStyle: "short",
                          timeStyle: "short",
                        })}
                      </time>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="sm"
                        className="flex-1"
                        onClick={() => handleFollowUpStatus(fu.id, "COMPLETED")}
                      >
                        Complete
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleFollowUpStatus(fu.id, "SKIPPED")}
                      >
                        Skip
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Edit Lead Modal */}
      <LeadFormModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        onSuccess={() => void loadLead()}
        initialLead={lead}
      />

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDeleteLead}
        loading={deleting}
        title={`Delete ${lead.name}?`}
        description="This permanently removes this lead and all call, follow-up, and task history."
        confirmLabel="Delete Lead"
      />

      {/* Log Call Modal */}
      <Modal
        open={callModalOpen}
        onClose={() => setCallModalOpen(false)}
        title={`Log Call — ${lead.name}`}
        description={lead.company || undefined}
      >
        <CallLogForm
          lead={lead}
          onSubmit={handleLogCall}
          loading={callSaving}
          onCancel={() => setCallModalOpen(false)}
        />
      </Modal>

      {/* Create Task Modal */}
      <Modal
        open={taskModalOpen}
        onClose={() => setTaskModalOpen(false)}
        title={`Create Task for ${lead.name}`}
      >
        <TaskForm
          leads={[{ id: lead.id, name: lead.name, company: lead.company }]}
          defaultLeadId={lead.id}
          onSubmit={handleCreateTask}
          loading={taskSaving}
        />
      </Modal>

      {/* Add Note Modal */}
      <Modal
        open={noteModalOpen}
        onClose={() => setNoteModalOpen(false)}
        title="Add Activity Note"
        description={`Record an interaction for ${lead.name}.`}
      >
        <form onSubmit={handleAddNote} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
              Activity Type
            </label>
            <Select
              value={noteType}
              onChange={(e) => setNoteType(e.target.value as "NOTE" | "EMAIL")}
            >
              <option value="NOTE">Note</option>
              <option value="EMAIL">Email Touch</option>
            </Select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
              Details
            </label>
            <Textarea
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder="Write meeting notes, objections, or next steps..."
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setNoteModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="gradient" disabled={noteSaving}>
              {noteSaving ? "Saving..." : "Save Activity"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Log LinkedIn Activity Modal */}
      <Modal
        open={linkedinModalOpen}
        onClose={() => setLinkedinModalOpen(false)}
        title={`Log LinkedIn Activity — ${lead.name}`}
      >
        <form onSubmit={handleLogLinkedIn} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Activity Type
              </label>
              <Select
                value={linkedinType}
                onChange={(e) => setLinkedinType(e.target.value)}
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
                value={linkedinStatus}
                onChange={(e) => setLinkedinStatus(e.target.value)}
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
              Date & Time
            </label>
            <Input
              type="datetime-local"
              value={linkedinDate}
              onChange={(e) => setLinkedinDate(e.target.value)}
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setLinkedinModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="gradient" disabled={linkedinSaving}>
              {linkedinSaving ? "Saving..." : "Log Activity"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Email Composer Modal */}
      <Modal
        open={emailOpen}
        onClose={() => setEmailOpen(false)}
        title={`Email ${lead.name}`}
        description="Pick a template or draft with AI, then review before sending."
        maxWidthClass="max-w-2xl"
      >
        <EmailComposer
          leadId={lead.id}
          onSent={() => {
            setEmailOpen(false);
            void loadLead();
          }}
        />
      </Modal>

      {/* AI Result Modal */}
      <Modal
        open={Boolean(aiResult)}
        onClose={() => setAiResult(null)}
        title={aiResult?.title || "AI result"}
        description="Review before acting. AI output is logged in the AI content log."
        maxWidthClass="max-w-xl"
      >
        {aiResult && (
          <div className="space-y-4">
            <p className="whitespace-pre-line text-sm leading-relaxed">{aiResult.summary}</p>
            {aiResult.points.length > 0 && (
              <div>
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Suggested next steps
                </p>
                <ul className="space-y-1.5 text-sm">
                  {aiResult.points.map((point) => (
                    <li key={point} className="flex items-start gap-2">
                      <CheckCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {aiResult.suggestedStage && (
              <div className="flex items-center justify-between rounded-lg border border-border bg-muted/40 p-2 text-sm">
                <span>
                  Suggested stage: <strong>{aiResult.suggestedStage}</strong>
                </span>
                <Button size="sm" variant="sky" onClick={applySuggestedStage}>
                  Apply stage
                </Button>
              </div>
            )}
            <div className="flex justify-end">
              <Button variant="outline" onClick={() => setAiResult(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Privacy Modal */}
      <Modal
        open={privacyOpen}
        onClose={() => setPrivacyOpen(false)}
        title={`Consent & data privacy — ${lead.name}`}
        description="GDPR / India DPDP controls for this lead."
        maxWidthClass="max-w-xl"
      >
        <div className="space-y-5">
          <div className="space-y-2">
            <p className="text-sm font-semibold">Consent to contact</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="space-y-1 text-sm">
                <span className="text-muted-foreground">Status</span>
                <Select value={consentStatus} onChange={(e) => setConsentStatus(e.target.value)}>
                  <option value="UNKNOWN">Unknown</option>
                  <option value="GRANTED">Granted</option>
                  <option value="WITHDRAWN">Withdrawn</option>
                </Select>
              </label>
              <label className="space-y-1 text-sm">
                <span className="text-muted-foreground">Source</span>
                <Input
                  value={consentSource}
                  onChange={(e) => setConsentSource(e.target.value)}
                  placeholder="Website form, event, referral..."
                />
              </label>
            </div>
            <div className="flex justify-end">
              <Button size="sm" variant="gradient" onClick={handleConsentSave} disabled={consentSaving}>
                {consentSaving ? "Saving..." : "Save consent"}
              </Button>
            </div>
          </div>

          <div className="space-y-2 border-t border-border pt-4">
            <p className="text-sm font-semibold">Data subject request</p>
            <Input
              value={privacyReason}
              onChange={(e) => setPrivacyReason(e.target.value)}
              placeholder="Reason / reference (optional)"
            />
            <Button variant="outline" className="w-full justify-start" asChild>
              <a href={`/api/privacy/export/${lead.id}`} target="_blank" rel="noreferrer">
                <Download className="h-4 w-4" /> Export all lead data (JSON)
              </a>
            </Button>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => handleErase("anonymize")}
                disabled={privacyBusy}
              >
                Anonymize
              </Button>
              <Button
                variant="destructive"
                className="flex-1"
                onClick={() => handleErase("delete")}
                disabled={privacyBusy}
              >
                <Trash2 className="h-4 w-4" /> Delete permanently
              </Button>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Anonymizing strips names, email, phone, and research notes but keeps aggregate history.
              Deleting removes every related record. Both actions are written to the audit log.
            </p>
          </div>
        </div>
      </Modal>
    </div>
  );
}
