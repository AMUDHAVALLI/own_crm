export interface EmailData {
  to: string;
  subject: string;
  text?: string;
  html?: string;
  mergeFields?: Record<string, string>;
  fromName?: string;
  replyTo?: string;
}

/**
 * Sends an email with optional merge fields.
 * The actual SMTP sending is configured via environment variables:
 * - SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS
 * - Or set up Google/Microsoft OAuth integration accounts
 */
export function sendEmail(data: EmailData): Promise<{ messageId: string; accepted: string[] }> {
  // TODO: Implement when SMTP or OAuth integration is configured
  throw new Error("Email sending not configured - implement sendEmail in src/lib/email.service.ts");
}

/**
 * Strip HTML tags from a string
 */
export function stripHtml(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<p>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .trim();
}
