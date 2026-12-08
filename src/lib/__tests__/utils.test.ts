import { describe, it, expect } from "vitest";
import {
  cn,
  parseCsv,
  toLocalDateTimeInput,
  toLocalDateString,
  formatDuration,
} from "@/lib/utils";

describe("cn utility", () => {
  it("merges class names correctly", () => {
    expect(cn("a", "b")).toBe("a b");
  });

  it("handles conditional classes", () => {
    expect(cn("a", true && "b", false && "c")).toBe("a b");
  });

  it("handles conflicting tailwind classes (last wins)", () => {
    expect(cn("px-2", "px-4")).toBe("px-4");
  });

  it("handles empty input", () => {
    expect(cn()).toBe("");
  });
});

describe("parseCsv utility", () => {
  it("parses quoted fields containing commas and escaped quotes", () => {
    const csv =
      'name,company,notes\r\n"Jane Doe","Acme, Inc.","Said ""hello"""\r\nBob,Beta,Plain';
    const parsed = parseCsv(csv);
    expect(parsed.headers).toEqual(["name", "company", "notes"]);
    expect(parsed.rows).toEqual([
      { name: "Jane Doe", company: "Acme, Inc.", notes: 'Said "hello"' },
      { name: "Bob", company: "Beta", notes: "Plain" },
    ]);
  });

  it("handles empty csv safely", () => {
    expect(parseCsv("   \n  ")).toEqual({ headers: [], rows: [] });
  });
});

describe("date and duration helpers", () => {
  it("formats local datetime input consistently", () => {
    const d = new Date(2026, 4, 9, 8, 5);
    expect(toLocalDateTimeInput(d)).toBe("2026-05-09T08:05");
    expect(toLocalDateString(d)).toBe("2026-05-09");
  });

  it("returns empty string for invalid date", () => {
    expect(toLocalDateTimeInput("not-a-date")).toBe("");
    expect(toLocalDateString("not-a-date")).toBe("");
  });

  it("formats call duration into mm:ss", () => {
    expect(formatDuration(0)).toBe("00:00");
    expect(formatDuration(65)).toBe("01:05");
    expect(formatDuration(-4)).toBe("00:00");
  });
});
