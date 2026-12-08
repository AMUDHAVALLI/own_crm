import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { Prisma } from "@prisma/client";
import { z } from "zod";

const LEAD_STATUS_VALUES = [
  "NEW",
  "CONTACTED",
  "INTERESTED",
  "MEETING",
  "PROPOSAL",
  "WON",
  "LOST",
] as const;

const bulkActionSchema = z.object({
  leadIds: z.array(z.string()).min(1, "At least one lead is required"),
  action: z.enum(["assign", "tag", "status", "delete"]),
  value: z.string().optional(),
});

export async function POST(request: Request) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  try {
    const body = await request.json();
    const validated = bulkActionSchema.parse(body);

    const scopeWhere: Prisma.LeadWhereInput =
      user.role === "ADMIN"
        ? { id: { in: validated.leadIds } }
        : { id: { in: validated.leadIds }, ownerId: user.id };

    let affectedCount = 0;

    switch (validated.action) {
      case "assign": {
        if (!validated.value) {
          return Response.json({ error: "Owner is required for assign action" }, { status: 400 });
        }
        if (user.role !== "ADMIN" && validated.value !== user.id) {
          return Response.json({ error: "Only administrators can assign leads to other users" }, { status: 403 });
        }
        const targetUser = await prisma.user.findUnique({
          where: { id: validated.value },
          select: { id: true },
        });
        if (!targetUser) {
          return Response.json({ error: "Target user not found" }, { status: 404 });
        }
        const result = await prisma.lead.updateMany({
          where: scopeWhere,
          data: { ownerId: validated.value },
        });
        affectedCount = result.count;
        break;
      }

      case "tag": {
        const tag = validated.value?.trim();
        if (!tag) {
          return Response.json({ error: "Tag value is required" }, { status: 400 });
        }
        const leadsToTag = await prisma.lead.findMany({
          where: scopeWhere,
          select: { id: true, tags: true },
        });
        await Promise.all(
          leadsToTag.map((lead) => {
            const existingTags = lead.tags
              ? lead.tags.split(",").map((t) => t.trim()).filter(Boolean)
              : [];
            if (existingTags.some((t) => t.toLowerCase() === tag.toLowerCase())) {
              return Promise.resolve();
            }
            return prisma.lead.update({
              where: { id: lead.id },
              data: { tags: [...existingTags, tag].join(", ") },
            });
          })
        );
        affectedCount = leadsToTag.length;
        break;
      }

      case "status": {
        const statusParsed = z.enum(LEAD_STATUS_VALUES).safeParse(validated.value);
        if (!statusParsed.success) {
          return Response.json({ error: "Valid pipeline status is required" }, { status: 400 });
        }
        const result = await prisma.lead.updateMany({
          where: scopeWhere,
          data: { status: statusParsed.data },
        });
        affectedCount = result.count;
        break;
      }

      case "delete": {
        const result = await prisma.lead.deleteMany({
          where: scopeWhere,
        });
        affectedCount = result.count;
        break;
      }
    }

    return Response.json({ success: true, count: affectedCount });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.issues[0]?.message || "Invalid request" }, { status: 400 });
    }
    console.error("Bulk action error:", error);
    return Response.json({ error: "Bulk action failed" }, { status: 500 });
  }
}
