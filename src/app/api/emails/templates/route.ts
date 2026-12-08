import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { z } from "zod";

const templateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  subject: z.string().trim().min(1).max(300),
  body: z.string().trim().min(1).max(50000),
  category: z.string().trim().max(60).optional().nullable(),
  isShared: z.boolean().optional(),
});

export async function GET() {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;

  const templates = await prisma.emailTemplate.findMany({
    where: { OR: [{ userId: auth.user.id }, { isShared: true }] },
    orderBy: { updatedAt: "desc" },
  });
  return Response.json({ templates });
}

export async function POST(request: Request) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const validated = templateSchema.parse(await request.json());
    const template = await prisma.emailTemplate.create({
      data: { ...validated, userId: auth.user.id },
    });
    return Response.json(template, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.issues[0]?.message || "Invalid template" }, { status: 400 });
    }
    return Response.json({ error: "Failed to create template" }, { status: 500 });
  }
}
