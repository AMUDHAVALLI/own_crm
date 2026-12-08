import { prisma } from "@/lib/prisma";
import { requireAuth, isRecordOwnerOrAdmin, isPrismaNotFound } from "@/lib/api-auth";
import { z } from "zod";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  try {
    const { id } = await params;
    const activity = await prisma.linkedInActivity.findUnique({
      where: { id },
      include: {
        lead: {
          select: { id: true, name: true, company: true, status: true },
        },
      },
    });

    if (!activity) {
      return Response.json({ error: "Activity not found" }, { status: 404 });
    }

    if (!isRecordOwnerOrAdmin(user, activity.userId)) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }

    return Response.json(activity);
  } catch (error) {
    console.error("Get LinkedIn activity error:", error);
    return Response.json({ error: "Failed to fetch LinkedIn activity" }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  try {
    const { id } = await params;
    const existing = await prisma.linkedInActivity.findUnique({
      where: { id },
      select: { id: true, userId: true },
    });

    if (!existing) {
      return Response.json({ error: "Activity not found" }, { status: 404 });
    }

    if (!isRecordOwnerOrAdmin(user, existing.userId)) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await request.json();
    const validated = z
      .object({
        leadId: z.string().min(1).optional(),
        type: z
          .enum(["CONNECTION_REQUEST", "MESSAGE", "COMMENT", "PROFILE_VIEW"])
          .optional(),
        status: z
          .enum(["SENT", "ACCEPTED", "REPLIED", "IGNORED", "FAILED"])
          .optional(),
        date: z.coerce.date().optional(),
      })
      .parse(body);

    const activity = await prisma.linkedInActivity.update({
      where: { id },
      data: validated,
      include: {
        lead: {
          select: {
            id: true,
            name: true,
            company: true,
            status: true,
            linkedinUrl: true,
          },
        },
      },
    });

    return Response.json(activity);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.issues[0]?.message || "Validation error", issues: error.issues }, { status: 400 });
    }
    if (isPrismaNotFound(error)) {
      return Response.json({ error: "Activity not found" }, { status: 404 });
    }
    console.error("Update LinkedIn activity error:", error);
    return Response.json(
      { error: "Failed to update LinkedIn activity" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  try {
    const { id } = await params;
    const existing = await prisma.linkedInActivity.findUnique({
      where: { id },
      select: { id: true, userId: true },
    });

    if (!existing) {
      return Response.json({ error: "Activity not found" }, { status: 404 });
    }

    if (!isRecordOwnerOrAdmin(user, existing.userId)) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }

    await prisma.linkedInActivity.delete({ where: { id } });
    return Response.json({ success: true });
  } catch (error) {
    if (isPrismaNotFound(error)) {
      return Response.json({ error: "Activity not found" }, { status: 404 });
    }
    console.error("Delete LinkedIn activity error:", error);
    return Response.json(
      { error: "Failed to delete LinkedIn activity" },
      { status: 500 }
    );
  }
}
