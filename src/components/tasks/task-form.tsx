"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { toLocalDateTimeInput } from "@/lib/utils";

export interface TaskFormProps {
  task?: {
    id: string;
    title: string;
    dueDate: Date | string;
    priority: string;
    status: string;
    leadId: string | null;
  } | null;
  leads: Array<{ id: string; name: string; company: string | null }>;
  defaultLeadId?: string | null;
  onSubmit: (data: {
    title: string;
    dueDate: Date;
    priority: string;
    status: string;
    leadId: string | null;
  }) => void;
  onCancel?: () => void;
  loading?: boolean;
}

export function TaskForm({
  task,
  leads,
  defaultLeadId = null,
  onSubmit,
  onCancel,
  loading = false,
}: TaskFormProps) {
  const [title, setTitle] = React.useState(task?.title || "");
  const [dueDate, setDueDate] = React.useState(() =>
    task?.dueDate
      ? toLocalDateTimeInput(task.dueDate)
      : toLocalDateTimeInput(new Date(Date.now() + 2 * 60 * 60 * 1000))
  );
  const [priority, setPriority] = React.useState(task?.priority || "MEDIUM");
  const [status, setStatus] = React.useState(task?.status || "TODO");
  const [leadId, setLeadId] = React.useState(task?.leadId || defaultLeadId || "");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dueDate) return;
    const parsed = new Date(dueDate);
    if (Number.isNaN(parsed.getTime())) return;

    onSubmit({
      title: title.trim(),
      dueDate: parsed,
      priority,
      status,
      leadId: leadId || null,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
          Task Title
        </label>
        <Input
          placeholder="e.g. Send proposal deck to Acme Corp"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
            Due Date &amp; Time
          </label>
          <Input
            type="datetime-local"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            required
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
            Priority
          </label>
          <Select value={priority} onChange={(e) => setPriority(e.target.value)}>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
            Status
          </label>
          <Select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="TODO">To Do</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="DONE">Done</option>
          </Select>
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
            Related Lead (optional)
          </label>
          <Select value={leadId} onChange={(e) => setLeadId(e.target.value)}>
            <option value="">None</option>
            {leads.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
                {l.company ? ` (${l.company})` : ""}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <div className="flex justify-end gap-2 pt-2">
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel} disabled={loading}>
            Cancel
          </Button>
        )}
        <Button type="submit" variant="gradient" disabled={loading}>
          {loading ? "Saving..." : task?.id ? "Update Task" : "Create Task"}
        </Button>
      </div>
    </form>
  );
}
