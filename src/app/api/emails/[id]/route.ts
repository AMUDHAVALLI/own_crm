import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { z } from "zod";

const patchSchema = z.object({
  status: z.enum(["DRAFT", "SENT", "FAILED"]).optional(),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;
  const { id } = await params;

  const email = await prisma.emailMessage.findUnique({ where: { id } });
  if (!email) return Response.json({ error: "Email not found" }, { status: 404 });
  if (email.userId !== user.id && user.role !== "ADMIN") {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const validated = patchSchema.parse(await request.json());
    if (validated.status === "SENT") {
      const updated = await prisma.emailMessage.update({
        where: { id },
        data: { status: "SENT", sentAt: email.sentAt || new Date(), provider: "MANUAL" },
      });
      if (email.leadId) {
        await prisma.activityLog.create({
          data: {
            leadId: email.leadId,
            type: "EMAIL",
            description: `Email logged as sent: ${email.subject}`,
            createdBy: user.id,
          },
        });
        await prisma.lead.update({
          where: { id: email.leadId },
          data: {
            lastContactedAt: new Date(),
            status: email.status === "DRAFT" ? "CONTACTED" : undefined,
          },
        });
      }
      return Response.json(updated);
    }

    const updated = await prisma.emailMessage.update({
      where: { id },
      data: { status: validated.status },
    });
    return Response.json(updated);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: "Invalid status" }, { status: 400 });
    }
    return Response.json({ error: "Failed to update email" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;
  const { id } = await params;

  const email = await prisma.emailMessage.findUnique({ where: { id } });
  if (!email) return Response.json({ error: "Email not found" }, { status: 404 });
  if (email.userId !== user.id && user.role !== "ADMIN") {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  await prisma.emailMessage.delete({ where: { id } });
  return Response.json({ success: true });
}
