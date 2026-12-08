import type { IntegrationAccount } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  fetchRecentEmails,
  fetchRecentEvents,
  parseEmailAddress,
} from "@/lib/integrations";
import { runAutomations, stopSequencesForReply } from "@/lib/automation";
import { notify } from "@/lib/notifications";

async function leadForAddresses(ownerId: string, addresses: string[]) {
  const normalized = addresses
    .map((address) => address.toLowerCase())
    .filter((address) => address.includes("@"));
  if (normalized.length === 0) return null;
  return prisma.lead.findFirst({
    where: {
      ownerId,
      email: { in: normalized, mode: "insensitive" },
    },
    select: { id: true, name: true },
  });
}

export async function syncEmailAccount(account: IntegrationAccount): Promise<{
  emails: number;
  inbound: number;
  events: number;
}> {
  let emailCount = 0;
  let inboundCount = 0;

  const emails = await fetchRecentEmails(account, 30);
  for (const email of emails) {
    if (!email.providerMessageId) continue;
    const exists = await prisma.emailMessage.findFirst({
      where: { userId: account.userId, providerMessageId: email.providerMessageId },
      select: { id: true },
    });
    if (exists) continue;

    const fromAddress = parseEmailAddress(email.from);
    const toAddresses = email.to
      .split(",")
      .map((value) => parseEmailAddress(value))
      .filter(Boolean);
    const counterpart =
      email.direction === "INBOUND" ? [fromAddress] : toAddresses;
    const lead = await leadForAddresses(account.userId, counterpart);

    await prisma.emailMessage.create({
      data: {
        userId: account.userId,
        leadId: lead?.id || null,
        integrationId: account.id,
        provider: account.provider,
        providerMessageId: email.providerMessageId,
        threadId: email.threadId || null,
        direction: email.direction,
        fromAddress,
        toAddress: email.to,
        subject: email.subject,
        bodyText: email.body,
        status: email.direction === "INBOUND" ? "RECEIVED" : "SENT",
        sentAt: email.direction === "OUTBOUND" ? email.sentAt : null,
        receivedAt: email.direction === "INBOUND" ? email.sentAt : null,
      },
    });
    emailCount += 1;

    if (lead) {
      await prisma.activityLog.create({
        data: {
          leadId: lead.id,
          type: "EMAIL",
          description:
            email.direction === "INBOUND"
              ? `Email received: ${email.subject}`
              : `Email sent: ${email.subject}`,
          createdBy: account.userId,
        },
      });
      await prisma.lead.update({
        where: { id: lead.id },
        data: { lastContactedAt: email.sentAt },
      });
    }

    if (email.direction === "INBOUND") {
      inboundCount += 1;
      if (lead) {
        await stopSequencesForReply(lead.id, "Lead replied by email");
        await runAutomations("EMAIL_REPLIED", lead.id, { emailReplied: true });
      }
      await notify({
        userId: account.userId,
        title: "New email reply",
        message: lead
          ? `${lead.name} replied: ${email.subject}`
          : `${fromAddress} replied: ${email.subject}`,
        type: "INFO",
        link: lead ? `/dashboard/leads/${lead.id}` : "/dashboard/emails",
      });
    }
  }

  let eventCount = 0;
  const events = await fetchRecentEvents(account, 30);
  for (const event of events) {
    if (!event.providerEventId) continue;
    const lead = await leadForAddresses(account.userId, event.attendees);
    const existing = await prisma.calendarEvent.findFirst({
      where: {
        userId: account.userId,
        providerEventId: event.providerEventId,
      },
      select: { id: true },
    });

    if (existing) {
      await prisma.calendarEvent.update({
        where: { id: existing.id },
        data: {
          title: event.title,
          description: event.description || null,
          startsAt: event.startsAt,
          endsAt: event.endsAt,
          location: event.location || null,
          meetingUrl: event.meetingUrl || null,
          leadId: lead?.id || null,
        },
      });
      continue;
    }

    await prisma.calendarEvent.create({
      data: {
        userId: account.userId,
        leadId: lead?.id || null,
        integrationId: account.id,
        providerEventId: event.providerEventId,
        title: event.title,
        description: event.description || null,
        startsAt: event.startsAt,
        endsAt: event.endsAt,
        location: event.location || null,
        meetingUrl: event.meetingUrl || null,
      },
    });
    eventCount += 1;

    if (lead) {
      await prisma.activityLog.create({
        data: {
          leadId: lead.id,
          type: "MEETING",
          description: `Meeting: ${event.title}`,
          createdBy: account.userId,
        },
      });
    }
  }

  await prisma.integrationAccount.update({
    where: { id: account.id },
    data: { lastSyncedAt: new Date() },
  });

  return { emails: emailCount, inbound: inboundCount, events: eventCount };
}

export async function syncAllAccounts(userId: string) {
  const accounts = await prisma.integrationAccount.findMany({
    where: { userId, syncEnabled: true },
  });
  const totals = { emails: 0, inbound: 0, events: 0, accounts: accounts.length, errors: [] as string[] };

  for (const account of accounts) {
    try {
      const result = await syncEmailAccount(account);
      totals.emails += result.emails;
      totals.inbound += result.inbound;
      totals.events += result.events;
    } catch (error) {
      totals.errors.push(
        `${account.provider}: ${error instanceof Error ? error.message : "sync failed"}`
      );
    }
  }

  return totals;
}
