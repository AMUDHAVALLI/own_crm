import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { Prisma } from "@prisma/client";
import { z } from "zod";

const taskQuerySchema = z.object({
  status: z.string().optional(),
  priority: z.string().optional(),
  overdue: z.coerce.boolean().optional(),
  today: z.coerce.boolean().optional(),
  upcoming: z.coerce.boolean().optional(),
  leadId: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

const PRIORITY_WEIGHT: Record<string, number> = {
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
};

export async function GET(request: Request) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  try {
    const { searchParams } = new URL(request.url);
    const validated = taskQuerySchema.parse({
      status: searchParams.get("status") || undefined,
      priority: searchParams.get("priority") || undefined,
      overdue: searchParams.get("overdue") || undefined,
      today: searchParams.get("today") || undefined,
      upcoming: searchParams.get("upcoming") || undefined,
      leadId: searchParams.get("leadId") || undefined,
      page: searchParams.get("page") || "1",
      pageSize: searchParams.get("pageSize") || "20",
    });

    const now = new Date();
    const todayStart = new Date(now);
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date(now);
    todayEnd.setHours(23, 59, 59, 999);

    const where: Prisma.TaskWhereInput = {
      ownerId: user.id,
    };

    if (validated.status) where.status = validated.status;
    if (validated.priority) where.priority = validated.priority;
    if (validated.leadId) where.leadId = validated.leadId;

    if (validated.overdue) {
      where.status = { in: ["TODO", "IN_PROGRESS"] };
      where.dueDate = { lt: now };
    } else if (validated.today) {
      where.dueDate = { gte: todayStart, lte: todayEnd };
    } else if (validated.upcoming) {
      where.dueDate = { gt: todayEnd };
    }

    const [allMatching, overdueCount, todayCount, upcomingCount, totalAll] =
      await Promise.all([
        prisma.task.findMany({
          where,
          include: {
            lead: {
              select: {
                id: true,
                name: true,
                company: true,
                status: true,
              },
            },
            owner: {
              select: { id: true, name: true },
            },
          },
          orderBy: { dueDate: "asc" },
        }),
        prisma.task.count({
          where: {
            ownerId: user.id,
            status: { in: ["TODO", "IN_PROGRESS"] },
            dueDate: { lt: now },
          },
        }),
        prisma.task.count({
          where: {
            ownerId: user.id,
            dueDate: { gte: todayStart, lte: todayEnd },
          },
        }),
        prisma.task.count({
          where: {
            ownerId: user.id,
            dueDate: { gt: todayEnd },
          },
        }),
        prisma.task.count({
          where: { ownerId: user.id },
        }),
      ]);

    const sorted = allMatching.sort((a, b) => {
      const aDone = a.status === "DONE" ? 1 : 0;
      const bDone = b.status === "DONE" ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;

      const pDiff = (PRIORITY_WEIGHT[b.priority] ?? 0) - (PRIORITY_WEIGHT[a.priority] ?? 0);
      if (pDiff !== 0) return pDiff;

      return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
    });

    const total = sorted.length;
    const startIdx = (validated.page - 1) * validated.pageSize;
    const tasks = sorted.slice(startIdx, startIdx + validated.pageSize);

    return Response.json({
      tasks,
      total,
      overdueCount,
      todayCount,
      upcomingCount,
      allCount: totalAll,
      page: validated.page,
      pageSize: validated.pageSize,
      totalPages: Math.max(1, Math.ceil(total / validated.pageSize)),
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.issues[0]?.message || "Invalid query" }, { status: 400 });
    }
    console.error("Tasks list error:", error);
    return Response.json({ error: "Failed to fetch tasks" }, { status: 500 });
  }
}

const createTaskSchema = z.object({
  title: z.string().trim().min(1, "Task title is required"),
  dueDate: z.coerce.date(),
  leadId: z.string().optional().nullable(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH"]).default("MEDIUM"),
  status: z.enum(["TODO", "IN_PROGRESS", "DONE"]).default("TODO"),
});

export async function POST(request: Request) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  try {
    const body = await request.json();
    const validated = createTaskSchema.parse(body);

    const task = await prisma.$transaction(async (tx) => {
      const created = await tx.task.create({
        data: {
          title: validated.title,
          dueDate: validated.dueDate,
          leadId: validated.leadId || null,
          priority: validated.priority,
          status: validated.status,
          ownerId: user.id,
        },
        include: {
          lead: {
            select: { id: true, name: true, company: true },
          },
          owner: { select: { id: true, name: true } },
        },
      });

      if (validated.leadId) {
        await tx.activityLog.create({
          data: {
            leadId: validated.leadId,
            type: "TASK",
            description: `Task created: ${validated.title} (${validated.priority})`,
            createdBy: user.id,
          },
        });
      }

      return created;
    });

    return Response.json(task, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.issues[0]?.message || "Validation error", issues: error.issues }, { status: 400 });
    }
    console.error("Create task error:", error);
    return Response.json({ error: "Failed to create task" }, { status: 500 });
  }
}
