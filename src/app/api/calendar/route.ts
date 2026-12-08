import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { primaryEmailAccount, createProviderEvent } from "@/lib/integrations";
import { auditLog } from "@/lib/audit";
import { z } from "zod";

const eventSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().max(10000).optional(),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  leadId: z.string().optional(),
  attendeeEmail: z.string().email().optional(),
  createOnlineMeeting: z.boolean().optional().default(true),
});

export async function GET(request: Request) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;
  const { searchParams } = new URL(request.url);
  const from = searchParams.get("from");
  const to = searchParams.get("to");
  const leadId = searchParams.get("leadId");

  const events = await prisma.calendarEvent.findMany({
    where: {
      ...(user.role === "ADMIN" ? {} : { userId: user.id }),
      ...(leadId ? { leadId } : {}),
      ...(from || to
        ? {
            startsAt: {
              ...(from ? { gte: new Date(from) } : {}),
              ...(to ? { lte: new Date(to) } : {}),
            },
          }
        : {}),
    },
    include: { lead: { select: { id: true, name: true, company: true } } },
    orderBy: { startsAt: "asc" },
    take: 200,
  });

  return Response.json({ events });
}

export async function POST(request: Request) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  try {
    const validated = eventSchema.parse(await request.json());
    const startsAt = new Date(validated.startsAt);
    const endsAt = new Date(validated.endsAt);
    if (endsAt <= startsAt) {
      return Response.json({ error: "End time must be after start time" }, { status: 400 });
    }

    let lead = null;
    if (validated.leadId) {
      lead = await prisma.lead.findUnique({ where: { id: validated.leadId } });
      if (!lead) return Response.json({ error: "Lead not found" }, { status: 404 });
      if (lead.ownerId !== user.id && user.role !== "ADMIN") {
        return Response.json({ error: "Forbidden" }, { status: 403 });
      }
    }

    const account = await primaryEmailAccount(user.id);
    let providerEventId: string | undefined;
    let meetingUrl: string | undefined;

    if (account && validated.createOnlineMeeting) {
      try {
        const result = await createProviderEvent(account, {
          title: validated.title,
          description: validated.description,
          startsAt,
          endsAt,
          attendeeEmail: validated.attendeeEmail || lead?.email || undefined,
        });
        providerEventId = result.providerEventId;
        meetingUrl = result.meetingUrl;
      } catch (error) {
        console.error("Calendar provider event failed:", error);
      }
    }

    const event = await prisma.calendarEvent.create({
      data: {
        userId: user.id,
        leadId: lead?.id || null,
        integrationId: account?.id || null,
        providerEventId: providerEventId || null,
        title: validated.title,
        description: validated.description || null,
        startsAt,
        endsAt,
        meetingUrl: meetingUrl || null,
      },
      include: { lead: { select: { id: true, name: true } } },
    });

    if (lead) {
      await prisma.activityLog.create({
        data: {
          leadId: lead.id,
          type: "MEETING",
          description: `Meeting scheduled: ${validated.title}`,
          createdBy: user.id,
        },
      });
    }

    await auditLog({
      userId: user.id,
      action: "MEETING_CREATED",
      entity: "CalendarEvent",
      entityId: event.id,
      metadata: { leadId: lead?.id, title: validated.title },
    });

    return Response.json(event, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.issues[0]?.message || "Invalid event" }, { status: 400 });
    }
    console.error("Create event error:", error);
    return Response.json({ error: "Failed to create event" }, { status: 500 });
  }
}
