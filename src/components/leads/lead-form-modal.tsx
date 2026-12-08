"use client";

import * as React from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { LEAD_STATUSES } from "@/components/leads/lead-status-badge";
import { useToast } from "@/components/ui/toast";

export interface LeadFormInitialData {
  id?: string;
  name: string;
  company: string | null;
  title: string | null;
  phone: string | null;
  email: string | null;
  linkedinUrl: string | null;
  source: string | null;
  status: string;
  tags: string | null;
}

interface LeadFormModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  initialLead?: LeadFormInitialData | null;
}

function LeadFormInner({
  onClose,
  onSuccess,
  initialLead,
}: Omit<LeadFormModalProps, "open">) {
  const { toast } = useToast();
  const isEditing = Boolean(initialLead?.id);

  const [name, setName] = React.useState(initialLead?.name || "");
  const [company, setCompany] = React.useState(initialLead?.company || "");
  const [title, setTitle] = React.useState(initialLead?.title || "");
  const [phone, setPhone] = React.useState(initialLead?.phone || "");
  const [email, setEmail] = React.useState(initialLead?.email || "");
  const [linkedinUrl, setLinkedinUrl] = React.useState(initialLead?.linkedinUrl || "");
  const [source, setSource] = React.useState(initialLead?.source || "");
  const [status, setStatus] = React.useState(initialLead?.status || "NEW");
  const [tags, setTags] = React.useState(initialLead?.tags || "");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const payload = {
        name: name.trim(),
        company: company.trim() || null,
        title: title.trim() || null,
        phone: phone.trim() || null,
        email: email.trim() || "",
        linkedinUrl: linkedinUrl.trim() || "",
        source: source.trim() || null,
        status,
        tags: tags.trim() || null,
      };

      const url = isEditing ? `/api/leads/${initialLead!.id}` : "/api/leads";
      const method = isEditing ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Failed to save lead");
        setSubmitting(false);
        return;
      }

      toast({
        type: "success",
        title: isEditing ? "Lead updated" : "Lead added",
        description: `${name.trim()} has been saved to your pipeline.`,
      });
      setSubmitting(false);
      onClose();
      onSuccess?.();
    } catch {
      setError("Network error while saving lead.");
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
            Full Name <span className="text-destructive">*</span>
          </label>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Jane Doe"
            required
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
            Company
          </label>
          <Input
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            placeholder="Acme Corp"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
            Job Title
          </label>
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="VP of Sales"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
            Pipeline Status
          </label>
          <Select value={status} onChange={(e) => setStatus(e.target.value)}>
            {LEAD_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
            Email
          </label>
          <Input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="jane@acme.com"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
            Phone
          </label>
          <Input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+1 555-0199"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
            LinkedIn URL
          </label>
          <Input
            type="url"
            value={linkedinUrl}
            onChange={(e) => setLinkedinUrl(e.target.value)}
            placeholder="https://linkedin.com/in/janedoe"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
            Source
          </label>
          <Input
            value={source}
            onChange={(e) => setSource(e.target.value)}
            placeholder="linkedin, referral, cold_list"
          />
        </div>
      </div>

      <div>
        <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
          Tags (comma-separated)
        </label>
        <Input
          value={tags}
          onChange={(e) => setTags(e.target.value)}
          placeholder="saas, enterprise, q4"
        />
      </div>

      <div className="flex items-center justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
          Cancel
        </Button>
        <Button type="submit" variant="gradient" disabled={submitting}>
          {submitting
            ? "Saving..."
            : isEditing
            ? "Save Changes"
            : "Create Lead"}
        </Button>
      </div>
    </form>
  );
}

export function LeadFormModal({
  open,
  onClose,
  onSuccess,
  initialLead,
}: LeadFormModalProps) {
  const isEditing = Boolean(initialLead?.id);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEditing ? "Edit Lead" : "Add New Lead"}
      description={
        isEditing
          ? "Update contact details and pipeline stage."
          : "Add a prospect directly into your outbound pipeline."
      }
      maxWidthClass="max-w-xl"
    >
      {open && (
        <LeadFormInner
          key={initialLead?.id || "new-lead"}
          onClose={onClose}
          onSuccess={onSuccess}
          initialLead={initialLead}
        />
      )}
    </Modal>
  );
}
