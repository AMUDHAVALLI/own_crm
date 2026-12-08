import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { z } from "zod";

const createSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().max(5000).optional().nullable(),
  status: z.enum(["BACKLOG", "TODO", "IN_PROGRESS", "DONE"]).default("BACKLOG"),
  priority: z.enum(["LOW", "MEDIUM", "HIGH"]).default("MEDIUM"),
  assigneeId: z.string().optional().nullable(),
  dueDate: z.string().datetime().optional().nullable(),
  milestoneId: z.string().optional().nullable(),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await params;

  const project = await prisma.project.findUnique({ where: { id } });
  if (!project) return Response.json({ error: "Project not found" }, { status: 404 });
  if (project.userId !== auth.user.id && auth.user.role !== "ADMIN") {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const validated = createSchema.parse(await request.json());
    const count = await prisma.projectTask.count({ where: { projectId: id } });
    const task = await prisma.projectTask.create({
      data: {
        projectId: id,
        milestoneId: validated.milestoneId || null,
        title: validated.title,
        description: validated.description || null,
        status: validated.status,
        priority: validated.priority,
        assigneeId: validated.assigneeId || null,
        dueDate: validated.dueDate ? new Date(validated.dueDate) : null,
        sortOrder: count,
      },
    });
    return Response.json(task, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: "Invalid task" }, { status: 400 });
    }
    return Response.json({ error: "Failed to create task" }, { status: 500 });
  }
}
