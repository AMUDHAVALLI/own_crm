import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { enrollLead } from "@/lib/automation";
import { z } from "zod";

const enrollSchema = z.object({
  leadIds: z.array(z.string().min(1)).min(1),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await params;

  const sequence = await prisma.automationSequence.findUnique({ where: { id } });
  if (!sequence) return Response.json({ error: "Sequence not found" }, { status: 404 });
  if (sequence.userId !== auth.user.id && auth.user.role !== "ADMIN") {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const { leadIds } = enrollSchema.parse(await request.json());
    const leads = await prisma.lead.findMany({
      where: {
        id: { in: leadIds },
        ...(auth.user.role === "ADMIN" ? {} : { ownerId: auth.user.id }),
      },
      select: { id: true },
    });

    let enrolled = 0;
    for (const lead of leads) {
      await enrollLead(id, lead.id);
      enrolled += 1;
    }

    return Response.json({ enrolled, skipped: leadIds.length - enrolled });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: "Select at least one lead" }, { status: 400 });
    }
    console.error("Enroll sequence error:", error);
    return Response.json({ error: "Failed to enroll leads" }, { status: 500 });
  }
}
