import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { Prisma } from "@prisma/client";

export async function GET(request: Request) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  try {
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") || "").trim();

    if (q.length < 2) {
      return Response.json({ leads: [], tasks: [] });
    }

    const leadWhere: Prisma.LeadWhereInput = {
      ...(user.role === "ADMIN" ? {} : { ownerId: user.id }),
      OR: [
        { name: { contains: q, mode: "insensitive" } },
        { company: { contains: q, mode: "insensitive" } },
        { email: { contains: q, mode: "insensitive" } },
        { phone: { contains: q, mode: "insensitive" } },
      ],
    };

    const [leads, tasks] = await Promise.all([
      prisma.lead.findMany({
        where: leadWhere,
        select: {
          id: true,
          name: true,
          company: true,
          status: true,
          phone: true,
        },
        take: 6,
        orderBy: { updatedAt: "desc" },
      }),
      prisma.task.findMany({
        where: {
          ownerId: user.id,
          title: { contains: q, mode: "insensitive" },
        },
        select: {
          id: true,
          title: true,
          status: true,
          priority: true,
          dueDate: true,
        },
        take: 4,
        orderBy: { dueDate: "asc" },
      }),
    ]);

    return Response.json({ leads, tasks });
  } catch (error) {
    console.error("Global search error:", error);
    return Response.json({ error: "Search failed" }, { status: 500 });
  }
}
