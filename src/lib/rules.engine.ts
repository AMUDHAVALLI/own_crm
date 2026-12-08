/**
 * Automation Rules Engine - Phase 2
 * Trigger → Condition → Action pattern
 * 
 * Supported Triggers:
 * - lead_status_changed
 * - call_outcome_logged
 * - email_replied
 * - no_activity_for_days
 * - task_due_soon
 *
 * Supported Actions:
 * - create_task
 * - change_status
 * - assign_owner
 * - add_tag
 * - send_email
 * - notify_user
 */

// Rule condition operators
type ConditionOperator = "equals" | "not_equals" | "contains" | "not_contains" | "in" | "not_in";

// Condition evaluation result
interface ConditionResult {
  passes: boolean;
  reason?: string;
}

// Base condition interface
interface Condition {
  field: string;
  operator: ConditionOperator;
  value: unknown;
}

// Trigger metadata
interface TriggerMetadata {
  trigger: string;
  leadId?: string;
  userId?: string;
  oldValue?: unknown;
  newValue?: unknown;
  data?: unknown;
}

// Rule definition
interface AutomationRule {
  id: string;
  name: string;
  description: string;
  trigger: string;
  conditions: Condition[];
  actions: AutomationAction[];
  enabled: boolean;
  priority: "low" | "medium" | "high";
  runCount: number;
  lastRunAt?: string;
  errorCount: number;
}

// Action types
type AutomationActionType =
  | "create_task"
  | "change_status"
  | "assign_owner"
  | "add_tag"
  | "send_email"
  | "notify_user"
  | "webhook";

// Automation action interface
interface AutomationAction {
  type: AutomationActionType;
  params: Record<string, unknown>;
}

// Rule evaluation result
interface RuleEvaluation {
  rule: AutomationRule;
  passed: boolean;
  triggeredAt: string;
  actionsExecuted: string[];
  errors: RuleError[];
}

// Rule error interface
interface RuleError {
  field: string;
  message: string;
  code: string;
}

/**
 * Execute a rule against lead data
 */
export function executeRule(
  rule: AutomationRule,
  metadata: TriggerMetadata
): RuleEvaluation {
  const actionsExecuted: string[] = [];
  const errors: RuleError[] = [];

  // Evaluate conditions
  let conditionsPassed = true;
  for (const condition of rule.conditions) {
    const result = evaluateCondition(condition, metadata);
    if (!result.passes) {
      conditionsPassed = false;
    }
  }

  // If conditions don't pass, skip action execution (unless rule has no conditions)
  if (rule.conditions.length > 0 && !conditionsPassed) {
    return {
      rule,
      passed: false,
      triggeredAt: new Date().toISOString(),
      actionsExecuted: [],
      errors: [],
    };
  }

  // Execute actions
  for (const action of rule.actions) {
    try {
      const result = executeAction(action, metadata);
      actionsExecuted.push(action.type);
    } catch (error: any) {
      errors.push({
        field: action.type,
        message: error.message || "Unknown error",
        code: "ACTION_ERROR",
      });
    }
  }

  return {
    rule,
    passed: actionsExecuted.length > 0,
    triggeredAt: new Date().toISOString(),
    actionsExecuted,
    errors,
  };
}

/**
 * Evaluate a single condition against metadata
 */
export function evaluateCondition(
  condition: Condition,
  metadata: TriggerMetadata
): ConditionResult {
  const { field, operator, value } = condition;
  const metadataValue = getNestedValue(metadata, field);

  switch (operator) {
    case "equals":
      return { passes: metadataValue === value };
    case "not_equals":
      return { passes: metadataValue !== value };
    case "contains":
      return { passes: String(metadataValue).includes(String(value)) };
    case "not_contains":
      return { passes: !String(metadataValue).includes(String(value)) };
    case "in":
      return { passes: Array.isArray(value) && value.includes(metadataValue) };
    case "not_in":
      return { passes: !Array.isArray(value) || !value.includes(metadataValue) };
    default:
      return { passes: false, reason: `Unknown operator: ${operator}` };
  }
}

/**
 * Get a nested value from an object using dot notation
 */
export function getNestedValue(obj: unknown, path: string): unknown {
  if (!obj) return undefined;

  const parts = path.split(".");
  let current: unknown = obj;

  for (const part of parts) {
    if (current === null || current === undefined) return undefined;
    if (typeof current === "object" && typeof part === "string" && part in current) {
      // @ts-ignore - index access is safe here
      current = (current as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }

  return current;
}

/**
 * Execute a single action
 */
export function executeAction(
  action: AutomationAction,
  metadata: TriggerMetadata
): unknown {
  const { type, params } = action;

  switch (type) {
    case "create_task": {
      const { title, description, assigneeId, dueDate, priority } = params;
      return { status: "created", title };
    }

    case "change_status": {
      const { status } = params;
      return { status };
    }

    case "assign_owner": {
      const { ownerId } = params;
      return { ownerId };
    }

    case "add_tag": {
      const { tag } = params;
      return { tag };
    }

    case "send_email": {
      return { sent: true };
    }

    case "notify_user": {
      const { message, title: notifyTitle } = params;
      return { notified: true };
    }

    case "webhook": {
      return { webhookCalled: true };
    }

    default:
      throw new Error(`Unknown action type: ${type}`);
  }
}

export type {
  AutomationRule,
  Condition,
  AutomationAction,
  RuleEvaluation,
  RuleError,
  TriggerMetadata,
  AutomationActionType,
  ConditionOperator,
};
