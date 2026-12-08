import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { runAutomations } from "@/lib/automation";
import { scoreLeadById } from "@/lib/lead-scoring";

const leadQuerySchema = z.object({
  search: z.string().optional(),
  status: z.string().optional(),
  ownerId: z.string().optional(),
  source: z.string().optional(),
  sortBy: z
    .enum(["name", "company", "email", "status", "source", "createdAt", "updatedAt"])
    .default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export async function GET(request: Request) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  try {
    const { searchParams } = new URL(request.url);
    const validated = leadQuerySchema.parse({
      search: searchParams.get("search") || undefined,
      status: searchParams.get("status") || undefined,
      ownerId: searchParams.get("ownerId") || undefined,
      source: searchParams.get("source") || undefined,
      sortBy: searchParams.get("sortBy") || "createdAt",
      sortOrder: searchParams.get("sortOrder") || "desc",
      page: searchParams.get("page") || "1",
      pageSize: searchParams.get("pageSize") || "20",
    });

    const where: Prisma.LeadWhereInput = {};

    if (user.role !== "ADMIN") {
      where.ownerId = user.id;
    } else if (validated.ownerId) {
      where.ownerId = validated.ownerId;
    }

    if (validated.search) {
      where.OR = [
        { name: { contains: validated.search, mode: "insensitive" } },
        { company: { contains: validated.search, mode: "insensitive" } },
        { email: { contains: validated.search, mode: "insensitive" } },
        { phone: { contains: validated.search, mode: "insensitive" } },
        { tags: { contains: validated.search, mode: "insensitive" } },
      ];
    }

    if (validated.status) {
      where.status = validated.status;
    }

    if (validated.source) {
      where.source = validated.source;
    }

    const orderBy: Prisma.LeadOrderByWithRelationInput = {
      [validated.sortBy]: validated.sortOrder,
    };

    const [leads, total, distinctSources] = await Promise.all([
      prisma.lead.findMany({
        where,
        include: {
          owner: { select: { id: true, name: true, email: true } },
          _count: { select: { calls: true, followUps: true, tasks: true } },
        },
        orderBy,
        skip: (validated.page - 1) * validated.pageSize,
        take: validated.pageSize,
      }),
      prisma.lead.count({ where }),
      prisma.lead.findMany({
        where: user.role === "ADMIN" ? { source: { not: null } } : { ownerId: user.id, source: { not: null } },
        select: { source: true },
        distinct: ["source"],
      }),
    ]);

    return Response.json({
      leads,
      total,
      page: validated.page,
      pageSize: validated.pageSize,
      totalPages: Math.max(1, Math.ceil(total / validated.pageSize)),
      sources: distinctSources
        .map((s) => s.source)
        .filter((s): s is string => Boolean(s)),
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.issues[0]?.message || "Invalid query" }, { status: 400 });
    }
    console.error("Leads list error:", error);
    return Response.json({ error: "Failed to fetch leads" }, { status: 500 });
  }
}

const LEAD_STATUS_VALUES = [
  "NEW",
  "CONTACTED",
  "INTERESTED",
  "MEETING",
  "PROPOSAL",
  "WON",
  "LOST",
] as const;

const createLeadSchema = z.object({
  name: z.string().trim().min(1, "Name is required"),
  company: z.string().trim().optional().nullable(),
  title: z.string().trim().optional().nullable(),
  phone: z.string().trim().optional().nullable(),
  email: z.string().trim().email("Invalid email format").optional().nullable().or(z.literal("")),
  linkedinUrl: z.string().trim().url("Invalid LinkedIn URL").optional().nullable().or(z.literal("")),
  source: z.string().trim().optional().nullable(),
  status: z.enum(LEAD_STATUS_VALUES).default("NEW"),
  tags: z.string().trim().optional().nullable(),
  ownerId: z.string().optional(),
});

export async function POST(request: Request) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  try {
    const body = await request.json();
    const validated = createLeadSchema.parse(body);

    const normalizedEmail = validated.email ? validated.email.toLowerCase() : null;
    const normalizedPhone = validated.phone || null;
    const normalizedLinkedin = validated.linkedinUrl || null;

    // Duplicate detection by email, phone, or LinkedIn URL
    const duplicateChecks: Prisma.LeadWhereInput[] = [];
    if (normalizedEmail) duplicateChecks.push({ email: { equals: normalizedEmail, mode: "insensitive" } });
    if (normalizedPhone) duplicateChecks.push({ phone: normalizedPhone });
    if (normalizedLinkedin) duplicateChecks.push({ linkedinUrl: { equals: normalizedLinkedin, mode: "insensitive" } });

    if (duplicateChecks.length > 0) {
      const existing = await prisma.lead.findFirst({
        where: { OR: duplicateChecks },
        select: { id: true, name: true, email: true, phone: true, linkedinUrl: true },
      });
      if (existing) {
        return Response.json(
          { error: `Duplicate lead detected (matches existing lead "${existing.name}")` },
          { status: 409 }
        );
      }
    }

    let ownerId = user.id;
    if (user.role === "ADMIN" && validated.ownerId) {
      const targetUser = await prisma.user.findUnique({
        where: { id: validated.ownerId },
        select: { id: true },
      });
      if (!targetUser) {
        return Response.json({ error: "Selected owner does not exist" }, { status: 400 });
      }
      ownerId = targetUser.id;
    }

    const lead = await prisma.lead.create({
      data: {
        name: validated.name,
        company: validated.company || null,
        title: validated.title || null,
        phone: normalizedPhone,
        email: normalizedEmail,
        linkedinUrl: normalizedLinkedin,
        source: validated.source || null,
        status: validated.status,
        tags: validated.tags || null,
        ownerId,
      },
      include: {
        owner: { select: { id: true, name: true, email: true } },
        _count: { select: { calls: true, followUps: true, tasks: true } },
      },
    });

    await runAutomations("LEAD_CREATED", lead.id, { newStatus: lead.status });
    void scoreLeadById(lead.id).catch(() => undefined);

    return Response.json(lead, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.issues[0]?.message || "Validation error", issues: error.issues }, { status: 400 });
    }
    console.error("Create lead error:", error);
    return Response.json({ error: "Failed to create lead" }, { status: 500 });
  }
}
