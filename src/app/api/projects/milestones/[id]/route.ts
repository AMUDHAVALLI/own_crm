import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { z } from "zod";

const patchSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  dueDate: z.string().datetime().optional().nullable(),
  status: z.enum(["PENDING", "IN_PROGRESS", "DONE"]).optional(),
  sortOrder: z.number().int().min(0).optional(),
});

async function owned(id: string, userId: string, isAdmin: boolean) {
  const milestone = await prisma.projectMilestone.findUnique({
    where: { id },
    include: { project: { select: { userId: true } } },
  });
  if (!milestone) {
    return { milestone: null, error: Response.json({ error: "Not found" }, { status: 404 }) };
  }
  if (milestone.project.userId !== userId && !isAdmin) {
    return { milestone: null, error: Response.json({ error: "Forbidden" }, { status: 403 }) };
  }
  return { milestone, error: null };
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await params;
  const { error } = await owned(id, auth.user.id, auth.user.role === "ADMIN");
  if (error) return error;

  try {
    const validated = patchSchema.parse(await request.json());
    const milestone = await prisma.projectMilestone.update({
      where: { id },
      data: {
        ...(validated.title ? { title: validated.title } : {}),
        ...(validated.dueDate !== undefined
          ? { dueDate: validated.dueDate ? new Date(validated.dueDate) : null }
          : {}),
        ...(validated.status ? { status: validated.status } : {}),
        ...(validated.sortOrder !== undefined ? { sortOrder: validated.sortOrder } : {}),
      },
    });
    return Response.json(milestone);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: "Invalid milestone update" }, { status: 400 });
    }
    return Response.json({ error: "Failed to update milestone" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await params;
  const { error } = await owned(id, auth.user.id, auth.user.role === "ADMIN");
  if (error) return error;

  await prisma.projectMilestone.delete({ where: { id } });
  return Response.json({ success: true });
}
