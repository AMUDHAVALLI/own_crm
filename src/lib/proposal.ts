export interface ProposalItemInput {
  description: string;
  quantity: number;
  unitPrice: number;
}

export interface ProposalTotals {
  subtotal: number;
  tax: number;
  total: number;
}

/** All amounts are stored in the smallest currency unit (for example paise). */
export function computeTotals(
  items: ProposalItemInput[],
  taxRate: number
): ProposalTotals {
  const subtotal = items.reduce(
    (sum, item) => sum + Math.max(0, item.quantity) * Math.max(0, item.unitPrice),
    0
  );
  const tax = Math.round((subtotal * Math.max(0, taxRate)) / 100);
  return { subtotal, tax, total: subtotal + tax };
}

export function formatMoney(amount: number, currency = "INR"): string {
  return `${currency} ${(amount / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function proposalNumber(): string {
  const now = new Date();
  const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}`;
  const random = Math.random().toString(36).slice(2, 7).toUpperCase();
  return `PROP-${stamp}-${random}`;
}

export function proposalStatusVariant(
  status: string
): "default" | "sky" | "secondary" | "success" | "warning" | "destructive" | "outline" {
  switch (status) {
    case "ACCEPTED":
      return "success";
    case "SENT":
    case "VIEWED":
      return "sky";
    case "DECLINED":
      return "destructive";
    case "EXPIRED":
      return "warning";
    case "DRAFT":
    default:
      return "secondary";
  }
}
