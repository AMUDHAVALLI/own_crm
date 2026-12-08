import {
  processDueSequences,
  runNoActivityAutomations,
} from "@/lib/automation";
import { prisma } from "@/lib/prisma";
import { syncAllAccounts } from "@/lib/sync";

/**
 * Cron endpoint. Protect with CRON_SECRET and call from a scheduler:
 *   curl -X POST -H "Authorization: Bearer $CRON_SECRET" https://app/api/cron
 */
export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  const authorization = request.headers.get("authorization");

  if (!secret || authorization !== `Bearer ${secret}`) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const sequences = await processDueSequences();
  const noActivity = await runNoActivityAutomations();

  // Recompute lead scores in bulk for prioritisation.
  const leads = await prisma.lead.findMany({
    where: { status: { notIn: ["WON", "LOST"] } },
    select: { id: true },
    take: 500,
  });
  const { scoreLeadById } = await import("@/lib/lead-scoring");
  for (const lead of leads) {
    await scoreLeadById(lead.id);
  }

  // Sync connected mailboxes for every user with an active integration.
  const accounts = await prisma.integrationAccount.findMany({
    where: { syncEnabled: true },
    select: { userId: true },
    distinct: ["userId"],
  });
  const syncResults = [];
  for (const account of accounts) {
    syncResults.push(await syncAllAccounts(account.userId));
  }

  return Response.json({
    ok: true,
    sequences,
    noActivity,
    scored: leads.length,
    synced: syncResults.length,
  });
}
