"use client";

import * as React from "react";
import { Send, Save, Sparkles, Wand2, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Textarea, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";

export interface LeadOption {
  id: string;
  name: string;
  email?: string | null;
  company?: string | null;
}

interface Template {
  id: string;
  name: string;
  subject: string;
  body: string;
  category: string | null;
  isShared: boolean;
}

interface EmailComposerProps {
  leads?: LeadOption[];
  leadId?: string;
  onSent?: () => void;
}

const MERGE_FIELDS = [
  "first_name",
  "name",
  "company",
  "title",
  "email",
  "phone",
  "status",
  "priority",
  "outreach_opening",
  "pain_point",
  "buying_signal",
  "sender_name",
];

export function EmailComposer({ leads = [], leadId, onSent }: EmailComposerProps) {
  const { toast } = useToast();
  const [selectedLeadId, setSelectedLeadId] = React.useState(leadId || "");
  const [subject, setSubject] = React.useState("");
  const [body, setBody] = React.useState("");
  const [templateId, setTemplateId] = React.useState("");
  const [templates, setTemplates] = React.useState<Template[]>([]);
  const [sending, setSending] = React.useState(false);
  const [savingDraft, setSavingDraft] = React.useState(false);
  const [aiLoading, setAiLoading] = React.useState(false);
  const [aiGenerationId, setAiGenerationId] = React.useState<string | undefined>();
  const [intent, setIntent] = React.useState("intro");
  const [tone, setTone] = React.useState("professional");

  React.useEffect(() => {
    fetch("/api/emails/templates")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.templates) setTemplates(data.templates);
      })
      .catch(() => {});
  }, []);

  React.useEffect(() => {
    if (leadId) setSelectedLeadId(leadId);
  }, [leadId]);

  const targetLead = leads.find((lead) => lead.id === selectedLeadId);
  const activeLeadId = leadId || selectedLeadId;

  const applyTemplate = (id: string) => {
    setTemplateId(id);
    const template = templates.find((item) => item.id === id);
    if (template) {
      setSubject(template.subject);
      setBody(template.body);
    }
  };

  const handleAiDraft = async () => {
    if (!activeLeadId) {
      toast({ type: "error", title: "Choose a lead first" });
      return;
    }
    setAiLoading(true);
    try {
      const res = await fetch("/api/ai/draft-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leadId: activeLeadId, intent, tone }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ type: "error", title: "Draft failed", description: data.error });
        return;
      }
      setSubject(data.subject);
      setBody(data.body);
      setAiGenerationId(data.generationId);
      toast({
        type: "success",
        title: data.usedAI ? "AI draft ready" : "Draft ready",
        description: "Review and edit before sending — nothing is sent automatically.",
      });
    } catch {
      toast({ type: "error", title: "Network error" });
    } finally {
      setAiLoading(false);
    }
  };

  const submit = async (send: boolean) => {
    if (!activeLeadId) {
      toast({ type: "error", title: "Choose a lead first" });
      return;
    }
    if (!subject.trim() || !body.trim()) {
      toast({ type: "error", title: "Subject and body are required" });
      return;
    }
    if (send) setSending(true);
    else setSavingDraft(true);

    try {
      const res = await fetch("/api/emails", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leadId: activeLeadId,
          subject,
          bodyText: body,
          templateId: templateId || undefined,
          aiGenerationId,
          send,
        }),
      });
      const data = await res.json();
      if (!res.ok && res.status !== 502) {
        toast({ type: "error", title: "Could not save email", description: data.error });
        return;
      }
      if (data.status === "SENT") {
        toast({ type: "success", title: "Email sent" });
      } else if (data.status === "DRAFT") {
        toast({
          type: send ? "info" : "success",
          title: send ? "Saved as draft" : "Draft saved",
          description: data.error,
        });
      } else {
        toast({ type: "error", title: "Delivery failed", description: data.error });
      }
      setSubject("");
      setBody("");
      setTemplateId("");
      setAiGenerationId(undefined);
      onSent?.();
    } catch {
      toast({ type: "error", title: "Network error" });
    } finally {
      setSending(false);
      setSavingDraft(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {!leadId && (
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground">Lead</span>
            <Select
              value={selectedLeadId}
              onChange={(e) => setSelectedLeadId(e.target.value)}
            >
              <option value="">Select a lead...</option>
              {leads.map((lead) => (
                <option key={lead.id} value={lead.id}>
                  {lead.name}
                  {lead.company ? ` — ${lead.company}` : ""}
                  {!lead.email ? " (no email)" : ""}
                </option>
              ))}
            </Select>
          </label>
        )}
        <label className="space-y-1 text-sm">
          <span className="text-muted-foreground">Template</span>
          <Select value={templateId} onChange={(e) => applyTemplate(e.target.value)}>
            <option value="">No template</option>
            {templates.map((template) => (
              <option key={template.id} value={template.id}>
                {template.name}
              </option>
            ))}
          </Select>
        </label>
      </div>

      {targetLead && !targetLead.email && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 p-2 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
          {targetLead.name} has no email address. Add one on the lead before sending.
        </p>
      )}

      <label className="space-y-1 text-sm">
        <span className="text-muted-foreground">Subject</span>
        <Input
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          placeholder="Quick question about {{company}}"
        />
      </label>

      <label className="space-y-1 text-sm">
        <span className="text-muted-foreground">Message</span>
        <Textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder={"Hi {{first_name}},\n\n..."}
          className="min-h-[200px] font-mono text-xs leading-relaxed"
        />
      </label>

      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant="outline" className="gap-1">
          <FileText className="h-3 w-3" /> Merge fields
        </Badge>
        {MERGE_FIELDS.map((field) => (
          <button
            key={field}
            type="button"
            onClick={() => setBody((prev) => `${prev}{{${field}}}`)}
            className="rounded-md border border-border bg-card px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground hover:text-foreground"
          >
            {`{{${field}}}`}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-2 rounded-xl border border-border bg-muted/30 p-3 sm:flex-row sm:items-end">
        <label className="space-y-1 text-xs sm:w-40">
          <span className="text-muted-foreground">AI intent</span>
          <Select value={intent} onChange={(e) => setIntent(e.target.value)} className="h-9">
            <option value="intro">Intro</option>
            <option value="follow-up">Follow-up</option>
            <option value="meeting">Book a meeting</option>
            <option value="proposal">Proposal follow-up</option>
            <option value="re-engage">Re-engage</option>
          </Select>
        </label>
        <label className="space-y-1 text-xs sm:w-36">
          <span className="text-muted-foreground">Tone</span>
          <Select value={tone} onChange={(e) => setTone(e.target.value)} className="h-9">
            <option value="professional">Professional</option>
            <option value="friendly">Friendly</option>
            <option value="direct">Direct</option>
            <option value="consultative">Consultative</option>
          </Select>
        </label>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleAiDraft}
          disabled={aiLoading || !activeLeadId}
          className="sm:ml-auto"
        >
          {aiLoading ? (
            <Wand2 className="h-4 w-4 animate-pulse" />
          ) : (
            <Sparkles className="h-4 w-4" />
          )}
          {aiLoading ? "Drafting..." : "AI draft"}
        </Button>
      </div>

      <div className="flex flex-wrap justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={() => submit(false)}
          disabled={savingDraft || sending}
        >
          <Save className="h-4 w-4" />
          {savingDraft ? "Saving..." : "Save draft"}
        </Button>
        <Button
          type="button"
          variant="gradient"
          onClick={() => submit(true)}
          disabled={sending || savingDraft}
        >
          <Send className="h-4 w-4" />
          {sending ? "Sending..." : "Send email"}
        </Button>
      </div>
    </div>
  );
}
