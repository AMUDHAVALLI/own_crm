import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { Prisma } from "@prisma/client";
import { z } from "zod";

const reportsQuerySchema = z.object({
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  scope: z.enum(["mine", "team"]).optional().default("mine"),
});

function parseDateBoundary(input: string, endOfDay: boolean): Date | null {
  if (/^\d{4}-\d{2}-\d{2}$/.test(input)) {
    const [y, m, d] = input.split("-").map(Number);
    return endOfDay
      ? new Date(y, m - 1, d, 23, 59, 59, 999)
      : new Date(y, m - 1, d, 0, 0, 0, 0);
  }
  const parsed = new Date(input);
  if (Number.isNaN(parsed.getTime())) return null;
  if (endOfDay) parsed.setHours(23, 59, 59, 999);
  else parsed.setHours(0, 0, 0, 0);
  return parsed;
}

export async function GET(request: Request) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  try {
    const { searchParams } = new URL(request.url);
    const validated = reportsQuerySchema.parse({
      startDate: searchParams.get("startDate") || undefined,
      endDate: searchParams.get("endDate") || undefined,
      scope: searchParams.get("scope") || "mine",
    });

    const now = new Date();
    const defaultStart = new Date(now);
    defaultStart.setDate(now.getDate() - 29);
    defaultStart.setHours(0, 0, 0, 0);

    const defaultEnd = new Date(now);
    defaultEnd.setHours(23, 59, 59, 999);

    const startDate = validated.startDate
      ? parseDateBoundary(validated.startDate, false) ?? defaultStart
      : defaultStart;
    const endDate = validated.endDate
      ? parseDateBoundary(validated.endDate, true) ?? defaultEnd
      : defaultEnd;

    const isTeamScope = user.role === "ADMIN" && validated.scope === "team";
    const userFilter = isTeamScope ? {} : { userId: user.id };
    const ownerFilter: Prisma.LeadWhereInput = isTeamScope ? {} : { ownerId: user.id };
    const taskOwnerFilter: Prisma.TaskWhereInput = isTeamScope ? {} : { ownerId: user.id };

    const [
      totalCalls,
      connectedCalls,
      totalLeads,
      wonLeads,
      lostLeads,
      meetingsBooked,
      funnelRaw,
      linkedInRequests,
      linkedInAccepted,
      linkedInReplied,
      sourcePerformance,
      callsInRange,
      pendingFollowUps,
      completedFollowUps,
      overdueFollowUps,
      pendingTasks,
      completedTasks,
      overdueTasks,
    ] = await Promise.all([
      prisma.call.count({
        where: { ...userFilter, calledAt: { gte: startDate, lte: endDate } },
      }),
      prisma.call.count({
        where: {
          ...userFilter,
          calledAt: { gte: startDate, lte: endDate },
          outcome: { in: ["CONNECTED", "INTERESTED"] },
        },
      }),
      prisma.lead.count({
        where: { ...ownerFilter, createdAt: { gte: startDate, lte: endDate } },
      }),
      prisma.lead.count({
        where: {
          ...ownerFilter,
          status: "WON",
          updatedAt: { gte: startDate, lte: endDate },
        },
      }),
      prisma.lead.count({
        where: {
          ...ownerFilter,
          status: "LOST",
          updatedAt: { gte: startDate, lte: endDate },
        },
      }),
      prisma.lead.count({
        where: {
          ...ownerFilter,
          status: "MEETING",
          updatedAt: { gte: startDate, lte: endDate },
        },
      }),
      prisma.lead.groupBy({
        by: ["status"],
        where: ownerFilter,
        _count: { id: true },
      }),
      prisma.linkedInActivity.count({
        where: {
          ...userFilter,
          type: "CONNECTION_REQUEST",
          date: { gte: startDate, lte: endDate },
        },
      }),
      prisma.linkedInActivity.count({
        where: {
          ...userFilter,
          type: "CONNECTION_REQUEST",
          status: "ACCEPTED",
          date: { gte: startDate, lte: endDate },
        },
      }),
      prisma.linkedInActivity.count({
        where: {
          ...userFilter,
          type: "MESSAGE",
          status: "REPLIED",
          date: { gte: startDate, lte: endDate },
        },
      }),
      prisma.lead.groupBy({
        by: ["source"],
        where: { ...ownerFilter, source: { not: null } },
        _count: { id: true },
        orderBy: { _count: { id: "desc" } },
      }),
      prisma.call.findMany({
        where: { ...userFilter, calledAt: { gte: startDate, lte: endDate } },
        select: { calledAt: true, outcome: true },
        orderBy: { calledAt: "asc" },
      }),
      prisma.followUp.count({
        where: { ...userFilter, status: "PENDING" },
      }),
      prisma.followUp.count({
        where: {
          ...userFilter,
          status: "COMPLETED",
          updatedAt: { gte: startDate, lte: endDate },
        },
      }),
      prisma.followUp.count({
        where: {
          ...userFilter,
          status: "PENDING",
          dueAt: { lt: now },
        },
      }),
      prisma.task.count({
        where: { ...taskOwnerFilter, status: { in: ["TODO", "IN_PROGRESS"] } },
      }),
      prisma.task.count({
        where: {
          ...taskOwnerFilter,
          status: "DONE",
          updatedAt: { gte: startDate, lte: endDate },
        },
      }),
      prisma.task.count({
        where: {
          ...taskOwnerFilter,
          status: { in: ["TODO", "IN_PROGRESS"] },
          dueDate: { lt: now },
        },
      }),
    ]);

    const connectRate =
      totalCalls > 0 ? Math.round((connectedCalls / totalCalls) * 100) : 0;
    const closedDeals = wonLeads + lostLeads;
    const winRate =
      closedDeals > 0 ? Math.round((wonLeads / closedDeals) * 100) : 0;

    const funnelMap: Record<string, number> = {
      NEW: 0,
      CONTACTED: 0,
      INTERESTED: 0,
      MEETING: 0,
      PROPOSAL: 0,
      WON: 0,
      LOST: 0,
    };
    for (const row of funnelRaw) {
      funnelMap[row.status] = row._count.id;
    }

    const acceptanceRate =
      linkedInRequests > 0
        ? Math.round((linkedInAccepted / linkedInRequests) * 100)
        : 0;
    const replyRate =
      linkedInRequests > 0
        ? Math.round((linkedInReplied / linkedInRequests) * 100)
        : 0;

    const sourcesWithConversion = await Promise.all(
      sourcePerformance.map(async (source) => {
        const converted = await prisma.lead.count({
          where: {
            ...ownerFilter,
            source: source.source,
            status: { in: ["WON", "MEETING", "PROPOSAL"] },
          },
        });
        const total = source._count.id;
        return {
          source: source.source || "Unknown",
          totalLeads: total,
          converted,
          conversionRate: total > 0 ? Math.round((converted / total) * 100) : 0,
        };
      })
    );

    const dailyMap: Record<string, { calls: number; connected: number }> = {};
    for (const entry of callsInRange) {
      const d = new Date(entry.calledAt);
      const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
        2,
        "0"
      )}-${String(d.getDate()).padStart(2, "0")}`;
      if (!dailyMap[dateStr]) {
        dailyMap[dateStr] = { calls: 0, connected: 0 };
      }
      dailyMap[dateStr].calls += 1;
      if (entry.outcome === "CONNECTED" || entry.outcome === "INTERESTED") {
        dailyMap[dateStr].connected += 1;
      }
    }

    const dailyActivity = Object.entries(dailyMap)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, data]) => ({
        date,
        calls: data.calls,
        connected: data.connected,
      }));

    return Response.json({
      period: {
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
      },
      activity: {
        totalCalls,
        connectedCalls,
        connectRate,
        totalLeads,
        wonLeads,
        lostLeads,
        meetingsBooked,
        winRate,
      },
      funnel: {
        new: funnelMap.NEW,
        contacted: funnelMap.CONTACTED,
        interested: funnelMap.INTERESTED,
        meeting: funnelMap.MEETING,
        proposal: funnelMap.PROPOSAL,
        won: funnelMap.WON,
        lost: funnelMap.LOST,
      },
      linkedIn: {
        requestsSent: linkedInRequests,
        accepted: linkedInAccepted,
        replied: linkedInReplied,
        acceptanceRate,
        replyRate,
      },
      sources: sourcesWithConversion,
      dailyActivity,
      followUps: {
        pending: pendingFollowUps,
        completed: completedFollowUps,
        overdue: overdueFollowUps,
      },
      tasks: {
        pending: pendingTasks,
        completed: completedTasks,
        overdue: overdueTasks,
      },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.issues[0]?.message || "Invalid query" }, { status: 400 });
    }
    console.error("Reports error:", error);
    return Response.json({ error: "Failed to generate reports" }, { status: 500 });
  }
}
