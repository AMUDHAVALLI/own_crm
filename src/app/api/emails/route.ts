import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { deliverEmail } from "@/lib/email";
import { auditLog } from "@/lib/audit";
import { primaryEmailAccount } from "@/lib/integrations";
import { z } from "zod";

const composeSchema = z.object({
  leadId: z.string().min(1),
  to: z.string().email().optional(),
  subject: z.string().trim().min(1, "Subject is required").max(300),
  bodyText: z.string().trim().min(1, "Email body is required").max(50000),
  templateId: z.string().optional(),
  aiGenerationId: z.string().optional(),
  send: z.boolean().default(true),
});

export async function GET(request: Request) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  const { searchParams } = new URL(request.url);
  const leadId = searchParams.get("leadId");
  const direction = searchParams.get("direction");
  const status = searchParams.get("status");
  const page = Math.max(1, Number(searchParams.get("page") || 1));
  const pageSize = Math.min(100, Math.max(1, Number(searchParams.get("pageSize") || 25)));

  const where = {
    ...(user.role === "ADMIN" ? {} : { userId: user.id }),
    ...(leadId ? { leadId } : {}),
    ...(direction ? { direction } : {}),
    ...(status ? { status } : {}),
  };

  const [emails, total] = await Promise.all([
    prisma.emailMessage.findMany({
      where,
      include: { lead: { select: { id: true, name: true, company: true } } },
      orderBy: [{ sentAt: "desc" }, { receivedAt: "desc" }, { createdAt: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.emailMessage.count({ where }),
  ]);

  return Response.json({ emails, total, page, pageSize });
}

export async function POST(request: Request) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  try {
    const validated = composeSchema.parse(await request.json());
    const lead = await prisma.lead.findUnique({ where: { id: validated.leadId } });
    if (!lead) return Response.json({ error: "Lead not found" }, { status: 404 });
    if (lead.ownerId !== user.id && user.role !== "ADMIN") {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }

    if (validated.aiGenerationId) {
      const generation = await prisma.aiGeneration.findUnique({
        where: { id: validated.aiGenerationId },
      });
      if (!generation || generation.userId !== user.id) {
        return Response.json({ error: "AI draft not found" }, { status: 404 });
      }
    }

    const account = await primaryEmailAccount(user.id);
    const result = await deliverEmail({
      userId: user.id,
      lead,
      to: validated.to,
      subject: validated.subject,
      bodyText: validated.bodyText,
      templateId: validated.templateId,
      aiGenerationId: validated.aiGenerationId,
      account,
      send: validated.send,
      senderName: user.name || "Sales team",
      senderEmail: user.email || "",
    });

    await auditLog({
      userId: user.id,
      action: validated.send ? "EMAIL_SEND" : "EMAIL_DRAFT",
      entity: "Lead",
      entityId: lead.id,
      metadata: { emailId: result.id, status: result.status },
    });

    return Response.json(result, { status: result.status === "FAILED" ? 502 : 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.issues[0]?.message || "Invalid email" }, { status: 400 });
    }
    console.error("Send email error:", error);
    return Response.json({ error: "Failed to send email" }, { status: 500 });
  }
}
