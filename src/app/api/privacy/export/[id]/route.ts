import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { auditLog, requestIp } from "@/lib/audit";

/** Exports every record held for one lead so it can be handed to the data subject. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await params;

  const lead = await prisma.lead.findUnique({
    where: { id },
    include: {
      calls: true,
      followUps: true,
      tasks: true,
      linkedIn: true,
      activityLog: true,
      emails: true,
      calendarEvents: true,
      proposals: { include: { items: true } },
      projects: { include: { milestones: true, tasks: true } },
      aiGenerations: true,
    },
  });
  if (!lead) return Response.json({ error: "Lead not found" }, { status: 404 });
  if (lead.ownerId !== auth.user.id && auth.user.role !== "ADMIN") {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  await auditLog({
    userId: auth.user.id,
    action: "LEAD_DATA_EXPORTED",
    entity: "Lead",
    entityId: id,
    ip: requestIp(request),
  });

  return Response.json(
    {
      exportedAt: new Date().toISOString(),
      lead,
    },
    {
      headers: {
        "Content-Disposition": `attachment; filename="lead-${id}-export.json"`,
        "Cache-Control": "no-store",
      },
    }
  );
}
