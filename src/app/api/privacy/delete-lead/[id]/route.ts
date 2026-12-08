import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { auditLog, requestIp } from "@/lib/audit";
import { z } from "zod";

const schema = z.object({
  mode: z.enum(["anonymize", "delete"]),
  reason: z.string().trim().max(500).optional(),
});

/**
 * GDPR / India DPDP data-erasure endpoint.
 * `anonymize` keeps aggregate history but strips PII; `delete` removes the record.
 */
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

  try {
    const validated = schema.parse(await request.json());

    if (validated.mode === "delete") {
      await prisma.lead.delete({ where: { id } });
      await auditLog({
        userId: auth.user.id,
        action: "LEAD_DELETED",
        entity: "Lead",
        entityId: id,
        metadata: { reason: validated.reason || null },
        ip: requestIp(request),
      });
      return Response.json({ success: true, mode: "delete" });
    }

    const anonymized = await prisma.lead.update({
      where: { id },
      data: {
        name: "Anonymized contact",
        company: null,
        title: null,
        phone: null,
        email: null,
        linkedinUrl: null,
        website: null,
        address: null,
        city: null,
        tags: null,
        socialLinks: null,
        buyingSignal: null,
        painPoint: null,
        whyIcp: null,
        outreachOpening: null,
        companySourceUrls: null,
        contactSourceUrls: null,
        consentStatus: "WITHDRAWN",
        anonymizedAt: new Date(),
      },
    });

    await auditLog({
      userId: auth.user.id,
      action: "LEAD_ANONYMIZED",
      entity: "Lead",
      entityId: id,
      metadata: { reason: validated.reason || null },
      ip: requestIp(request),
    });

    return Response.json({ success: true, mode: "anonymize", lead: anonymized });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: "Choose anonymize or delete" }, { status: 400 });
    }
    console.error("Lead erasure error:", error);
    return Response.json({ error: "Could not erase lead data" }, { status: 500 });
  }
}
