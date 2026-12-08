import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";

export async function GET(request: Request) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  try {
    const { searchParams } = new URL(request.url);
    const dateParam = searchParams.get("date"); // YYYY-MM-DD

    let targetDate: Date;
    if (dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
      const [y, m, d] = dateParam.split("-").map(Number);
      targetDate = new Date(y, m - 1, d, 0, 0, 0, 0);
    } else {
      targetDate = new Date();
      targetDate.setHours(0, 0, 0, 0);
    }

    const endDate = new Date(targetDate);
    endDate.setHours(23, 59, 59, 999);

    const [totalCalls, outcomes, connectCount] = await Promise.all([
      prisma.call.count({
        where: {
          userId: user.id,
          calledAt: { gte: targetDate, lte: endDate },
        },
      }),
      prisma.call.groupBy({
        by: ["outcome"],
        where: {
          userId: user.id,
          calledAt: { gte: targetDate, lte: endDate },
        },
        _count: true,
      }),
      prisma.call.count({
        where: {
          userId: user.id,
          calledAt: { gte: targetDate, lte: endDate },
          outcome: { in: ["CONNECTED", "INTERESTED"] },
        },
      }),
    ]);

    const outcomeMap: Record<string, number> = {};
    outcomes.forEach((o) => {
      outcomeMap[o.outcome] = o._count;
    });

    const connectRatePercent =
      totalCalls > 0 ? Math.round((connectCount / totalCalls) * 100) : 0;

    return Response.json({
      date: `${targetDate.getFullYear()}-${String(targetDate.getMonth() + 1).padStart(2, "0")}-${String(targetDate.getDate()).padStart(2, "0")}`,
      totalCalls,
      outcomes: outcomeMap,
      connectRate: connectRatePercent,
    });
  } catch (error) {
    console.error("Call stats error:", error);
    return Response.json({ error: "Failed to fetch call stats" }, { status: 500 });
  }
}
