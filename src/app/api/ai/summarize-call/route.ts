import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { summarizeCall } from "@/lib/ai";
import { loadLeadContext, toAiLeadContext } from "@/lib/lead-context";
import { z } from "zod";

const schema = z.object({
  leadId: z.string().min(1),
  callNotes: z.string().max(20000).default(""),
  outcome: z.string().default("CONNECTED"),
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
    const result = await summarizeCall(context, validated.callNotes, validated.outcome);

    const generation = await prisma.aiGeneration.create({
      data: {
        userId: auth.user.id,
        leadId: lead.id,
        kind: "CALL_SUMMARY",
        prompt: `Outcome: ${validated.outcome}\nNotes: ${validated.callNotes}`,
        output: JSON.stringify(result),
        model: process.env.AI_MODEL || "fallback",
      },
    });

    return Response.json({ ...result, generationId: generation.id, usedAI: Boolean(process.env.AI_API_KEY || process.env.OPENAI_API_KEY) });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: "Invalid request" }, { status: 400 });
    }
    console.error("AI summarize error:", error);
    return Response.json({ error: "Could not summarize the call" }, { status: 500 });
  }
}
