import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { APP_URL, type Provider } from "@/lib/config";
import { encryptSecret, verifyState } from "@/lib/crypto";
import { exchangeCode } from "@/lib/integrations";
import { auditLog, requestIp } from "@/lib/audit";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ provider: string }> }
) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;

  const { provider: rawProvider } = await params;
  if (rawProvider !== "google" && rawProvider !== "microsoft") {
    return Response.json({ error: "Unsupported provider" }, { status: 400 });
  }
  const provider = rawProvider as Provider;

  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const oauthError = url.searchParams.get("error");

  if (oauthError) {
    return Response.redirect(
      `${APP_URL}/dashboard/integrations?error=${encodeURIComponent(oauthError)}`,
      302
    );
  }
  if (!code || !state) {
    return Response.redirect(
      `${APP_URL}/dashboard/integrations?error=missing_code`,
      302
    );
  }

  const payload = verifyState<{ userId: string; provider: string; exp: number }>(state);
  if (
    !payload ||
    payload.userId !== auth.user.id ||
    payload.provider !== provider ||
    payload.exp < Date.now()
  ) {
    return Response.redirect(
      `${APP_URL}/dashboard/integrations?error=invalid_state`,
      302
    );
  }

  try {
    const tokens = await exchangeCode(provider, code);
    await prisma.integrationAccount.upsert({
      where: { userId_provider: { userId: auth.user.id, provider: provider.toUpperCase() } },
      create: {
        userId: auth.user.id,
        provider: provider.toUpperCase(),
        accountEmail: tokens.email || auth.user.email || null,
        accessToken: encryptSecret(tokens.accessToken),
        refreshToken: tokens.refreshToken ? encryptSecret(tokens.refreshToken) : null,
        expiresAt: tokens.expiresAt || null,
        scope: tokens.scope || null,
      },
      update: {
        accountEmail: tokens.email || auth.user.email || null,
        accessToken: encryptSecret(tokens.accessToken),
        refreshToken: tokens.refreshToken ? encryptSecret(tokens.refreshToken) : null,
        expiresAt: tokens.expiresAt || null,
        scope: tokens.scope || null,
        syncEnabled: true,
      },
    });

    await auditLog({
      userId: auth.user.id,
      action: "INTEGRATION_CONNECTED",
      entity: "IntegrationAccount",
      entityId: provider,
      metadata: { provider, email: tokens.email },
      ip: requestIp(request),
    });

    return Response.redirect(
      `${APP_URL}/dashboard/integrations?connected=${provider}`,
      302
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "OAuth failed";
    return Response.redirect(
      `${APP_URL}/dashboard/integrations?error=${encodeURIComponent(message)}`,
      302
    );
  }
}
