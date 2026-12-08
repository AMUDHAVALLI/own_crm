"use client";

import * as React from "react";
import Link from "next/link";
import { Edit2, Trash2, CheckSquare } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface TaskRecord {
  id: string;
  title: string;
  dueDate: Date | string;
  priority: string;
  status: string;
  leadId: string | null;
  lead: {
    id?: string;
    name: string;
    company: string | null;
  } | null;
}

interface TaskItemProps {
  task: TaskRecord;
  onToggle: (id: string) => void;
  onDelete: (task: TaskRecord) => void;
  onEdit: (task: TaskRecord) => void;
}

const priorityColors: Record<string, string> = {
  HIGH: "bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800",
  MEDIUM:
    "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800",
  LOW: "bg-sky-100 text-[#0084d1] border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800",
};

const statusColors: Record<string, string> = {
  TODO: "bg-sky-100 text-[#0084d1] border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800",
  IN_PROGRESS:
    "bg-cyan-100 text-cyan-800 border-cyan-200 dark:bg-cyan-950/60 dark:text-cyan-300 dark:border-cyan-800",
  DONE: "bg-teal-100 text-teal-800 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800",
};

export function TaskItem({ task, onToggle, onDelete, onEdit }: TaskItemProps) {
  const isOverdue =
    task.status !== "DONE" && new Date(task.dueDate) < new Date();

  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-xl border p-4 transition-colors sm:flex-row sm:items-center sm:justify-between",
        isOverdue
          ? "border-rose-300 bg-rose-50/70 dark:border-rose-900 dark:bg-rose-950/30"
          : "border-border bg-background/70 hover:border-brand-sky/40"
      )}
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <input
          type="checkbox"
          checked={task.status === "DONE"}
          onChange={() => onToggle(task.id)}
          aria-label={`Toggle ${task.title}`}
          className="mt-1 h-4 w-4 rounded border-input accent-primary cursor-pointer"
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "text-sm font-semibold",
                task.status === "DONE" && "line-through text-muted-foreground"
              )}
            >
              {task.title}
            </span>
            {isOverdue && (
              <Badge variant="destructive" className="text-[10px]">
                OVERDUE
              </Badge>
            )}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span
              className={cn(
                "rounded border px-1.5 py-0.5 text-[10px] font-semibold",
                priorityColors[task.priority] || "bg-muted text-muted-foreground"
              )}
            >
              {task.priority}
            </span>
            <span>•</span>
            {task.lead ? (
              <Link
                href={`/dashboard/leads/${task.leadId || task.lead.id || ""}`}
                className="font-medium text-brand-sky hover:underline"
              >
                {task.lead.name}
                {task.lead.company ? ` (${task.lead.company})` : ""}
              </Link>
            ) : (
              <span>General task</span>
            )}
            <span>•</span>
            <time>
              {new Date(task.dueDate).toLocaleDateString()} at{" "}
              {new Date(task.dueDate).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </time>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <Badge
          variant="outline"
          className={cn("text-[10px]", statusColors[task.status])}
        >
          {task.status.replace(/_/g, " ")}
        </Badge>
        <Button
          size="sm"
          variant="outline"
          onClick={() => onEdit(task)}
          aria-label={`Edit ${task.title}`}
        >
          <Edit2 className="h-3.5 w-3.5" />
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="text-destructive hover:bg-destructive/10"
          onClick={() => onDelete(task)}
          aria-label={`Delete ${task.title}`}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}

interface EmptyStateProps {
  title: string;
  description: string;
}

export function TaskEmptyState({ title, description }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-14 text-center">
      <CheckSquare className="mb-3 h-12 w-12 text-primary/70" />
      <h3 className="text-base font-semibold">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>
    </div>
  );
}
