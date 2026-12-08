import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { z } from "zod";

export async function PATCH(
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
    const body = await request.json();
    const updated = await prisma.automationSequence.update({
      where: { id },
      data: {
        ...(typeof body.name === "string" ? { name: body.name } : {}),
        ...(body.description !== undefined ? { description: body.description || null } : {}),
        ...(Array.isArray(body.steps) ? { stepsJson: JSON.stringify(body.steps) } : {}),
        ...(typeof body.isActive === "boolean" ? { isActive: body.isActive } : {}),
        ...(typeof body.stopOnReply === "boolean" ? { stopOnReply: body.stopOnReply } : {}),
      },
    });
    return Response.json(updated);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: "Invalid sequence update" }, { status: 400 });
    }
    return Response.json({ error: "Failed to update sequence" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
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

  await prisma.automationSequence.delete({ where: { id } });
  return Response.json({ success: true });
}
