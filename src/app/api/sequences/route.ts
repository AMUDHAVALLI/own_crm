import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { auditLog } from "@/lib/audit";
import { z } from "zod";

const stepSchema = z.object({
  delayDays: z.number().int().min(0).max(365).default(0),
  action: z.object({
    type: z.enum([
      "CREATE_TASK",
      "SEND_EMAIL",
      "CHANGE_STATUS",
      "ASSIGN_OWNER",
      "ADD_TAG",
      "NOTIFY",
      "ENROLL_SEQUENCE",
    ]),
    config: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).default({}),
  }),
});

const sequenceSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).optional().nullable(),
  steps: z.array(stepSchema).min(1, "Add at least one step").max(30),
  isActive: z.boolean().default(true),
  stopOnReply: z.boolean().default(true),
});

export async function GET() {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;

  const sequences = await prisma.automationSequence.findMany({
    where: { userId: auth.user.id },
    orderBy: { updatedAt: "desc" },
    include: {
      _count: { select: { enrollments: true } },
      enrollments: {
        where: { status: "ACTIVE" },
        select: { id: true },
      },
    },
  });

  return Response.json({ sequences });
}

export async function POST(request: Request) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const validated = sequenceSchema.parse(await request.json());
    const sequence = await prisma.automationSequence.create({
      data: {
        userId: auth.user.id,
        name: validated.name,
        description: validated.description || null,
        stepsJson: JSON.stringify(validated.steps),
        isActive: validated.isActive,
        stopOnReply: validated.stopOnReply,
      },
    });

    await auditLog({
      userId: auth.user.id,
      action: "SEQUENCE_CREATED",
      entity: "AutomationSequence",
      entityId: sequence.id,
    });

    return Response.json(sequence, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json(
        { error: error.issues[0]?.message || "Invalid sequence" },
        { status: 400 }
      );
    }
    console.error("Create sequence error:", error);
    return Response.json({ error: "Failed to create sequence" }, { status: 500 });
  }
}
