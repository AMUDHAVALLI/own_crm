import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { z } from "zod";

const patchSchema = z.object({
  title: z.string().trim().min(1).max(300).optional(),
  description: z.string().max(5000).optional().nullable(),
  status: z.enum(["BACKLOG", "TODO", "IN_PROGRESS", "DONE"]).optional(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH"]).optional(),
  assigneeId: z.string().optional().nullable(),
  dueDate: z.string().datetime().optional().nullable(),
  milestoneId: z.string().optional().nullable(),
  sortOrder: z.number().int().min(0).optional(),
});

async function ownedTask(id: string, userId: string, isAdmin: boolean) {
  const task = await prisma.projectTask.findUnique({
    where: { id },
    include: { project: { select: { userId: true } } },
  });
  if (!task) return { task: null, error: Response.json({ error: "Not found" }, { status: 404 }) };
  if (task.project.userId !== userId && !isAdmin) {
    return { task: null, error: Response.json({ error: "Forbidden" }, { status: 403 }) };
  }
  return { task, error: null };
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await params;
  const { error } = await ownedTask(id, auth.user.id, auth.user.role === "ADMIN");
  if (error) return error;

  try {
    const validated = patchSchema.parse(await request.json());
    const task = await prisma.projectTask.update({
      where: { id },
      data: {
        ...(validated.title ? { title: validated.title } : {}),
        ...(validated.description !== undefined
          ? { description: validated.description || null }
          : {}),
        ...(validated.status ? { status: validated.status } : {}),
        ...(validated.priority ? { priority: validated.priority } : {}),
        ...(validated.assigneeId !== undefined
          ? { assigneeId: validated.assigneeId || null }
          : {}),
        ...(validated.dueDate !== undefined
          ? { dueDate: validated.dueDate ? new Date(validated.dueDate) : null }
          : {}),
        ...(validated.milestoneId !== undefined
          ? { milestoneId: validated.milestoneId || null }
          : {}),
        ...(validated.sortOrder !== undefined ? { sortOrder: validated.sortOrder } : {}),
      },
    });
    return Response.json(task);
  } catch (err) {
    if (err instanceof z.ZodError) {
      return Response.json({ error: "Invalid task update" }, { status: 400 });
    }
    return Response.json({ error: "Failed to update task" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await params;
  const { error } = await ownedTask(id, auth.user.id, auth.user.role === "ADMIN");
  if (error) return error;

  await prisma.projectTask.delete({ where: { id } });
  return Response.json({ success: true });
}
