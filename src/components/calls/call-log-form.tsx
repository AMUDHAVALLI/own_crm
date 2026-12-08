"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { cn, toLocalDateTimeInput } from "@/lib/utils";

export interface CallOutcomeOption {
  value: "NO_ANSWER" | "CONNECTED" | "INTERESTED" | "NOT_INTERESTED" | "CALLBACK";
  label: string;
  color: string;
  description: string;
}

export const CALL_OUTCOMES: CallOutcomeOption[] = [
  {
    value: "NO_ANSWER",
    label: "No Answer",
    color: "bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700",
    description: "Retry later",
  },
  {
    value: "CONNECTED",
    label: "Connected",
    color: "bg-sky-100 text-[#0084d1] border-sky-300 dark:bg-sky-950/70 dark:text-sky-300 dark:border-sky-800",
    description: "Spoke with lead",
  },
  {
    value: "INTERESTED",
    label: "Interested",
    color: "bg-teal-100 text-teal-800 border-teal-300 dark:bg-teal-950/70 dark:text-teal-300 dark:border-teal-800",
    description: "Ready for next step",
  },
  {
    value: "NOT_INTERESTED",
    label: "Not Interested",
    color: "bg-rose-100 text-rose-700 border-rose-300 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-800",
    description: "No current fit",
  },
  {
    value: "CALLBACK",
    label: "Callback",
    color: "bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800",
    description: "Requested call back",
  },
];

interface CallLogFormProps {
  lead: {
    id: string;
    name: string;
    phone: string | null;
    company: string | null;
  };
  initialDuration?: number | null;
  onSubmit: (data: {
    outcome: string;
    notes: string;
    duration: number | null;
    calledAt: Date;
  }) => void;
  onCancel?: () => void;
  loading?: boolean;
}

export function CallLogForm({
  lead,
  initialDuration = null,
  onSubmit,
  onCancel,
  loading = false,
}: CallLogFormProps) {
  const [outcome, setOutcome] = React.useState<string>("CONNECTED");
  const [notes, setNotes] = React.useState("");
  const [duration, setDuration] = React.useState(
    initialDuration && initialDuration > 0 ? String(initialDuration) : ""
  );
  const [calledAtInput, setCalledAtInput] = React.useState(() =>
    toLocalDateTimeInput(new Date())
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedDate = calledAtInput ? new Date(calledAtInput) : new Date();
    const safeDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
    const parsedDuration = duration
      ? parseInt(duration, 10)
      : initialDuration && initialDuration > 0
      ? initialDuration
      : null;

    onSubmit({
      outcome,
      notes: notes.trim(),
      duration:
        parsedDuration !== null && !Number.isNaN(parsedDuration) && parsedDuration >= 0
          ? parsedDuration
          : null,
      calledAt: safeDate,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Call Outcome for {lead.name}
        </label>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {CALL_OUTCOMES.map((opt) => {
            const active = outcome === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setOutcome(opt.value)}
                className={cn(
                  "flex flex-col items-start gap-0.5 rounded-xl border px-3 py-2.5 text-left transition-all cursor-pointer",
                  active
                    ? cn(opt.color, "ring-2 ring-brand-sky shadow-xs")
                    : "border-border bg-background/70 hover:border-brand-sky/40 hover:bg-accent/40"
                )}
              >
                <span className="text-xs font-semibold">{opt.label}</span>
                <span className="text-[11px] opacity-80">{opt.description}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
          Call Notes
        </label>
        <Textarea
          placeholder="What happened on the call? Pain points, objections, next steps..."
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
            Duration (seconds)
          </label>
          <Input
            type="number"
            min={0}
            value={duration}
            onChange={(e) => setDuration(e.target.value)}
            placeholder="e.g. 180"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
            Call Date &amp; Time
          </label>
          <Input
            type="datetime-local"
            value={calledAtInput}
            onChange={(e) => setCalledAtInput(e.target.value)}
            required
          />
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 pt-1">
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel} disabled={loading}>
            Cancel
          </Button>
        )}
        <Button type="submit" variant="gradient" className="flex-1 sm:flex-none" disabled={loading}>
          {loading ? "Logging call..." : "Save Call Outcome"}
        </Button>
      </div>
    </form>
  );
}
