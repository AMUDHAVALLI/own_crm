import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { z } from "zod";

const createSchema = z.object({
  title: z.string().trim().min(1).max(200),
  dueDate: z.string().datetime().optional().nullable(),
  status: z.enum(["PENDING", "IN_PROGRESS", "DONE"]).default("PENDING"),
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
    const count = await prisma.projectMilestone.count({ where: { projectId: id } });
    const milestone = await prisma.projectMilestone.create({
      data: {
        projectId: id,
        title: validated.title,
        dueDate: validated.dueDate ? new Date(validated.dueDate) : null,
        status: validated.status,
        sortOrder: count,
      },
    });
    return Response.json(milestone, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: "Invalid milestone" }, { status: 400 });
    }
    return Response.json({ error: "Failed to create milestone" }, { status: 500 });
  }
}
