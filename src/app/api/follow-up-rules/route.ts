import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { z } from "zod";

const followUpRuleSchema = z.object({
  name: z.string().trim().min(1, "Rule name is required"),
  outcome: z.enum([
    "NO_ANSWER",
    "CONNECTED",
    "INTERESTED",
    "NOT_INTERESTED",
    "CALLBACK",
  ]),
  delayDays: z.coerce.number().int().min(0, "Delay must be 0 or more"),
  actionType: z.enum(["CALL", "EMAIL", "LINKEDIN"]),
  isActive: z.boolean().default(true),
});

export async function GET() {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  try {
    const rules = await prisma.followUpRule.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      include: {
        _count: { select: { followUps: true } },
      },
    });

    return Response.json(rules);
  } catch (error) {
    console.error("Follow-up rules list error:", error);
    return Response.json({ error: "Failed to fetch follow-up rules" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  try {
    const body = await request.json();
    const validated = followUpRuleSchema.parse(body);

    const rule = await prisma.followUpRule.create({
      data: {
        name: validated.name,
        outcome: validated.outcome,
        delayDays: validated.delayDays,
        actionType: validated.actionType,
        isActive: validated.isActive,
        userId: user.id,
      },
      include: {
        _count: { select: { followUps: true } },
      },
    });

    return Response.json(rule, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.issues[0]?.message || "Validation error", issues: error.issues }, { status: 400 });
    }
    console.error("Create follow-up rule error:", error);
    return Response.json({ error: "Failed to create follow-up rule" }, { status: 500 });
  }
}
