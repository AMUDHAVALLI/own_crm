import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { z } from "zod";

const patchSchema = z.object({
  status: z.enum(["SCHEDULED", "CANCELLED", "COMPLETED"]).optional(),
  title: z.string().trim().min(1).max(200).optional(),
  startsAt: z.string().datetime().optional(),
  endsAt: z.string().datetime().optional(),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await params;
  const event = await prisma.calendarEvent.findUnique({ where: { id } });
  if (!event) return Response.json({ error: "Event not found" }, { status: 404 });
  if (event.userId !== auth.user.id && auth.user.role !== "ADMIN") {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const validated = patchSchema.parse(await request.json());
    const updated = await prisma.calendarEvent.update({
      where: { id },
      data: {
        ...validated,
        ...(validated.startsAt ? { startsAt: new Date(validated.startsAt) } : {}),
        ...(validated.endsAt ? { endsAt: new Date(validated.endsAt) } : {}),
      },
    });
    return Response.json(updated);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: "Invalid event update" }, { status: 400 });
    }
    return Response.json({ error: "Failed to update event" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await params;
  const event = await prisma.calendarEvent.findUnique({ where: { id } });
  if (!event) return Response.json({ error: "Event not found" }, { status: 404 });
  if (event.userId !== auth.user.id && auth.user.role !== "ADMIN") {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  await prisma.calendarEvent.delete({ where: { id } });
  return Response.json({ success: true });
}
