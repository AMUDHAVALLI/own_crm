import { prisma } from "@/lib/prisma";
import { requireAuth, isRecordOwnerOrAdmin, isPrismaNotFound } from "@/lib/api-auth";
import { z } from "zod";

const updateFollowUpSchema = z.object({
  status: z.enum(["PENDING", "COMPLETED", "SKIPPED"]).optional(),
  dueAt: z.coerce.date().optional(),
  type: z.enum(["CALL", "EMAIL", "LINKEDIN"]).optional(),
});

async function handleFollowUpUpdate(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  try {
    const { id } = await params;
    const existing = await prisma.followUp.findUnique({
      where: { id },
      select: { id: true, userId: true, leadId: true, type: true, status: true },
    });

    if (!existing) {
      return Response.json({ error: "Follow-up not found" }, { status: 404 });
    }

    if (!isRecordOwnerOrAdmin(user, existing.userId)) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await request.json();
    const validated = updateFollowUpSchema.parse(body);

    const followUp = await prisma.followUp.update({
      where: { id },
      data: validated,
      include: {
        lead: {
          select: { id: true, name: true, status: true },
        },
      },
    });

    if (validated.status && validated.status !== existing.status) {
      await prisma.activityLog.create({
        data: {
          leadId: existing.leadId,
          type: "FOLLOW_UP",
          description: `Follow-up (${existing.type}) marked ${validated.status}`,
          createdBy: user.id,
        },
      });
    }

    return Response.json(followUp);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.issues[0]?.message || "Validation error", issues: error.issues }, { status: 400 });
    }
    if (isPrismaNotFound(error)) {
      return Response.json({ error: "Follow-up not found" }, { status: 404 });
    }
    console.error("Update follow-up error:", error);
    return Response.json({ error: "Failed to update follow-up" }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return handleFollowUpUpdate(request, context);
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return handleFollowUpUpdate(request, context);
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
    const existing = await prisma.followUp.findUnique({
      where: { id },
      select: { id: true, userId: true },
    });

    if (!existing) {
      return Response.json({ error: "Follow-up not found" }, { status: 404 });
    }

    if (!isRecordOwnerOrAdmin(user, existing.userId)) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }

    await prisma.followUp.delete({ where: { id } });
    return Response.json({ success: true });
  } catch (error) {
    if (isPrismaNotFound(error)) {
      return Response.json({ error: "Follow-up not found" }, { status: 404 });
    }
    console.error("Delete follow-up error:", error);
    return Response.json({ error: "Failed to delete follow-up" }, { status: 500 });
  }
}
