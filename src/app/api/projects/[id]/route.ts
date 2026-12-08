import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { z } from "zod";

const patchSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  description: z.string().max(10000).optional().nullable(),
  status: z
    .enum(["PLANNING", "ACTIVE", "ON_HOLD", "COMPLETED", "CANCELLED"])
    .optional(),
  startDate: z.string().datetime().optional().nullable(),
  dueDate: z.string().datetime().optional().nullable(),
});

async function owned(id: string, userId: string, isAdmin: boolean) {
  const project = await prisma.project.findUnique({ where: { id } });
  if (!project) return { project: null, error: Response.json({ error: "Not found" }, { status: 404 }) };
  if (project.userId !== userId && !isAdmin) {
    return { project: null, error: Response.json({ error: "Forbidden" }, { status: 403 }) };
  }
  return { project, error: null };
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await params;
  const { error } = await owned(id, auth.user.id, auth.user.role === "ADMIN");
  if (error) return error;

  const project = await prisma.project.findUnique({
    where: { id },
    include: {
      lead: { select: { id: true, name: true, company: true } },
      proposal: { select: { id: true, number: true, title: true } },
      milestones: {
        orderBy: { sortOrder: "asc" },
        include: { tasks: { orderBy: { sortOrder: "asc" } } },
      },
      tasks: { orderBy: { sortOrder: "asc" } },
    },
  });
  return Response.json(project);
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
    const project = await prisma.project.update({
      where: { id },
      data: {
        ...(validated.name ? { name: validated.name } : {}),
        ...(validated.description !== undefined
          ? { description: validated.description || null }
          : {}),
        ...(validated.status ? { status: validated.status } : {}),
        ...(validated.startDate !== undefined
          ? { startDate: validated.startDate ? new Date(validated.startDate) : null }
          : {}),
        ...(validated.dueDate !== undefined
          ? { dueDate: validated.dueDate ? new Date(validated.dueDate) : null }
          : {}),
      },
    });
    return Response.json(project);
  } catch (err) {
    if (err instanceof z.ZodError) {
      return Response.json({ error: "Invalid project update" }, { status: 400 });
    }
    return Response.json({ error: "Failed to update project" }, { status: 500 });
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

  await prisma.project.delete({ where: { id } });
  return Response.json({ success: true });
}
