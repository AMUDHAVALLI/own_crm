import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { runAutomations } from "@/lib/automation";
import { z } from "zod";

const testSchema = z.object({
  leadId: z.string().min(1),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await params;

  const rule = await prisma.automationRule.findUnique({ where: { id } });
  if (!rule) return Response.json({ error: "Rule not found" }, { status: 404 });
  if (rule.userId !== auth.user.id && auth.user.role !== "ADMIN") {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const { leadId } = testSchema.parse(await request.json());
    const lead = await prisma.lead.findUnique({ where: { id: leadId } });
    if (!lead) return Response.json({ error: "Lead not found" }, { status: 404 });
    if (lead.ownerId !== rule.userId) {
      return Response.json({ error: "Lead must belong to the rule owner" }, { status: 400 });
    }

    await runAutomations(
      rule.trigger as Parameters<typeof runAutomations>[0],
      leadId,
      { newStatus: lead.status }
    );

    const run = await prisma.automationRun.findFirst({
      where: { ruleId: id, leadId },
      orderBy: { createdAt: "desc" },
    });

    return Response.json({ run });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: "A lead is required" }, { status: 400 });
    }
    console.error("Test automation error:", error);
    return Response.json({ error: "Failed to run automation" }, { status: 500 });
  }
}
