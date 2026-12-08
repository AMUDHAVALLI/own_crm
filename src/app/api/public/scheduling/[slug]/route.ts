import { prisma } from "@/lib/prisma";
import {
  DEFAULT_AVAILABILITY,
  generateSlots,
  zonedTimeToUtc,
  type AvailabilityWindow,
} from "@/lib/scheduling";
import { primaryEmailAccount, createProviderEvent } from "@/lib/integrations";
import { notify } from "@/lib/notifications";
import { auditLog, requestIp } from "@/lib/audit";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { z } from "zod";

const bookingSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email(),
  company: z.string().trim().max(160).optional(),
  notes: z.string().trim().max(5000).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{2}:\d{2}$/),
});

function parseAvailability(value: string): AvailabilityWindow[] {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? (parsed as AvailabilityWindow[]) : DEFAULT_AVAILABILITY;
  } catch {
    return DEFAULT_AVAILABILITY;
  }
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const link = await prisma.schedulingLink.findUnique({
    where: { slug },
    include: { user: { select: { name: true, email: true } } },
  });
  if (!link || !link.isActive) {
    return Response.json({ error: "Scheduling link not found" }, { status: 404 });
  }

  const { searchParams } = new URL(request.url);
  const date = searchParams.get("date");
  const availability = parseAvailability(link.availability);

  if (!date) {
    return Response.json({
      link: {
        slug: link.slug,
        title: link.title,
        durationMinutes: link.durationMinutes,
        timezone: link.timezone,
        hostName: link.user.name,
      },
      availability,
    });
  }

  const dayStart = new Date(`${date}T00:00:00.000Z`);
  const dayEnd = new Date(dayStart.getTime() + 86_400_000);
  const [events, bookings] = await Promise.all([
    prisma.calendarEvent.findMany({
      where: {
        userId: link.userId,
        startsAt: { lt: dayEnd },
        endsAt: { gt: dayStart },
      },
      select: { startsAt: true, endsAt: true },
    }),
    prisma.booking.findMany({
      where: {
        schedulingLinkId: link.id,
        status: "CONFIRMED",
        startsAt: { lt: dayEnd },
        endsAt: { gt: dayStart },
      },
      select: { startsAt: true, endsAt: true },
    }),
  ]);

  const slots = generateSlots(
    {
      durationMinutes: link.durationMinutes,
      bufferMinutes: link.bufferMinutes,
      timezone: link.timezone,
      availability,
    },
    date,
    [...events, ...bookings]
  ).map((slot) => ({
    startsAt: slot.startsAt,
    endsAt: slot.endsAt,
    label: slot.label,
    // Wall-clock time in the host timezone, used for the booking POST.
    time: new Intl.DateTimeFormat("en-GB", {
      timeZone: link.timezone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(slot.startsAt),
  }));

  return Response.json({
    link: {
      slug: link.slug,
      title: link.title,
      durationMinutes: link.durationMinutes,
      timezone: link.timezone,
      hostName: link.user.name,
    },
    slots,
  });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const limit = rateLimit(clientKey(request, "booking"), 10, 60_000);
  if (!limit.allowed) {
    return Response.json({ error: "Too many booking attempts. Try again shortly." }, { status: 429 });
  }

  const { slug } = await params;
  const link = await prisma.schedulingLink.findUnique({ where: { slug } });
  if (!link || !link.isActive) {
    return Response.json({ error: "Scheduling link not found" }, { status: 404 });
  }

  try {
    const validated = bookingSchema.parse(await request.json());
    const availability = parseAvailability(link.availability);
    const startsAt = zonedTimeToUtc(validated.date, validated.time, link.timezone);
    const endsAt = new Date(startsAt.getTime() + link.durationMinutes * 60_000);

    if (startsAt.getTime() < Date.now()) {
      return Response.json({ error: "That time has already passed" }, { status: 400 });
    }

    const dayStart = new Date(`${validated.date}T00:00:00.000Z`);
    const dayEnd = new Date(dayStart.getTime() + 86_400_000);
    const [events, bookings] = await Promise.all([
      prisma.calendarEvent.findMany({
        where: { userId: link.userId, startsAt: { lt: dayEnd }, endsAt: { gt: dayStart } },
        select: { startsAt: true, endsAt: true },
      }),
      prisma.booking.findMany({
        where: {
          schedulingLinkId: link.id,
          status: "CONFIRMED",
          startsAt: { lt: dayEnd },
          endsAt: { gt: dayStart },
        },
        select: { startsAt: true, endsAt: true },
      }),
    ]);

    const available = generateSlots(
      {
        durationMinutes: link.durationMinutes,
        bufferMinutes: link.bufferMinutes,
        timezone: link.timezone,
        availability,
      },
      validated.date,
      [...events, ...bookings]
    ).some((slot) => slot.startsAt.getTime() === startsAt.getTime());

    if (!available) {
      return Response.json({ error: "That slot is no longer available" }, { status: 409 });
    }

    const email = validated.email.toLowerCase();
    let lead = await prisma.lead.findFirst({
      where: { ownerId: link.userId, email: { equals: email, mode: "insensitive" } },
    });
    if (!lead) {
      lead = await prisma.lead.create({
        data: {
          name: validated.name,
          company: validated.company || null,
          email,
          source: "scheduling_link",
          status: "MEETING",
          ownerId: link.userId,
          consentStatus: "GRANTED",
          consentSource: "public booking form",
          consentAt: new Date(),
        },
      });
    }

    const account = await primaryEmailAccount(link.userId);
    let providerEventId: string | undefined;
    let meetingUrl: string | undefined;
    if (account) {
      try {
        const result = await createProviderEvent(account, {
          title: `Call: ${validated.name}${validated.company ? ` (${validated.company})` : ""}`,
          description: validated.notes,
          startsAt,
          endsAt,
          attendeeEmail: email,
        });
        providerEventId = result.providerEventId;
        meetingUrl = result.meetingUrl;
      } catch (error) {
        console.error("Booking calendar sync failed:", error);
      }
    }

    const booking = await prisma.booking.create({
      data: {
        schedulingLinkId: link.id,
        leadId: lead.id,
        name: validated.name,
        email,
        company: validated.company || null,
        notes: validated.notes || null,
        startsAt,
        endsAt,
      },
    });

    await prisma.calendarEvent.create({
      data: {
        userId: link.userId,
        leadId: lead.id,
        integrationId: account?.id || null,
        providerEventId: providerEventId || null,
        title: `Call: ${validated.name}`,
        description: validated.notes || null,
        startsAt,
        endsAt,
        meetingUrl: meetingUrl || null,
      },
    });

    await prisma.activityLog.create({
      data: {
        leadId: lead.id,
        type: "MEETING",
        description: `Booking confirmed for ${startsAt.toISOString()}`,
        createdBy: link.userId,
      },
    });

    await notify({
      userId: link.userId,
      title: "New meeting booked",
      message: `${validated.name} booked ${link.durationMinutes} minutes on ${validated.date} at ${validated.time} (${link.timezone}).`,
      type: "SUCCESS",
      link: `/dashboard/leads/${lead.id}`,
    });

    await auditLog({
      userId: link.userId,
      action: "BOOKING_CREATED",
      entity: "Booking",
      entityId: booking.id,
      metadata: { email, startsAt: startsAt.toISOString() },
      ip: requestIp(request),
    });

    return Response.json({ booking, meetingUrl }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.issues[0]?.message || "Invalid booking" }, { status: 400 });
    }
    console.error("Booking error:", error);
    return Response.json({ error: "Could not create booking" }, { status: 500 });
  }
}
