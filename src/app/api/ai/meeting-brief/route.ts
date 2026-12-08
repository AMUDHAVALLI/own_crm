import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { meetingBrief } from "@/lib/ai";
import { loadLeadContext, toAiLeadContext } from "@/lib/lead-context";
import { z } from "zod";

const schema = z.object({
  leadId: z.string().min(1),
});

export async function POST(request: Request) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const validated = schema.parse(await request.json());
    const lead = await loadLeadContext(
      validated.leadId,
      auth.user.id,
      auth.user.role === "ADMIN"
    );
    if (!lead) return Response.json({ error: "Lead not found" }, { status: 404 });

    const context = toAiLeadContext(lead)!;
    const recentActivity = lead.activityLog
      .slice(0, 8)
      .map((entry) => entry.description);

    const result = await meetingBrief(context, recentActivity);

    const generation = await prisma.aiGeneration.create({
      data: {
        userId: auth.user.id,
        leadId: lead.id,
        kind: "MEETING_BRIEF",
        prompt: `Lead: ${lead.name}`,
        output: JSON.stringify(result),
        model: process.env.AI_MODEL || "fallback",
      },
    });

    return Response.json({ ...result, generationId: generation.id });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: "Invalid request" }, { status: 400 });
    }
    console.error("AI brief error:", error);
    return Response.json({ error: "Could not build the brief" }, { status: 500 });
  }
}
