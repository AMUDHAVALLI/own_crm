import { prisma } from "@/lib/prisma";
import { FEATURES, APP_URL } from "@/lib/config";
import { randomToken } from "@/lib/crypto";
import {
  addTracking,
  primaryEmailAccount,
  sendViaProvider,
} from "@/lib/integrations";
import type { IntegrationAccount, Lead } from "@prisma/client";

export const MERGE_FIELDS = [
  "name",
  "first_name",
  "company",
  "title",
  "email",
  "phone",
  "status",
  "priority",
  "outreach_opening",
  "pain_point",
  "buying_signal",
  "sender_name",
] as const;

export function mergeTemplate(
  template: string,
  lead: Pick<
    Lead,
    | "name"
    | "company"
    | "title"
    | "email"
    | "phone"
    | "status"
    | "priority"
    | "outreachOpening"
    | "painPoint"
    | "buyingSignal"
  >,
  senderName: string
): string {
  const values: Record<string, string> = {
    name: lead.name,
    first_name: lead.name.split(" ")[0],
    company: lead.company || "",
    title: lead.title || "",
    email: lead.email || "",
    phone: lead.phone || "",
    status: lead.status,
    priority: lead.priority || "",
    outreach_opening: lead.outreachOpening || "",
    pain_point: lead.painPoint || "",
    buying_signal: lead.buyingSignal || "",
    sender_name: senderName,
  };
  return template.replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (_match, key: string) => {
    return values[key.toLowerCase()] ?? "";
  });
}

export function textToHtml(text: string): string {
  return text
    .split(/\n{2,}/)
    .map((paragraph) => `<p>${paragraph.replace(/\n/g, "<br />")}</p>`)
    .join("");
}

async function sendViaSmtp(args: {
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<void> {
  const nodemailer = await import("nodemailer");
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === "true",
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
  await transporter.sendMail({
    from: process.env.SMTP_FROM || args.from,
    to: args.to,
    subject: args.subject,
    html: args.html,
    text: args.text,
  });
}

interface DeliverInput {
  userId: string;
  lead: Lead;
  to?: string;
  subject: string;
  bodyText: string;
  templateId?: string;
  aiGenerationId?: string;
  account?: IntegrationAccount | null;
  send: boolean;
  senderName: string;
  senderEmail: string;
}

export interface DeliverResult {
  id: string;
  status: string;
  provider: string;
  error?: string;
}

/** Creates an email record and optionally delivers it immediately. */
export async function deliverEmail(input: DeliverInput): Promise<DeliverResult> {
  const to = (input.to || input.lead.email || "").trim();
  if (!to) throw new Error("This lead has no email address");

  const subject = mergeTemplate(input.subject, input.lead, input.senderName);
  const bodyText = mergeTemplate(input.bodyText, input.lead, input.senderName);

  const trackingId = FEATURES.tracking ? randomToken(12) : undefined;
  const html = textToHtml(bodyText);
  const account =
    input.account === undefined
      ? await primaryEmailAccount(input.userId)
      : input.account;

  const email = await prisma.emailMessage.create({
    data: {
      userId: input.userId,
      leadId: input.lead.id,
      integrationId: account?.id || null,
      provider: account ? account.provider : FEATURES.smtp ? "SMTP" : "MANUAL",
      direction: "OUTBOUND",
      fromAddress: account?.accountEmail || input.senderEmail,
      toAddress: to,
      subject,
      bodyHtml: html,
      bodyText,
      status: input.send ? "SENT" : "DRAFT",
      trackingId,
      sentAt: input.send ? new Date() : null,
    },
  });

  if (!input.send) {
    return { id: email.id, status: email.status, provider: email.provider };
  }

  try {
    let providerMessageId: string | undefined;
    if (account) {
      const result = await sendViaProvider({
        account,
        from: email.fromAddress,
        to,
        subject,
        html,
        text: bodyText,
        trackingId,
      });
      providerMessageId = result.providerMessageId;
    } else if (FEATURES.smtp) {
      const htmlWithTracking = trackingId ? addTracking(html, trackingId) : html;
      await sendViaSmtp({
        from: process.env.SMTP_FROM || input.senderEmail,
        to,
        subject,
        html: htmlWithTracking,
        text: bodyText,
      });
    } else {
      await prisma.emailMessage.update({
        where: { id: email.id },
        data: {
          status: "DRAFT",
          error:
            "No email account is connected. Connect Google/Microsoft or configure SMTP, then send the draft.",
        },
      });
      return {
        id: email.id,
        status: "DRAFT",
        provider: email.provider,
        error:
          "No email account is connected. The email was saved as a draft — configure integrations in Settings to send it.",
      };
    }

    await prisma.emailMessage.update({
      where: { id: email.id },
      data: { status: "SENT", providerMessageId: providerMessageId || null, sentAt: new Date() },
    });

    await prisma.$transaction([
      prisma.activityLog.create({
        data: {
          leadId: input.lead.id,
          type: "EMAIL",
          description: `Email sent: ${subject}`,
          createdBy: input.userId,
        },
      }),
      prisma.lead.update({
        where: { id: input.lead.id },
        data: {
          lastContactedAt: new Date(),
          status: input.lead.status === "NEW" ? "CONTACTED" : input.lead.status,
        },
      }),
    ]);

    if (input.aiGenerationId) {
      await prisma.aiGeneration.update({
        where: { id: input.aiGenerationId },
        data: { approvedAt: new Date(), sentAt: new Date() },
      });
    }

    return {
      id: email.id,
      status: "SENT",
      provider: email.provider,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Email delivery failed";
    await prisma.emailMessage.update({
      where: { id: email.id },
      data: { status: "FAILED", error: message },
    });
    return { id: email.id, status: "FAILED", provider: email.provider, error: message };
  }
}

export function trackingUrl(trackingId: string): string {
  return `${APP_URL}/api/track/open/${trackingId}`;
}
