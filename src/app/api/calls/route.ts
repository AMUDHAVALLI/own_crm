import { prisma } from "@/lib/prisma";
import { requireAuth, isRecordOwnerOrAdmin } from "@/lib/api-auth";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { runAutomations } from "@/lib/automation";
import { scoreLeadById } from "@/lib/lead-scoring";

const callQuerySchema = z.object({
  leadId: z.string().optional(),
  outcome: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export async function GET(request: Request) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  try {
    const { searchParams } = new URL(request.url);
    const validated = callQuerySchema.parse({
      leadId: searchParams.get("leadId") || undefined,
      outcome: searchParams.get("outcome") || undefined,
      page: searchParams.get("page") || "1",
      pageSize: searchParams.get("pageSize") || "20",
    });

    const where: Prisma.CallWhereInput =
      user.role === "ADMIN" ? {} : { userId: user.id };

    if (validated.leadId) {
      where.leadId = validated.leadId;
    }

    if (validated.outcome) {
      where.outcome = validated.outcome;
    }

    const [calls, total] = await Promise.all([
      prisma.call.findMany({
        where,
        include: {
          lead: {
            select: {
              id: true,
              name: true,
              company: true,
              phone: true,
              status: true,
            },
          },
          user: {
            select: {
              id: true,
              name: true,
            },
          },
        },
        orderBy: { calledAt: "desc" },
        skip: (validated.page - 1) * validated.pageSize,
        take: validated.pageSize,
      }),
      prisma.call.count({ where }),
    ]);

    return Response.json({
      calls,
      total,
      page: validated.page,
      pageSize: validated.pageSize,
      totalPages: Math.max(1, Math.ceil(total / validated.pageSize)),
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.issues[0]?.message || "Invalid query" }, { status: 400 });
    }
    console.error("Calls list error:", error);
    return Response.json({ error: "Failed to fetch calls" }, { status: 500 });
  }
}

const createCallSchema = z.object({
  leadId: z.string().min(1),
  outcome: z.enum([
    "NO_ANSWER",
    "CONNECTED",
    "INTERESTED",
    "NOT_INTERESTED",
    "CALLBACK",
  ]),
  notes: z.string().optional().nullable(),
  duration: z.coerce.number().int().min(0).optional().nullable(),
  calledAt: z.coerce.date().optional(),
});

function resolveNextLeadStatus(currentStatus: string, outcome: string): string {
  if (outcome === "INTERESTED" && (currentStatus === "NEW" || currentStatus === "CONTACTED")) {
    return "INTERESTED";
  }
  if (currentStatus === "NEW") {
    return "CONTACTED";
  }
  return currentStatus;
}

export async function POST(request: Request) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  try {
    const body = await request.json();
    const validated = createCallSchema.parse(body);

    const lead = await prisma.lead.findUnique({
      where: { id: validated.leadId },
      select: { id: true, status: true, name: true, ownerId: true },
    });

    if (!lead) {
      return Response.json({ error: "Lead not found" }, { status: 404 });
    }

    if (!isRecordOwnerOrAdmin(user, lead.ownerId)) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }

    const newStatus = resolveNextLeadStatus(lead.status, validated.outcome);
    const activeRules = await prisma.followUpRule.findMany({
      where: {
        userId: user.id,
        outcome: validated.outcome,
        isActive: true,
      },
    });

    const calledAt = validated.calledAt || new Date();

    const result = await prisma.$transaction(async (tx) => {
      const call = await tx.call.create({
        data: {
          leadId: validated.leadId,
          userId: user.id,
          outcome: validated.outcome,
          notes: validated.notes?.trim() || null,
          duration: validated.duration ?? null,
          calledAt,
        },
        include: {
          lead: {
            select: {
              id: true,
              name: true,
              company: true,
              status: true,
            },
          },
          user: {
            select: { id: true, name: true },
          },
        },
      });

      const updatedLead = await tx.lead.update({
        where: { id: validated.leadId },
        data: { status: newStatus, lastContactedAt: calledAt },
      });

      await tx.activityLog.create({
        data: {
          leadId: validated.leadId,
          type: "CALL",
          description: `Call outcome: ${validated.outcome}${validated.notes ? ` — ${validated.notes}` : ""}`,
          createdBy: user.id,
        },
      });

      const createdFollowUps = [];
      for (const rule of activeRules) {
        const dueAt = new Date(calledAt);
        dueAt.setDate(dueAt.getDate() + rule.delayDays);
        const fu = await tx.followUp.create({
          data: {
            leadId: validated.leadId,
            userId: user.id,
            type: rule.actionType,
            dueAt,
            status: "PENDING",
            ruleId: rule.id,
          },
        });
        createdFollowUps.push(fu);
      }

      return { call, updatedLead, createdFollowUps };
    });

    await runAutomations("CALL_OUTCOME", validated.leadId, {
      callOutcome: validated.outcome,
      newStatus: newStatus,
    });
    void scoreLeadById(validated.leadId).catch(() => undefined);

    return Response.json(
      {
        call: result.call,
        lead: result.updatedLead,
        createdFollowUpsCount: result.createdFollowUps.length,
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.issues[0]?.message || "Validation error", issues: error.issues }, { status: 400 });
    }
    console.error("Create call error:", error);
    return Response.json({ error: "Failed to log call" }, { status: 500 });
  }
}
