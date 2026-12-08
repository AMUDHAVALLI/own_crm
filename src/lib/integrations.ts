import type { IntegrationAccount } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import { oauthConfig, type Provider, APP_URL } from "@/lib/config";

const GOOGLE_USERINFO = "https://www.googleapis.com/oauth2/v2/userinfo";
const GRAPH_ME = "https://graph.microsoft.com/v1.0/me";

export interface OAuthTokens {
  accessToken: string;
  refreshToken?: string;
  expiresAt?: Date;
  scope?: string;
  email?: string;
}

async function readJson(response: Response) {
  const text = await response.text();
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return { raw: text };
  }
}

export async function exchangeCode(provider: Provider, code: string): Promise<OAuthTokens> {
  const config = oauthConfig(provider);
  if (!config.clientId || !config.clientSecret) {
    throw new Error(`${provider} OAuth is not configured`);
  }

  const body = new URLSearchParams({
    client_id: config.clientId,
    client_secret: config.clientSecret,
    code,
    grant_type: "authorization_code",
    redirect_uri: config.redirectUri,
  });
  if (provider === "microsoft") body.set("scope", config.scope);

  const response = await fetch(config.tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const data = await readJson(response);
  if (!response.ok) {
    throw new Error(
      (data.error_description as string) || (data.error as string) || "Token exchange failed"
    );
  }

  const accessToken = String(data.access_token || "");
  const refreshToken = data.refresh_token ? String(data.refresh_token) : undefined;
  const expiresIn = Number(data.expires_in || 3600);
  const scope = data.scope ? String(data.scope) : config.scope;

  let email: string | undefined;
  const profileResponse = await fetch(
    provider === "google" ? GOOGLE_USERINFO : GRAPH_ME,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (profileResponse.ok) {
    const profile = await readJson(profileResponse);
    email =
      (profile.email as string) ||
      (profile.mail as string) ||
      (profile.userPrincipalName as string) ||
      undefined;
  }

  return {
    accessToken,
    refreshToken,
    expiresAt: new Date(Date.now() + expiresIn * 1000),
    scope,
    email,
  };
}

export async function refreshAccessToken(
  account: IntegrationAccount
): Promise<IntegrationAccount> {
  const provider = account.provider.toLowerCase() as Provider;
  const config = oauthConfig(provider);
  const refreshToken = decryptSecret(account.refreshToken);
  if (!refreshToken) {
    throw new Error("This account has no refresh token. Reconnect it from Integrations.");
  }

  const body = new URLSearchParams({
    client_id: config.clientId,
    client_secret: config.clientSecret,
    refresh_token: refreshToken,
    grant_type: "refresh_token",
  });
  if (provider === "microsoft") body.set("scope", config.scope);

  const response = await fetch(config.tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const data = await readJson(response);
  if (!response.ok) {
    throw new Error(
      (data.error_description as string) || "Could not refresh access token"
    );
  }

  const accessToken = String(data.access_token || "");
  const expiresIn = Number(data.expires_in || 3600);
  const updated = await prisma.integrationAccount.update({
    where: { id: account.id },
    data: {
      accessToken: encryptSecret(accessToken),
      expiresAt: new Date(Date.now() + expiresIn * 1000),
      ...(data.refresh_token
        ? { refreshToken: encryptSecret(String(data.refresh_token)) }
        : {}),
    },
  });
  return updated;
}

export async function accessTokenFor(
  account: IntegrationAccount
): Promise<string> {
  const expiringSoon =
    account.expiresAt && account.expiresAt.getTime() < Date.now() + 60_000;
  const fresh = expiringSoon ? await refreshAccessToken(account) : account;
  return decryptSecret(fresh.accessToken);
}

function toBase64Url(value: string): string {
  return Buffer.from(value, "utf8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export function trackingPixel(trackingId: string): string {
  return `<img src="${APP_URL}/api/track/open/${trackingId}" width="1" height="1" alt="" style="display:none" />`;
}

export function addTracking(html: string, trackingId: string): string {
  const withLinks = html.replace(
    /href="(https?:\/\/[^"]+)"/g,
    (_match, url: string) =>
      `href="${APP_URL}/api/track/click/${trackingId}?url=${encodeURIComponent(url)}"`
  );
  return `${withLinks}${trackingPixel(trackingId)}`;
}

interface SendArgs {
  account?: IntegrationAccount | null;
  from: string;
  to: string;
  subject: string;
  html: string;
  text?: string;
  trackingId?: string;
}

export async function sendViaProvider(args: SendArgs): Promise<{ providerMessageId?: string }> {
  const { account } = args;
  if (!account) throw new Error("No connected email account");

  const token = await accessTokenFor(account);
  const provider = account.provider.toLowerCase();

  if (provider === "google") {
    const boundary = `pulsecrm-${Date.now()}`;
    const html = args.trackingId
      ? addTracking(args.html, args.trackingId)
      : args.html;
    const raw = [
      `From: ${args.from}`,
      `To: ${args.to}`,
      `Subject: ${args.subject}`,
      "MIME-Version: 1.0",
      `Content-Type: multipart/alternative; boundary="${boundary}"`,
      "",
      `--${boundary}`,
      "Content-Type: text/plain; charset=UTF-8",
      "",
      args.text || html.replace(/<[^>]+>/g, " "),
      "",
      `--${boundary}`,
      "Content-Type: text/html; charset=UTF-8",
      "",
      html,
      "",
      `--${boundary}--`,
    ].join("\r\n");

    const response = await fetch(
      "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ raw: toBase64Url(raw) }),
      }
    );
    const data = await readJson(response);
    if (!response.ok) {
      throw new Error((data.error as { message?: string })?.message || "Gmail send failed");
    }
    return { providerMessageId: data.id ? String(data.id) : undefined };
  }

  if (provider === "microsoft") {
    const html = args.trackingId ? addTracking(args.html, args.trackingId) : args.html;
    const response = await fetch("https://graph.microsoft.com/v1.0/me/sendMail", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        message: {
          subject: args.subject,
          body: { contentType: "HTML", content: html },
          toRecipients: [{ emailAddress: { address: args.to } }],
        },
        saveToSentItems: true,
      }),
    });
    if (!response.ok) {
      const data = await readJson(response);
      throw new Error(
        (data.error as { message?: string })?.message || "Microsoft send failed"
      );
    }
    return {};
  }

  throw new Error("Unsupported email provider");
}

interface RawEmail {
  providerMessageId: string;
  threadId?: string;
  direction: "INBOUND" | "OUTBOUND";
  from: string;
  to: string;
  subject: string;
  body: string;
  sentAt: Date;
}

function headerValue(headers: Array<{ name: string; value: string }>, name: string) {
  return headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value || "";
}

export async function fetchRecentEmails(
  account: IntegrationAccount,
  days = 30
): Promise<RawEmail[]> {
  const token = await accessTokenFor(account);
  const provider = account.provider.toLowerCase();
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const ownEmail = (account.accountEmail || "").toLowerCase();

  if (provider === "google") {
    const listResponse = await fetch(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=25&q=${encodeURIComponent(
        `newer_than:${days}d`
      )}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    const list = await readJson(listResponse);
    if (!listResponse.ok) return [];
    const messages = (list.messages as Array<{ id: string; threadId?: string }>) || [];

    const results: RawEmail[] = [];
    for (const message of messages) {
      const detailResponse = await fetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${message.id}?format=metadata&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Subject&metadataHeaders=Date`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!detailResponse.ok) continue;
      const detail = await readJson(detailResponse);
      const headers = ((detail.payload as { headers?: Array<{ name: string; value: string }> })
        ?.headers || []) as Array<{ name: string; value: string }>;
      const from = headerValue(headers, "From");
      const to = headerValue(headers, "To");
      const subject = headerValue(headers, "Subject") || "(no subject)";
      const date = headerValue(headers, "Date");
      const direction = from.toLowerCase().includes(ownEmail) ? "OUTBOUND" : "INBOUND";
      results.push({
        providerMessageId: String(detail.id || message.id),
        threadId: detail.threadId ? String(detail.threadId) : undefined,
        direction,
        from,
        to,
        subject,
        body: String(detail.snippet || ""),
        sentAt: date ? new Date(date) : new Date(),
      });
    }
    return results;
  }

  if (provider === "microsoft") {
    const response = await fetch(
      `https://graph.microsoft.com/v1.0/me/messages?$top=25&$orderby=receivedDateTime desc&$select=id,conversationId,subject,from,toRecipients,receivedDateTime,bodyPreview`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    const data = await readJson(response);
    if (!response.ok) return [];
    const messages = (data.value as Array<Record<string, unknown>>) || [];
    return messages.map((message) => {
      const from = (message.from as { emailAddress?: { address?: string; name?: string } })
        ?.emailAddress;
      const fromAddress = from?.address || "";
      const to = ((message.toRecipients as Array<{ emailAddress?: { address?: string } }>) || [])
        .map((recipient) => recipient.emailAddress?.address || "")
        .join(", ");
      const direction = fromAddress.toLowerCase().includes(ownEmail)
        ? "OUTBOUND"
        : "INBOUND";
      return {
        providerMessageId: String(message.id || ""),
        threadId: message.conversationId ? String(message.conversationId) : undefined,
        direction,
        from: from?.name ? `${from.name} <${fromAddress}>` : fromAddress,
        to,
        subject: String(message.subject || "(no subject)"),
        body: String(message.bodyPreview || ""),
        sentAt: new Date(String(message.receivedDateTime || Date.now())),
      };
    });
  }

  return [];
}

export function parseEmailAddress(value: string): string {
  const match = value.match(/<([^>]+)>/);
  return (match?.[1] || value).trim().toLowerCase();
}

interface RawEvent {
  providerEventId: string;
  title: string;
  description?: string;
  startsAt: Date;
  endsAt: Date;
  location?: string;
  meetingUrl?: string;
  attendees: string[];
}

export async function fetchRecentEvents(
  account: IntegrationAccount,
  days = 30
): Promise<RawEvent[]> {
  const token = await accessTokenFor(account);
  const provider = account.provider.toLowerCase();
  const timeMin = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  const timeMax = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

  if (provider === "google") {
    const response = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/primary/events?singleEvents=true&orderBy=startTime&maxResults=50&timeMin=${encodeURIComponent(
        timeMin
      )}&timeMax=${encodeURIComponent(timeMax)}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    const data = await readJson(response);
    if (!response.ok) return [];
    const events = (data.items as Array<Record<string, unknown>>) || [];
    return events
      .filter((event) => event.start)
      .map((event) => {
        const start = event.start as { dateTime?: string; date?: string };
        const end = event.end as { dateTime?: string; date?: string };
        const attendees = ((event.attendees as Array<{ email?: string }>) || [])
          .map((attendee) => attendee.email || "")
          .filter(Boolean);
        return {
          providerEventId: String(event.id || ""),
          title: String(event.summary || "Meeting"),
          description: event.description ? String(event.description) : undefined,
          startsAt: new Date(start.dateTime || start.date || Date.now()),
          endsAt: new Date(end.dateTime || end.date || Date.now() + 30 * 60 * 1000),
          location: event.location ? String(event.location) : undefined,
          meetingUrl:
            (event.hangoutLink as string) ||
            (event.conferenceData as { entryPoints?: Array<{ uri?: string }> })
              ?.entryPoints?.[0]?.uri ||
            undefined,
          attendees,
        };
      });
  }

  if (provider === "microsoft") {
    const response = await fetch(
      `https://graph.microsoft.com/v1.0/me/calendarView?startDateTime=${encodeURIComponent(
        timeMin
      )}&endDateTime=${encodeURIComponent(
        timeMax
      )}&$top=50&$select=id,subject,bodyPreview,start,end,location,attendees,onlineMeeting`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    const data = await readJson(response);
    if (!response.ok) return [];
    const events = (data.value as Array<Record<string, unknown>>) || [];
    return events.map((event) => {
      const start = event.start as { dateTime?: string };
      const end = event.end as { dateTime?: string };
      const attendees = ((event.attendees as Array<{ emailAddress?: { address?: string } }>) || [])
        .map((attendee) => attendee.emailAddress?.address || "")
        .filter(Boolean);
      return {
        providerEventId: String(event.id || ""),
        title: String(event.subject || "Meeting"),
        description: event.bodyPreview ? String(event.bodyPreview) : undefined,
        startsAt: new Date(start?.dateTime || Date.now()),
        endsAt: new Date(end?.dateTime || Date.now() + 30 * 60 * 1000),
        location: (event.location as { displayName?: string })?.displayName,
        meetingUrl: (event.onlineMeeting as { joinUrl?: string })?.joinUrl,
        attendees,
      };
    });
  }

  return [];
}

export async function createProviderEvent(
  account: IntegrationAccount,
  event: {
    title: string;
    description?: string;
    startsAt: Date;
    endsAt: Date;
    attendeeEmail?: string;
  }
): Promise<{ providerEventId?: string; meetingUrl?: string }> {
  const token = await accessTokenFor(account);
  const provider = account.provider.toLowerCase();

  if (provider === "google") {
    const response = await fetch(
      "https://www.googleapis.com/calendar/v3/calendars/primary/events?conferenceDataVersion=1",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          summary: event.title,
          description: event.description,
          start: { dateTime: event.startsAt.toISOString() },
          end: { dateTime: event.endsAt.toISOString() },
          attendees: event.attendeeEmail ? [{ email: event.attendeeEmail }] : [],
          conferenceData: {
            createRequest: {
              requestId: `pulsecrm-${Date.now()}`,
              conferenceSolutionKey: { type: "hangoutsMeet" },
            },
          },
        }),
      }
    );
    const data = await readJson(response);
    if (!response.ok) throw new Error("Could not create Google Calendar event");
    return {
      providerEventId: data.id ? String(data.id) : undefined,
      meetingUrl:
        (data.hangoutLink as string) ||
        (data.conferenceData as { entryPoints?: Array<{ uri?: string }> })
          ?.entryPoints?.[0]?.uri,
    };
  }

  if (provider === "microsoft") {
    const response = await fetch("https://graph.microsoft.com/v1.0/me/events", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        subject: event.title,
        body: { contentType: "TEXT", content: event.description || "" },
        start: { dateTime: event.startsAt.toISOString(), timeZone: "UTC" },
        end: { dateTime: event.endsAt.toISOString(), timeZone: "UTC" },
        attendees: event.attendeeEmail
          ? [{ emailAddress: { address: event.attendeeEmail }, type: "required" }]
          : [],
        isOnlineMeeting: true,
        onlineMeetingProvider: "teamsForBusiness",
      }),
    });
    const data = await readJson(response);
    if (!response.ok) throw new Error("Could not create Microsoft Calendar event");
    return {
      providerEventId: data.id ? String(data.id) : undefined,
      meetingUrl: (data.onlineMeeting as { joinUrl?: string })?.joinUrl,
    };
  }

  return {};
}

/** Account matching a lead email address for a user. */
export async function primaryEmailAccount(userId: string) {
  return prisma.integrationAccount.findFirst({
    where: { userId, syncEnabled: true },
    orderBy: { updatedAt: "desc" },
  });
}
