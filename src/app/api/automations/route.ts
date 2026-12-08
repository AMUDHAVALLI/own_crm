import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { auditLog } from "@/lib/audit";
import { z } from "zod";

const conditionSchema = z.object({
  field: z.enum([
    "status",
    "source",
    "tag",
    "priority",
    "callOutcome",
    "emailReplied",
    "noActivityDays",
  ]),
  operator: z.enum(["equals", "not_equals", "contains", "greater_than", "less_than"]),
  value: z.string(),
});

const actionSchema = z.object({
  type: z.enum([
    "CREATE_TASK",
    "SEND_EMAIL",
    "CHANGE_STATUS",
    "ASSIGN_OWNER",
    "ADD_TAG",
    "NOTIFY",
    "ENROLL_SEQUENCE",
  ]),
  config: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).default({}),
});

export const ruleSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).optional().nullable(),
  trigger: z.enum([
    "STATUS_CHANGED",
    "CALL_OUTCOME",
    "EMAIL_REPLIED",
    "NO_ACTIVITY",
    "LEAD_CREATED",
    "PROPOSAL_ACCEPTED",
  ]),
  conditions: z.array(conditionSchema).default([]),
  actions: z.array(actionSchema).min(1, "Add at least one action"),
  isActive: z.boolean().default(true),
  stopOnReply: z.boolean().default(true),
});

export async function GET() {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;

  const [rules, recentRuns] = await Promise.all([
    prisma.automationRule.findMany({
      where: { userId: auth.user.id },
      orderBy: { updatedAt: "desc" },
      include: {
        _count: { select: { runs: true } },
        runs: {
          orderBy: { createdAt: "desc" },
          take: 5,
          include: { lead: { select: { id: true, name: true } } },
        },
      },
    }),
    prisma.automationRun.findMany({
      where: { rule: { userId: auth.user.id } },
      orderBy: { createdAt: "desc" },
      take: 25,
      include: {
        rule: { select: { id: true, name: true } },
        lead: { select: { id: true, name: true } },
      },
    }),
  ]);

  return Response.json({ rules, recentRuns });
}

export async function POST(request: Request) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const validated = ruleSchema.parse(await request.json());
    const rule = await prisma.automationRule.create({
      data: {
        userId: auth.user.id,
        name: validated.name,
        description: validated.description || null,
        trigger: validated.trigger,
        conditionsJson: JSON.stringify(validated.conditions),
        actionsJson: JSON.stringify(validated.actions),
        isActive: validated.isActive,
        stopOnReply: validated.stopOnReply,
      },
    });

    await auditLog({
      userId: auth.user.id,
      action: "AUTOMATION_CREATED",
      entity: "AutomationRule",
      entityId: rule.id,
      metadata: { trigger: rule.trigger },
    });

    return Response.json(rule, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json(
        { error: error.issues[0]?.message || "Invalid rule" },
        { status: 400 }
      );
    }
    console.error("Create automation error:", error);
    return Response.json({ error: "Failed to create automation" }, { status: 500 });
  }
}
