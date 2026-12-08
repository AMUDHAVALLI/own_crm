import { requireAuth } from "@/lib/api-auth";
import { syncAllAccounts } from "@/lib/sync";
import { auditLog } from "@/lib/audit";

export async function POST() {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const result = await syncAllAccounts(auth.user.id);
    await auditLog({
      userId: auth.user.id,
      action: "INTEGRATION_SYNC",
      entity: "IntegrationAccount",
      metadata: result,
    });
    return Response.json(result);
  } catch (error) {
    console.error("Integration sync failed:", error);
    return Response.json({ error: "Sync failed" }, { status: 500 });
  }
}
