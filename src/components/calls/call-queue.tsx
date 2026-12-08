"use client";

import * as React from "react";
import { Phone, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface CallScript {
  id: string;
  title: string;
  script: string;
}

export const CALL_SCRIPTS: CallScript[] = [
  {
    id: "cold-intro",
    title: "Cold Call Introduction",
    script: `Hi {firstName}, this is {repName} from {company}. I know I'm catching you out of the blue — do you have 30 seconds, or should I call back at a better time?

Great. The reason I'm calling is we help teams like {leadCompany} streamline outbound revenue and follow-ups. I wanted to see how you're currently handling that.`,
  },
  {
    id: "follow-up",
    title: "Follow-Up Script",
    script: `Hi {firstName}, it's {repName} again from {company}. I'm following up on our conversation from {lastContact}. I wanted to see if you had any questions or if we should put 15 minutes on the calendar this week.`,
  },
  {
    id: "voicemail",
    title: "Voicemail Script",
    script: `Hi {firstName}, this is {repName} from {company}. I'm calling regarding {leadCompany}'s outbound workflow. Feel free to call or text me back when you have a quick moment. Thanks!`,
  },
];

interface CallQueueItemProps {
  lead: {
    id: string;
    name: string;
    company: string | null;
    phone: string | null;
    source: string | null;
    status: string;
    lastCall?: {
      outcome: string;
      calledAt: Date | string;
    } | null;
  };
  active?: boolean;
  onSelect?: (leadId: string) => void;
  onCall: (leadId: string) => void;
}

export function CallQueueItem({
  lead,
  active = false,
  onSelect,
  onCall,
}: CallQueueItemProps) {
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-3 rounded-xl border p-3.5 transition-all",
        active
          ? "border-brand-sky bg-accent/50 shadow-xs"
          : "border-border bg-background/70 hover:border-brand-sky/40 hover:bg-accent/30"
      )}
    >
      <button
        type="button"
        onClick={() => onSelect?.(lead.id)}
        className="min-w-0 flex-1 text-left cursor-pointer"
      >
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="truncate text-sm font-semibold">{lead.name}</h3>
          {lead.lastCall && (
            <Badge variant="outline" className="text-[10px]">
              Last: {lead.lastCall.outcome.replace(/_/g, " ")}
            </Badge>
          )}
        </div>
        <p className="truncate text-xs text-muted-foreground">
          {lead.company || "No company"} • {lead.phone || "No phone"}
        </p>
      </button>
      <div className="flex items-center gap-1.5 shrink-0">
        {lead.phone ? (
          <Button size="sm" variant="outline" asChild>
            <a href={`tel:${lead.phone}`}>
              <Phone className="h-3.5 w-3.5" />
              Call
            </a>
          </Button>
        ) : (
          <Button size="sm" disabled variant="outline">
            No Phone
          </Button>
        )}
        <Button size="sm" onClick={() => onCall(lead.id)}>
          Log
          <ChevronRight className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}

interface CallStatsCardProps {
  todayCalls: number;
  targetCalls: number;
  connectRate: number;
}

export function CallStatsCard({
  todayCalls,
  targetCalls,
  connectRate,
}: CallStatsCardProps) {
  const progress = Math.min((todayCalls / targetCalls) * 100, 100);

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
      <div className="flex items-center gap-3.5">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-[oklch(60%_.118_184.704)] to-[#0084d1] text-white shadow-sm">
          <Phone className="h-5 w-5" />
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Daily Calls
          </p>
          <div className="flex items-baseline gap-1">
            <span className="text-2xl font-bold">{todayCalls}</span>
            <span className="text-sm text-muted-foreground">/{targetCalls}</span>
          </div>
          <p className="text-xs text-muted-foreground">
            {connectRate}% connect rate today
          </p>
        </div>
      </div>

      <div className="flex-1 space-y-1.5">
        <div className="flex justify-between text-xs text-muted-foreground">
          <span>Goal progress</span>
          <span className="font-semibold text-foreground">
            {Math.round(progress)}%
          </span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[oklch(60%_.118_184.704)] to-[#0084d1] transition-all duration-500"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>
    </div>
  );
}

interface QuickActionButtonProps {
  icon: React.ElementType;
  label: string;
  onClick: () => void;
  disabled?: boolean;
}

export function QuickActionButton({
  icon: Icon,
  label,
  onClick,
  disabled = false,
}: QuickActionButtonProps) {
  return (
    <Button
      variant="outline"
      onClick={onClick}
      disabled={disabled}
      className="w-full justify-between px-4 py-2.5 text-sm"
    >
      <span className="flex items-center gap-2">
        <Icon className="h-4 w-4 text-brand-sky" />
        {label}
      </span>
      <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
    </Button>
  );
}
