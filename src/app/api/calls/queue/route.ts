import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { Prisma } from "@prisma/client";

export async function GET(request: Request) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  try {
    const { searchParams } = new URL(request.url);
    const skipIdsParam = searchParams.get("skipIds") || "";
    const skipIds = skipIdsParam
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const now = new Date();
    const todayStart = new Date(now);
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date(now);
    todayEnd.setHours(23, 59, 59, 999);

    const baseLeadWhere: Prisma.LeadWhereInput = {
      ...(user.role === "ADMIN" ? {} : { ownerId: user.id }),
      status: { notIn: ["WON", "LOST"] },
      ...(skipIds.length > 0 ? { id: { notIn: skipIds } } : {}),
    };

    const candidateLeads = await prisma.lead.findMany({
      where: baseLeadWhere,
      include: {
        calls: {
          orderBy: { calledAt: "desc" },
          take: 3,
        },
      },
      orderBy: { updatedAt: "asc" },
      take: 100,
    });

    // Keep leads never called, or whose *latest* call is CALLBACK or NO_ANSWER (not already called today)
    const eligible = candidateLeads
      .filter((lead) => {
        const latest = lead.calls[0];
        if (!latest) return true;
        if (latest.outcome === "CALLBACK") {
          return new Date(latest.calledAt) < todayStart || lead.calls.length > 0;
        }
        if (latest.outcome === "NO_ANSWER") {
          return new Date(latest.calledAt) < todayStart;
        }
        return false;
      })
      .sort((a, b) => {
        const aLatest = a.calls[0];
        const bLatest = b.calls[0];

        // Priority: 0 = Never called, 1 = CALLBACK, 2 = NO_ANSWER
        const priorityOf = (call: typeof aLatest) => {
          if (!call) return 0;
          if (call.outcome === "CALLBACK") return 1;
          return 2;
        };

        const pDiff = priorityOf(aLatest) - priorityOf(bLatest);
        if (pDiff !== 0) return pDiff;

        const aTime = aLatest ? new Date(aLatest.calledAt).getTime() : new Date(a.createdAt).getTime();
        const bTime = bLatest ? new Date(bLatest.calledAt).getTime() : new Date(b.createdAt).getTime();
        return aTime - bTime;
      });

    const queue = eligible.slice(0, 15).map((lead) => ({
      id: lead.id,
      name: lead.name,
      company: lead.company,
      title: lead.title,
      phone: lead.phone,
      email: lead.email,
      linkedinUrl: lead.linkedinUrl,
      source: lead.source,
      status: lead.status,
      lastCall: lead.calls[0] ?? null,
      recentCalls: lead.calls,
    }));

    const [todayCalls, totalCalls, connectedCalls, recentCalls] = await Promise.all([
      prisma.call.count({
        where: {
          userId: user.id,
          calledAt: { gte: todayStart, lte: todayEnd },
        },
      }),
      prisma.call.count({
        where: { userId: user.id },
      }),
      prisma.call.count({
        where: {
          userId: user.id,
          outcome: { in: ["CONNECTED", "INTERESTED"] },
          calledAt: { gte: todayStart, lte: todayEnd },
        },
      }),
      prisma.call.findMany({
        where: { userId: user.id },
        include: {
          lead: {
            select: { id: true, name: true, company: true, phone: true, status: true },
          },
        },
        orderBy: { calledAt: "desc" },
        take: 10,
      }),
    ]);

    return Response.json({
      lead: queue[0] ?? null,
      queue,
      queueTotal: eligible.length,
      recentCalls,
      message:
        queue.length === 0
          ? "No leads to call right now. Great job!"
          : undefined,
      stats: {
        todayCalls,
        totalCalls,
        connectedCalls,
      },
    });
  } catch (error) {
    console.error("Call queue error:", error);
    return Response.json({ error: "Failed to fetch call queue" }, { status: 500 });
  }
}
