import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { auditLog } from "@/lib/audit";
import { ruleSchema } from "@/app/api/automations/route";
import { z } from "zod";

const patchSchema = ruleSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await params;

  const rule = await prisma.automationRule.findUnique({ where: { id } });
  if (!rule) return Response.json({ error: "Rule not found" }, { status: 404 });
  if (rule.userId !== auth.user.id && auth.user.role !== "ADMIN") {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const validated = patchSchema.parse(await request.json());
    const updated = await prisma.automationRule.update({
      where: { id },
      data: {
        ...(validated.name ? { name: validated.name } : {}),
        ...(validated.description !== undefined
          ? { description: validated.description || null }
          : {}),
        ...(validated.trigger ? { trigger: validated.trigger } : {}),
        ...(validated.conditions ? { conditionsJson: JSON.stringify(validated.conditions) } : {}),
        ...(validated.actions ? { actionsJson: JSON.stringify(validated.actions) } : {}),
        ...(validated.isActive !== undefined ? { isActive: validated.isActive } : {}),
        ...(validated.stopOnReply !== undefined ? { stopOnReply: validated.stopOnReply } : {}),
      },
    });

    await auditLog({
      userId: auth.user.id,
      action: "AUTOMATION_UPDATED",
      entity: "AutomationRule",
      entityId: id,
      metadata: { isActive: updated.isActive },
    });

    return Response.json(updated);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: "Invalid rule update" }, { status: 400 });
    }
    return Response.json({ error: "Failed to update rule" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await params;

  const rule = await prisma.automationRule.findUnique({ where: { id } });
  if (!rule) return Response.json({ error: "Rule not found" }, { status: 404 });
  if (rule.userId !== auth.user.id && auth.user.role !== "ADMIN") {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  await prisma.automationRule.delete({ where: { id } });
  await auditLog({
    userId: auth.user.id,
    action: "AUTOMATION_DELETED",
    entity: "AutomationRule",
    entityId: id,
  });

  return Response.json({ success: true });
}
