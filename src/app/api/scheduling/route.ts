import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { DEFAULT_AVAILABILITY, type AvailabilityWindow } from "@/lib/scheduling";
import { z } from "zod";

const availabilitySchema = z.array(
  z.object({
    day: z.number().int().min(0).max(6),
    start: z.string().regex(/^\d{2}:\d{2}$/),
    end: z.string().regex(/^\d{2}:\d{2}$/),
  })
);

const updateSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  durationMinutes: z.number().int().min(15).max(120).optional(),
  bufferMinutes: z.number().int().min(0).max(60).optional(),
  timezone: z.string().trim().min(1).max(80).optional(),
  availability: availabilitySchema.optional(),
  isActive: z.boolean().optional(),
});

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 40);
}

export async function GET() {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;

  const link = await prisma.schedulingLink.findUnique({
    where: { userId: auth.user.id },
  });
  return Response.json({ link, defaultAvailability: DEFAULT_AVAILABILITY });
}

export async function PUT(request: Request) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const validated = updateSchema.parse(await request.json());
    const existing = await prisma.schedulingLink.findUnique({
      where: { userId: auth.user.id },
    });

    const base = slugify(auth.user.name || auth.user.email?.split("@")[0] || "book");
    let slug = existing?.slug || base || "book";
    if (!existing) {
      let candidate = slug;
      let attempt = 0;
      while (await prisma.schedulingLink.findUnique({ where: { slug: candidate } })) {
        attempt += 1;
        candidate = `${slug}-${attempt}`;
      }
      slug = candidate;
    }

    const availability: AvailabilityWindow[] =
      validated.availability || DEFAULT_AVAILABILITY;

    const link = await prisma.schedulingLink.upsert({
      where: { userId: auth.user.id },
      create: {
        userId: auth.user.id,
        slug,
        title: validated.title || "Book a call",
        durationMinutes: validated.durationMinutes || 30,
        bufferMinutes: validated.bufferMinutes ?? 10,
        timezone: validated.timezone || "Asia/Kolkata",
        availability: JSON.stringify(availability),
      },
      update: {
        ...(validated.title ? { title: validated.title } : {}),
        ...(validated.durationMinutes ? { durationMinutes: validated.durationMinutes } : {}),
        ...(validated.bufferMinutes !== undefined
          ? { bufferMinutes: validated.bufferMinutes }
          : {}),
        ...(validated.timezone ? { timezone: validated.timezone } : {}),
        ...(validated.availability
          ? { availability: JSON.stringify(validated.availability) }
          : {}),
        ...(validated.isActive !== undefined ? { isActive: validated.isActive } : {}),
      },
    });

    return Response.json({ link });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: "Invalid scheduling settings" }, { status: 400 });
    }
    console.error("Scheduling update error:", error);
    return Response.json({ error: "Failed to save scheduling link" }, { status: 500 });
  }
}
