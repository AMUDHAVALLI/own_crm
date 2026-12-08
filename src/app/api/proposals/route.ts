import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { randomToken } from "@/lib/crypto";
import { computeTotals, proposalNumber } from "@/lib/proposal";
import { auditLog } from "@/lib/audit";
import { z } from "zod";

const itemSchema = z.object({
  description: z.string().trim().min(1).max(500),
  quantity: z.number().int().min(1).max(100000),
  unitPrice: z.number().int().min(0),
});

const createSchema = z.object({
  leadId: z.string().optional().nullable(),
  title: z.string().trim().min(1).max(200),
  currency: z.string().trim().min(3).max(3).default("INR"),
  taxRate: z.number().min(0).max(100).default(0),
  notes: z.string().max(10000).optional().nullable(),
  terms: z.string().max(10000).optional().nullable(),
  validUntil: z.string().datetime().optional().nullable(),
  items: z.array(itemSchema).min(1, "Add at least one line item"),
});

export async function GET(request: Request) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status");

  const proposals = await prisma.proposal.findMany({
    where: {
      ...(auth.user.role === "ADMIN" ? {} : { userId: auth.user.id }),
      ...(status ? { status } : {}),
    },
    include: {
      lead: { select: { id: true, name: true, company: true } },
      items: { orderBy: { sortOrder: "asc" } },
      _count: { select: { projects: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return Response.json({ proposals });
}

export async function POST(request: Request) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const validated = createSchema.parse(await request.json());

    let lead = null;
    if (validated.leadId) {
      lead = await prisma.lead.findUnique({ where: { id: validated.leadId } });
      if (!lead) return Response.json({ error: "Lead not found" }, { status: 404 });
      if (lead.ownerId !== auth.user.id && auth.user.role !== "ADMIN") {
        return Response.json({ error: "Forbidden" }, { status: 403 });
      }
    }

    const totals = computeTotals(validated.items, validated.taxRate);
    const proposal = await prisma.proposal.create({
      data: {
        userId: auth.user.id,
        leadId: validated.leadId || null,
        title: validated.title,
        number: proposalNumber(),
        currency: validated.currency.toUpperCase(),
        taxRate: validated.taxRate,
        notes: validated.notes || null,
        terms: validated.terms || null,
        validUntil: validated.validUntil ? new Date(validated.validUntil) : null,
        shareToken: randomToken(18),
        items: {
          create: validated.items.map((item, index) => ({
            description: item.description,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            total: item.quantity * item.unitPrice,
            sortOrder: index,
          })),
        },
      },
      include: { items: true, lead: { select: { id: true, name: true } } },
    });

    await auditLog({
      userId: auth.user.id,
      action: "PROPOSAL_CREATED",
      entity: "Proposal",
      entityId: proposal.id,
      metadata: { total: totals.total, currency: proposal.currency },
    });

    return Response.json(proposal, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json(
        { error: error.issues[0]?.message || "Invalid proposal" },
        { status: 400 }
      );
    }
    console.error("Create proposal error:", error);
    return Response.json({ error: "Failed to create proposal" }, { status: 500 });
  }
}
