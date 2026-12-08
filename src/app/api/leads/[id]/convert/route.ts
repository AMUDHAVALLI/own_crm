import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { randomToken } from "@/lib/crypto";
import { auditLog } from "@/lib/audit";
import { z } from "zod";

const convertSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  proposalId: z.string().optional().nullable(),
  startDate: z.string().datetime().optional().nullable(),
  dueDate: z.string().datetime().optional().nullable(),
});

/** Converts a won lead into a delivery project. */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await params;

  const lead = await prisma.lead.findUnique({ where: { id } });
  if (!lead) return Response.json({ error: "Lead not found" }, { status: 404 });
  if (lead.ownerId !== auth.user.id && auth.user.role !== "ADMIN") {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }
  if (lead.status !== "WON") {
    return Response.json(
      { error: "Only won deals can be converted into a project" },
      { status: 400 }
    );
  }

  let body: z.infer<typeof convertSchema> = {};
  try {
    body = convertSchema.parse(await request.json().catch(() => ({})));
  } catch {
    body = {};
  }

  const project = await prisma.project.create({
    data: {
      userId: auth.user.id,
      leadId: lead.id,
      proposalId: body.proposalId || null,
      name: body.name || `${lead.company || lead.name} — delivery`,
      description: lead.painPoint
        ? `Scope derived from the sales conversation. Pain point: ${lead.painPoint}`
        : null,
      status: "PLANNING",
      startDate: body.startDate ? new Date(body.startDate) : new Date(),
      dueDate: body.dueDate ? new Date(body.dueDate) : null,
      shareToken: randomToken(18),
      milestones: {
        create: [
          { title: "Kick-off & requirements", status: "PENDING", sortOrder: 0 },
          { title: "Delivery", status: "PENDING", sortOrder: 1 },
          { title: "Review & handover", status: "PENDING", sortOrder: 2 },
        ],
      },
    },
    include: { milestones: true },
  });

  const kickoff = project.milestones.find((m) => m.sortOrder === 0);
  await prisma.projectTask.createMany({
    data: [
      {
        projectId: project.id,
        milestoneId: kickoff?.id || null,
        title: "Schedule kick-off call",
        priority: "HIGH",
        status: "TODO",
        dueDate: new Date(Date.now() + 3 * 86_400_000),
        sortOrder: 0,
      },
      {
        projectId: project.id,
        milestoneId: kickoff?.id || null,
        title: "Confirm scope and success criteria",
        priority: "HIGH",
        status: "TODO",
        dueDate: new Date(Date.now() + 5 * 86_400_000),
        sortOrder: 1,
      },
    ],
  });

  await auditLog({
    userId: auth.user.id,
    action: "LEAD_CONVERTED_TO_PROJECT",
    entity: "Project",
    entityId: project.id,
    metadata: { leadId: lead.id },
  });

  return Response.json(project, { status: 201 });
}
