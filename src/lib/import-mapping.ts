/**
 * Header matching for lead CSV / Excel imports.
 *
 * Export names differ between tools ("Public business phone", "Phone Number",
 * "Mobile"), so matching is fuzzy: exact matches score 1, while containment
 * and shared words score lower. Kept framework-free so it can be unit tested.
 */

export interface ImportColumn {
  key: string;
  label: string;
  aliases: string[];
  required?: boolean;
}

/**
 * Maps CRM lead fields to the header names commonly found in lead-gen
 * exports (including the "Verified Leads" spreadsheet format).
 */
export const DEFAULT_IMPORT_COLUMNS: ImportColumn[] = [
  {
    key: "name",
    label: "Publicly disclosed decision-maker",
    aliases: [
      "name",
      "decision maker",
      "decision-maker",
      "decision maker name",
      "contact name",
      "contact person",
      "person name",
      "full name",
      "lead name",
      "contact",
    ],
    required: true,
  },
  {
    key: "company",
    label: "Company or brand name",
    aliases: [
      "company",
      "company name",
      "brand",
      "brand name",
      "organization",
      "organisation",
      "business name",
      "account",
    ],
  },
  {
    key: "title",
    label: "Decision-maker title",
    aliases: [
      "title",
      "job title",
      "position",
      "role",
      "designation",
      "decision maker title",
    ],
  },
  {
    key: "phone",
    label: "Public business phone",
    aliases: [
      "phone",
      "phone number",
      "mobile",
      "mobile number",
      "telephone",
      "contact number",
      "contact phone",
      "business phone",
      "whatsapp",
    ],
  },
  {
    key: "email",
    label: "Public business email",
    aliases: [
      "email",
      "e-mail",
      "email address",
      "contact email",
      "business email",
    ],
  },
  {
    key: "linkedinUrl",
    label: "LinkedIn",
    aliases: [
      "linkedin",
      "linkedin url",
      "linkedin profile",
      "linkedin profile url",
      "profile url",
    ],
  },
  {
    key: "website",
    label: "Website",
    aliases: ["website", "web site", "company website", "site", "domain", "url", "homepage"],
  },
  {
    key: "address",
    label: "Physical address",
    aliases: ["address", "physical address", "street address", "office address", "location"],
  },
  {
    key: "city",
    label: "City",
    aliases: ["city", "town", "location city", "city region"],
  },
  {
    key: "category",
    label: "Category and subcategory",
    aliases: [
      "category",
      "subcategory",
      "category and subcategory",
      "industry",
      "sector",
      "niche",
      "business category",
    ],
  },
  {
    key: "socialLinks",
    label: "Relevant social-media links",
    aliases: [
      "social media",
      "social-media links",
      "social links",
      "socials",
      "facebook",
      "instagram",
      "twitter",
      "youtube",
    ],
  },
  {
    key: "buyingSignal",
    label: "Relevant buying signal",
    aliases: [
      "buying signal",
      "buying signals",
      "signal",
      "trigger",
      "trigger event",
      "intent signal",
    ],
  },
  {
    key: "painPoint",
    label: "Pain-point hypothesis (assumption)",
    aliases: [
      "pain point",
      "pain-point",
      "pain point hypothesis",
      "pain",
      "challenge",
      "problem",
      "assumption",
    ],
  },
  {
    key: "whyIcp",
    label: "Why company fits ICP",
    aliases: [
      "why company fits icp",
      "why company icp",
      "why icp",
      "icp fit",
      "icp",
      "ideal customer profile",
    ],
  },
  {
    key: "outreachOpening",
    label: "Suggested polite call or email opening",
    aliases: [
      "suggested polite call or email opening",
      "suggested outreach email or email opening",
      "outreach email",
      "outreach message",
      "email opening",
      "call opening",
      "opening line",
      "suggested opening",
    ],
  },
  {
    key: "priority",
    label: "Lead priority",
    aliases: ["priority", "lead priority", "lead score", "score"],
  },
  {
    key: "companySourceUrls",
    label: "Company source URLs",
    aliases: ["company source urls", "company source url", "company sources", "company source"],
  },
  {
    key: "contactSourceUrls",
    label: "Contact source URLs",
    aliases: ["contact source urls", "contact source url", "contact sources", "contact source"],
  },
  {
    key: "verificationStatus",
    label: "Verification status",
    aliases: ["verification status", "verification", "verified status", "verify status"],
  },
  {
    key: "dateVerified",
    label: "Date verified",
    aliases: ["date verified", "verified date", "verification date", "last verified", "verified on"],
  },
  {
    key: "source",
    label: "Lead source",
    aliases: ["lead source", "source", "source channel", "channel", "origin"],
  },
  {
    key: "status",
    label: "Pipeline status",
    aliases: ["pipeline status", "lead status", "stage", "pipeline stage", "status"],
  },
  {
    key: "tags",
    label: "Tags",
    aliases: ["tags", "labels", "tag"],
  },
];

const normalizeHeader = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const compactHeader = (value: string) => normalizeHeader(value).replace(/\s+/g, "");

/**
 * Fuzzy header matching: exact names score 1, containment and shared words
 * score lower. This keeps imports working when header wording varies
 * (e.g. "Public business phone" vs "Phone Number").
 */
export function scoreHeader(header: string, column: ImportColumn): number {
  const headerCompact = compactHeader(header);
  if (!headerCompact) return 0;

  const headerTokens = new Set(normalizeHeader(header).split(" ").filter(Boolean));
  let best = 0;

  for (const candidate of [column.label, column.key, ...column.aliases]) {
    const candidateCompact = compactHeader(candidate);
    if (!candidateCompact) continue;

    if (headerCompact === candidateCompact) return 1;

    if (headerCompact.includes(candidateCompact) || candidateCompact.includes(headerCompact)) {
      const ratio =
        Math.min(headerCompact.length, candidateCompact.length) /
        Math.max(headerCompact.length, candidateCompact.length);
      best = Math.max(best, 0.75 + ratio * 0.2);
      continue;
    }

    const candidateTokens = normalizeHeader(candidate).split(" ").filter(Boolean);
    if (candidateTokens.length === 0) continue;
    let overlap = 0;
    for (const token of candidateTokens) {
      if (headerTokens.has(token)) overlap++;
    }
    const union = new Set([...headerTokens, ...candidateTokens]).size;
    const jaccard = overlap / union;
    best = Math.max(best, jaccard * 0.7);
  }

  return best;
}

/**
 * Builds a `fieldKey -> spreadsheet header` mapping. When two headers match the
 * same field, the higher-confidence header wins so columns are never reused.
 */
export function buildAutoMapping(headers: string[]): Record<string, string> {
  const candidates: Array<{ header: string; key: string; score: number }> = [];

  for (const header of headers) {
    let bestKey = "";
    let bestScore = 0;
    for (const column of DEFAULT_IMPORT_COLUMNS) {
      const score = scoreHeader(header, column);
      if (score > bestScore) {
        bestScore = score;
        bestKey = column.key;
      }
    }
    if (bestKey && bestScore >= 0.6) {
      candidates.push({ header, key: bestKey, score: bestScore });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  const mapping: Record<string, string> = {};
  for (const candidate of candidates) {
    if (!mapping[candidate.key]) mapping[candidate.key] = candidate.header;
  }
  return mapping;
}
