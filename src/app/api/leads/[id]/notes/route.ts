import { prisma } from "@/lib/prisma";
import { requireAuth, isRecordOwnerOrAdmin } from "@/lib/api-auth";
import { z } from "zod";

const noteSchema = z.object({
  type: z.enum(["NOTE", "EMAIL", "FOLLOW_UP", "CALL", "TASK", "LINKEDIN"]).default("NOTE"),
  description: z.string().trim().min(1, "Activity note cannot be empty"),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  try {
    const { id } = await params;
    const lead = await prisma.lead.findUnique({
      where: { id },
      select: { id: true, ownerId: true },
    });

    if (!lead) {
      return Response.json({ error: "Lead not found" }, { status: 404 });
    }

    if (!isRecordOwnerOrAdmin(user, lead.ownerId)) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await request.json();
    const validated = noteSchema.parse(body);

    const log = await prisma.activityLog.create({
      data: {
        leadId: id,
        type: validated.type,
        description: validated.description,
        createdBy: user.id,
      },
      include: {
        creator: { select: { id: true, name: true } },
      },
    });

    return Response.json(log, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.issues[0]?.message || "Invalid input" }, { status: 400 });
    }
    console.error("Create activity note error:", error);
    return Response.json({ error: "Failed to create activity note" }, { status: 500 });
  }
}
