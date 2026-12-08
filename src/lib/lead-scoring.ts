import type { Lead } from "@prisma/client";
import { prisma } from "@/lib/prisma";

const STATUS_SCORE: Record<string, number> = {
  NEW: 5,
  CONTACTED: 15,
  INTERESTED: 35,
  MEETING: 50,
  PROPOSAL: 65,
  WON: 100,
  LOST: 0,
};

export interface LeadScoreResult {
  score: number;
  reasons: string[];
  nextStep: string;
}

export interface ScoreInput {
  lead: Pick<
    Lead,
    | "status"
    | "priority"
    | "buyingSignal"
    | "painPoint"
    | "whyIcp"
    | "verificationStatus"
    | "lastContactedAt"
    | "updatedAt"
  >;
  calls?: number;
  inboundEmails?: number;
  openTasks?: number;
}

export function computeLeadScore(input: ScoreInput): LeadScoreResult {
  const { lead } = input;
  const reasons: string[] = [];
  let score = STATUS_SCORE[lead.status] ?? 5;
  reasons.push(`${lead.status.toLowerCase()} stage`);

  const priority = (lead.priority || "").toUpperCase();
  if (priority === "A" || priority === "HIGH") {
    score += 25;
    reasons.push("high priority");
  } else if (priority === "B" || priority === "MEDIUM") {
    score += 15;
    reasons.push("medium priority");
  } else if (priority === "C" || priority === "LOW") {
    score += 5;
  }

  if (lead.buyingSignal) {
    score += 10;
    reasons.push("buying signal found");
  }
  if (lead.painPoint) score += 4;
  if (lead.whyIcp) score += 4;
  if (lead.verificationStatus?.toLowerCase().includes("qualified")) {
    score += 5;
    reasons.push("verified");
  }
  if ((input.inboundEmails || 0) > 0) {
    score += 12;
    reasons.push("replied by email");
  }
  if ((input.calls || 0) > 0) score += 4;

  const lastTouch = lead.lastContactedAt || lead.updatedAt;
  const daysSinceTouch = Math.floor(
    (Date.now() - new Date(lastTouch).getTime()) / 86_400_000
  );
  if (daysSinceTouch >= 14 && lead.status !== "WON" && lead.status !== "LOST") {
    score += 10;
    reasons.push(`${daysSinceTouch} days since last touch`);
  } else if (daysSinceTouch <= 2) {
    score += 4;
  }

  if ((input.openTasks || 0) > 0) score += 3;

  score = Math.max(0, Math.min(100, Math.round(score)));

  let nextStep = "Send a personalized intro email";
  if (lead.status === "NEW") nextStep = "Call and qualify the decision maker";
  else if (lead.status === "CONTACTED") nextStep = "Follow up and confirm interest";
  else if (lead.status === "INTERESTED") nextStep = "Book a discovery meeting";
  else if (lead.status === "MEETING") nextStep = "Send a tailored proposal";
  else if (lead.status === "PROPOSAL") nextStep = "Follow up on the proposal";
  else if (lead.status === "WON") nextStep = "Convert to project and onboard";
  else if (lead.status === "LOST") nextStep = "Add to nurture sequence";
  if (daysSinceTouch >= 14 && lead.status !== "WON" && lead.status !== "LOST") {
    nextStep = "Re-engage with a fresh angle — it has gone quiet";
  }

  return { score, reasons, nextStep };
}

export async function scoreLeadById(leadId: string): Promise<LeadScoreResult | null> {
  const lead = await prisma.lead.findUnique({
    where: { id: leadId },
    include: {
      _count: { select: { calls: true, tasks: true, emails: true } },
    },
  });
  if (!lead) return null;

  const result = computeLeadScore({
    lead,
    calls: lead._count.calls,
    inboundEmails: lead._count.emails,
    openTasks: lead._count.tasks,
  });

  await prisma.lead.update({
    where: { id: leadId },
    data: { score: result.score, scoreUpdatedAt: new Date() },
  });

  return result;
}

export async function nextBestLeads(userId: string, isAdmin: boolean, take = 10) {
  const leads = await prisma.lead.findMany({
    where: {
      ...(isAdmin ? {} : { ownerId: userId }),
      status: { notIn: ["WON", "LOST"] },
    },
    include: { _count: { select: { calls: true, emails: true, tasks: true } } },
    orderBy: [{ score: "desc" }, { updatedAt: "desc" }],
    take: 50,
  });

  return leads
    .map((lead) => {
      const result = computeLeadScore({
        lead,
        calls: lead._count.calls,
        inboundEmails: lead._count.emails,
        openTasks: lead._count.tasks,
      });
      return {
        id: lead.id,
        name: lead.name,
        company: lead.company,
        status: lead.status,
        priority: lead.priority,
        email: lead.email,
        score: result.score,
        reasons: result.reasons,
        nextStep: result.nextStep,
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, take);
}
