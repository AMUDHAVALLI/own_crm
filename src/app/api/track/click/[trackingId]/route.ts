import { prisma } from "@/lib/prisma";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ trackingId: string }> }
) {
  const { trackingId } = await params;
  const { searchParams } = new URL(request.url);
  const target = searchParams.get("url") || "";

  let safeTarget = "/";
  try {
    const parsed = new URL(target);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      safeTarget = parsed.toString();
    }
  } catch {
    // fall back to home
  }

  try {
    const email = await prisma.emailMessage.findUnique({ where: { trackingId } });
    if (email && !email.clickedAt) {
      await prisma.emailMessage.update({
        where: { id: email.id },
        data: { clickedAt: new Date() },
      });
    }
  } catch {
    // Ignore tracking failures.
  }

  return Response.redirect(safeTarget, 302);
}
