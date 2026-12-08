import { prisma } from "@/lib/prisma";
import { requireAuth, isRecordOwnerOrAdmin, isPrismaNotFound } from "@/lib/api-auth";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { runAutomations } from "@/lib/automation";
import { scoreLeadById } from "@/lib/lead-scoring";

const LEAD_STATUS_VALUES = [
  "NEW",
  "CONTACTED",
  "INTERESTED",
  "MEETING",
  "PROPOSAL",
  "WON",
  "LOST",
] as const;

const optionalText = z.string().trim().max(10000).optional().nullable();

const updateLeadSchema = z.object({
  name: z.string().trim().min(1, "Name is required").optional(),
  company: z.string().trim().optional().nullable(),
  title: z.string().trim().optional().nullable(),
  phone: z.string().trim().optional().nullable(),
  email: z.string().trim().email("Invalid email format").optional().nullable().or(z.literal("")),
  linkedinUrl: z.string().trim().url("Invalid LinkedIn URL").optional().nullable().or(z.literal("")),
  source: z.string().trim().optional().nullable(),
  status: z.enum(LEAD_STATUS_VALUES).optional(),
  tags: z.string().trim().optional().nullable(),
  ownerId: z.string().optional(),
  website: optionalText,
  address: optionalText,
  city: optionalText,
  category: optionalText,
  socialLinks: optionalText,
  buyingSignal: optionalText,
  painPoint: optionalText,
  whyIcp: optionalText,
  outreachOpening: optionalText,
  priority: optionalText,
  companySourceUrls: optionalText,
  contactSourceUrls: optionalText,
  verificationStatus: optionalText,
  dateVerified: optionalText,
});

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  try {
    const { id } = await params;
    const lead = await prisma.lead.findUnique({
      where: { id },
      include: {
        owner: { select: { id: true, name: true, email: true } },
        calls: { orderBy: { calledAt: "desc" }, take: 20 },
        followUps: { orderBy: [{ status: "asc" }, { dueAt: "asc" }], take: 20 },
        tasks: { orderBy: { dueDate: "asc" }, take: 20 },
        linkedIn: { orderBy: { date: "desc" }, take: 20 },
        activityLog: {
          orderBy: { createdAt: "desc" },
          take: 30,
          include: { creator: { select: { id: true, name: true } } },
        },
      },
    });

    if (!lead) {
      return Response.json({ error: "Lead not found" }, { status: 404 });
    }

    if (!isRecordOwnerOrAdmin(user, lead.ownerId)) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }

    return Response.json(lead);
  } catch (error) {
    console.error("Get lead error:", error);
    return Response.json({ error: "Failed to fetch lead" }, { status: 500 });
  }
}

async function handleUpdateLead(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  try {
    const { id } = await params;
    const existingLead = await prisma.lead.findUnique({
      where: { id },
      select: { id: true, ownerId: true, status: true },
    });

    if (!existingLead) {
      return Response.json({ error: "Lead not found" }, { status: 404 });
    }

    if (!isRecordOwnerOrAdmin(user, existingLead.ownerId)) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await request.json();
    const validated = updateLeadSchema.parse(body);

    const normalizedEmail =
      validated.email !== undefined ? (validated.email ? validated.email.toLowerCase() : null) : undefined;
    const normalizedPhone =
      validated.phone !== undefined ? (validated.phone || null) : undefined;
    const normalizedLinkedin =
      validated.linkedinUrl !== undefined ? (validated.linkedinUrl || null) : undefined;

    if (normalizedEmail) {
      const duplicate = await prisma.lead.findFirst({
        where: { email: { equals: normalizedEmail, mode: "insensitive" }, NOT: { id } },
      });
      if (duplicate) {
        return Response.json({ error: "A lead with this email already exists" }, { status: 409 });
      }
    }

    const updateData: Prisma.LeadUncheckedUpdateInput = {};
    if (validated.name !== undefined) updateData.name = validated.name;
    if (validated.company !== undefined) updateData.company = validated.company || null;
    if (validated.title !== undefined) updateData.title = validated.title || null;
    if (normalizedPhone !== undefined) updateData.phone = normalizedPhone;
    if (normalizedEmail !== undefined) updateData.email = normalizedEmail;
    if (normalizedLinkedin !== undefined) updateData.linkedinUrl = normalizedLinkedin;
    if (validated.source !== undefined) updateData.source = validated.source || null;
    if (validated.status !== undefined) updateData.status = validated.status;
    if (validated.tags !== undefined) updateData.tags = validated.tags || null;
    if (validated.website !== undefined) updateData.website = validated.website || null;
    if (validated.address !== undefined) updateData.address = validated.address || null;
    if (validated.city !== undefined) updateData.city = validated.city || null;
    if (validated.category !== undefined) updateData.category = validated.category || null;
    if (validated.socialLinks !== undefined) updateData.socialLinks = validated.socialLinks || null;
    if (validated.buyingSignal !== undefined) updateData.buyingSignal = validated.buyingSignal || null;
    if (validated.painPoint !== undefined) updateData.painPoint = validated.painPoint || null;
    if (validated.whyIcp !== undefined) updateData.whyIcp = validated.whyIcp || null;
    if (validated.outreachOpening !== undefined) updateData.outreachOpening = validated.outreachOpening || null;
    if (validated.priority !== undefined) updateData.priority = validated.priority || null;
    if (validated.companySourceUrls !== undefined) updateData.companySourceUrls = validated.companySourceUrls || null;
    if (validated.contactSourceUrls !== undefined) updateData.contactSourceUrls = validated.contactSourceUrls || null;
    if (validated.verificationStatus !== undefined) updateData.verificationStatus = validated.verificationStatus || null;
    if (validated.dateVerified !== undefined) updateData.dateVerified = validated.dateVerified || null;
    if (user.role === "ADMIN" && validated.ownerId) {
      updateData.ownerId = validated.ownerId;
    }

    const lead = await prisma.lead.update({
      where: { id },
      data: updateData,
      include: {
        owner: { select: { id: true, name: true, email: true } },
      },
    });

    if (validated.status && validated.status !== existingLead.status) {
      await prisma.activityLog.create({
        data: {
          leadId: id,
          type: "NOTE",
          description: `Pipeline stage updated from ${existingLead.status} to ${validated.status}`,
          createdBy: user.id,
        },
      });
      await runAutomations("STATUS_CHANGED", id, {
        previousStatus: existingLead.status,
        newStatus: validated.status,
      });
    }

    void scoreLeadById(id).catch(() => undefined);

    return Response.json(lead);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.issues[0]?.message || "Validation error", issues: error.issues }, { status: 400 });
    }
    if (isPrismaNotFound(error)) {
      return Response.json({ error: "Lead not found" }, { status: 404 });
    }
    console.error("Update lead error:", error);
    return Response.json({ error: "Failed to update lead" }, { status: 500 });
  }
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return handleUpdateLead(request, context);
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return handleUpdateLead(request, context);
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
    const existingLead = await prisma.lead.findUnique({
      where: { id },
      select: { id: true, ownerId: true },
    });

    if (!existingLead) {
      return Response.json({ error: "Lead not found" }, { status: 404 });
    }

    if (!isRecordOwnerOrAdmin(user, existingLead.ownerId)) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }

    await prisma.lead.delete({ where: { id } });
    return Response.json({ success: true });
  } catch (error) {
    if (isPrismaNotFound(error)) {
      return Response.json({ error: "Lead not found" }, { status: 404 });
    }
    console.error("Delete lead error:", error);
    return Response.json({ error: "Failed to delete lead" }, { status: 500 });
  }
}
