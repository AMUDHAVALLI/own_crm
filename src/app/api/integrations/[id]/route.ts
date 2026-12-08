import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { auditLog, requestIp } from "@/lib/audit";
import { z } from "zod";

const updateSchema = z.object({
  syncEnabled: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await params;

  const account = await prisma.integrationAccount.findUnique({ where: { id } });
  if (!account) return Response.json({ error: "Integration not found" }, { status: 404 });
  if (account.userId !== auth.user.id && auth.user.role !== "ADMIN") {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const validated = updateSchema.parse(await request.json());
    const updated = await prisma.integrationAccount.update({
      where: { id },
      data: validated,
      select: { id: true, syncEnabled: true },
    });
    return Response.json(updated);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: "Invalid payload" }, { status: 400 });
    }
    return Response.json({ error: "Failed to update integration" }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await params;

  const account = await prisma.integrationAccount.findUnique({ where: { id } });
  if (!account) return Response.json({ error: "Integration not found" }, { status: 404 });
  if (account.userId !== auth.user.id && auth.user.role !== "ADMIN") {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  await prisma.integrationAccount.delete({ where: { id } });
  await auditLog({
    userId: auth.user.id,
    action: "INTEGRATION_DISCONNECTED",
    entity: "IntegrationAccount",
    entityId: id,
    metadata: { provider: account.provider },
    ip: requestIp(request),
  });

  return Response.json({ success: true });
}
