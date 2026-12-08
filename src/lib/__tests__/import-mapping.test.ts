import { describe, expect, it } from "vitest";
import { buildAutoMapping } from "@/lib/import-mapping";

const VERIFIED_LEADS_HEADERS = [
  "Company or brand name",
  "Category and subcategory",
  "Website",
  "Physical address",
  "City",
  "Public business phone",
  "Public business email",
  "LinkedIn",
  "Relevant social-media links",
  "Publicly disclosed decision-maker",
  "Decision-maker title",
  "Relevant buying signal",
  "Pain-point hypothesis (assumption)",
  "Why company fits ICP",
  "Suggested polite call or email opening",
  "Lead priority",
  "Company source URLs",
  "Contact source URLs",
  "Verification status",
  "Date verified",
];

describe("buildAutoMapping", () => {
  it("maps every column from the Verified Leads spreadsheet format", () => {
    const mapping = buildAutoMapping(VERIFIED_LEADS_HEADERS);

    expect(mapping).toEqual({
      company: "Company or brand name",
      category: "Category and subcategory",
      website: "Website",
      address: "Physical address",
      city: "City",
      phone: "Public business phone",
      email: "Public business email",
      linkedinUrl: "LinkedIn",
      socialLinks: "Relevant social-media links",
      name: "Publicly disclosed decision-maker",
      title: "Decision-maker title",
      buyingSignal: "Relevant buying signal",
      painPoint: "Pain-point hypothesis (assumption)",
      whyIcp: "Why company fits ICP",
      outreachOpening: "Suggested polite call or email opening",
      priority: "Lead priority",
      companySourceUrls: "Company source URLs",
      contactSourceUrls: "Contact source URLs",
      verificationStatus: "Verification status",
      dateVerified: "Date verified",
    });
  });

  it("maps common alternative header names", () => {
    const mapping = buildAutoMapping([
      "Full Name",
      "Company",
      "Job Title",
      "Phone Number",
      "Email Address",
      "LinkedIn Profile",
    ]);

    expect(mapping).toMatchObject({
      name: "Full Name",
      company: "Company",
      title: "Job Title",
      phone: "Phone Number",
      email: "Email Address",
      linkedinUrl: "LinkedIn Profile",
    });
  });

  it("keeps verification status separate from pipeline status", () => {
    const mapping = buildAutoMapping(["Verification status", "Status"]);

    expect(mapping.verificationStatus).toBe("Verification status");
    expect(mapping.status).toBe("Status");
  });

  it("ignores columns that do not resemble a lead field", () => {
    const mapping = buildAutoMapping(["Favorite colour", "Internal notes"]);

    expect(mapping).toEqual({});
  });
});
