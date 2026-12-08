/** Central runtime configuration and feature availability. */

export const APP_URL =
  process.env.NEXT_PUBLIC_APP_URL ||
  process.env.NEXTAUTH_URL ||
  "http://localhost:3000";

export const INTEGRATION_SCOPES = {
  google: [
    "openid",
    "email",
    "profile",
    "https://www.googleapis.com/auth/gmail.modify",
    "https://www.googleapis.com/auth/gmail.send",
    "https://www.googleapis.com/auth/calendar",
  ].join(" "),
  microsoft: [
    "offline_access",
    "openid",
    "email",
    "profile",
    "User.Read",
    "Mail.Read",
    "Mail.Send",
    "Calendars.ReadWrite",
  ].join(" "),
} as const;

export type Provider = "google" | "microsoft";

export function oauthConfig(provider: Provider) {
  if (provider === "google") {
    return {
      clientId: process.env.GOOGLE_CLIENT_ID || "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
      authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth",
      tokenUrl: "https://oauth2.googleapis.com/token",
      scope: INTEGRATION_SCOPES.google,
      redirectUri: `${APP_URL}/api/integrations/callback/google`,
    };
  }

  return {
    clientId: process.env.MICROSOFT_CLIENT_ID || "",
    clientSecret: process.env.MICROSOFT_CLIENT_SECRET || "",
    authorizeUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
    tokenUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/token",
    scope: INTEGRATION_SCOPES.microsoft,
    redirectUri: `${APP_URL}/api/integrations/callback/microsoft`,
  };
}

export const FEATURES = {
  google: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
  microsoft: Boolean(process.env.MICROSOFT_CLIENT_ID && process.env.MICROSOFT_CLIENT_SECRET),
  smtp: Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS),
  ai: Boolean(process.env.OPENAI_API_KEY || process.env.AI_API_KEY),
  tracking: process.env.ENABLE_EMAIL_TRACKING !== "false",
  stripe: Boolean(process.env.STRIPE_SECRET_KEY),
  razorpay: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
} as const;

export const AI_MODEL = process.env.AI_MODEL || "gpt-4o-mini";
export const AI_BASE_URL = process.env.AI_BASE_URL || "https://api.openai.com/v1";
export const AI_API_KEY = process.env.AI_API_KEY || process.env.OPENAI_API_KEY || "";
