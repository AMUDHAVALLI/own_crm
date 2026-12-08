import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { FEATURES } from "@/lib/config";

export async function GET() {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  const accounts = await prisma.integrationAccount.findMany({
    where: { userId: user.id },
    select: {
      id: true,
      provider: true,
      accountEmail: true,
      syncEnabled: true,
      lastSyncedAt: true,
      expiresAt: true,
      createdAt: true,
    },
    orderBy: { createdAt: "asc" },
  });

  return Response.json({ accounts, features: FEATURES });
}
