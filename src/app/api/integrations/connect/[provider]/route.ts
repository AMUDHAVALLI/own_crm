import { requireAuth } from "@/lib/api-auth";
import { oauthConfig, type Provider } from "@/lib/config";
import { signState } from "@/lib/crypto";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ provider: string }> }
) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;

  const { provider: rawProvider } = await params;
  if (rawProvider !== "google" && rawProvider !== "microsoft") {
    return Response.json({ error: "Unsupported provider" }, { status: 400 });
  }
  const provider = rawProvider as Provider;
  const config = oauthConfig(provider);

  if (!config.clientId || !config.clientSecret) {
    return Response.json(
      {
        error: `${provider} OAuth is not configured. Add the client ID and secret to .env.`,
      },
      { status: 400 }
    );
  }

  const state = signState({
    userId: auth.user.id,
    provider,
    exp: Date.now() + 10 * 60 * 1000,
  });

  const url = new URL(config.authorizeUrl);
  url.searchParams.set("client_id", config.clientId);
  url.searchParams.set("redirect_uri", config.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", config.scope);
  url.searchParams.set("state", state);
  if (provider === "google") {
    url.searchParams.set("access_type", "offline");
    url.searchParams.set("prompt", "consent");
    url.searchParams.set("include_granted_scopes", "true");
  } else {
    url.searchParams.set("response_mode", "query");
    url.searchParams.set("prompt", "select_account");
  }

  return Response.redirect(url.toString(), 302);
}
