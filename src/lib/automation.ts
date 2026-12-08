import { prisma } from "@/lib/prisma";
import { deliverEmail } from "@/lib/email";
import { notify } from "@/lib/notifications";
import { auditLog } from "@/lib/audit";

export type AutomationTrigger =
  | "STATUS_CHANGED"
  | "CALL_OUTCOME"
  | "EMAIL_REPLIED"
  | "NO_ACTIVITY"
  | "LEAD_CREATED"
  | "PROPOSAL_ACCEPTED";

export interface AutomationCondition {
  field: "status" | "source" | "tag" | "priority" | "callOutcome" | "emailReplied" | "noActivityDays";
  operator: "equals" | "not_equals" | "contains" | "greater_than" | "less_than";
  value: string;
}

export interface AutomationAction {
  type: "CREATE_TASK" | "SEND_EMAIL" | "CHANGE_STATUS" | "ASSIGN_OWNER" | "ADD_TAG" | "NOTIFY" | "ENROLL_SEQUENCE";
  config: Record<string, string | number | boolean>;
}

export interface AutomationContext {
  callOutcome?: string;
  previousStatus?: string;
  newStatus?: string;
  emailReplied?: boolean;
  noActivityDays?: number;
  proposalAccepted?: boolean;
}

function parseJson<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function daysSince(date: Date | null | undefined): number {
  if (!date) return 999;
  return Math.floor((Date.now() - new Date(date).getTime()) / 86_400_000);
}

export function evaluateConditions(
  lead: {
    status: string;
    source: string | null;
    tags: string | null;
    priority: string | null;
    lastContactedAt: Date | null;
    updatedAt: Date;
  },
  conditions: AutomationCondition[],
  context: AutomationContext
): boolean {
  return conditions.every((condition) => {
    let actual = "";
    if (condition.field === "status") actual = context.newStatus || lead.status;
    else if (condition.field === "source") actual = lead.source || "";
    else if (condition.field === "tag") actual = lead.tags || "";
    else if (condition.field === "priority") actual = lead.priority || "";
    else if (condition.field === "callOutcome") actual = context.callOutcome || "";
    else if (condition.field === "emailReplied") actual = String(Boolean(context.emailReplied));
    else if (condition.field === "noActivityDays")
      actual = String(
        context.noActivityDays ?? daysSince(lead.lastContactedAt || lead.updatedAt)
      );

    const expected = String(condition.value);
    switch (condition.operator) {
      case "equals":
        return actual.toLowerCase() === expected.toLowerCase();
      case "not_equals":
        return actual.toLowerCase() !== expected.toLowerCase();
      case "contains":
        return actual.toLowerCase().includes(expected.toLowerCase());
      case "greater_than":
        return Number(actual) > Number(expected);
      case "less_than":
        return Number(actual) < Number(expected);
      default:
        return false;
    }
  });
}

async function getLead(leadId: string) {
  return prisma.lead.findUnique({ where: { id: leadId } });
}

async function executeAction(
  action: AutomationAction,
  leadId: string,
  ownerId: string
): Promise<string> {
  const lead = await getLead(leadId);
  if (!lead) throw new Error("Lead not found");

  switch (action.type) {
    case "CREATE_TASK": {
      const dueInDays = Number(action.config.dueInDays ?? 1);
      await prisma.task.create({
        data: {
          title: String(action.config.title || "Automated follow-up"),
          dueDate: new Date(Date.now() + dueInDays * 86_400_000),
          priority: String(action.config.priority || "MEDIUM"),
          status: "TODO",
          leadId,
          ownerId,
        },
      });
      return `Created task in ${dueInDays} day(s)`;
    }

    case "SEND_EMAIL": {
      const templateId = action.config.templateId ? String(action.config.templateId) : null;
      const template = templateId
        ? await prisma.emailTemplate.findUnique({ where: { id: templateId } })
        : null;
      const subject = String(action.config.subject || template?.subject || "Following up");
      const bodyText = String(
        action.config.body ||
          template?.body ||
          "Hi {{first_name}},\n\nJust following up on my previous message. Would a quick call be useful?\n\nBest,\n{{sender_name}}"
      );
      const owner = await prisma.user.findUnique({ where: { id: ownerId } });
      const result = await deliverEmail({
        userId: ownerId,
        lead,
        subject,
        bodyText,
        templateId: template?.id,
        send: true,
        senderName: owner?.name || "Sales team",
        senderEmail: owner?.email || "",
      });
      if (result.status !== "SENT") {
        throw new Error(result.error || "Email could not be sent");
      }
      return `Sent email: ${subject}`;
    }

    case "CHANGE_STATUS": {
      const status = String(action.config.status || "").toUpperCase();
      if (!status) return "No status configured";
      await prisma.lead.update({ where: { id: leadId }, data: { status } });
      return `Changed status to ${status}`;
    }

    case "ASSIGN_OWNER": {
      const userId = String(action.config.userId || "");
      if (!userId) return "No owner configured";
      const user = await prisma.user.findUnique({ where: { id: userId } });
      if (!user) throw new Error("Owner not found");
      await prisma.lead.update({ where: { id: leadId }, data: { ownerId: userId } });
      return `Assigned to ${user.name || user.email}`;
    }

    case "ADD_TAG": {
      const tag = String(action.config.tag || "").trim();
      if (!tag) return "No tag configured";
      const existing = (lead.tags || "")
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean);
      if (!existing.includes(tag)) existing.push(tag);
      await prisma.lead.update({ where: { id: leadId }, data: { tags: existing.join(",") } });
      return `Added tag ${tag}`;
    }

    case "NOTIFY": {
      await notify({
        userId: ownerId,
        title: String(action.config.title || "Automation notification"),
        message: String(action.config.message || "An automation rule ran for a lead."),
        link: `/dashboard/leads/${leadId}`,
      });
      return "Notification sent";
    }

    case "ENROLL_SEQUENCE": {
      const sequenceId = String(action.config.sequenceId || "");
      if (!sequenceId) return "No sequence configured";
      await enrollLead(sequenceId, leadId);
      return "Enrolled in sequence";
    }

    default:
      return "Unknown action";
  }
}

export async function runAutomations(
  trigger: AutomationTrigger,
  leadId: string,
  context: AutomationContext = {},
  options: { sequenceId?: string } = {}
): Promise<void> {
  try {
    const lead = await prisma.lead.findUnique({ where: { id: leadId } });
    if (!lead) return;

    const rules = await prisma.automationRule.findMany({
      where: { userId: lead.ownerId, trigger, isActive: true },
    });

    for (const rule of rules) {
      const conditions = parseJson<AutomationCondition[]>(rule.conditionsJson, []);
      const actions = parseJson<AutomationAction[]>(rule.actionsJson, []);
      if (conditions.length > 0 && !evaluateConditions(lead, conditions, context)) {
        continue;
      }

      const run = await prisma.automationRun.create({
        data: {
          ruleId: rule.id,
          leadId,
          trigger,
          status: "SUCCESS",
          startedAt: new Date(),
        },
      });

      const results: string[] = [];
      let status = "SUCCESS";
      let errorMessage: string | null = null;

      for (const action of actions) {
        if (rule.stopOnReply && context.emailReplied && action.type === "SEND_EMAIL") {
          results.push("Skipped email action because the lead replied");
          continue;
        }
        try {
          results.push(await executeAction(action, leadId, lead.ownerId));
        } catch (error) {
          status = "FAILED";
          errorMessage = error instanceof Error ? error.message : "Action failed";
          break;
        }
      }

      await prisma.automationRun.update({
        where: { id: run.id },
        data: {
          status,
          actionsResult: results.join("\n"),
          error: errorMessage,
          finishedAt: new Date(),
        },
      });
      await prisma.automationRule.update({
        where: { id: rule.id },
        data: { runCount: { increment: 1 }, lastRunAt: new Date() },
      });
    }
  } catch (error) {
    console.error("Automation engine error:", error);
  }
}

export async function runNoActivityAutomations(): Promise<{ checked: number; fired: number }> {
  const rules = await prisma.automationRule.findMany({
    where: { trigger: "NO_ACTIVITY", isActive: true },
  });
  let fired = 0;

  for (const rule of rules) {
    const conditions = parseJson<AutomationCondition[]>(rule.conditionsJson, []);
    const noActivity = conditions.find((condition) => condition.field === "noActivityDays");
    const threshold = Number(noActivity?.value || 14);
    const cutoff = new Date(Date.now() - threshold * 86_400_000);

    const leads = await prisma.lead.findMany({
      where: {
        ownerId: rule.userId,
        status: { notIn: ["WON", "LOST"] },
        OR: [
          { lastContactedAt: { lt: cutoff } },
          { lastContactedAt: null, updatedAt: { lt: cutoff } },
        ],
      },
      take: 50,
    });

    for (const lead of leads) {
      const recentRun = await prisma.automationRun.findFirst({
        where: {
          ruleId: rule.id,
          leadId: lead.id,
          createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
        },
      });
      if (recentRun) continue;

      await runAutomations("NO_ACTIVITY", lead.id, {
        noActivityDays: daysSince(lead.lastContactedAt || lead.updatedAt),
      });
      fired += 1;
    }
  }

  return { checked: rules.length, fired };
}

export async function enrollLead(sequenceId: string, leadId: string): Promise<void> {
  const sequence = await prisma.automationSequence.findUnique({ where: { id: sequenceId } });
  if (!sequence) throw new Error("Sequence not found");
  const steps = parseJson<Array<{ delayDays?: number; action?: AutomationAction }>>(
    sequence.stepsJson,
    []
  );
  if (steps.length === 0) throw new Error("This sequence has no steps");

  const firstDelay = Number(steps[0].delayDays || 0);
  await prisma.sequenceEnrollment.upsert({
    where: { sequenceId_leadId: { sequenceId, leadId } },
    create: {
      sequenceId,
      leadId,
      currentStep: 0,
      status: "ACTIVE",
      nextRunAt: new Date(Date.now() + firstDelay * 86_400_000),
    },
    update: {
      currentStep: 0,
      status: "ACTIVE",
      stoppedReason: null,
      nextRunAt: new Date(Date.now() + firstDelay * 86_400_000),
    },
  });
}

export async function stopSequencesForReply(leadId: string, reason: string): Promise<number> {
  const result = await prisma.sequenceEnrollment.updateMany({
    where: {
      leadId,
      status: "ACTIVE",
      sequence: { isActive: true, stopOnReply: true },
    },
    data: { status: "STOPPED", stoppedReason: reason, nextRunAt: null },
  });
  return result.count;
}

export async function processDueSequences(): Promise<{ processed: number; failed: number }> {
  const due = await prisma.sequenceEnrollment.findMany({
    where: {
      status: "ACTIVE",
      nextRunAt: { lte: new Date() },
      sequence: { isActive: true },
    },
    include: { sequence: true, lead: true },
    take: 100,
  });

  let processed = 0;
  let failed = 0;

  for (const enrollment of due) {
    const steps = parseJson<Array<{ delayDays?: number; action?: AutomationAction }>>(
      enrollment.sequence.stepsJson,
      []
    );
    const step = steps[enrollment.currentStep];

    if (!step) {
      await prisma.sequenceEnrollment.update({
        where: { id: enrollment.id },
        data: { status: "COMPLETED", nextRunAt: null },
      });
      continue;
    }

    if (enrollment.sequence.stopOnReply) {
      const reply = await prisma.emailMessage.findFirst({
        where: {
          leadId: enrollment.leadId,
          direction: "INBOUND",
          receivedAt: { gte: enrollment.createdAt },
        },
      });
      if (reply) {
        await prisma.sequenceEnrollment.update({
          where: { id: enrollment.id },
          data: {
            status: "STOPPED",
            stoppedReason: "Lead replied",
            nextRunAt: null,
          },
        });
        continue;
      }
    }

    try {
      if (step.action) {
        await executeAction(step.action, enrollment.leadId, enrollment.lead.ownerId);
      }
      const nextStep = enrollment.currentStep + 1;
      const next = steps[nextStep];
      if (!next) {
        await prisma.sequenceEnrollment.update({
          where: { id: enrollment.id },
          data: { status: "COMPLETED", currentStep: nextStep, nextRunAt: null },
        });
      } else {
        const delay = Number(next.delayDays || 0);
        await prisma.sequenceEnrollment.update({
          where: { id: enrollment.id },
          data: {
            currentStep: nextStep,
            nextRunAt: new Date(Date.now() + delay * 86_400_000),
          },
        });
      }
      processed += 1;

      await auditLog({
        userId: enrollment.lead.ownerId,
        action: "SEQUENCE_STEP",
        entity: "AutomationSequence",
        entityId: enrollment.sequenceId,
        metadata: { leadId: enrollment.leadId, step: enrollment.currentStep },
      });
    } catch (error) {
      failed += 1;
      await prisma.sequenceEnrollment.update({
        where: { id: enrollment.id },
        data: {
          status: "ACTIVE",
          nextRunAt: new Date(Date.now() + 60 * 60 * 1000),
          stoppedReason: error instanceof Error ? error.message : "Step failed",
        },
      });
    }
  }

  return { processed, failed };
}
