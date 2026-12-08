import { prisma } from "@/lib/prisma";
import { requireAuth, isRecordOwnerOrAdmin } from "@/lib/api-auth";
import { Prisma } from "@prisma/client";
import { z } from "zod";

const linkedInActivityQuerySchema = z.object({
  leadId: z.string().optional(),
  type: z.string().optional(),
  status: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export async function GET(request: Request) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  try {
    const { searchParams } = new URL(request.url);
    const validated = linkedInActivityQuerySchema.parse({
      leadId: searchParams.get("leadId") || undefined,
      type: searchParams.get("type") || undefined,
      status: searchParams.get("status") || undefined,
      page: searchParams.get("page") || "1",
      pageSize: searchParams.get("pageSize") || "20",
    });

    const where: Prisma.LinkedInActivityWhereInput = {
      userId: user.id,
    };

    if (validated.leadId) where.leadId = validated.leadId;
    if (validated.type) where.type = validated.type;
    if (validated.status) where.status = validated.status;

    const now = new Date();
    const todayStart = new Date(now);
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date(now);
    todayEnd.setHours(23, 59, 59, 999);
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    const [
      activities,
      total,
      dailyUsed,
      weeklyUsed,
      requestsSent,
      accepted,
      replied,
    ] = await Promise.all([
      prisma.linkedInActivity.findMany({
        where,
        include: {
          lead: {
            select: {
              id: true,
              name: true,
              company: true,
              status: true,
              linkedinUrl: true,
            },
          },
        },
        orderBy: { date: "desc" },
        skip: (validated.page - 1) * validated.pageSize,
        take: validated.pageSize,
      }),
      prisma.linkedInActivity.count({ where }),
      prisma.linkedInActivity.count({
        where: {
          userId: user.id,
          type: "CONNECTION_REQUEST",
          date: { gte: todayStart, lte: todayEnd },
        },
      }),
      prisma.linkedInActivity.count({
        where: {
          userId: user.id,
          type: "CONNECTION_REQUEST",
          date: { gte: weekAgo, lte: now },
        },
      }),
      prisma.linkedInActivity.count({
        where: { userId: user.id, type: "CONNECTION_REQUEST" },
      }),
      prisma.linkedInActivity.count({
        where: {
          userId: user.id,
          type: "CONNECTION_REQUEST",
          status: "ACCEPTED",
        },
      }),
      prisma.linkedInActivity.count({
        where: {
          userId: user.id,
          type: "MESSAGE",
          status: "REPLIED",
        },
      }),
    ]);

    return Response.json({
      activities,
      total,
      limits: {
        dailyLimit: 100,
        weeklyLimit: 500,
        dailyUsed,
        weeklyUsed,
      },
      funnel: {
        requestsSent,
        accepted,
        replied,
        acceptanceRate: requestsSent > 0 ? Math.round((accepted / requestsSent) * 100) : 0,
        replyRate: requestsSent > 0 ? Math.round((replied / requestsSent) * 100) : 0,
      },
      page: validated.page,
      pageSize: validated.pageSize,
      totalPages: Math.max(1, Math.ceil(total / validated.pageSize)),
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.issues[0]?.message || "Invalid query" }, { status: 400 });
    }
    console.error("LinkedIn activities list error:", error);
    return Response.json(
      { error: "Failed to fetch LinkedIn activities" },
      { status: 500 }
    );
  }
}

const createLinkedInActivitySchema = z.object({
  leadId: z.string().min(1, "Lead is required"),
  type: z.enum(["CONNECTION_REQUEST", "MESSAGE", "COMMENT", "PROFILE_VIEW"]),
  status: z.enum(["SENT", "ACCEPTED", "REPLIED", "IGNORED", "FAILED"]),
  date: z.coerce.date().optional(),
});

export async function POST(request: Request) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  try {
    const body = await request.json();
    const validated = createLinkedInActivitySchema.parse(body);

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

    const activity = await prisma.$transaction(async (tx) => {
      const created = await tx.linkedInActivity.create({
        data: {
          leadId: validated.leadId,
          userId: user.id,
          type: validated.type,
          status: validated.status,
          date: validated.date || new Date(),
        },
        include: {
          lead: {
            select: {
              id: true,
              name: true,
              company: true,
              status: true,
              linkedinUrl: true,
            },
          },
        },
      });

      await tx.activityLog.create({
        data: {
          leadId: validated.leadId,
          type: "LINKEDIN",
          description: `LinkedIn: ${validated.type} — ${validated.status}`,
          createdBy: user.id,
        },
      });

      return created;
    });

    return Response.json(activity, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.issues[0]?.message || "Validation error", issues: error.issues }, { status: 400 });
    }
    console.error("Create LinkedIn activity error:", error);
    return Response.json(
      { error: "Failed to log LinkedIn activity" },
      { status: 500 }
    );
  }
}
