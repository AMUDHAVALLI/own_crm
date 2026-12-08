import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { randomToken } from "@/lib/crypto";
import { auditLog } from "@/lib/audit";
import { z } from "zod";

const milestoneSchema = z.object({
  title: z.string().trim().min(1).max(200),
  dueDate: z.string().datetime().optional().nullable(),
  status: z.enum(["PENDING", "IN_PROGRESS", "DONE"]).default("PENDING"),
});

const taskSchema = z.object({
  title: z.string().trim().min(1).max(300),
  description: z.string().max(5000).optional().nullable(),
  status: z.enum(["BACKLOG", "TODO", "IN_PROGRESS", "DONE"]).default("BACKLOG"),
  priority: z.enum(["LOW", "MEDIUM", "HIGH"]).default("MEDIUM"),
  assigneeId: z.string().optional().nullable(),
  dueDate: z.string().datetime().optional().nullable(),
  milestoneIndex: z.number().int().min(0).optional(),
});

const createSchema = z.object({
  leadId: z.string().optional().nullable(),
  proposalId: z.string().optional().nullable(),
  name: z.string().trim().min(1).max(200),
  description: z.string().max(10000).optional().nullable(),
  status: z.enum(["PLANNING", "ACTIVE", "ON_HOLD", "COMPLETED", "CANCELLED"]).default("PLANNING"),
  startDate: z.string().datetime().optional().nullable(),
  dueDate: z.string().datetime().optional().nullable(),
  milestones: z.array(milestoneSchema).default([]),
  tasks: z.array(taskSchema).default([]),
});

export async function GET() {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;

  const projects = await prisma.project.findMany({
    where: auth.user.role === "ADMIN" ? {} : { userId: auth.user.id },
    include: {
      lead: { select: { id: true, name: true, company: true } },
      proposal: { select: { id: true, number: true } },
      milestones: {
        orderBy: { sortOrder: "asc" },
        include: { tasks: { orderBy: { sortOrder: "asc" } } },
      },
      tasks: { orderBy: { sortOrder: "asc" } },
    },
    orderBy: { updatedAt: "desc" },
  });

  return Response.json({ projects });
}

export async function POST(request: Request) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const validated = createSchema.parse(await request.json());

    if (validated.leadId) {
      const lead = await prisma.lead.findUnique({ where: { id: validated.leadId } });
      if (!lead) return Response.json({ error: "Lead not found" }, { status: 404 });
      if (lead.ownerId !== auth.user.id && auth.user.role !== "ADMIN") {
        return Response.json({ error: "Forbidden" }, { status: 403 });
      }
    }
    if (validated.proposalId) {
      const proposal = await prisma.proposal.findUnique({
        where: { id: validated.proposalId },
      });
      if (!proposal) return Response.json({ error: "Proposal not found" }, { status: 404 });
      if (proposal.userId !== auth.user.id && auth.user.role !== "ADMIN") {
        return Response.json({ error: "Forbidden" }, { status: 403 });
      }
    }

    const project = await prisma.project.create({
      data: {
        userId: auth.user.id,
        leadId: validated.leadId || null,
        proposalId: validated.proposalId || null,
        name: validated.name,
        description: validated.description || null,
        status: validated.status,
        startDate: validated.startDate ? new Date(validated.startDate) : null,
        dueDate: validated.dueDate ? new Date(validated.dueDate) : null,
        shareToken: randomToken(18),
        milestones: {
          create: validated.milestones.map((milestone, index) => ({
            title: milestone.title,
            dueDate: milestone.dueDate ? new Date(milestone.dueDate) : null,
            status: milestone.status,
            sortOrder: index,
          })),
        },
      },
    });

    // Create milestones first so tasks can attach to them by index.
    if (validated.tasks.length > 0) {
      const createdMilestones = await prisma.projectMilestone.findMany({
        where: { projectId: project.id },
        orderBy: { sortOrder: "asc" },
      });
      await prisma.projectTask.createMany({
        data: validated.tasks.map((task, index) => ({
          projectId: project.id,
          milestoneId:
            task.milestoneIndex !== undefined
              ? createdMilestones[task.milestoneIndex]?.id || null
              : null,
          title: task.title,
          description: task.description || null,
          status: task.status,
          priority: task.priority,
          assigneeId: task.assigneeId || null,
          dueDate: task.dueDate ? new Date(task.dueDate) : null,
          sortOrder: index,
        })),
      });
    }

    await auditLog({
      userId: auth.user.id,
      action: "PROJECT_CREATED",
      entity: "Project",
      entityId: project.id,
      metadata: { name: project.name },
    });

    const full = await prisma.project.findUnique({
      where: { id: project.id },
      include: {
        milestones: { orderBy: { sortOrder: "asc" }, include: { tasks: true } },
        tasks: { orderBy: { sortOrder: "asc" } },
      },
    });

    return Response.json(full, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json(
        { error: error.issues[0]?.message || "Invalid project" },
        { status: 400 }
      );
    }
    console.error("Create project error:", error);
    return Response.json({ error: "Failed to create project" }, { status: 500 });
  }
}
