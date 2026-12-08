import { prisma } from "@/lib/prisma";
import { auditLog, requestIp } from "@/lib/audit";
import { runAutomations } from "@/lib/automation";
import { notify } from "@/lib/notifications";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { z } from "zod";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  const proposal = await prisma.proposal.findUnique({
    where: { shareToken: token },
    include: {
      items: { orderBy: { sortOrder: "asc" } },
      lead: { select: { id: true, name: true, company: true } },
      user: { select: { name: true, email: true } },
    },
  });
  if (!proposal) return Response.json({ error: "Proposal not found" }, { status: 404 });

  if (proposal.status === "SENT" && !proposal.viewedAt) {
    await prisma.proposal.update({
      where: { id: proposal.id },
      data: { status: "VIEWED", viewedAt: new Date() },
    });
    await notify({
      userId: proposal.userId,
      title: "Proposal viewed",
      message: `${proposal.lead?.name || "A prospect"} viewed ${proposal.number}.`,
      type: "INFO",
      link: `/dashboard/proposals/${proposal.id}`,
    });
  }

  const expired =
    proposal.validUntil && proposal.validUntil.getTime() < Date.now() &&
    ["SENT", "VIEWED"].includes(proposal.status);

  return Response.json({
    proposal: {
      ...proposal,
      status: expired ? "EXPIRED" : proposal.status,
      user: { name: proposal.user.name, email: proposal.user.email },
      lead: proposal.lead,
    },
    expired: Boolean(expired),
  });
}

const acceptSchema = z.object({
  signatureName: z.string().trim().min(2).max(120),
  signatureEmail: z.string().trim().email(),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const limit = rateLimit(clientKey(request, "proposal-accept"), 10, 60_000);
  if (!limit.allowed) {
    return Response.json({ error: "Too many attempts" }, { status: 429 });
  }

  const { token } = await params;
  const proposal = await prisma.proposal.findUnique({ where: { shareToken: token } });
  if (!proposal) return Response.json({ error: "Proposal not found" }, { status: 404 });
  if (proposal.status === "ACCEPTED") {
    return Response.json({ error: "This proposal was already accepted" }, { status: 409 });
  }
  if (proposal.status === "DECLINED") {
    return Response.json({ error: "This proposal was declined" }, { status: 409 });
  }
  if (proposal.validUntil && proposal.validUntil.getTime() < Date.now()) {
    return Response.json({ error: "This proposal has expired" }, { status: 409 });
  }

  try {
    const validated = acceptSchema.parse(await request.json());
    const accepted = await prisma.proposal.update({
      where: { id: proposal.id },
      data: {
        status: "ACCEPTED",
        acceptedAt: new Date(),
        signatureName: validated.signatureName,
        signatureEmail: validated.signatureEmail.toLowerCase(),
        signatureIp: requestIp(request),
      },
    });

    if (proposal.leadId) {
      await prisma.lead.update({
        where: { id: proposal.leadId },
        data: { status: "WON" },
      });
      await prisma.activityLog.create({
        data: {
          leadId: proposal.leadId,
          type: "NOTE",
          description: `Proposal ${proposal.number} accepted by ${validated.signatureName}`,
        },
      });
      await runAutomations("PROPOSAL_ACCEPTED", proposal.leadId, {
        proposalAccepted: true,
        newStatus: "WON",
      });
    }

    await notify({
      userId: proposal.userId,
      title: "Proposal accepted 🎉",
      message: `${validated.signatureName} accepted ${proposal.number}.`,
      type: "SUCCESS",
      link: `/dashboard/proposals/${proposal.id}`,
    });

    await auditLog({
      userId: proposal.userId,
      action: "PROPOSAL_ACCEPTED",
      entity: "Proposal",
      entityId: proposal.id,
      metadata: { signatureEmail: validated.signatureEmail },
      ip: requestIp(request),
    });

    return Response.json({ proposal: accepted });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json(
        { error: error.issues[0]?.message || "Signature details are required" },
        { status: 400 }
      );
    }
    console.error("Accept proposal error:", error);
    return Response.json({ error: "Could not accept the proposal" }, { status: 500 });
  }
}
