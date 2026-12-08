import { AI_API_KEY, AI_BASE_URL, AI_MODEL } from "@/lib/config";

interface AIMessage {
  role: "system" | "user";
  content: string;
}

export function aiEnabled(): boolean {
  return Boolean(AI_API_KEY);
}

/** Calls an OpenAI-compatible chat endpoint; returns null when unavailable. */
export async function chatCompletion(
  messages: AIMessage[],
  maxTokens = 700
): Promise<string | null> {
  if (!AI_API_KEY) return null;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25_000);
    const response = await fetch(`${AI_BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${AI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: AI_MODEL,
        messages,
        temperature: 0.4,
        max_tokens: maxTokens,
      }),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!response.ok) return null;
    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return data.choices?.[0]?.message?.content?.trim() || null;
  } catch {
    return null;
  }
}

export function extractJson<T>(text: string | null): T | null {
  if (!text) return null;
  const cleaned = text
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

export interface LeadContext {
  name: string;
  company?: string | null;
  title?: string | null;
  status: string;
  priority?: string | null;
  buyingSignal?: string | null;
  painPoint?: string | null;
  whyIcp?: string | null;
  outreachOpening?: string | null;
  notes?: string[];
}

function leadSummary(lead: LeadContext): string {
  return [
    `Name: ${lead.name}`,
    `Company: ${lead.company || "unknown"}`,
    `Title: ${lead.title || "unknown"}`,
    `Stage: ${lead.status}`,
    `Priority: ${lead.priority || "unset"}`,
    `Buying signal: ${lead.buyingSignal || "none"}`,
    `Pain hypothesis: ${lead.painPoint || "none"}`,
    `ICP fit: ${lead.whyIcp || "none"}`,
    lead.outreachOpening ? `Suggested opening: ${lead.outreachOpening}` : "",
    lead.notes?.length ? `Recent notes:\n- ${lead.notes.join("\n- ")}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export async function summarizeCall(
  lead: LeadContext,
  callNotes: string,
  outcome: string
): Promise<{ summary: string; nextSteps: string[]; suggestedStage?: string }> {
  const prompt = `Lead context:\n${leadSummary(lead)}\n\nCall outcome: ${outcome}\nCall notes:\n${callNotes || "(no notes)"}\n\nReturn JSON: {"summary": "2-3 sentence summary", "nextSteps": ["3 concrete actions"], "suggestedStage": "NEW|CONTACTED|INTERESTED|MEETING|PROPOSAL|WON|LOST"}`;
  const response = await chatCompletion([
    {
      role: "system",
      content:
        "You are a concise B2B sales assistant. Summarize call notes and suggest concrete next steps. Only return valid JSON.",
    },
    { role: "user", content: prompt },
  ]);
  const parsed = extractJson<{
    summary: string;
    nextSteps: string[];
    suggestedStage?: string;
  }>(response);
  if (parsed?.summary) {
    return {
      summary: parsed.summary,
      nextSteps: Array.isArray(parsed.nextSteps) ? parsed.nextSteps.slice(0, 3) : [],
      suggestedStage: parsed.suggestedStage,
    };
  }

  const sentences = callNotes
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean)
    .slice(0, 3);
  const summary =
    sentences.length > 0
      ? sentences.join(" ")
      : `Call completed with outcome ${outcome.replace(/_/g, " ").toLowerCase()}. No detailed notes were captured.`;

  return {
    summary,
    nextSteps: [
      outcome === "NO_ANSWER"
        ? "Try another call at a different time of day"
        : "Send a follow-up email recapping the conversation",
      "Log the agreed next step as a task with a due date",
      "Update the pipeline stage to reflect the conversation",
    ],
    suggestedStage:
      outcome === "INTERESTED"
        ? "INTERESTED"
        : outcome === "NOT_INTERESTED"
          ? "LOST"
          : undefined,
  };
}

export async function draftEmail(
  lead: LeadContext,
  intent: string,
  tone: string,
  senderName: string
): Promise<{ subject: string; body: string; usedAI: boolean }> {
  const prompt = `Write a short B2B sales email.\nSender: ${senderName}\nIntent: ${intent}\nTone: ${tone}\nLead:\n${leadSummary(lead)}\n\nReturn JSON: {"subject": "...", "body": "plain text body with a clear CTA"}. Do not invent facts.`;
  const response = await chatCompletion([
    {
      role: "system",
      content:
        "You write concise, human B2B sales emails. Never fabricate case studies or metrics. Return only valid JSON.",
    },
    { role: "user", content: prompt },
  ]);
  const parsed = extractJson<{ subject: string; body: string }>(response);

  if (parsed?.subject && parsed.body) {
    return { subject: parsed.subject, body: parsed.body, usedAI: true };
  }

  const firstName = lead.name.split(" ")[0];
  const opening =
    lead.outreachOpening ||
    `I came across ${lead.company || "your company"} and wanted to reach out.`;
  const subject =
    intent === "follow-up"
      ? `Following up — ${lead.company || lead.name}`
      : intent === "meeting"
        ? `Quick intro call with ${lead.company || lead.name}?`
        : `An idea for ${lead.company || lead.name}`;
  const body = [
    `Hi ${firstName},`,
    "",
    opening,
    lead.painPoint ? `\nI noticed a possible challenge: ${lead.painPoint}` : "",
    `\n${intent === "meeting" ? "Would you be open to a 20-minute call this week to explore whether this is relevant?" : "Would it be worth a short conversation to see if this is useful?"}`,
    "",
    "Best regards,",
    senderName,
  ]
    .filter(Boolean)
    .join("\n");

  return { subject, body, usedAI: false };
}

export async function meetingBrief(
  lead: LeadContext,
  recentActivity: string[]
): Promise<{ brief: string; talkingPoints: string[]; usedAI: boolean }> {
  const prompt = `Prepare a meeting brief for this lead.\n${leadSummary(lead)}\nRecent activity:\n- ${recentActivity.join("\n- ") || "none"}\n\nReturn JSON: {"brief": "5-6 sentence brief", "talkingPoints": ["4 questions or talking points"]}.`;
  const response = await chatCompletion([
    {
      role: "system",
      content:
        "You prepare concise B2B meeting briefs from CRM history. Never invent facts. Return only valid JSON.",
    },
    { role: "user", content: prompt },
  ]);
  const parsed = extractJson<{ brief: string; talkingPoints: string[] }>(response);
  if (parsed?.brief) {
    return {
      brief: parsed.brief,
      talkingPoints: Array.isArray(parsed.talkingPoints)
        ? parsed.talkingPoints.slice(0, 4)
        : [],
      usedAI: true,
    };
  }

  const brief = [
    `${lead.name}${lead.title ? `, ${lead.title}` : ""}${lead.company ? ` at ${lead.company}` : ""} is currently in the ${lead.status.toLowerCase()} stage.`,
    lead.buyingSignal ? `Buying signal: ${lead.buyingSignal}` : "",
    lead.painPoint ? `Likely pain point: ${lead.painPoint}` : "",
    lead.whyIcp ? `ICP fit: ${lead.whyIcp}` : "",
    recentActivity.length
      ? `Recent activity includes ${recentActivity.slice(0, 3).join("; ")}.`
      : "There is no recent activity logged, so confirm context early.",
  ]
    .filter(Boolean)
    .join(" ");

  return {
    brief,
    talkingPoints: [
      "Confirm the current priority and timeline",
      "Validate the pain hypothesis before pitching",
      "Agree on the next concrete step and owner",
      "Identify who else needs to be involved in the decision",
    ],
    usedAI: false,
  };
}

export interface ParsedSearch {
  filters: {
    search?: string;
    status?: string;
    priority?: string;
    noActivityDays?: number;
    source?: string;
    hasEmail?: boolean;
  };
  explanation: string;
  usedAI: boolean;
}

export async function parseNaturalLanguageSearch(query: string): Promise<ParsedSearch> {
  const prompt = `Convert this CRM query into JSON filters.\nQuery: "${query}"\nAllowed filters: search (string), status (NEW|CONTACTED|INTERESTED|MEETING|PROPOSAL|WON|LOST), priority (A|B|C|HIGH|MEDIUM|LOW), noActivityDays (number), source (string), hasEmail (boolean).\nReturn JSON: {"filters": {...}, "explanation": "short explanation"}.`;
  const response = await chatCompletion([
    {
      role: "system",
      content:
        "You convert natural language sales queries into CRM filters. Return only valid JSON.",
    },
    { role: "user", content: prompt },
  ]);
  const parsed = extractJson<{ filters: ParsedSearch["filters"]; explanation: string }>(
    response
  );
  if (parsed?.filters) {
    return { filters: parsed.filters, explanation: parsed.explanation || "", usedAI: true };
  }

  const lower = query.toLowerCase();
  const filters: ParsedSearch["filters"] = {};
  const statuses = ["NEW", "CONTACTED", "INTERESTED", "MEETING", "PROPOSAL", "WON", "LOST"];
  for (const status of statuses) {
    if (lower.includes(status.toLowerCase())) {
      filters.status = status;
      break;
    }
  }
  const days = lower.match(/(\d+)\s*days?/);
  if (days) filters.noActivityDays = Number(days[1]);
  if (lower.includes("priority a") || lower.includes("high priority")) {
    filters.priority = "A";
  }
  if (lower.includes("haven't contacted") || lower.includes("no activity")) {
    filters.noActivityDays = filters.noActivityDays || 14;
  }
  if (lower.includes("with email") || lower.includes("has email")) {
    filters.hasEmail = true;
  }
  const sourceMatch = query.match(/source[: ]+([a-zA-Z0-9_-]+)/i);
  if (sourceMatch) filters.source = sourceMatch[1];

  return {
    filters,
    explanation: `Interpreted “${query}” using keyword rules${filters.status ? `, stage ${filters.status}` : ""}${filters.noActivityDays ? `, no activity for ${filters.noActivityDays} days` : ""}.`,
    usedAI: false,
  };
}

export function nextStepFromHistory(input: {
  status: string;
  lastContactedAt?: Date | null;
  openTasks?: number;
  inboundEmails?: number;
}): string {
  const days = input.lastContactedAt
    ? Math.floor((Date.now() - new Date(input.lastContactedAt).getTime()) / 86_400_000)
    : 999;
  if (input.status === "WON") return "Convert this won deal into a delivery project.";
  if (input.status === "LOST") return "Add the lead to a long-term nurture sequence.";
  if ((input.inboundEmails || 0) > 0) return "Reply to their email and propose a meeting time.";
  if (days >= 14) return "Re-engage — there has been no touch in over two weeks.";
  if ((input.openTasks || 0) === 0) return "Create a follow-up task so this lead does not stall.";
  if (input.status === "PROPOSAL") return "Follow up on the proposal and ask for a decision.";
  return "Move the conversation to the next concrete step.";
}
