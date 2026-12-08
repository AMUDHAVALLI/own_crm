import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { draftEmail } from "@/lib/ai";
import { loadLeadContext, toAiLeadContext } from "@/lib/lead-context";
import { z } from "zod";

const schema = z.object({
  leadId: z.string().min(1),
  intent: z.string().max(200).default("intro"),
  tone: z.string().max(60).default("professional"),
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
    const result = await draftEmail(
      context,
      validated.intent,
      validated.tone,
      auth.user.name || "Sales team"
    );

    const generation = await prisma.aiGeneration.create({
      data: {
        userId: auth.user.id,
        leadId: lead.id,
        kind: "EMAIL_DRAFT",
        prompt: `Intent: ${validated.intent}\nTone: ${validated.tone}`,
        output: JSON.stringify({ subject: result.subject, body: result.body }),
        model: process.env.AI_MODEL || "fallback",
      },
    });

    return Response.json({ ...result, generationId: generation.id });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: "Invalid request" }, { status: 400 });
    }
    console.error("AI draft error:", error);
    return Response.json({ error: "Could not draft the email" }, { status: 500 });
  }
}
