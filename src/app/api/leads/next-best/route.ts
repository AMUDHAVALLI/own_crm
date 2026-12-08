import { requireAuth } from "@/lib/api-auth";
import { nextBestLeads } from "@/lib/lead-scoring";

export async function GET(request: Request) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;

  const { searchParams } = new URL(request.url);
  const take = Math.min(50, Math.max(1, Number(searchParams.get("take") || 10)));
  const leads = await nextBestLeads(auth.user.id, auth.user.role === "ADMIN", take);
  return Response.json({ leads });
}
