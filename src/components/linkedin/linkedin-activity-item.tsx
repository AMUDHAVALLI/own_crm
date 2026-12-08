"use client";

import * as React from "react";
import Link from "next/link";
import {
  UserPlus,
  MessageSquare,
  MessageCircle,
  Eye,
  Edit2,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface LinkedInActivityRecord {
  id: string;
  leadId?: string;
  type: string;
  status: string;
  date: Date | string;
  lead: {
    id?: string;
    name: string;
    company: string | null;
  };
}

interface LinkedInActivityItemProps {
  activity: LinkedInActivityRecord;
  onEdit?: (activity: LinkedInActivityRecord) => void;
  onDelete?: (activity: LinkedInActivityRecord) => void;
}

const typeIconMap: Record<string, React.ElementType> = {
  CONNECTION_REQUEST: UserPlus,
  MESSAGE: MessageSquare,
  COMMENT: MessageCircle,
  PROFILE_VIEW: Eye,
};

const statusColors: Record<string, string> = {
  SENT: "bg-sky-100 text-[#0084d1] border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800",
  ACCEPTED:
    "bg-teal-100 text-teal-800 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800",
  REPLIED:
    "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800",
  IGNORED:
    "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
  FAILED:
    "bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800",
};

export function LinkedInActivityItem({
  activity,
  onEdit,
  onDelete,
}: LinkedInActivityItemProps) {
  const Icon = typeIconMap[activity.type] || UserPlus;
  const targetLeadId = activity.lead?.id || activity.leadId;

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-background/70 p-4 transition-colors hover:border-brand-sky/40 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[oklch(60%_.118_184.704)]/15 to-[#0084d1]/15 text-brand-sky">
          <Icon className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            {targetLeadId ? (
              <Link
                href={`/dashboard/leads/${targetLeadId}`}
                className="text-sm font-semibold hover:text-brand-sky"
              >
                {activity.lead.name}
              </Link>
            ) : (
              <span className="text-sm font-semibold">{activity.lead.name}</span>
            )}
            <Badge variant="outline" className="text-[10px]">
              {activity.type.replace(/_/g, " ")}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            {activity.lead.company || "No company"}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Badge
              variant="outline"
              className={cn("text-[10px]", statusColors[activity.status])}
            >
              {activity.status.charAt(0) + activity.status.slice(1).toLowerCase()}
            </Badge>
            <span>•</span>
            <time>
              {new Date(activity.date).toLocaleDateString()} at{" "}
              {new Date(activity.date).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </time>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {onEdit && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => onEdit(activity)}
            aria-label={`Edit activity for ${activity.lead.name}`}
          >
            <Edit2 className="h-3.5 w-3.5" />
          </Button>
        )}
        {onDelete && (
          <Button
            size="sm"
            variant="ghost"
            className="text-destructive hover:bg-destructive/10"
            onClick={() => onDelete(activity)}
            aria-label={`Delete activity for ${activity.lead.name}`}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>
    </div>
  );
}

interface LimitsTrackerProps {
  dailyLimit: number;
  weeklyLimit: number;
  dailyUsed: number;
  weeklyUsed: number;
}

export function LinkedInLimitsTracker({
  dailyLimit,
  weeklyLimit,
  dailyUsed,
  weeklyUsed,
}: LimitsTrackerProps) {
  const dailyPercent = Math.min((dailyUsed / dailyLimit) * 100, 100);
  const weeklyPercent = Math.min((weeklyUsed / weeklyLimit) * 100, 100);
  const dailyRemaining = Math.max(dailyLimit - dailyUsed, 0);
  const weeklyRemaining = Math.max(weeklyLimit - weeklyUsed, 0);

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <div className="rounded-xl border border-border bg-background/70 p-4">
        <div className="mb-2.5 flex items-center justify-between">
          <span className="text-sm font-medium">Daily Connection Limit</span>
          <span className="text-sm font-bold">
            {dailyUsed}/{dailyLimit}
          </span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
          <div
            className={cn(
              "h-full rounded-full transition-all duration-500",
              dailyPercent > 80
                ? "bg-rose-500"
                : dailyPercent > 60
                ? "bg-amber-500"
                : "bg-gradient-to-r from-[oklch(60%_.118_184.704)] to-[#0084d1]"
            )}
            style={{ width: `${dailyPercent}%` }}
          />
        </div>
        <p className="mt-1.5 text-xs text-muted-foreground">
          {dailyRemaining} remaining today
        </p>
      </div>

      <div className="rounded-xl border border-border bg-background/70 p-4">
        <div className="mb-2.5 flex items-center justify-between">
          <span className="text-sm font-medium">Weekly Connection Limit</span>
          <span className="text-sm font-bold">
            {weeklyUsed}/{weeklyLimit}
          </span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
          <div
            className={cn(
              "h-full rounded-full transition-all duration-500",
              weeklyPercent > 80
                ? "bg-rose-500"
                : weeklyPercent > 60
                ? "bg-amber-500"
                : "bg-gradient-to-r from-[oklch(60%_.118_184.704)] to-[#0084d1]"
            )}
            style={{ width: `${weeklyPercent}%` }}
          />
        </div>
        <p className="mt-1.5 text-xs text-muted-foreground">
          {weeklyRemaining} remaining this week
        </p>
      </div>
    </div>
  );
}

interface FunnelStepProps {
  label: string;
  value: number;
  conversionRate: number;
}

export function LinkedInFunnelStep({
  label,
  value,
  conversionRate,
}: FunnelStepProps) {
  return (
    <div className="rounded-xl border border-border bg-background/70 p-3.5">
      <div className="mb-1.5 flex items-center justify-between">
        <span className="text-sm font-medium">{label}</span>
        <span className="text-sm font-bold">{value}</span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-gradient-to-r from-[oklch(60%_.118_184.704)] to-[#0084d1] transition-all duration-500"
          style={{ width: `${Math.min(conversionRate, 100)}%` }}
        />
      </div>
      <p className="mt-1.5 text-xs text-muted-foreground">
        {conversionRate}% conversion
      </p>
    </div>
  );
}
