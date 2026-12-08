"use client";

import * as React from "react";
import Link from "next/link";
import {
  Zap,
  Plus,
  Trash2,
  PenSquare,
  Play,
  CheckCircle2,
  XCircle,
  Clock,
  GitBranch,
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

interface Condition {
  field: string;
  operator: string;
  value: string;
}

interface Action {
  type: string;
  config: Record<string, string | number | boolean>;
}

interface Rule {
  id: string;
  name: string;
  description: string | null;
  trigger: string;
  conditionsJson: string;
  actionsJson: string;
  isActive: boolean;
  stopOnReply: boolean;
  runCount: number;
  lastRunAt: string | null;
  _count: { runs: number };
}

interface Run {
  id: string;
  status: string;
  trigger: string;
  actionsResult: string | null;
  error: string | null;
  createdAt: string;
  rule: { id: string; name: string };
  lead: { id: string; name: string } | null;
}

interface Sequence {
  id: string;
  name: string;
}

interface UserOption {
  id: string;
  name: string | null;
  email: string | null;
}

interface LeadOption {
  id: string;
  name: string;
}

const TRIGGERS = [
  { value: "STATUS_CHANGED", label: "Lead status changed" },
  { value: "CALL_OUTCOME", label: "Call outcome logged" },
  { value: "EMAIL_REPLIED", label: "Lead replied by email" },
  { value: "NO_ACTIVITY", label: "No activity for X days" },
  { value: "LEAD_CREATED", label: "Lead created" },
  { value: "PROPOSAL_ACCEPTED", label: "Proposal accepted" },
];

const CONDITION_FIELDS = [
  { value: "status", label: "Status" },
  { value: "priority", label: "Priority" },
  { value: "source", label: "Source" },
  { value: "tag", label: "Tag" },
  { value: "callOutcome", label: "Call outcome" },
  { value: "emailReplied", label: "Email replied" },
  { value: "noActivityDays", label: "Days without activity" },
];

const OPERATORS = [
  { value: "equals", label: "equals" },
  { value: "not_equals", label: "does not equal" },
  { value: "contains", label: "contains" },
  { value: "greater_than", label: "greater than" },
  { value: "less_than", label: "less than" },
];

const ACTION_TYPES = [
  { value: "CREATE_TASK", label: "Create a task" },
  { value: "SEND_EMAIL", label: "Send an email" },
  { value: "CHANGE_STATUS", label: "Change status" },
  { value: "ASSIGN_OWNER", label: "Assign owner" },
  { value: "ADD_TAG", label: "Add tag" },
  { value: "NOTIFY", label: "Send notification" },
  { value: "ENROLL_SEQUENCE", label: "Enroll in sequence" },
];

const STATUSES = ["NEW", "CONTACTED", "INTERESTED", "MEETING", "PROPOSAL", "WON", "LOST"];

function parseJson<T>(value: string, fallback: T): T {
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export default function AutomationsPage() {
  const { toast } = useToast();
  const [rules, setRules] = React.useState<Rule[]>([]);
  const [runs, setRuns] = React.useState<Run[]>([]);
  const [sequences, setSequences] = React.useState<Sequence[]>([]);
  const [users, setUsers] = React.useState<UserOption[]>([]);
  const [leads, setLeads] = React.useState<LeadOption[]>([]);
  const [loading, setLoading] = React.useState(true);

  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Rule | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [name, setName] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [trigger, setTrigger] = React.useState("STATUS_CHANGED");
  const [conditions, setConditions] = React.useState<Condition[]>([]);
  const [actions, setActions] = React.useState<Action[]>([
    { type: "CREATE_TASK", config: { title: "Follow up", dueInDays: 1, priority: "MEDIUM" } },
  ]);
  const [isActive, setIsActive] = React.useState(true);
  const [stopOnReply, setStopOnReply] = React.useState(true);

  const [testRule, setTestRule] = React.useState<Rule | null>(null);
  const [testLeadId, setTestLeadId] = React.useState("");
  const [testing, setTesting] = React.useState(false);
  const [testResult, setTestResult] = React.useState<Run | null>(null);

  const load = React.useCallback(async () => {
    try {
      const res = await fetch("/api/automations");
      if (res.ok) {
        const data = await res.json();
        setRules(data.rules || []);
        setRuns(data.recentRuns || []);
      }
    } catch {
      toast({ type: "error", title: "Could not load automations" });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  React.useEffect(() => {
    void load();
    fetch("/api/sequences")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setSequences(data?.sequences || []))
      .catch(() => {});
    fetch("/api/users")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setUsers(data?.users || []))
      .catch(() => {});
    fetch("/api/leads?pageSize=100")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setLeads(data?.leads || []))
      .catch(() => {});
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setDescription("");
    setTrigger("STATUS_CHANGED");
    setConditions([]);
    setActions([
      { type: "CREATE_TASK", config: { title: "Follow up", dueInDays: 1, priority: "MEDIUM" } },
    ]);
    setIsActive(true);
    setStopOnReply(true);
    setModalOpen(true);
  };

  const openEdit = (rule: Rule) => {
    setEditing(rule);
    setName(rule.name);
    setDescription(rule.description || "");
    setTrigger(rule.trigger);
    setConditions(parseJson<Condition[]>(rule.conditionsJson, []));
    setActions(parseJson<Action[]>(rule.actionsJson, []));
    setIsActive(rule.isActive);
    setStopOnReply(rule.stopOnReply);
    setModalOpen(true);
  };

  const updateAction = (index: number, patch: Partial<Action>) => {
    setActions((prev) =>
      prev.map((action, i) =>
        i === index
          ? {
              ...action,
              ...patch,
              config: { ...action.config, ...(patch.config || {}) },
            }
          : action
      )
    );
  };

  const changeActionType = (index: number, type: string) => {
    const defaults: Record<string, Record<string, string | number | boolean>> = {
      CREATE_TASK: { title: "Follow up", dueInDays: 1, priority: "MEDIUM" },
      SEND_EMAIL: { subject: "Following up", body: "Hi {{first_name}},\n\nJust following up." },
      CHANGE_STATUS: { status: "CONTACTED" },
      ASSIGN_OWNER: { userId: "" },
      ADD_TAG: { tag: "" },
      NOTIFY: { title: "Automation", message: "A rule ran for this lead." },
      ENROLL_SEQUENCE: { sequenceId: "" },
    };
    updateAction(index, { type, config: defaults[type] || {} });
  };

  const save = async () => {
    if (!name.trim()) {
      toast({ type: "error", title: "Give the rule a name" });
      return;
    }
    if (actions.length === 0) {
      toast({ type: "error", title: "Add at least one action" });
      return;
    }
    setSaving(true);
    try {
      const url = editing ? `/api/automations/${editing.id}` : "/api/automations";
      const res = await fetch(url, {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          description: description || null,
          trigger,
          conditions: conditions.filter((condition) => condition.field),
          actions,
          isActive,
          stopOnReply,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast({ type: "error", title: "Could not save rule", description: data.error });
        return;
      }
      toast({ type: "success", title: editing ? "Rule updated" : "Rule created" });
      setModalOpen(false);
      await load();
    } finally {
      setSaving(false);
    }
  };

  const toggleRule = async (rule: Rule) => {
    const res = await fetch(`/api/automations/${rule.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !rule.isActive }),
    });
    if (res.ok) {
      setRules((prev) =>
        prev.map((item) => (item.id === rule.id ? { ...item, isActive: !item.isActive } : item))
      );
    }
  };

  const removeRule = async (rule: Rule) => {
    if (!window.confirm(`Delete rule "${rule.name}"?`)) return;
    const res = await fetch(`/api/automations/${rule.id}`, { method: "DELETE" });
    if (res.ok) {
      toast({ type: "success", title: "Rule deleted" });
      await load();
    }
  };

  const runTest = async () => {
    if (!testRule || !testLeadId) {
      toast({ type: "error", title: "Choose a lead to test with" });
      return;
    }
    setTesting(true);
    try {
      const res = await fetch(`/api/automations/${testRule.id}/test`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leadId: testLeadId }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ type: "error", title: "Test failed", description: data.error });
        return;
      }
      setTestResult(data.run || null);
      toast({ type: "success", title: "Rule executed — check the run result" });
      await load();
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Automations</h1>
          <p className="text-sm text-muted-foreground">
            Trigger → condition → action rules with run history and stop-on-reply.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" asChild>
            <Link href="/dashboard/sequences">
              <GitBranch className="h-4 w-4" />
              Sequences
            </Link>
          </Button>
          <Button variant="gradient" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            New rule
          </Button>
        </div>
      </div>

      <Card className="border-teal-200 bg-teal-50/60 dark:border-teal-900 dark:bg-teal-950/20">
        <CardContent className="flex items-start gap-3 p-4 text-sm">
          <ShieldCheck className="mt-0.5 h-4 w-4 text-primary" />
          <p className="text-muted-foreground">
            Automations only run for your own leads unless you are an admin. Emails and tasks are
            logged on the lead timeline, and every run is recorded for review.
          </p>
        </CardContent>
      </Card>

      {loading ? (
        <p className="py-12 text-center text-sm text-muted-foreground">Loading rules...</p>
      ) : rules.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
            <div className="rounded-2xl bg-primary/10 p-3 text-primary">
              <Zap className="h-6 w-6" />
            </div>
            <p className="font-semibold">No automations yet</p>
            <p className="max-w-md text-sm text-muted-foreground">
              Start with a simple rule: when a call outcome is “interested”, create a follow-up
              task and send an intro email.
            </p>
            <Button variant="gradient" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Create your first rule
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {rules.map((rule) => {
            const ruleConditions = parseJson<Condition[]>(rule.conditionsJson, []);
            const ruleActions = parseJson<Action[]>(rule.actionsJson, []);
            return (
              <Card key={rule.id} className={cn(!rule.isActive && "opacity-70")}>
                <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-base">
                      {rule.name}
                      <Badge variant={rule.isActive ? "success" : "secondary"}>
                        {rule.isActive ? "Active" : "Paused"}
                      </Badge>
                    </CardTitle>
                    <CardDescription className="mt-1">
                      {TRIGGERS.find((item) => item.value === rule.trigger)?.label || rule.trigger}
                      {rule.description ? ` · ${rule.description}` : ""}
                    </CardDescription>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleRule(rule)}
                    className={cn(
                      "relative h-5 w-9 shrink-0 rounded-full transition-colors",
                      rule.isActive ? "bg-[#0084d1]" : "bg-muted"
                    )}
                    aria-label="Toggle rule"
                  >
                    <span
                      className={cn(
                        "absolute top-0.5 h-4 w-4 rounded-full bg-white transition-transform",
                        rule.isActive ? "left-[18px]" : "left-0.5"
                      )}
                    />
                  </button>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div>
                    <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Conditions
                    </p>
                    {ruleConditions.length === 0 ? (
                      <p className="text-xs text-muted-foreground">Always run for this trigger</p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {ruleConditions.map((condition, index) => (
                          <Badge key={index} variant="outline" className="font-normal">
                            {condition.field} {condition.operator.replace(/_/g, " ")} {condition.value}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                  <div>
                    <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Actions
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {ruleActions.map((action, index) => (
                        <Badge key={index} variant="sky" className="font-normal">
                          {ACTION_TYPES.find((item) => item.value === action.type)?.label || action.type}
                        </Badge>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                    <p className="text-xs text-muted-foreground">
                      {rule.runCount} run{rule.runCount === 1 ? "" : "s"}
                      {rule.lastRunAt
                        ? ` · last ${new Date(rule.lastRunAt).toLocaleString()}`
                        : ""}
                    </p>
                    <div className="flex gap-1">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setTestRule(rule);
                          setTestResult(null);
                          setTestLeadId("");
                        }}
                      >
                        <Play className="h-3.5 w-3.5" />
                        Test
                      </Button>
                      <Button size="icon" variant="ghost" onClick={() => openEdit(rule)}>
                        <PenSquare className="h-3.5 w-3.5" />
                      </Button>
                      <Button size="icon" variant="ghost" onClick={() => removeRule(rule)}>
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

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Clock className="h-4 w-4" /> Run history
          </CardTitle>
          <CardDescription>Latest 25 automation runs with errors.</CardDescription>
        </CardHeader>
        <CardContent>
          {runs.length === 0 ? (
            <p className="text-sm text-muted-foreground">No runs recorded yet.</p>
          ) : (
            <div className="space-y-2">
              {runs.map((run) => (
                <div
                  key={run.id}
                  className="flex flex-col gap-1 rounded-lg border border-border p-2.5 text-sm sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    {run.status === "SUCCESS" ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
                    ) : (
                      <XCircle className="h-4 w-4 shrink-0 text-destructive" />
                    )}
                    <span className="truncate font-medium">{run.rule.name}</span>
                    {run.lead && (
                      <Link
                        href={`/dashboard/leads/${run.lead.id}`}
                        className="truncate text-xs text-brand-sky hover:underline"
                      >
                        {run.lead.name}
                      </Link>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Badge variant={run.status === "SUCCESS" ? "success" : "destructive"}>
                      {run.status}
                    </Badge>
                    <span>{new Date(run.createdAt).toLocaleString()}</span>
                  </div>
                  {run.error && (
                    <p className="w-full text-xs text-destructive sm:w-auto">{run.error}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit automation" : "New automation"}
        description="Choose what starts the rule, optional filters, then the actions to run."
        maxWidthClass="max-w-3xl"
      >
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-sm">
              <span className="text-muted-foreground">Name</span>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Interested call → follow up" />
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-muted-foreground">Trigger</span>
              <Select value={trigger} onChange={(e) => setTrigger(e.target.value)}>
                {TRIGGERS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </Select>
            </label>
          </div>

          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground">Description (optional)</span>
            <Input value={description} onChange={(e) => setDescription(e.target.value)} />
          </label>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold">Conditions</p>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setConditions((prev) => [...prev, { field: "status", operator: "equals", value: "INTERESTED" }])
                }
              >
                <Plus className="h-3.5 w-3.5" /> Add condition
              </Button>
            </div>
            {conditions.length === 0 && (
              <p className="rounded-lg border border-dashed border-border p-2 text-xs text-muted-foreground">
                No conditions — the rule runs every time the trigger fires.
              </p>
            )}
            {conditions.map((condition, index) => (
              <div key={index} className="flex flex-col gap-2 rounded-lg border border-border p-2 sm:flex-row sm:items-center">
                <Select
                  value={condition.field}
                  onChange={(e) =>
                    setConditions((prev) =>
                      prev.map((item, i) => (i === index ? { ...item, field: e.target.value } : item))
                    )
                  }
                  className="h-9 sm:w-40"
                >
                  {CONDITION_FIELDS.map((field) => (
                    <option key={field.value} value={field.value}>
                      {field.label}
                    </option>
                  ))}
                </Select>
                <Select
                  value={condition.operator}
                  onChange={(e) =>
                    setConditions((prev) =>
                      prev.map((item, i) => (i === index ? { ...item, operator: e.target.value } : item))
                    )
                  }
                  className="h-9 sm:w-36"
                >
                  {OPERATORS.map((operator) => (
                    <option key={operator.value} value={operator.value}>
                      {operator.label}
                    </option>
                  ))}
                </Select>
                <Input
                  value={condition.value}
                  onChange={(e) =>
                    setConditions((prev) =>
                      prev.map((item, i) => (i === index ? { ...item, value: e.target.value } : item))
                    )
                  }
                  className="h-9 flex-1"
                  placeholder="Value"
                />
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => setConditions((prev) => prev.filter((_, i) => i !== index))}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold">Actions</p>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setActions((prev) => [
                    ...prev,
                    { type: "CREATE_TASK", config: { title: "Follow up", dueInDays: 1, priority: "MEDIUM" } },
                  ])
                }
              >
                <Plus className="h-3.5 w-3.5" /> Add action
              </Button>
            </div>
            {actions.map((action, index) => (
              <div key={index} className="space-y-2 rounded-lg border border-border p-3">
                <div className="flex items-center gap-2">
                  <Select
                    value={action.type}
                    onChange={(e) => changeActionType(index, e.target.value)}
                    className="h-9"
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
                    onClick={() => setActions((prev) => prev.filter((_, i) => i !== index))}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
                <ActionConfig
                  action={action}
                  users={users}
                  sequences={sequences}
                  onChange={(config) => updateAction(index, { config })}
                />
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
              Stop emails if the lead replies
            </label>
            <div className="ml-auto flex gap-2">
              <Button variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button variant="gradient" onClick={save} disabled={saving}>
                {saving ? "Saving..." : editing ? "Save changes" : "Create rule"}
              </Button>
            </div>
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(testRule)}
        onClose={() => setTestRule(null)}
        title={`Test: ${testRule?.name || ""}`}
        description="Runs the rule once against a lead. Actions will execute for real."
      >
        <div className="space-y-4">
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground">Lead</span>
            <Select value={testLeadId} onChange={(e) => setTestLeadId(e.target.value)}>
              <option value="">Select a lead...</option>
              {leads.map((lead) => (
                <option key={lead.id} value={lead.id}>
                  {lead.name}
                </option>
              ))}
            </Select>
          </label>
          {testResult && (
            <div className="space-y-1 rounded-lg border border-border p-3 text-sm">
              <div className="flex items-center gap-2">
                <Badge variant={testResult.status === "SUCCESS" ? "success" : "destructive"}>
                  {testResult.status}
                </Badge>
                <span className="text-xs text-muted-foreground">
                  {new Date(testResult.createdAt).toLocaleString()}
                </span>
              </div>
              {testResult.actionsResult && (
                <pre className="whitespace-pre-wrap text-xs text-muted-foreground">
                  {testResult.actionsResult}
                </pre>
              )}
              {testResult.error && <p className="text-xs text-destructive">{testResult.error}</p>}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setTestRule(null)}>
              Close
            </Button>
            <Button variant="gradient" onClick={runTest} disabled={testing || !testLeadId}>
              <Play className="h-4 w-4" />
              {testing ? "Running..." : "Run test"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function ActionConfig({
  action,
  users,
  sequences,
  onChange,
}: {
  action: Action;
  users: UserOption[];
  sequences: Sequence[];
  onChange: (config: Record<string, string | number | boolean>) => void;
}) {
  const config = action.config;
  const set = (key: string, value: string | number | boolean) =>
    onChange({ ...config, [key]: value });

  switch (action.type) {
    case "CREATE_TASK":
      return (
        <div className="grid gap-2 sm:grid-cols-3">
          <Input
            value={String(config.title || "")}
            onChange={(e) => set("title", e.target.value)}
            placeholder="Task title"
            className="h-9"
          />
          <Input
            type="number"
            min={0}
            value={Number(config.dueInDays ?? 1)}
            onChange={(e) => set("dueInDays", Number(e.target.value))}
            placeholder="Due in days"
            className="h-9"
          />
          <Select
            value={String(config.priority || "MEDIUM")}
            onChange={(e) => set("priority", e.target.value)}
            className="h-9"
          >
            <option value="LOW">Low priority</option>
            <option value="MEDIUM">Medium priority</option>
            <option value="HIGH">High priority</option>
          </Select>
        </div>
      );
    case "SEND_EMAIL":
      return (
        <div className="space-y-2">
          <Input
            value={String(config.subject || "")}
            onChange={(e) => set("subject", e.target.value)}
            placeholder="Subject (merge fields allowed)"
            className="h-9"
          />
          <Textarea
            value={String(config.body || "")}
            onChange={(e) => set("body", e.target.value)}
            placeholder="Body (merge fields allowed)"
            className="min-h-[100px] text-xs"
          />
        </div>
      );
    case "CHANGE_STATUS":
      return (
        <Select
          value={String(config.status || "CONTACTED")}
          onChange={(e) => set("status", e.target.value)}
          className="h-9"
        >
          {STATUSES.map((status) => (
            <option key={status} value={status}>
              {status}
            </option>
          ))}
        </Select>
      );
    case "ASSIGN_OWNER":
      return (
        <Select
          value={String(config.userId || "")}
          onChange={(e) => set("userId", e.target.value)}
          className="h-9"
        >
          <option value="">Select a user...</option>
          {users.map((user) => (
            <option key={user.id} value={user.id}>
              {user.name || user.email}
            </option>
          ))}
        </Select>
      );
    case "ADD_TAG":
      return (
        <Input
          value={String(config.tag || "")}
          onChange={(e) => set("tag", e.target.value)}
          placeholder="Tag name"
          className="h-9"
        />
      );
    case "NOTIFY":
      return (
        <div className="grid gap-2 sm:grid-cols-2">
          <Input
            value={String(config.title || "")}
            onChange={(e) => set("title", e.target.value)}
            placeholder="Notification title"
            className="h-9"
          />
          <Input
            value={String(config.message || "")}
            onChange={(e) => set("message", e.target.value)}
            placeholder="Message"
            className="h-9"
          />
        </div>
      );
    case "ENROLL_SEQUENCE":
      return (
        <Select
          value={String(config.sequenceId || "")}
          onChange={(e) => set("sequenceId", e.target.value)}
          className="h-9"
        >
          <option value="">Select a sequence...</option>
          {sequences.map((sequence) => (
            <option key={sequence.id} value={sequence.id}>
              {sequence.name}
            </option>
          ))}
        </Select>
      );
    default:
      return null;
  }
}
