import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { parseNaturalLanguageSearch } from "@/lib/ai";
import { Prisma } from "@prisma/client";
import { z } from "zod";

const schema = z.object({
  query: z.string().trim().min(2).max(300),
});

export async function POST(request: Request) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { query } = schema.parse(await request.json());
    const parsed = await parseNaturalLanguageSearch(query);
    const { filters } = parsed;

    const where: Prisma.LeadWhereInput =
      auth.user.role === "ADMIN" ? {} : { ownerId: auth.user.id };

    if (filters.status) where.status = filters.status;
    if (filters.priority) {
      where.OR = [
        { priority: { equals: filters.priority, mode: "insensitive" } },
        ...(filters.priority === "A"
          ? [{ priority: { equals: "HIGH", mode: "insensitive" as const } }]
          : []),
      ];
    }
    if (filters.source) where.source = { contains: filters.source, mode: "insensitive" };
    if (filters.hasEmail) where.email = { not: null };
    if (filters.noActivityDays) {
      const cutoff = new Date(Date.now() - filters.noActivityDays * 86_400_000);
      where.AND = [
        {
          OR: [
            { lastContactedAt: { lt: cutoff } },
            { lastContactedAt: null, updatedAt: { lt: cutoff } },
          ],
        },
      ];
    }
    if (filters.search) {
      where.AND = [
        ...(Array.isArray(where.AND) ? where.AND : where.AND ? [where.AND] : []),
        {
          OR: [
            { name: { contains: filters.search, mode: "insensitive" } },
            { company: { contains: filters.search, mode: "insensitive" } },
            { email: { contains: filters.search, mode: "insensitive" } },
            { tags: { contains: filters.search, mode: "insensitive" } },
          ],
        },
      ];
    }

    const leads = await prisma.lead.findMany({
      where,
      select: {
        id: true,
        name: true,
        company: true,
        status: true,
        priority: true,
        email: true,
        score: true,
        lastContactedAt: true,
      },
      orderBy: [{ score: "desc" }, { updatedAt: "desc" }],
      take: 50,
    });

    await prisma.aiGeneration.create({
      data: {
        userId: auth.user.id,
        kind: "SEARCH",
        prompt: query,
        output: JSON.stringify({ filters, count: leads.length }),
        model: parsed.usedAI ? process.env.AI_MODEL || "ai" : "rules",
      },
    });

    return Response.json({ ...parsed, leads, count: leads.length });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: "Enter a longer search phrase" }, { status: 400 });
    }
    console.error("AI search error:", error);
    return Response.json({ error: "Could not run that search" }, { status: 500 });
  }
}
