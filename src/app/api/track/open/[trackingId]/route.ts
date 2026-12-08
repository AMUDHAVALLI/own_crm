import { prisma } from "@/lib/prisma";

const PIXEL = Buffer.from(
  "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
  "base64"
);

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ trackingId: string }> }
) {
  const { trackingId } = await params;
  try {
    const email = await prisma.emailMessage.findUnique({ where: { trackingId } });
    if (email && !email.openedAt) {
      await prisma.emailMessage.update({
        where: { id: email.id },
        data: { openedAt: new Date() },
      });
    }
  } catch {
    // A tracking failure must never break the image response.
  }

  return new Response(PIXEL, {
    headers: {
      "Content-Type": "image/gif",
      "Cache-Control": "no-store, no-cache, must-revalidate, private",
    },
  });
}
