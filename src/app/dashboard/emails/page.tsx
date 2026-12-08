"use client";

import * as React from "react";
import Link from "next/link";
import {
  Inbox,
  Send,
  FileText,
  Plus,
  Eye,
  MousePointerClick,
  Trash2,
  PenSquare,
  MailWarning,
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
import { Input, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { EmailComposer, type LeadOption } from "@/components/email/email-composer";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

interface EmailRecord {
  id: string;
  direction: string;
  status: string;
  subject: string;
  bodyText: string | null;
  fromAddress: string;
  toAddress: string;
  provider: string;
  sentAt: string | null;
  receivedAt: string | null;
  openedAt: string | null;
  clickedAt: string | null;
  createdAt: string;
  error: string | null;
  lead: { id: string; name: string; company: string | null } | null;
}

interface Template {
  id: string;
  name: string;
  subject: string;
  body: string;
  category: string | null;
  isShared: boolean;
}

type Tab = "inbox" | "sent" | "drafts" | "compose" | "templates";

export default function EmailsPage() {
  const { toast } = useToast();
  const [tab, setTab] = React.useState<Tab>("inbox");
  const [emails, setEmails] = React.useState<EmailRecord[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [leads, setLeads] = React.useState<LeadOption[]>([]);
  const [templates, setTemplates] = React.useState<Template[]>([]);

  const [selected, setSelected] = React.useState<EmailRecord | null>(null);
  const [templateModal, setTemplateModal] = React.useState(false);
  const [editingTemplate, setEditingTemplate] = React.useState<Template | null>(null);
  const [templateName, setTemplateName] = React.useState("");
  const [templateSubject, setTemplateSubject] = React.useState("");
  const [templateBody, setTemplateBody] = React.useState("");
  const [savingTemplate, setSavingTemplate] = React.useState(false);

  const loadEmails = React.useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (tab === "inbox") params.set("direction", "INBOUND");
      if (tab === "sent") params.set("direction", "OUTBOUND");
      if (tab === "drafts") params.set("status", "DRAFT");
      params.set("pageSize", "50");
      const res = await fetch(`/api/emails?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setEmails(data.emails || []);
      }
    } catch {
      toast({ type: "error", title: "Could not load emails" });
    } finally {
      setLoading(false);
    }
  }, [tab, toast]);

  const loadTemplates = React.useCallback(async () => {
    const res = await fetch("/api/emails/templates");
    if (res.ok) {
      const data = await res.json();
      setTemplates(data.templates || []);
    }
  }, []);

  React.useEffect(() => {
    if (tab === "inbox" || tab === "sent" || tab === "drafts") {
      void loadEmails();
    }
  }, [tab, loadEmails]);

  React.useEffect(() => {
    fetch("/api/leads?pageSize=100")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.leads) {
          setLeads(
            data.leads.map((lead: LeadOption) => ({
              id: lead.id,
              name: lead.name,
              email: lead.email,
              company: lead.company,
            }))
          );
        }
      })
      .catch(() => {});
    void loadTemplates();
  }, [loadTemplates]);

  const openTemplateModal = (template?: Template) => {
    setEditingTemplate(template || null);
    setTemplateName(template?.name || "");
    setTemplateSubject(template?.subject || "");
    setTemplateBody(template?.body || "");
    setTemplateModal(true);
  };

  const saveTemplate = async () => {
    if (!templateName.trim() || !templateSubject.trim() || !templateBody.trim()) {
      toast({ type: "error", title: "Name, subject, and body are required" });
      return;
    }
    setSavingTemplate(true);
    try {
      const url = editingTemplate
        ? `/api/emails/templates/${editingTemplate.id}`
        : "/api/emails/templates";
      const res = await fetch(url, {
        method: editingTemplate ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: templateName,
          subject: templateSubject,
          body: templateBody,
        }),
      });
      if (res.ok) {
        toast({ type: "success", title: editingTemplate ? "Template updated" : "Template created" });
        setTemplateModal(false);
        await loadTemplates();
      } else {
        const data = await res.json().catch(() => ({}));
        toast({ type: "error", title: "Could not save template", description: data.error });
      }
    } finally {
      setSavingTemplate(false);
    }
  };

  const deleteTemplate = async (template: Template) => {
    if (!window.confirm(`Delete template "${template.name}"?`)) return;
    const res = await fetch(`/api/emails/templates/${template.id}`, { method: "DELETE" });
    if (res.ok) {
      toast({ type: "success", title: "Template deleted" });
      await loadTemplates();
    }
  };

  const deleteEmail = async (email: EmailRecord) => {
    if (!window.confirm("Delete this email record?")) return;
    const res = await fetch(`/api/emails/${email.id}`, { method: "DELETE" });
    if (res.ok) {
      toast({ type: "success", title: "Email removed" });
      setSelected(null);
      await loadEmails();
    }
  };

  const markSent = async (email: EmailRecord) => {
    const res = await fetch(`/api/emails/${email.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "SENT" }),
    });
    if (res.ok) {
      toast({ type: "success", title: "Marked as sent" });
      await loadEmails();
    }
  };

  const tabs: Array<{ key: Tab; label: string; icon: React.ElementType }> = [
    { key: "inbox", label: "Inbox", icon: Inbox },
    { key: "sent", label: "Sent", icon: Send },
    { key: "drafts", label: "Drafts", icon: FileText },
    { key: "compose", label: "Compose", icon: PenSquare },
    { key: "templates", label: "Templates", icon: MailWarning },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Email</h1>
          <p className="text-sm text-muted-foreground">
            Two-way email synchronised to lead timelines, with templates and tracking.
          </p>
        </div>
        <Button variant="gradient" onClick={() => setTab("compose")}>
          <PenSquare className="h-4 w-4" />
          Compose
        </Button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={cn(
                "inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition-all cursor-pointer",
                active
                  ? "bg-gradient-to-r from-[oklch(60%_.118_184.704)] to-[#0084d1] text-white shadow-sm"
                  : "bg-card border border-border text-muted-foreground hover:text-foreground"
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === "compose" ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">New email</CardTitle>
            <CardDescription>
              Merge fields are filled from the lead automatically. Nothing sends without you.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <EmailComposer leads={leads} onSent={loadEmails} />
          </CardContent>
        </Card>
      ) : tab === "templates" ? (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle className="text-base">Email templates</CardTitle>
              <CardDescription>Reusable messages with merge fields.</CardDescription>
            </div>
            <Button size="sm" variant="sky" onClick={() => openTemplateModal()}>
              <Plus className="h-3.5 w-3.5" />
              New template
            </Button>
          </CardHeader>
          <CardContent>
            {templates.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                No templates yet. Create your first outreach template.
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {templates.map((template) => (
                  <div key={template.id} className="rounded-xl border border-border p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold">{template.name}</p>
                        <p className="text-xs text-muted-foreground">{template.subject}</p>
                      </div>
                      <div className="flex gap-1">
                        <Button size="icon" variant="ghost" onClick={() => openTemplateModal(template)}>
                          <PenSquare className="h-3.5 w-3.5" />
                        </Button>
                        <Button size="icon" variant="ghost" onClick={() => deleteTemplate(template)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                    <p className="mt-2 line-clamp-4 whitespace-pre-line text-xs text-muted-foreground">
                      {template.body}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base capitalize">{tab}</CardTitle>
            <CardDescription>{emails.length} message(s)</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <p className="py-12 text-center text-sm text-muted-foreground">Loading...</p>
            ) : emails.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
                Nothing here yet. Connect a mailbox on the Integrations page to sync email.
              </p>
            ) : (
              <div className="divide-y divide-border">
                {emails.map((email) => (
                  <button
                    key={email.id}
                    type="button"
                    onClick={() => setSelected(email)}
                    className="flex w-full flex-col gap-1 py-3 text-left transition-colors hover:bg-muted/40 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{email.subject}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {email.direction === "INBOUND" ? "From" : "To"} {email.lead?.name || (email.direction === "INBOUND" ? email.fromAddress : email.toAddress)}
                        {email.lead?.company ? ` · ${email.lead.company}` : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {email.openedAt && (
                        <Badge variant="outline" className="gap-1">
                          <Eye className="h-3 w-3" /> Opened
                        </Badge>
                      )}
                      {email.clickedAt && (
                        <Badge variant="sky" className="gap-1">
                          <MousePointerClick className="h-3 w-3" /> Clicked
                        </Badge>
                      )}
                      <Badge
                        variant={
                          email.status === "DRAFT"
                            ? "warning"
                            : email.status === "FAILED"
                            ? "destructive"
                            : email.status === "RECEIVED"
                            ? "sky"
                            : "success"
                        }
                      >
                        {email.status}
                      </Badge>
                      <span className="text-xs text-muted-foreground">
                        {new Date(email.sentAt || email.receivedAt || email.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.subject || "Email"}
        description={selected ? `${selected.fromAddress} → ${selected.toAddress}` : undefined}
        maxWidthClass="max-w-2xl"
      >
        {selected && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Badge variant="outline">{selected.direction}</Badge>
              <Badge variant="secondary">{selected.status}</Badge>
              <Badge variant="outline">{selected.provider}</Badge>
              {selected.lead && (
                <Button asChild size="sm" variant="link">
                  <Link href={`/dashboard/leads/${selected.lead.id}`}>Open lead</Link>
                </Button>
              )}
            </div>
            {selected.error && (
              <p className="rounded-lg border border-rose-300 bg-rose-50 p-2 text-xs text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300">
                {selected.error}
              </p>
            )}
            <div className="whitespace-pre-line rounded-xl border border-border bg-muted/30 p-4 text-sm">
              {selected.bodyText || "(no body)"}
            </div>
            <div className="flex justify-end gap-2">
              {selected.status === "DRAFT" && (
                <Button size="sm" variant="sky" onClick={() => markSent(selected)}>
                  <Send className="h-3.5 w-3.5" /> Mark sent
                </Button>
              )}
              <Button size="sm" variant="destructive" onClick={() => deleteEmail(selected)}>
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={templateModal}
        onClose={() => setTemplateModal(false)}
        title={editingTemplate ? "Edit template" : "New template"}
        description="Use {{first_name}}, {{company}}, {{pain_point}} and other merge fields."
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-3">
          <Input
            value={templateName}
            onChange={(e) => setTemplateName(e.target.value)}
            placeholder="Template name"
          />
          <Input
            value={templateSubject}
            onChange={(e) => setTemplateSubject(e.target.value)}
            placeholder="Subject line"
          />
          <Textarea
            value={templateBody}
            onChange={(e) => setTemplateBody(e.target.value)}
            className="min-h-[220px] font-mono text-xs"
            placeholder={"Hi {{first_name}},\n\n..."}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setTemplateModal(false)}>
              Cancel
            </Button>
            <Button variant="gradient" onClick={saveTemplate} disabled={savingTemplate}>
              {savingTemplate ? "Saving..." : "Save template"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
