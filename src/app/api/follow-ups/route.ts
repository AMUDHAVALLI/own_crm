import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { Prisma } from "@prisma/client";
import { z } from "zod";

const followUpQuerySchema = z.object({
  status: z.enum(["PENDING", "COMPLETED", "SKIPPED", "ALL"]).optional().default("PENDING"),
  overdue: z.coerce.boolean().optional(),
  leadId: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export async function GET(request: Request) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  try {
    const { searchParams } = new URL(request.url);
    const validated = followUpQuerySchema.parse({
      status: searchParams.get("status") || "PENDING",
      overdue: searchParams.get("overdue") || undefined,
      leadId: searchParams.get("leadId") || undefined,
      page: searchParams.get("page") || "1",
      pageSize: searchParams.get("pageSize") || "20",
    });

    const where: Prisma.FollowUpWhereInput = {
      userId: user.id,
    };

    if (validated.status !== "ALL") {
      where.status = validated.status;
    }

    if (validated.leadId) {
      where.leadId = validated.leadId;
    }

    if (validated.overdue) {
      where.status = "PENDING";
      where.dueAt = { lt: new Date() };
    }

    const [followUps, total, overdueCount, pendingCount, completedCount, skippedCount] =
      await Promise.all([
        prisma.followUp.findMany({
          where,
          include: {
            lead: {
              select: {
                id: true,
                name: true,
                company: true,
                phone: true,
                email: true,
                status: true,
              },
            },
            rule: {
              select: {
                id: true,
                name: true,
                actionType: true,
              },
            },
          },
          orderBy: { dueAt: "asc" },
          skip: (validated.page - 1) * validated.pageSize,
          take: validated.pageSize,
        }),
        prisma.followUp.count({ where }),
        prisma.followUp.count({
          where: { userId: user.id, status: "PENDING", dueAt: { lt: new Date() } },
        }),
        prisma.followUp.count({
          where: { userId: user.id, status: "PENDING" },
        }),
        prisma.followUp.count({
          where: { userId: user.id, status: "COMPLETED" },
        }),
        prisma.followUp.count({
          where: { userId: user.id, status: "SKIPPED" },
        }),
      ]);

    return Response.json({
      followUps,
      total,
      overdueCount,
      counts: {
        pending: pendingCount,
        completed: completedCount,
        skipped: skippedCount,
      },
      page: validated.page,
      pageSize: validated.pageSize,
      totalPages: Math.max(1, Math.ceil(total / validated.pageSize)),
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.issues[0]?.message || "Invalid query" }, { status: 400 });
    }
    console.error("Follow-ups list error:", error);
    return Response.json({ error: "Failed to fetch follow-ups" }, { status: 500 });
  }
}

const createFollowUpSchema = z.object({
  leadId: z.string().min(1),
  dueAt: z.coerce.date(),
  type: z.enum(["CALL", "EMAIL", "LINKEDIN"]),
});

export async function POST(request: Request) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  try {
    const body = await request.json();
    const validated = createFollowUpSchema.parse(body);

    const lead = await prisma.lead.findUnique({
      where: { id: validated.leadId },
      select: { id: true },
    });
    if (!lead) {
      return Response.json({ error: "Lead not found" }, { status: 404 });
    }

    const followUp = await prisma.followUp.create({
      data: {
        leadId: validated.leadId,
        userId: user.id,
        dueAt: validated.dueAt,
        type: validated.type,
        status: "PENDING",
      },
      include: {
        lead: {
          select: { id: true, name: true, company: true, phone: true, email: true, status: true },
        },
        rule: { select: { id: true, name: true, actionType: true } },
      },
    });

    return Response.json(followUp, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.issues[0]?.message || "Invalid request" }, { status: 400 });
    }
    console.error("Create follow-up error:", error);
    return Response.json({ error: "Failed to create follow-up" }, { status: 500 });
  }
}
