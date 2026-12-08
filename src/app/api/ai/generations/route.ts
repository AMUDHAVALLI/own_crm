import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { auditLog } from "@/lib/audit";
import { z } from "zod";

export async function GET(request: Request) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;

  const { searchParams } = new URL(request.url);
  const kind = searchParams.get("kind");
  const leadId = searchParams.get("leadId");

  const generations = await prisma.aiGeneration.findMany({
    where: {
      userId: auth.user.id,
      ...(kind ? { kind } : {}),
      ...(leadId ? { leadId } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { lead: { select: { id: true, name: true } } },
  });

  return Response.json({ generations });
}

const patchSchema = z.object({
  id: z.string().min(1),
  action: z.enum(["approve", "dismiss", "edit"]),
  output: z.string().max(50000).optional(),
});

export async function PATCH(request: Request) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = patchSchema.parse(await request.json());
    const generation = await prisma.aiGeneration.findUnique({ where: { id: body.id } });
    if (!generation) return Response.json({ error: "Not found" }, { status: 404 });
    if (generation.userId !== auth.user.id) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }

    if (body.action === "dismiss") {
      await prisma.aiGeneration.delete({ where: { id: body.id } });
      await auditLog({
        userId: auth.user.id,
        action: "AI_GENERATION_DISMISSED",
        entity: "AiGeneration",
        entityId: body.id,
      });
      return Response.json({ success: true });
    }

    const updated = await prisma.aiGeneration.update({
      where: { id: body.id },
      data: {
        ...(body.action === "approve" ? { approvedAt: new Date() } : {}),
        ...(body.output ? { output: body.output } : {}),
      },
    });

    await auditLog({
      userId: auth.user.id,
      action: body.action === "approve" ? "AI_GENERATION_APPROVED" : "AI_GENERATION_EDITED",
      entity: "AiGeneration",
      entityId: body.id,
      metadata: { kind: generation.kind },
    });

    return Response.json(updated);
  } catch {
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }
}
