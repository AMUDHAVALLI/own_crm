"use client";

import * as React from "react";
import Link from "next/link";
import {
  Trash2,
  Edit2,
  Plus,
  Mail,
  Phone,
  Link2,
  ArrowLeft,
  Zap,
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
import { Modal } from "@/components/ui/modal";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  FollowUpRuleForm,
  type FollowUpRuleFormValues,
} from "@/components/follow-ups/follow-up-rule-form";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

interface FollowUpRule {
  id: string;
  name: string;
  outcome: string;
  delayDays: number;
  actionType: string;
  isActive: boolean;
  _count?: { followUps: number };
}

const STARTER_TEMPLATES: FollowUpRuleFormValues[] = [
  {
    name: "No Answer Follow-up",
    outcome: "NO_ANSWER",
    delayDays: 2,
    actionType: "CALL",
    isActive: true,
  },
  {
    name: "Callback Reminder",
    outcome: "CALLBACK",
    delayDays: 1,
    actionType: "CALL",
    isActive: true,
  },
  {
    name: "Interested Email Touch",
    outcome: "INTERESTED",
    delayDays: 0,
    actionType: "EMAIL",
    isActive: true,
  },
];

export default function FollowUpRulesPage() {
  const { toast } = useToast();
  const [rules, setRules] = React.useState<FollowUpRule[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [openForm, setOpenForm] = React.useState(false);
  const [formInitial, setFormInitial] =
    React.useState<FollowUpRuleFormValues | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [deleteTarget, setDeleteTarget] = React.useState<FollowUpRule | null>(
    null
  );
  const [deleting, setDeleting] = React.useState(false);

  const fetchRules = React.useCallback(async () => {
    try {
      const res = await fetch("/api/follow-up-rules");
      if (res.ok) {
        const data: FollowUpRule[] = await res.json();
        setRules(data || []);
      }
    } catch {
      toast({ type: "error", title: "Failed to load rules" });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  React.useEffect(() => {
    let cancelled = false;
    fetch("/api/follow-up-rules")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: FollowUpRule[] | null) => {
        if (!cancelled && data) setRules(data || []);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleCreate = () => {
    setFormInitial(null);
    setOpenForm(true);
  };

  const handleEdit = (rule: FollowUpRule) => {
    setFormInitial({
      id: rule.id,
      name: rule.name,
      outcome: rule.outcome,
      delayDays: rule.delayDays,
      actionType: rule.actionType,
      isActive: rule.isActive,
    });
    setOpenForm(true);
  };

  const handleSave = async (data: {
    name: string;
    outcome: string;
    delayDays: number;
    actionType: string;
    isActive: boolean;
  }) => {
    setSaving(true);
    try {
      const isEdit = Boolean(formInitial?.id);
      const url = isEdit
        ? `/api/follow-up-rules/${formInitial!.id}`
        : "/api/follow-up-rules";
      const method = isEdit ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });

      if (res.ok) {
        toast({
          type: "success",
          title: isEdit ? "Rule updated" : "Rule created",
        });
        setOpenForm(false);
        setFormInitial(null);
        await fetchRules();
      } else {
        const err = await res.json().catch(() => ({}));
        toast({
          type: "error",
          title: "Failed to save rule",
          description: err.error,
        });
      }
    } catch {
      toast({ type: "error", title: "Network error" });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (rule: FollowUpRule) => {
    try {
      const res = await fetch(`/api/follow-up-rules/${rule.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !rule.isActive }),
      });
      if (res.ok) {
        toast({
          type: "success",
          title: rule.isActive ? "Rule paused" : "Rule activated",
        });
        await fetchRules();
      }
    } catch {
      toast({ type: "error", title: "Failed to toggle rule" });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/follow-up-rules/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        toast({ type: "success", title: "Rule deleted" });
        setDeleteTarget(null);
        await fetchRules();
      } else {
        toast({ type: "error", title: "Failed to delete rule" });
      }
    } catch {
      toast({ type: "error", title: "Network error" });
    } finally {
      setDeleting(false);
    }
  };

  const actionTypeIcons: Record<string, React.ElementType> = {
    CALL: Phone,
    EMAIL: Mail,
    LINKEDIN: Link2,
  };

  const outcomeColors: Record<string, string> = {
    NO_ANSWER: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
    CONNECTED: "bg-sky-100 text-[#0084d1] dark:bg-sky-950/70 dark:text-sky-300",
    INTERESTED: "bg-teal-100 text-teal-800 dark:bg-teal-950/70 dark:text-teal-300",
    NOT_INTERESTED: "bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300",
    CALLBACK: "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300",
  };

  if (loading) {
    return (
      <div className="flex h-[400px] items-center justify-center">
        <p className="text-sm text-muted-foreground">Loading rules...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <Button variant="ghost" size="sm" asChild className="-ml-2 mb-1">
            <Link href="/dashboard/follow-ups">
              <ArrowLeft className="h-4 w-4" />
              Back to Follow-ups
            </Link>
          </Button>
          <h1 className="text-2xl font-bold tracking-tight">Follow-up Rules</h1>
          <p className="text-sm text-muted-foreground">
            Automatically schedule follow-ups whenever a call outcome is logged
          </p>
        </div>
        <Button variant="gradient" onClick={handleCreate}>
          <Plus className="h-4 w-4" />
          Create Rule
        </Button>
      </div>

      {/* Rules List */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Configured Rules</CardTitle>
          <CardDescription>
            {rules.length} rule{rules.length !== 1 ? "s" : ""} configured
          </CardDescription>
        </CardHeader>
        <CardContent>
          {rules.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Zap className="mb-3 h-10 w-10 text-brand-sky" />
              <p className="text-sm font-medium text-muted-foreground">
                No follow-up rules yet. Create one or pick a starter template below.
              </p>
              <Button variant="gradient" onClick={handleCreate} className="mt-4">
                <Plus className="h-4 w-4" />
                Create Your First Rule
              </Button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {rules.map((rule) => {
                const ActionIcon = actionTypeIcons[rule.actionType] || Phone;
                return (
                  <div
                    key={rule.id}
                    className="flex flex-col gap-3 rounded-xl border border-border bg-background/70 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold">{rule.name}</h3>
                        <Badge variant={rule.isActive ? "success" : "outline"}>
                          {rule.isActive ? "Active" : "Paused"}
                        </Badge>
                        {rule._count && (
                          <span className="text-xs text-muted-foreground">
                            • {rule._count.followUps} triggered
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span
                          className={cn(
                            "rounded-md px-2 py-0.5 font-semibold",
                            outcomeColors[rule.outcome] || "bg-muted"
                          )}
                        >
                          {rule.outcome.replace(/_/g, " ")}
                        </span>
                        <span>→</span>
                        <span className="inline-flex items-center gap-1 font-medium text-foreground">
                          <ActionIcon className="h-3.5 w-3.5 text-brand-sky" />
                          {rule.actionType}
                        </span>
                        <span>
                          in {rule.delayDays} day{rule.delayDays !== 1 ? "s" : ""}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleToggleActive(rule)}
                      >
                        {rule.isActive ? "Pause" : "Activate"}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleEdit(rule)}
                        aria-label={`Edit ${rule.name}`}
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive hover:bg-destructive/10"
                        onClick={() => setDeleteTarget(rule)}
                        aria-label={`Delete ${rule.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Starter Templates */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Suggested Starter Rules</CardTitle>
          <CardDescription>
            Click &quot;Use Template&quot; to prefill and customize any starter cadence
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {STARTER_TEMPLATES.map((tpl) => (
            <div
              key={tpl.name}
              className="flex flex-col gap-3 rounded-xl border border-border bg-background/60 p-3.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <p className="text-sm font-semibold">{tpl.name}</p>
                <p className="text-xs text-muted-foreground">
                  When outcome is {tpl.outcome.replace(/_/g, " ")} → schedule{" "}
                  {tpl.actionType} in {tpl.delayDays} day
                  {tpl.delayDays !== 1 ? "s" : ""}
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setFormInitial(tpl);
                  setOpenForm(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                Use Template
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>

      <Modal
        open={openForm}
        onClose={() => {
          setOpenForm(false);
          setFormInitial(null);
        }}
        title={formInitial?.id ? "Edit Follow-up Rule" : "Create Follow-up Rule"}
        description="Define what happens automatically after logging a call."
      >
        <FollowUpRuleForm
          key={formInitial?.id || formInitial?.name || "new-rule"}
          rule={formInitial}
          onSubmit={handleSave}
          onCancel={() => {
            setOpenForm(false);
            setFormInitial(null);
          }}
          loading={saving}
        />
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title={`Delete rule "${deleteTarget?.name || ""}"?`}
        description="Future calls will no longer auto-schedule follow-ups from this rule."
        confirmLabel="Delete Rule"
      />
    </div>
  );
}
