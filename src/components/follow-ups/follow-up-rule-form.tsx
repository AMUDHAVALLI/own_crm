"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";

export interface FollowUpRuleFormValues {
  id?: string;
  name: string;
  outcome: string;
  delayDays: number;
  actionType: string;
  isActive: boolean;
}

interface FollowUpRuleFormProps {
  rule?: FollowUpRuleFormValues | null;
  onSubmit: (data: {
    name: string;
    outcome: string;
    delayDays: number;
    actionType: string;
    isActive: boolean;
  }) => void;
  onCancel?: () => void;
  loading?: boolean;
}

export function FollowUpRuleForm({
  rule,
  onSubmit,
  onCancel,
  loading = false,
}: FollowUpRuleFormProps) {
  const [name, setName] = React.useState(rule?.name || "");
  const [outcome, setOutcome] = React.useState(rule?.outcome || "NO_ANSWER");
  const [delayDays, setDelayDays] = React.useState(
    rule?.delayDays !== undefined ? String(rule.delayDays) : "2"
  );
  const [actionType, setActionType] = React.useState(rule?.actionType || "CALL");
  const [isActive, setIsActive] = React.useState(rule?.isActive ?? true);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      name: name.trim(),
      outcome,
      delayDays: Math.max(0, parseInt(delayDays, 10) || 0),
      actionType,
      isActive,
    });
  };

  const outcomes = [
    { value: "NO_ANSWER", label: "No Answer" },
    { value: "CONNECTED", label: "Connected" },
    { value: "INTERESTED", label: "Interested" },
    { value: "NOT_INTERESTED", label: "Not Interested" },
    { value: "CALLBACK", label: "Callback Requested" },
  ];

  const actionTypes = [
    { value: "CALL", label: "Call" },
    { value: "EMAIL", label: "Email" },
    { value: "LINKEDIN", label: "LinkedIn" },
  ];

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
          Rule Name
        </label>
        <Input
          placeholder="e.g. No Answer Follow-up"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
            Trigger Call Outcome
          </label>
          <Select value={outcome} onChange={(e) => setOutcome(e.target.value)}>
            {outcomes.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
            Follow-up Channel
          </label>
          <Select
            value={actionType}
            onChange={(e) => setActionType(e.target.value)}
          >
            {actionTypes.map((a) => (
              <option key={a.value} value={a.value}>
                {a.label}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
            Delay (Days)
          </label>
          <Input
            type="number"
            min={0}
            value={delayDays}
            onChange={(e) => setDelayDays(e.target.value)}
            placeholder="0"
          />
        </div>
        <div className="flex items-center pt-5">
          <label className="inline-flex items-center gap-2 text-sm font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-4 w-4 rounded border-input accent-primary cursor-pointer"
            />
            <span>Rule is active</span>
          </label>
        </div>
      </div>

      <div className="flex justify-end gap-2 pt-2">
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel} disabled={loading}>
            Cancel
          </Button>
        )}
        <Button type="submit" variant="gradient" disabled={loading}>
          {loading ? "Saving..." : rule?.id ? "Update Rule" : "Create Rule"}
        </Button>
      </div>
    </form>
  );
}
