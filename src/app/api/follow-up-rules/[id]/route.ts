import { prisma } from "@/lib/prisma";
import { requireAuth, isRecordOwnerOrAdmin, isPrismaNotFound } from "@/lib/api-auth";
import { z } from "zod";

const followUpRuleUpdateSchema = z.object({
  name: z.string().trim().min(1).optional(),
  outcome: z
    .enum(["NO_ANSWER", "CONNECTED", "INTERESTED", "NOT_INTERESTED", "CALLBACK"])
    .optional(),
  delayDays: z.coerce.number().int().min(0).optional(),
  actionType: z.enum(["CALL", "EMAIL", "LINKEDIN"]).optional(),
  isActive: z.boolean().optional(),
});

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  try {
    const { id } = await params;
    const rule = await prisma.followUpRule.findUnique({
      where: { id },
      include: {
        followUps: {
          orderBy: { dueAt: "desc" },
          take: 10,
        },
      },
    });

    if (!rule) {
      return Response.json({ error: "Rule not found" }, { status: 404 });
    }

    if (!isRecordOwnerOrAdmin(user, rule.userId)) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }

    return Response.json(rule);
  } catch (error) {
    console.error("Get follow-up rule error:", error);
    return Response.json({ error: "Failed to fetch follow-up rule" }, { status: 500 });
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  try {
    const { id } = await params;
    const existing = await prisma.followUpRule.findUnique({
      where: { id },
      select: { id: true, userId: true },
    });

    if (!existing) {
      return Response.json({ error: "Rule not found" }, { status: 404 });
    }

    if (!isRecordOwnerOrAdmin(user, existing.userId)) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await request.json();
    const validated = followUpRuleUpdateSchema.parse(body);

    const rule = await prisma.followUpRule.update({
      where: { id },
      data: validated,
      include: {
        _count: { select: { followUps: true } },
      },
    });

    return Response.json(rule);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.issues[0]?.message || "Validation error", issues: error.issues }, { status: 400 });
    }
    if (isPrismaNotFound(error)) {
      return Response.json({ error: "Rule not found" }, { status: 404 });
    }
    console.error("Update follow-up rule error:", error);
    return Response.json({ error: "Failed to update follow-up rule" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  try {
    const { id } = await params;
    const existing = await prisma.followUpRule.findUnique({
      where: { id },
      select: { id: true, userId: true },
    });

    if (!existing) {
      return Response.json({ error: "Rule not found" }, { status: 404 });
    }

    if (!isRecordOwnerOrAdmin(user, existing.userId)) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }

    await prisma.followUpRule.delete({ where: { id } });
    return Response.json({ success: true });
  } catch (error) {
    if (isPrismaNotFound(error)) {
      return Response.json({ error: "Rule not found" }, { status: 404 });
    }
    console.error("Delete follow-up rule error:", error);
    return Response.json({ error: "Failed to delete follow-up rule" }, { status: 500 });
  }
}
