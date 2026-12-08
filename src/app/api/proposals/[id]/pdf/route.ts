import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { formatMoney } from "@/lib/proposal";

/** Generates a clean, dependency-free ASCII PDF proposal. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await params;

  const proposal = await prisma.proposal.findUnique({
    where: { id },
    include: {
      items: { orderBy: { sortOrder: "asc" } },
      lead: { select: { name: true, company: true, email: true } },
      user: { select: { name: true, email: true } },
    },
  });
  if (!proposal) return Response.json({ error: "Proposal not found" }, { status: 404 });
  if (proposal.userId !== auth.user.id && auth.user.role !== "ADMIN") {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]); // A4
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const { width, height } = page.getSize();
  const margin = 48;
  let y = height - margin;

  const ink = rgb(0.09, 0.15, 0.2);
  const muted = rgb(0.4, 0.45, 0.5);
  const teal = rgb(0.0, 0.52, 0.62);

  const write = (
    text: string,
    size = 10,
    opts: { bold?: boolean; color?: typeof ink; x?: number } = {}
  ) => {
    page.drawText(text, {
      x: opts.x ?? margin,
      y,
      size,
      font: opts.bold ? bold : font,
      color: opts.color ?? ink,
    });
  };

  const line = (size = 12) => {
    y -= size;
  };

  write(proposal.user.name || "Your company", 12, { bold: true });
  line(16);
  write(proposal.user.email || "", 9, { color: muted });
  line(28);

  page.drawRectangle({
    x: margin,
    y: y - 6,
    width: width - margin * 2,
    height: 2,
    color: teal,
  });
  line(24);

  write("PROPOSAL", 24, { bold: true });
  line(20);
  write(`Number: ${proposal.number}`, 10, { color: muted });
  line(14);
  write(`Date: ${proposal.createdAt.toISOString().slice(0, 10)}`, 10, { color: muted });
  line(14);
  if (proposal.validUntil) {
    write(`Valid until: ${proposal.validUntil.toISOString().slice(0, 10)}`, 10, {
      color: muted,
    });
    line(14);
  }
  line(12);

  write(proposal.title, 13, { bold: true });
  line(20);
  if (proposal.lead) {
    write(
      `Prepared for: ${proposal.lead.name}${proposal.lead.company ? ` (${proposal.lead.company})` : ""}`,
      10
    );
    line(14);
  }
  line(16);

  // Table header
  const colQty = width - margin - 250;
  const colUnit = width - margin - 160;
  const colTotal = width - margin - 70;
  page.drawRectangle({
    x: margin,
    y: y - 6,
    width: width - margin * 2,
    height: 22,
    color: rgb(0.94, 0.96, 0.97),
  });
  write("Description", 9, { bold: true });
  page.drawText("Qty", { x: colQty, y, size: 9, font: bold, color: ink });
  page.drawText("Unit", { x: colUnit, y, size: 9, font: bold, color: ink });
  page.drawText("Total", { x: colTotal, y, size: 9, font: bold, color: ink });
  line(22);

  for (const item of proposal.items) {
    const description =
      item.description.length > 52 ? `${item.description.slice(0, 49)}...` : item.description;
    write(description, 9);
    page.drawText(String(item.quantity), { x: colQty, y, size: 9, font, color: ink });
    page.drawText(formatMoney(item.unitPrice, proposal.currency), {
      x: colUnit,
      y,
      size: 9,
      font,
      color: ink,
    });
    page.drawText(formatMoney(item.total, proposal.currency), {
      x: colTotal,
      y,
      size: 9,
      font,
      color: ink,
    });
    line(16);
    if (y < 160) break;
  }

  line(8);
  const subtotal = proposal.items.reduce((sum, item) => sum + item.total, 0);
  const tax = Math.round((subtotal * proposal.taxRate) / 100);
  const total = subtotal + tax;

  const right = (label: string, value: string, isBold = false) => {
    const labelWidth = (isBold ? bold : font).widthOfTextAtSize(label, isBold ? 11 : 10);
    const valueWidth = (isBold ? bold : font).widthOfTextAtSize(value, isBold ? 11 : 10);
    page.drawText(label, {
      x: width - margin - valueWidth - labelWidth - 12,
      y,
      size: isBold ? 11 : 10,
      font: isBold ? bold : font,
      color: muted,
    });
    page.drawText(value, {
      x: width - margin - valueWidth,
      y,
      size: isBold ? 11 : 10,
      font: isBold ? bold : font,
      color: ink,
    });
    line(isBold ? 18 : 15);
  };

  right("Subtotal", formatMoney(subtotal, proposal.currency));
  right(`Tax (${proposal.taxRate}%)`, formatMoney(tax, proposal.currency));
  right("Total", formatMoney(total, proposal.currency), true);

  if (proposal.terms) {
    line(8);
    write("Terms", 11, { bold: true });
    line(15);
    for (const rawLine of proposal.terms.split("\n").slice(0, 10)) {
      write(rawLine.slice(0, 95), 9, { color: muted });
      line(13);
    }
  }

  page.drawText("Generated by PulseCRM", {
    x: margin,
    y: margin / 2,
    size: 8,
    font,
    color: muted,
  });

  const bytes = await doc.save();
  return new Response(bytes as unknown as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${proposal.number}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
