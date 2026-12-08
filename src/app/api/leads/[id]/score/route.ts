import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { scoreLeadById } from "@/lib/lead-scoring";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await params;

  const lead = await prisma.lead.findUnique({ where: { id }, select: { ownerId: true } });
  if (!lead) return Response.json({ error: "Lead not found" }, { status: 404 });
  if (lead.ownerId !== auth.user.id && auth.user.role !== "ADMIN") {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  const result = await scoreLeadById(id);
  if (!result) return Response.json({ error: "Lead not found" }, { status: 404 });
  return Response.json(result);
}
