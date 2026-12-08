import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { auditLog } from "@/lib/audit";
import { computeTotals } from "@/lib/proposal";
import { z } from "zod";

const itemSchema = z.object({
  id: z.string().optional(),
  description: z.string().trim().min(1).max(500),
  quantity: z.number().int().min(1).max(100000),
  unitPrice: z.number().int().min(0),
});

const patchSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  status: z
    .enum(["DRAFT", "SENT", "VIEWED", "ACCEPTED", "DECLINED", "EXPIRED"])
    .optional(),
  currency: z.string().trim().length(3).optional(),
  taxRate: z.number().min(0).max(100).optional(),
  notes: z.string().max(10000).optional().nullable(),
  terms: z.string().max(10000).optional().nullable(),
  validUntil: z.string().datetime().optional().nullable(),
  invoiceUrl: z.string().url().optional().nullable().or(z.literal("")),
  paymentProvider: z.enum(["STRIPE", "RAZORPAY", "MANUAL"]).optional().nullable(),
  items: z.array(itemSchema).min(1).optional(),
});

async function loadOwnedProposal(id: string, userId: string, isAdmin: boolean) {
  const proposal = await prisma.proposal.findUnique({ where: { id } });
  if (!proposal) return { proposal: null, error: Response.json({ error: "Not found" }, { status: 404 }) };
  if (proposal.userId !== userId && !isAdmin) {
    return { proposal: null, error: Response.json({ error: "Forbidden" }, { status: 403 }) };
  }
  return { proposal, error: null };
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await params;
  const { proposal, error } = await loadOwnedProposal(
    id,
    auth.user.id,
    auth.user.role === "ADMIN"
  );
  if (error) return error;

  const full = await prisma.proposal.findUnique({
    where: { id },
    include: {
      items: { orderBy: { sortOrder: "asc" } },
      lead: { select: { id: true, name: true, company: true, email: true } },
      projects: { select: { id: true, name: true, status: true } },
    },
  });
  void proposal;
  return Response.json(full);
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await params;
  const { proposal, error } = await loadOwnedProposal(
    id,
    auth.user.id,
    auth.user.role === "ADMIN"
  );
  if (error) return error;

  try {
    const validated = patchSchema.parse(await request.json());
    const taxRate = validated.taxRate ?? proposal!.taxRate;

    if (validated.items) {
      const totals = computeTotals(validated.items, taxRate);
      void totals;
      await prisma.$transaction([
        prisma.proposalItem.deleteMany({ where: { proposalId: id } }),
        prisma.proposalItem.createMany({
          data: validated.items.map((item, index) => ({
            proposalId: id,
            description: item.description,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            total: item.quantity * item.unitPrice,
            sortOrder: index,
          })),
        }),
      ]);
    }

    const updated = await prisma.proposal.update({
      where: { id },
      data: {
        ...(validated.title ? { title: validated.title } : {}),
        ...(validated.status ? { status: validated.status } : {}),
        ...(validated.currency ? { currency: validated.currency.toUpperCase() } : {}),
        ...(validated.taxRate !== undefined ? { taxRate: validated.taxRate } : {}),
        ...(validated.notes !== undefined ? { notes: validated.notes || null } : {}),
        ...(validated.terms !== undefined ? { terms: validated.terms || null } : {}),
        ...(validated.validUntil !== undefined
          ? { validUntil: validated.validUntil ? new Date(validated.validUntil) : null }
          : {}),
        ...(validated.invoiceUrl !== undefined
          ? { invoiceUrl: validated.invoiceUrl || null }
          : {}),
        ...(validated.paymentProvider !== undefined
          ? { paymentProvider: validated.paymentProvider || null }
          : {}),
        ...(validated.status === "SENT" ? { sentAt: proposal!.sentAt || new Date() } : {}),
      },
      include: { items: { orderBy: { sortOrder: "asc" } } },
    });

    await auditLog({
      userId: auth.user.id,
      action: "PROPOSAL_UPDATED",
      entity: "Proposal",
      entityId: id,
      metadata: { status: updated.status },
    });

    return Response.json(updated);
  } catch (err) {
    if (err instanceof z.ZodError) {
      return Response.json({ error: "Invalid proposal update" }, { status: 400 });
    }
    console.error("Update proposal error:", err);
    return Response.json({ error: "Failed to update proposal" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await params;
  const { error } = await loadOwnedProposal(id, auth.user.id, auth.user.role === "ADMIN");
  if (error) return error;

  await prisma.proposal.delete({ where: { id } });
  return Response.json({ success: true });
}
