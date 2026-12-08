import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { Prisma } from "@prisma/client";

export async function GET() {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  try {
    const now = new Date();
    const todayStart = new Date(now);
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date(now);
    todayEnd.setHours(23, 59, 59, 999);

    const leadWhere: Prisma.LeadWhereInput =
      user.role === "ADMIN" ? {} : { ownerId: user.id };

    const [
      totalLeads,
      todayCalls,
      todayConnectedCalls,
      pendingFollowUps,
      overdueFollowUps,
      overdueTasks,
      todayTasksCount,
      pipelineRaw,
      queueCandidates,
      dueFollowUpsList,
      urgentTasksList,
    ] = await Promise.all([
      prisma.lead.count({ where: leadWhere }),
      prisma.call.count({
        where: {
          userId: user.id,
          calledAt: { gte: todayStart, lte: todayEnd },
        },
      }),
      prisma.call.count({
        where: {
          userId: user.id,
          outcome: { in: ["CONNECTED", "INTERESTED"] },
          calledAt: { gte: todayStart, lte: todayEnd },
        },
      }),
      prisma.followUp.count({
        where: {
          userId: user.id,
          status: "PENDING",
          dueAt: { lte: todayEnd },
        },
      }),
      prisma.followUp.count({
        where: {
          userId: user.id,
          status: "PENDING",
          dueAt: { lt: now },
        },
      }),
      prisma.task.count({
        where: {
          ownerId: user.id,
          status: { in: ["TODO", "IN_PROGRESS"] },
          dueDate: { lt: todayStart },
        },
      }),
      prisma.task.count({
        where: {
          ownerId: user.id,
          status: { in: ["TODO", "IN_PROGRESS"] },
          dueDate: { gte: todayStart, lte: todayEnd },
        },
      }),
      prisma.lead.groupBy({
        by: ["status"],
        where: leadWhere,
        _count: { id: true },
      }),
      prisma.lead.findMany({
        where: {
          ...leadWhere,
          status: { notIn: ["WON", "LOST"] },
        },
        include: {
          calls: {
            orderBy: { calledAt: "desc" },
            take: 1,
          },
        },
        orderBy: { updatedAt: "asc" },
        take: 25,
      }),
      prisma.followUp.findMany({
        where: {
          userId: user.id,
          status: "PENDING",
          dueAt: { lte: todayEnd },
        },
        include: {
          lead: {
            select: {
              id: true,
              name: true,
              company: true,
              phone: true,
              email: true,
            },
          },
        },
        orderBy: { dueAt: "asc" },
        take: 5,
      }),
      prisma.task.findMany({
        where: {
          ownerId: user.id,
          status: { in: ["TODO", "IN_PROGRESS"] },
          dueDate: { lte: todayEnd },
        },
        include: {
          lead: {
            select: { id: true, name: true, company: true },
          },
        },
        orderBy: { dueDate: "asc" },
        take: 5,
      }),
    ]);

    const callQueue = queueCandidates
      .filter((lead) => {
        const lastCall = lead.calls[0];
        if (!lastCall) return true;
        return lastCall.outcome === "CALLBACK" || lastCall.outcome === "NO_ANSWER";
      })
      .sort((a, b) => {
        const aCall = a.calls[0];
        const bCall = b.calls[0];
        if (!aCall && bCall) return -1;
        if (aCall && !bCall) return 1;
        if (aCall && bCall) {
          if (aCall.outcome === "CALLBACK" && bCall.outcome !== "CALLBACK") return -1;
          if (aCall.outcome !== "CALLBACK" && bCall.outcome === "CALLBACK") return 1;
        }
        return new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime();
      })
      .slice(0, 5)
      .map((lead) => ({
        id: lead.id,
        name: lead.name,
        company: lead.company,
        phone: lead.phone,
        status: lead.status,
        source: lead.source,
        lastCall: lead.calls[0] ?? null,
      }));

    const pipelineCounts: Record<string, number> = {
      NEW: 0,
      CONTACTED: 0,
      INTERESTED: 0,
      MEETING: 0,
      PROPOSAL: 0,
      WON: 0,
      LOST: 0,
    };
    for (const row of pipelineRaw) {
      pipelineCounts[row.status] = row._count.id;
    }

    return Response.json({
      totalLeads,
      todayCalls,
      todayConnectedCalls,
      pendingFollowUps,
      overdueFollowUps,
      overdueTasks,
      todayTasksCount,
      pipelineCounts,
      callQueue,
      dueFollowUps: dueFollowUpsList,
      urgentTasks: urgentTasksList,
    });
  } catch (error) {
    console.error("Dashboard stats error:", error);
    return Response.json(
      { error: "Failed to load dashboard stats" },
      { status: 500 }
    );
  }
}
