import { prisma } from "@/lib/prisma";

/**
 * Loads a lead with the history the AI assistant needs, enforcing ownership.
 * Returns null when the lead does not exist or the user may not access it.
 */
export async function loadLeadContext(
  leadId: string,
  userId: string,
  isAdmin: boolean
) {
  const lead = await prisma.lead.findUnique({
    where: { id: leadId },
    include: {
      calls: { orderBy: { calledAt: "desc" }, take: 5 },
      emails: { orderBy: { createdAt: "desc" }, take: 10 },
      activityLog: { orderBy: { createdAt: "desc" }, take: 15 },
      _count: { select: { tasks: true, calls: true } },
    },
  });
  if (!lead) return null;
  if (!isAdmin && lead.ownerId !== userId) return null;
  return lead;
}

export function toAiLeadContext(lead: Awaited<ReturnType<typeof loadLeadContext>>) {
  if (!lead) return null;
  return {
    name: lead.name,
    company: lead.company,
    title: lead.title,
    status: lead.status,
    priority: lead.priority,
    buyingSignal: lead.buyingSignal,
    painPoint: lead.painPoint,
    whyIcp: lead.whyIcp,
    outreachOpening: lead.outreachOpening,
    notes: [
      ...lead.activityLog.map((entry) => entry.description),
      ...lead.calls
        .filter((call) => call.notes)
        .map((call) => `Call (${call.outcome}): ${call.notes}`),
    ].slice(0, 10),
  };
}
