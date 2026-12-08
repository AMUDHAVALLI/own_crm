"use client";

import * as React from "react";
import Link from "next/link";
import {
  GitBranch,
  Plus,
  Trash2,
  PenSquare,
  Users,
  Clock,
  ArrowRight,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

interface Step {
  delayDays: number;
  action: { type: string; config: Record<string, string | number | boolean> };
}

interface Sequence {
  id: string;
  name: string;
  description: string | null;
  stepsJson: string;
  isActive: boolean;
  stopOnReply: boolean;
  _count: { enrollments: number };
  enrollments: Array<{ id: string }>;
}

interface LeadOption {
  id: string;
  name: string;
  company: string | null;
}

const ACTION_TYPES = [
  { value: "SEND_EMAIL", label: "Send email" },
  { value: "CREATE_TASK", label: "Create task" },
  { value: "CHANGE_STATUS", label: "Change status" },
  { value: "ADD_TAG", label: "Add tag" },
  { value: "NOTIFY", label: "Notify me" },
];

function parseSteps(value: string): Step[] {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function defaultConfig(type: string): Record<string, string | number | boolean> {
  switch (type) {
    case "SEND_EMAIL":
      return {
        subject: "Quick follow-up",
        body: "Hi {{first_name}},\n\nJust following up on my previous note. Worth a short call?\n\nBest,\n{{sender_name}}",
      };
    case "CREATE_TASK":
      return { title: "Follow up", dueInDays: 1, priority: "MEDIUM" };
    case "CHANGE_STATUS":
      return { status: "CONTACTED" };
    case "ADD_TAG":
      return { tag: "sequence" };
    default:
      return { title: "Sequence step", message: "Time for the next touch." };
  }
}

export default function SequencesPage() {
  const { toast } = useToast();
  const [sequences, setSequences] = React.useState<Sequence[]>([]);
  const [leads, setLeads] = React.useState<LeadOption[]>([]);
  const [loading, setLoading] = React.useState(true);

  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Sequence | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [name, setName] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [steps, setSteps] = React.useState<Step[]>([
    { delayDays: 0, action: { type: "SEND_EMAIL", config: defaultConfig("SEND_EMAIL") } },
  ]);
  const [isActive, setIsActive] = React.useState(true);
  const [stopOnReply, setStopOnReply] = React.useState(true);

  const [enrollSequence, setEnrollSequence] = React.useState<Sequence | null>(null);
  const [selectedLeadIds, setSelectedLeadIds] = React.useState<string[]>([]);
  const [enrolling, setEnrolling] = React.useState(false);

  const load = React.useCallback(async () => {
    try {
      const res = await fetch("/api/sequences");
      if (res.ok) {
        const data = await res.json();
        setSequences(data.sequences || []);
      }
    } catch {
      toast({ type: "error", title: "Could not load sequences" });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  React.useEffect(() => {
    void load();
    fetch("/api/leads?pageSize=100")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setLeads(data?.leads || []))
      .catch(() => {});
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setDescription("");
    setSteps([{ delayDays: 0, action: { type: "SEND_EMAIL", config: defaultConfig("SEND_EMAIL") } }]);
    setIsActive(true);
    setStopOnReply(true);
    setModalOpen(true);
  };

  const openEdit = (sequence: Sequence) => {
    setEditing(sequence);
    setName(sequence.name);
    setDescription(sequence.description || "");
    setSteps(parseSteps(sequence.stepsJson));
    setIsActive(sequence.isActive);
    setStopOnReply(sequence.stopOnReply);
    setModalOpen(true);
  };

  const updateStep = (index: number, patch: Partial<Step>) => {
    setSteps((prev) => prev.map((step, i) => (i === index ? { ...step, ...patch } : step)));
  };

  const changeStepType = (index: number, type: string) => {
    updateStep(index, { action: { type, config: defaultConfig(type) } });
  };

  const updateConfig = (index: number, key: string, value: string | number | boolean) => {
    setSteps((prev) =>
      prev.map((step, i) =>
        i === index
          ? { ...step, action: { ...step.action, config: { ...step.action.config, [key]: value } } }
          : step
      )
    );
  };

  const save = async () => {
    if (!name.trim()) {
      toast({ type: "error", title: "Name the sequence" });
      return;
    }
    if (steps.length === 0) {
      toast({ type: "error", title: "Add at least one step" });
      return;
    }
    setSaving(true);
    try {
      const url = editing ? `/api/sequences/${editing.id}` : "/api/sequences";
      const res = await fetch(url, {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, description: description || null, steps, isActive, stopOnReply }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast({ type: "error", title: "Could not save sequence", description: data.error });
        return;
      }
      toast({ type: "success", title: editing ? "Sequence updated" : "Sequence created" });
      setModalOpen(false);
      await load();
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (sequence: Sequence) => {
    const res = await fetch(`/api/sequences/${sequence.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !sequence.isActive }),
    });
    if (res.ok) {
      setSequences((prev) =>
        prev.map((item) =>
          item.id === sequence.id ? { ...item, isActive: !item.isActive } : item
        )
      );
    }
  };

  const remove = async (sequence: Sequence) => {
    if (!window.confirm(`Delete sequence "${sequence.name}"?`)) return;
    const res = await fetch(`/api/sequences/${sequence.id}`, { method: "DELETE" });
    if (res.ok) {
      toast({ type: "success", title: "Sequence deleted" });
      await load();
    }
  };

  const enroll = async () => {
    if (!enrollSequence || selectedLeadIds.length === 0) return;
    setEnrolling(true);
    try {
      const res = await fetch(`/api/sequences/${enrollSequence.id}/enroll`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leadIds: selectedLeadIds }),
      });
      const data = await res.json();
      if (res.ok) {
        toast({
          type: "success",
          title: "Leads enrolled",
          description: `${data.enrolled} enrolled${data.skipped ? `, ${data.skipped} skipped` : ""}.`,
        });
        setEnrollSequence(null);
        setSelectedLeadIds([]);
        await load();
      } else {
        toast({ type: "error", title: "Could not enroll", description: data.error });
      }
    } finally {
      setEnrolling(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Sequences</h1>
          <p className="text-sm text-muted-foreground">
            Multi-step, time-delayed outreach that stops automatically when a lead replies.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" asChild>
            <Link href="/dashboard/automations">Rules</Link>
          </Button>
          <Button variant="gradient" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            New sequence
          </Button>
        </div>
      </div>

      <Card className="border-teal-200 bg-teal-50/60 dark:border-teal-900 dark:bg-teal-950/20">
        <CardContent className="flex items-start gap-3 p-4 text-sm">
          <ShieldCheck className="mt-0.5 h-4 w-4 text-primary" />
          <p className="text-muted-foreground">
            Steps run from the scheduler. Call <code className="rounded bg-muted px-1">POST /api/cron</code>{" "}
            with your <code className="rounded bg-muted px-1">CRON_SECRET</code> daily (or more often)
            to process due steps.
          </p>
        </CardContent>
      </Card>

      {loading ? (
        <p className="py-12 text-center text-sm text-muted-foreground">Loading sequences...</p>
      ) : sequences.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
            <div className="rounded-2xl bg-primary/10 p-3 text-primary">
              <GitBranch className="h-6 w-6" />
            </div>
            <p className="font-semibold">No sequences yet</p>
            <p className="max-w-md text-sm text-muted-foreground">
              Build a 3-step email sequence with a task on day 3 and a final call prompt on day 7.
            </p>
            <Button variant="gradient" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Create a sequence
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {sequences.map((sequence) => {
            const sequenceSteps = parseSteps(sequence.stepsJson);
            return (
              <Card key={sequence.id} className={cn(!sequence.isActive && "opacity-70")}>
                <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-base">
                      {sequence.name}
                      <Badge variant={sequence.isActive ? "success" : "secondary"}>
                        {sequence.isActive ? "Active" : "Paused"}
                      </Badge>
                    </CardTitle>
                    <CardDescription className="mt-1">
                      {sequence.description || `${sequenceSteps.length} steps`}
                    </CardDescription>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggle(sequence)}
                    className={cn(
                      "relative h-5 w-9 shrink-0 rounded-full transition-colors",
                      sequence.isActive ? "bg-[#0084d1]" : "bg-muted"
                    )}
                    aria-label="Toggle sequence"
                  >
                    <span
                      className={cn(
                        "absolute top-0.5 h-4 w-4 rounded-full bg-white transition-transform",
                        sequence.isActive ? "left-[18px]" : "left-0.5"
                      )}
                    />
                  </button>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="space-y-1.5">
                    {sequenceSteps.map((step, index) => (
                      <div key={index} className="flex items-center gap-2 text-sm">
                        <Badge variant="outline" className="w-14 justify-center">
                          Day {step.delayDays}
                        </Badge>
                        <ArrowRight className="h-3 w-3 text-muted-foreground" />
                        <span className="text-muted-foreground">
                          {ACTION_TYPES.find((type) => type.value === step.action.type)?.label ||
                            step.action.type}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
                    <span className="flex items-center gap-3">
                      <span className="flex items-center gap-1">
                        <Users className="h-3.5 w-3.5" />
                        {sequence.enrollments.length} active / {sequence._count.enrollments} total
                      </span>
                      {sequence.stopOnReply && (
                        <span className="flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" /> stops on reply
                        </span>
                      )}
                    </span>
                    <div className="flex gap-1">
                      <Button
                        size="sm"
                        variant="sky"
                        onClick={() => {
                          setEnrollSequence(sequence);
                          setSelectedLeadIds([]);
                        }}
                      >
                        Enroll
                      </Button>
                      <Button size="icon" variant="ghost" onClick={() => openEdit(sequence)}>
                        <PenSquare className="h-3.5 w-3.5" />
                      </Button>
                      <Button size="icon" variant="ghost" onClick={() => remove(sequence)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit sequence" : "New sequence"}
        description="Steps run in order. Day is the delay after the previous step (or enrollment)."
        maxWidthClass="max-w-3xl"
      >
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-sm">
              <span className="text-muted-foreground">Name</span>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="7-day warm outreach" />
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-muted-foreground">Description</span>
              <Input value={description} onChange={(e) => setDescription(e.target.value)} />
            </label>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold">Steps</p>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setSteps((prev) => [
                    ...prev,
                    { delayDays: 3, action: { type: "SEND_EMAIL", config: defaultConfig("SEND_EMAIL") } },
                  ])
                }
              >
                <Plus className="h-3.5 w-3.5" /> Add step
              </Button>
            </div>
            {steps.map((step, index) => (
              <div key={index} className="space-y-2 rounded-lg border border-border p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-muted-foreground">Step {index + 1}</span>
                  <label className="flex items-center gap-1 text-xs text-muted-foreground">
                    after
                    <Input
                      type="number"
                      min={0}
                      value={step.delayDays}
                      onChange={(e) => updateStep(index, { delayDays: Number(e.target.value) })}
                      className="h-8 w-20"
                    />
                    days
                  </label>
                  <Select
                    value={step.action.type}
                    onChange={(e) => changeStepType(index, e.target.value)}
                    className="h-8 w-40"
                  >
                    {ACTION_TYPES.map((type) => (
                      <option key={type.value} value={type.value}>
                        {type.label}
                      </option>
                    ))}
                  </Select>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="ml-auto"
                    onClick={() => setSteps((prev) => prev.filter((_, i) => i !== index))}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
                {step.action.type === "SEND_EMAIL" && (
                  <div className="space-y-2">
                    <Input
                      value={String(step.action.config.subject || "")}
                      onChange={(e) => updateConfig(index, "subject", e.target.value)}
                      placeholder="Subject"
                      className="h-9"
                    />
                    <Textarea
                      value={String(step.action.config.body || "")}
                      onChange={(e) => updateConfig(index, "body", e.target.value)}
                      placeholder="Body"
                      className="min-h-[90px] text-xs"
                    />
                  </div>
                )}
                {step.action.type === "CREATE_TASK" && (
                  <div className="grid gap-2 sm:grid-cols-3">
                    <Input
                      value={String(step.action.config.title || "")}
                      onChange={(e) => updateConfig(index, "title", e.target.value)}
                      placeholder="Task title"
                      className="h-9"
                    />
                    <Input
                      type="number"
                      min={0}
                      value={Number(step.action.config.dueInDays ?? 1)}
                      onChange={(e) => updateConfig(index, "dueInDays", Number(e.target.value))}
                      className="h-9"
                    />
                    <Select
                      value={String(step.action.config.priority || "MEDIUM")}
                      onChange={(e) => updateConfig(index, "priority", e.target.value)}
                      className="h-9"
                    >
                      <option value="LOW">Low</option>
                      <option value="MEDIUM">Medium</option>
                      <option value="HIGH">High</option>
                    </Select>
                  </div>
                )}
                {step.action.type === "CHANGE_STATUS" && (
                  <Select
                    value={String(step.action.config.status || "CONTACTED")}
                    onChange={(e) => updateConfig(index, "status", e.target.value)}
                    className="h-9"
                  >
                    {["NEW", "CONTACTED", "INTERESTED", "MEETING", "PROPOSAL", "WON", "LOST"].map(
                      (status) => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      )
                    )}
                  </Select>
                )}
                {step.action.type === "ADD_TAG" && (
                  <Input
                    value={String(step.action.config.tag || "")}
                    onChange={(e) => updateConfig(index, "tag", e.target.value)}
                    placeholder="Tag"
                    className="h-9"
                  />
                )}
                {step.action.type === "NOTIFY" && (
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Input
                      value={String(step.action.config.title || "")}
                      onChange={(e) => updateConfig(index, "title", e.target.value)}
                      placeholder="Title"
                      className="h-9"
                    />
                    <Input
                      value={String(step.action.config.message || "")}
                      onChange={(e) => updateConfig(index, "message", e.target.value)}
                      placeholder="Message"
                      className="h-9"
                    />
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-4 border-t border-border pt-3">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 accent-[#0084d1]"
              />
              Active
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={stopOnReply}
                onChange={(e) => setStopOnReply(e.target.checked)}
                className="h-4 w-4 accent-[#0084d1]"
              />
              Stop when the lead replies
            </label>
            <div className="ml-auto flex gap-2">
              <Button variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button variant="gradient" onClick={save} disabled={saving}>
                {saving ? "Saving..." : editing ? "Save changes" : "Create sequence"}
              </Button>
            </div>
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(enrollSequence)}
        onClose={() => setEnrollSequence(null)}
        title={`Enroll leads: ${enrollSequence?.name || ""}`}
        description="Select the leads that should start this sequence."
      >
        <div className="space-y-4">
          <div className="max-h-64 space-y-1 overflow-y-auto rounded-lg border border-border p-2">
            {leads.length === 0 ? (
              <p className="p-3 text-sm text-muted-foreground">No leads available.</p>
            ) : (
              leads.map((lead) => (
                <label
                  key={lead.id}
                  className="flex cursor-pointer items-center gap-2 rounded-md p-2 text-sm hover:bg-muted"
                >
                  <input
                    type="checkbox"
                    checked={selectedLeadIds.includes(lead.id)}
                    onChange={(e) =>
                      setSelectedLeadIds((prev) =>
                        e.target.checked
                          ? [...prev, lead.id]
                          : prev.filter((id) => id !== lead.id)
                      )
                    }
                    className="h-4 w-4 accent-[#0084d1]"
                  />
                  <span>{lead.name}</span>
                  {lead.company && (
                    <span className="text-xs text-muted-foreground">{lead.company}</span>
                  )}
                </label>
              ))
            )}
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setEnrollSequence(null)}>
              Cancel
            </Button>
            <Button
              variant="gradient"
              onClick={enroll}
              disabled={enrolling || selectedLeadIds.length === 0}
            >
              {enrolling ? "Enrolling..." : `Enroll ${selectedLeadIds.length || ""}`}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
