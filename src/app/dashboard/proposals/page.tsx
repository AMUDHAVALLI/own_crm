"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  FileText,
  Plus,
  Trash2,
  Download,
  Copy,
  ExternalLink,
  IndianRupee,
  TrendingUp,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { formatMoney, proposalStatusVariant } from "@/lib/proposal";

interface ProposalItem {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

interface Proposal {
  id: string;
  number: string;
  title: string;
  status: string;
  currency: string;
  taxRate: number;
  shareToken: string;
  validUntil: string | null;
  createdAt: string;
  items: ProposalItem[];
  lead: { id: string; name: string; company: string | null } | null;
}

interface LeadOption {
  id: string;
  name: string;
  company: string | null;
}

interface DraftItem {
  description: string;
  quantity: number;
  unitPrice: number;
}

const CURRENCIES = ["INR", "USD", "EUR", "GBP", "AED", "SGD"];

export default function ProposalsPage() {
  const { toast } = useToast();
  const router = useRouter();
  const [proposals, setProposals] = React.useState<Proposal[]>([]);
  const [leads, setLeads] = React.useState<LeadOption[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [open, setOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  const [title, setTitle] = React.useState("");
  const [leadId, setLeadId] = React.useState("");
  const [currency, setCurrency] = React.useState("INR");
  const [taxRate, setTaxRate] = React.useState(18);
  const [validUntil, setValidUntil] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [terms, setTerms] = React.useState(
    "50% advance on signing, balance on delivery. Proposal valid for 30 days."
  );
  const [items, setItems] = React.useState<DraftItem[]>([
    { description: "", quantity: 1, unitPrice: 0 },
  ]);

  const load = React.useCallback(async () => {
    try {
      const res = await fetch("/api/proposals");
      if (res.ok) {
        const data = await res.json();
        setProposals(data.proposals || []);
      }
    } catch {
      toast({ type: "error", title: "Could not load proposals" });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  React.useEffect(() => {
    void load();
    fetch("/api/leads?pageSize=100")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setLeads(data?.leads || []))
      .catch(() => {});
  }, [load]);

  const openCreate = () => {
    setTitle("");
    setLeadId("");
    setCurrency("INR");
    setTaxRate(18);
    setValidUntil("");
    setNotes("");
    setTerms("50% advance on signing, balance on delivery. Proposal valid for 30 days.");
    setItems([{ description: "", quantity: 1, unitPrice: 0 }]);
    setOpen(true);
  };

  const subtotal = items.reduce(
    (sum, item) => sum + item.quantity * Math.round(item.unitPrice * 100),
    0
  );
  const tax = Math.round((subtotal * taxRate) / 100);
  const total = subtotal + tax;

  const create = async () => {
    if (!title.trim()) {
      toast({ type: "error", title: "Add a proposal title" });
      return;
    }
    const cleanItems = items.filter((item) => item.description.trim() && item.quantity > 0);
    if (cleanItems.length === 0) {
      toast({ type: "error", title: "Add at least one line item" });
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/proposals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          leadId: leadId || null,
          currency,
          taxRate,
          validUntil: validUntil ? new Date(`${validUntil}T23:59:00`).toISOString() : null,
          notes: notes || null,
          terms: terms || null,
          items: cleanItems.map((item) => ({
            description: item.description,
            quantity: item.quantity,
            unitPrice: Math.round(item.unitPrice * 100),
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ type: "error", title: "Could not create proposal", description: data.error });
        return;
      }
      toast({ type: "success", title: "Proposal created" });
      setOpen(false);
      router.push(`/dashboard/proposals/${data.id}`);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (proposal: Proposal) => {
    if (!window.confirm(`Delete proposal ${proposal.number}?`)) return;
    const res = await fetch(`/api/proposals/${proposal.id}`, { method: "DELETE" });
    if (res.ok) {
      toast({ type: "success", title: "Proposal deleted" });
      await load();
    }
  };

  const copyLink = (proposal: Proposal) => {
    void navigator.clipboard.writeText(`${window.location.origin}/proposal/${proposal.shareToken}`);
    toast({ type: "success", title: "Share link copied" });
  };

  const proposalTotal = (proposal: Proposal) => {
    const sub = proposal.items.reduce((sum, item) => sum + item.total, 0);
    return sub + Math.round((sub * proposal.taxRate) / 100);
  };

  const acceptedValue = proposals
    .filter((proposal) => proposal.status === "ACCEPTED")
    .reduce((sum, proposal) => sum + proposalTotal(proposal), 0);
  const pipelineValue = proposals
    .filter((proposal) => ["SENT", "VIEWED"].includes(proposal.status))
    .reduce((sum, proposal) => sum + proposalTotal(proposal), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Proposals</h1>
          <p className="text-sm text-muted-foreground">
            Build line-item proposals, export PDFs, and share a link with e-signature acceptance.
          </p>
        </div>
        <Button variant="gradient" onClick={openCreate}>
          <Plus className="h-4 w-4" />
          New proposal
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Proposals" value={String(proposals.length)} icon={FileText} />
        <StatCard
          label="Sent pipeline"
          value={formatMoney(pipelineValue, proposals[0]?.currency || "INR")}
          icon={TrendingUp}
        />
        <StatCard
          label="Accepted value"
          value={formatMoney(acceptedValue, proposals[0]?.currency || "INR")}
          icon={IndianRupee}
        />
      </div>

      {loading ? (
        <p className="py-12 text-center text-sm text-muted-foreground">Loading proposals...</p>
      ) : proposals.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
            <div className="rounded-2xl bg-primary/10 p-3 text-primary">
              <FileText className="h-6 w-6" />
            </div>
            <p className="font-semibold">No proposals yet</p>
            <p className="max-w-md text-sm text-muted-foreground">
              Create a proposal, download the PDF, and share a secure link. Acceptance updates the
              lead to Won automatically.
            </p>
            <Button variant="gradient" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Create a proposal
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3">
          {proposals.map((proposal) => (
            <Card key={proposal.id}>
              <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/dashboard/proposals/${proposal.id}`}
                      className="truncate font-semibold hover:underline"
                    >
                      {proposal.title}
                    </Link>
                    <Badge variant={proposalStatusVariant(proposal.status)}>{proposal.status}</Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {proposal.number}
                    {proposal.lead ? ` · ${proposal.lead.name}` : ""}
                    {proposal.validUntil
                      ? ` · valid until ${new Date(proposal.validUntil).toLocaleDateString()}`
                      : ""}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold">
                    {formatMoney(proposalTotal(proposal), proposal.currency)}
                  </span>
                  <Button size="sm" variant="outline" onClick={() => copyLink(proposal)}>
                    <Copy className="h-3.5 w-3.5" /> Link
                  </Button>
                  <Button size="sm" variant="outline" asChild>
                    <a href={`/api/proposals/${proposal.id}/pdf`} target="_blank" rel="noreferrer">
                      <Download className="h-3.5 w-3.5" /> PDF
                    </a>
                  </Button>
                  <Button size="sm" variant="ghost" asChild>
                    <Link href={`/dashboard/proposals/${proposal.id}`}>
                      Open <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                  </Button>
                  <Button size="icon" variant="ghost" onClick={() => remove(proposal)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="New proposal"
        description="Line item prices are entered in whole currency units; totals are calculated automatically."
        maxWidthClass="max-w-3xl"
      >
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-sm">
              <span className="text-muted-foreground">Title</span>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Website redesign proposal" />
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-muted-foreground">Lead</span>
              <Select value={leadId} onChange={(e) => setLeadId(e.target.value)}>
                <option value="">No lead</option>
                {leads.map((lead) => (
                  <option key={lead.id} value={lead.id}>
                    {lead.name}
                    {lead.company ? ` — ${lead.company}` : ""}
                  </option>
                ))}
              </Select>
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-muted-foreground">Currency</span>
              <Select value={currency} onChange={(e) => setCurrency(e.target.value)}>
                {CURRENCIES.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </Select>
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-muted-foreground">Tax rate (%)</span>
              <Input
                type="number"
                min={0}
                max={100}
                value={taxRate}
                onChange={(e) => setTaxRate(Number(e.target.value))}
              />
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-muted-foreground">Valid until</span>
              <Input type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
            </label>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold">Line items</p>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setItems((prev) => [...prev, { description: "", quantity: 1, unitPrice: 0 }])
                }
              >
                <Plus className="h-3.5 w-3.5" /> Add item
              </Button>
            </div>
            {items.map((item, index) => (
              <div key={index} className="flex flex-col gap-2 rounded-lg border border-border p-2 sm:flex-row sm:items-center">
                <Input
                  value={item.description}
                  onChange={(e) =>
                    setItems((prev) =>
                      prev.map((row, i) => (i === index ? { ...row, description: e.target.value } : row))
                    )
                  }
                  placeholder="Description"
                  className="h-9 flex-1"
                />
                <Input
                  type="number"
                  min={1}
                  value={item.quantity}
                  onChange={(e) =>
                    setItems((prev) =>
                      prev.map((row, i) =>
                        i === index ? { ...row, quantity: Number(e.target.value) } : row
                      )
                    )
                  }
                  className="h-9 w-20"
                />
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  value={item.unitPrice}
                  onChange={(e) =>
                    setItems((prev) =>
                      prev.map((row, i) =>
                        i === index ? { ...row, unitPrice: Number(e.target.value) } : row
                      )
                    )
                  }
                  className="h-9 w-28"
                  placeholder="Unit price"
                />
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => setItems((prev) => prev.filter((_, i) => i !== index))}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-sm">
              <span className="text-muted-foreground">Notes</span>
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} className="min-h-[80px]" />
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-muted-foreground">Terms</span>
              <Textarea value={terms} onChange={(e) => setTerms(e.target.value)} className="min-h-[80px]" />
            </label>
          </div>

          <div className="flex items-center justify-between rounded-xl bg-muted/40 p-3 text-sm">
            <span className="text-muted-foreground">
              Subtotal {formatMoney(subtotal, currency)} · Tax {formatMoney(tax, currency)}
            </span>
            <span className="text-base font-bold">Total {formatMoney(total, currency)}</span>
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button variant="gradient" onClick={create} disabled={saving}>
              {saving ? "Creating..." : "Create proposal"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function StatCard({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon: React.ElementType;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">{label}</CardTitle>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </CardHeader>
      <CardContent>
        <p className="text-xl font-bold">{value}</p>
      </CardContent>
    </Card>
  );
}
