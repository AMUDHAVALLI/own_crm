import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { auditLog, requestIp } from "@/lib/audit";
import { z } from "zod";

const consentSchema = z.object({
  leadId: z.string().min(1),
  status: z.enum(["UNKNOWN", "GRANTED", "WITHDRAWN"]),
  source: z.string().trim().max(200).optional().nullable(),
});

export async function PATCH(request: Request) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const validated = consentSchema.parse(await request.json());
    const lead = await prisma.lead.findUnique({ where: { id: validated.leadId } });
    if (!lead) return Response.json({ error: "Lead not found" }, { status: 404 });
    if (lead.ownerId !== auth.user.id && auth.user.role !== "ADMIN") {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }

    const updated = await prisma.lead.update({
      where: { id: lead.id },
      data: {
        consentStatus: validated.status,
        consentSource: validated.source || null,
        consentAt: new Date(),
      },
    });

    await prisma.activityLog.create({
      data: {
        leadId: lead.id,
        type: "NOTE",
        description: `Consent ${validated.status.toLowerCase()}${
          validated.source ? ` (source: ${validated.source})` : ""
        }`,
        createdBy: auth.user.id,
      },
    });

    await auditLog({
      userId: auth.user.id,
      action: "LEAD_CONSENT_UPDATED",
      entity: "Lead",
      entityId: lead.id,
      metadata: { status: validated.status, source: validated.source },
      ip: requestIp(request),
    });

    return Response.json(updated);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: "Invalid consent update" }, { status: 400 });
    }
    return Response.json({ error: "Failed to update consent" }, { status: 500 });
  }
}
