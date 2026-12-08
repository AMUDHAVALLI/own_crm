import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { LeadStatusBadge } from "@/components/leads/lead-status-badge";

afterEach(() => cleanup());

describe("LeadStatusBadge", () => {
  it("renders the status label capitalized", () => {
    render(<LeadStatusBadge status="NEW" />);
    expect(screen.getByText("New")).toBeInTheDocument();
  });

  it("renders different statuses", () => {
    const statuses = [
      "NEW",
      "CONTACTED",
      "INTERESTED",
      "MEETING",
      "PROPOSAL",
      "WON",
      "LOST",
    ];
    for (const status of statuses) {
      const { getByText } = render(<LeadStatusBadge status={status} />);
      const label = status.charAt(0).toUpperCase() + status.slice(1).toLowerCase();
      expect(getByText(label)).toBeInTheDocument();
    }
  });

  it("applies variant outline and small size class", () => {
    const { getByText } = render(
      <LeadStatusBadge status="NEW" variant="outline" size="sm" />
    );
    const badge = getByText("New");
    expect(badge).toHaveClass("border");
    expect(badge).toHaveClass("text-[11px]");
  });
});
