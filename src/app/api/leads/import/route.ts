import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { z } from "zod";

const LEAD_STATUSES = [
  "NEW",
  "CONTACTED",
  "INTERESTED",
  "MEETING",
  "PROPOSAL",
  "WON",
  "LOST",
] as const;

const optionalText = z.string().trim().max(10000).optional().nullable();

const importRowSchema = z.object({
  name: optionalText,
  company: optionalText,
  title: optionalText,
  phone: optionalText,
  email: optionalText,
  linkedinUrl: optionalText,
  source: optionalText,
  status: optionalText,
  tags: optionalText,
  website: optionalText,
  address: optionalText,
  city: optionalText,
  category: optionalText,
  socialLinks: optionalText,
  buyingSignal: optionalText,
  painPoint: optionalText,
  whyIcp: optionalText,
  outreachOpening: optionalText,
  priority: optionalText,
  companySourceUrls: optionalText,
  contactSourceUrls: optionalText,
  verificationStatus: optionalText,
  dateVerified: optionalText,
});

const bulkImportSchema = z.object({
  leads: z.array(z.record(z.string(), z.unknown())).min(1).max(500),
});

const clean = (value: string | null | undefined): string | null => {
  if (!value) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

/** Takes the first usable email and lowercases it. */
const cleanEmail = (value: string | null | undefined): string | null => {
  const raw = clean(value);
  if (!raw) return null;
  const first = raw.split(/[\s,;]+/).find((part) => part.includes("@"));
  return first ? first.toLowerCase() : null;
};

/** Takes the first usable phone number. */
const cleanPhone = (value: string | null | undefined): string | null => {
  const raw = clean(value);
  if (!raw) return null;
  const first = raw.split(/\n+/)[0]?.trim();
  return first || null;
};

/** Accepts full URLs and bare domains, ignores anything that is not URL-like. */
const cleanUrl = (value: string | null | undefined): string | null => {
  const raw = clean(value);
  if (!raw) return null;
  const first = raw.split(/[\s,;]+/).find((part) => /^https?:\/\//i.test(part) || part.includes("."));
  if (!first) return null;
  const withScheme = /^https?:\/\//i.test(first) ? first : `https://${first}`;
  try {
    const parsed = new URL(withScheme);
    return parsed.hostname.includes(".") ? parsed.toString() : null;
  } catch {
    return null;
  }
};

/** Keeps multi-line source URL lists intact, one cleaned URL per line. */
const cleanUrlList = (value: string | null | undefined): string | null => {
  const raw = clean(value);
  if (!raw) return null;
  const urls = raw
    .split(/\s+/)
    .map((part) => cleanUrl(part))
    .filter((part): part is string => Boolean(part));
  return urls.length > 0 ? urls.join("\n") : raw;
};

const parseVerifiedDate = (value: string | null | undefined): string | null => {
  const raw = clean(value);
  if (!raw) return null;
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  return date.toISOString().slice(0, 10);
};

export async function POST(request: Request) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  try {
    const body = await request.json();
    const { leads: rawRows } = bulkImportSchema.parse(body);

    // Deduplicate against this user's own pipeline only. Comparing across
    // owners would leak other users' data and block valid imports.
    const existingLeads = await prisma.lead.findMany({
      where: { ownerId: user.id },
      select: { email: true, phone: true, linkedinUrl: true },
    });

    const seenEmails = new Set(
      existingLeads.map((l) => l.email?.toLowerCase()).filter((v): v is string => Boolean(v))
    );
    const seenPhones = new Set(
      existingLeads.map((l) => l.phone?.trim()).filter((v): v is string => Boolean(v))
    );
    const seenLinkedIn = new Set(
      existingLeads.map((l) => l.linkedinUrl?.toLowerCase()).filter((v): v is string => Boolean(v))
    );

    const toCreate: Array<{
      name: string;
      company: string | null;
      title: string | null;
      phone: string | null;
      email: string | null;
      linkedinUrl: string | null;
      source: string;
      status: string;
      tags: string | null;
      website: string | null;
      address: string | null;
      city: string | null;
      category: string | null;
      socialLinks: string | null;
      buyingSignal: string | null;
      painPoint: string | null;
      whyIcp: string | null;
      outreachOpening: string | null;
      priority: string | null;
      companySourceUrls: string | null;
      contactSourceUrls: string | null;
      verificationStatus: string | null;
      dateVerified: string | null;
      ownerId: string;
    }> = [];

    const details: Array<{ status: "success" | "duplicate" | "error"; name: string; message: string }> = [];
    let duplicates = 0;
    let errors = 0;

    for (let index = 0; index < rawRows.length; index++) {
      const raw = rawRows[index];
      const parsed = importRowSchema.safeParse(raw);

      if (!parsed.success) {
        errors++;
        details.push({
          status: "error",
          name: `Row ${index + 1}`,
          message: parsed.error.issues[0]?.message || "Invalid row",
        });
        continue;
      }

      const row = parsed.data;
      const company = clean(row.company);
      // Most research sheets do not identify a decision maker. Fall back to
      // the company name so the lead still lands in the pipeline.
      const name = clean(row.name) || company;

      if (!name) {
        errors++;
        details.push({
          status: "error",
          name: `Row ${index + 1}`,
          message: "Missing both decision-maker name and company name",
        });
        continue;
      }

      const email = cleanEmail(row.email);
      const phone = cleanPhone(row.phone);
      const linkedinUrl = cleanUrl(row.linkedinUrl);

      if (
        (email && seenEmails.has(email)) ||
        (phone && seenPhones.has(phone)) ||
        (linkedinUrl && seenLinkedIn.has(linkedinUrl.toLowerCase()))
      ) {
        duplicates++;
        details.push({
          status: "duplicate",
          name,
          message: "Skipped duplicate (matching email, phone, or LinkedIn URL)",
        });
        continue;
      }

      if (email) seenEmails.add(email);
      if (phone) seenPhones.add(phone);
      if (linkedinUrl) seenLinkedIn.add(linkedinUrl.toLowerCase());

      const upperStatus = clean(row.status)?.toUpperCase() || "NEW";
      const validStatus = (LEAD_STATUSES as readonly string[]).includes(upperStatus)
        ? upperStatus
        : "NEW";

      const website = cleanUrl(row.website);

      toCreate.push({
        name,
        company,
        title: clean(row.title),
        phone,
        email,
        linkedinUrl,
        source: clean(row.source) || "csv_import",
        status: validStatus,
        tags: clean(row.tags),
        website,
        address: clean(row.address),
        city: clean(row.city),
        category: clean(row.category),
        socialLinks: cleanUrlList(row.socialLinks),
        buyingSignal: clean(row.buyingSignal),
        painPoint: clean(row.painPoint),
        whyIcp: clean(row.whyIcp),
        outreachOpening: clean(row.outreachOpening),
        priority: clean(row.priority),
        companySourceUrls: cleanUrlList(row.companySourceUrls),
        contactSourceUrls: cleanUrlList(row.contactSourceUrls),
        verificationStatus: clean(row.verificationStatus),
        dateVerified: parseVerifiedDate(row.dateVerified),
        ownerId: user.id,
      });

      details.push({
        status: "success",
        name,
        message: "Imported",
      });
    }

    if (toCreate.length > 0) {
      // createMany keeps the import atomic and fast. Chunk to stay well
      // inside PostgreSQL's parameter limit for very wide rows.
      const chunkSize = 50;
      for (let i = 0; i < toCreate.length; i += chunkSize) {
        await prisma.lead.createMany({ data: toCreate.slice(i, i + chunkSize) });
      }
    }

    return Response.json({
      success: toCreate.length,
      duplicates,
      errors,
      details,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.issues[0]?.message || "Invalid import payload" }, { status: 400 });
    }
    console.error("Bulk import error:", error);
    return Response.json({ error: "Failed to import leads" }, { status: 500 });
  }
}
