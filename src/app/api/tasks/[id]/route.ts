import { prisma } from "@/lib/prisma";
import { requireAuth, isRecordOwnerOrAdmin, isPrismaNotFound } from "@/lib/api-auth";
import { z } from "zod";

const updateTaskSchema = z.object({
  title: z.string().trim().min(1).optional(),
  dueDate: z.coerce.date().optional(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH"]).optional(),
  status: z.enum(["TODO", "IN_PROGRESS", "DONE"]).optional(),
  leadId: z.string().optional().nullable(),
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
    const task = await prisma.task.findUnique({
      where: { id },
      include: {
        lead: {
          select: { id: true, name: true, company: true, status: true },
        },
        owner: { select: { id: true, name: true } },
      },
    });

    if (!task) {
      return Response.json({ error: "Task not found" }, { status: 404 });
    }

    if (!isRecordOwnerOrAdmin(user, task.ownerId)) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }

    return Response.json(task);
  } catch (error) {
    console.error("Get task error:", error);
    return Response.json({ error: "Failed to fetch task" }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  try {
    const { id } = await params;
    const existing = await prisma.task.findUnique({
      where: { id },
      select: { id: true, ownerId: true },
    });

    if (!existing) {
      return Response.json({ error: "Task not found" }, { status: 404 });
    }

    if (!isRecordOwnerOrAdmin(user, existing.ownerId)) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await request.json();
    const validated = updateTaskSchema.parse(body);

    const task = await prisma.task.update({
      where: { id },
      data: {
        ...validated,
        ...(validated.leadId === "" ? { leadId: null } : {}),
      },
      include: {
        lead: { select: { id: true, name: true, company: true } },
        owner: { select: { id: true, name: true } },
      },
    });

    return Response.json(task);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.issues[0]?.message || "Validation error", issues: error.issues }, { status: 400 });
    }
    if (isPrismaNotFound(error)) {
      return Response.json({ error: "Task not found" }, { status: 404 });
    }
    console.error("Update task error:", error);
    return Response.json({ error: "Failed to update task" }, { status: 500 });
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
    const existing = await prisma.task.findUnique({
      where: { id },
      select: { id: true, ownerId: true },
    });

    if (!existing) {
      return Response.json({ error: "Task not found" }, { status: 404 });
    }

    if (!isRecordOwnerOrAdmin(user, existing.ownerId)) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }

    await prisma.task.delete({ where: { id } });
    return Response.json({ success: true });
  } catch (error) {
    if (isPrismaNotFound(error)) {
      return Response.json({ error: "Task not found" }, { status: 404 });
    }
    console.error("Delete task error:", error);
    return Response.json({ error: "Failed to delete task" }, { status: 500 });
  }
}
