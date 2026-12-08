"use client";

import * as React from "react";
import Link from "next/link";
import { Phone, Mail, Link2, CalendarClock, Check, SkipForward } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface FollowUpRecord {
  id: string;
  dueAt: Date | string;
  type: string;
  status: string;
  lead: {
    id?: string;
    name: string;
    company: string | null;
    phone: string | null;
    email: string | null;
  };
  rule: { name: string | null; actionType: string | null } | null;
}

interface FollowUpItemProps {
  followUp: FollowUpRecord;
  onComplete: (id: string) => void;
  onSkip: (id: string) => void;
  onReschedule: (followUp: FollowUpRecord) => void;
}

export function FollowUpItem({
  followUp,
  onComplete,
  onSkip,
  onReschedule,
}: FollowUpItemProps) {
  const isOverdue =
    followUp.status === "PENDING" && new Date(followUp.dueAt) < new Date();

  const typeIcons: Record<string, React.ElementType> = {
    CALL: Phone,
    EMAIL: Mail,
    LINKEDIN: Link2,
  };
  const TypeIcon = typeIcons[followUp.type] || Phone;

  const statusColors: Record<string, string> = {
    PENDING: isOverdue
      ? "bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800"
      : "bg-sky-100 text-[#0084d1] border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800",
    COMPLETED:
      "bg-teal-100 text-teal-800 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800",
    SKIPPED:
      "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
  };

  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-xl border p-4 transition-colors sm:flex-row sm:items-center sm:justify-between",
        isOverdue
          ? "border-rose-300 bg-rose-50/70 dark:border-rose-900 dark:bg-rose-950/30"
          : "border-border bg-background/70 hover:border-brand-sky/40"
      )}
    >
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex flex-wrap items-center gap-2">
          <span
            className={cn(
              "inline-flex items-center gap-1.5 text-xs font-semibold",
              isOverdue ? "text-rose-700 dark:text-rose-300" : "text-brand-sky"
            )}
          >
            <TypeIcon className="h-3.5 w-3.5" />
            {followUp.type}
          </span>
          {isOverdue && (
            <Badge variant="destructive" className="text-[10px]">
              OVERDUE
            </Badge>
          )}
          <Badge variant="outline" className={cn("text-[10px]", statusColors[followUp.status])}>
            {followUp.status.charAt(0) + followUp.status.slice(1).toLowerCase()}
          </Badge>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-sm font-semibold">
          {followUp.lead.id ? (
            <Link
              href={`/dashboard/leads/${followUp.lead.id}`}
              className="hover:text-brand-sky transition-colors"
            >
              {followUp.lead.name}
            </Link>
          ) : (
            <span>{followUp.lead.name}</span>
          )}
          {followUp.lead.company && (
            <span className="font-normal text-muted-foreground">
              • {followUp.lead.company}
            </span>
          )}
        </div>

        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span>
            Due:{" "}
            <time>
              {new Date(followUp.dueAt).toLocaleDateString()} at{" "}
              {new Date(followUp.dueAt).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </time>
          </span>
          {followUp.lead.phone && (
            <>
              <span>•</span>
              <a
                href={`tel:${followUp.lead.phone}`}
                className="text-primary hover:underline"
              >
                {followUp.lead.phone}
              </a>
            </>
          )}
          {followUp.lead.email && (
            <>
              <span>•</span>
              <a
                href={`mailto:${followUp.lead.email}`}
                className="text-brand-sky hover:underline"
              >
                {followUp.lead.email}
              </a>
            </>
          )}
          {followUp.rule?.name && (
            <>
              <span>•</span>
              <span>Rule: {followUp.rule.name}</span>
            </>
          )}
        </div>
      </div>

      {followUp.status === "PENDING" && (
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <Button
            size="sm"
            variant={isOverdue ? "destructive" : "default"}
            onClick={() => onComplete(followUp.id)}
          >
            <Check className="h-3.5 w-3.5" />
            {isOverdue ? "Complete Now" : "Complete"}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => onReschedule(followUp)}
          >
            <CalendarClock className="h-3.5 w-3.5" />
            Reschedule
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onSkip(followUp.id)}
          >
            <SkipForward className="h-3.5 w-3.5" />
            Skip
          </Button>
        </div>
      )}
    </div>
  );
}

interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function FollowUpEmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-14 text-center">
      <CalendarClock className="mb-3 h-12 w-12 text-primary/70" />
      <h3 className="text-base font-semibold">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>
      {actionLabel && onAction && (
        <Button variant="gradient" onClick={onAction} className="mt-4">
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
