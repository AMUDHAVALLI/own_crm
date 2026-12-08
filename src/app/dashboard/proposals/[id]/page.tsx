"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Download,
  Copy,
  Send,
  Trash2,
  Plus,
  Save,
  FolderKanban,
  ExternalLink,
  CreditCard,
  CheckCircle2,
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
import { useToast } from "@/components/ui/toast";
import { formatMoney, proposalStatusVariant } from "@/lib/proposal";

interface Item {
  id?: string;
  description: string;
  quantity: number;
  unitPrice: number; // major units in the editor
}

interface Proposal {
  id: string;
  number: string;
  title: string;
  status: string;
  currency: string;
  taxRate: number;
  notes: string | null;
  terms: string | null;
  shareToken: string;
  validUntil: string | null;
  sentAt: string | null;
  viewedAt: string | null;
  acceptedAt: string | null;
  signatureName: string | null;
  signatureEmail: string | null;
  invoiceUrl: string | null;
  paymentProvider: string | null;
  createdAt: string;
  items: Array<{ id: string; description: string; quantity: number; unitPrice: number; total: number }>;
  lead: { id: string; name: string; company: string | null; email: string | null } | null;
  projects: Array<{ id: string; name: string; status: string }>;
}

const STATUSES = ["DRAFT", "SENT", "VIEWED", "ACCEPTED", "DECLINED", "EXPIRED"];
const CURRENCIES = ["INR", "USD", "EUR", "GBP", "AED", "SGD"];

export default function ProposalBuilderPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { toast } = useToast();
  const id = params.id;

  const [proposal, setProposal] = React.useState<Proposal | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [title, setTitle] = React.useState("");
  const [status, setStatus] = React.useState("DRAFT");
  const [currency, setCurrency] = React.useState("INR");
  const [taxRate, setTaxRate] = React.useState(0);
  const [notes, setNotes] = React.useState("");
  const [terms, setTerms] = React.useState("");
  const [validUntil, setValidUntil] = React.useState("");
  const [invoiceUrl, setInvoiceUrl] = React.useState("");
  const [paymentProvider, setPaymentProvider] = React.useState("");
  const [items, setItems] = React.useState<Item[]>([]);
  const [creatingProject, setCreatingProject] = React.useState(false);

  const load = React.useCallback(async () => {
    try {
      const res = await fetch(`/api/proposals/${id}`);
      if (!res.ok) {
        setLoading(false);
        return;
      }
      const data: Proposal = await res.json();
      setProposal(data);
      setTitle(data.title);
      setStatus(data.status);
      setCurrency(data.currency);
      setTaxRate(data.taxRate);
      setNotes(data.notes || "");
      setTerms(data.terms || "");
      setValidUntil(data.validUntil ? data.validUntil.slice(0, 10) : "");
      setInvoiceUrl(data.invoiceUrl || "");
      setPaymentProvider(data.paymentProvider || "");
      setItems(
        data.items.map((item) => ({
          id: item.id,
          description: item.description,
          quantity: item.quantity,
          unitPrice: item.unitPrice / 100,
        }))
      );
    } catch {
      toast({ type: "error", title: "Could not load proposal" });
    } finally {
      setLoading(false);
    }
  }, [id, toast]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const subtotal = items.reduce(
    (sum, item) => sum + item.quantity * Math.round((item.unitPrice || 0) * 100),
    0
  );
  const tax = Math.round((subtotal * taxRate) / 100);
  const total = subtotal + tax;

  const save = async (nextStatus?: string) => {
    setSaving(true);
    try {
      const res = await fetch(`/api/proposals/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          status: nextStatus || status,
          currency,
          taxRate,
          notes: notes || null,
          terms: terms || null,
          validUntil: validUntil ? new Date(`${validUntil}T23:59:00`).toISOString() : null,
          invoiceUrl: invoiceUrl || null,
          paymentProvider: paymentProvider || null,
          items: items
            .filter((item) => item.description.trim() && item.quantity > 0)
            .map((item) => ({
              description: item.description,
              quantity: item.quantity,
              unitPrice: Math.round(item.unitPrice * 100),
            })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ type: "error", title: "Could not save", description: data.error });
        return;
      }
      toast({ type: "success", title: nextStatus === "SENT" ? "Marked as sent" : "Proposal saved" });
      await load();
    } finally {
      setSaving(false);
    }
  };

  const copyLink = () => {
    if (!proposal) return;
    void navigator.clipboard.writeText(`${window.location.origin}/proposal/${proposal.shareToken}`);
    toast({ type: "success", title: "Share link copied" });
  };

  const remove = async () => {
    if (!proposal) return;
    if (!window.confirm(`Delete proposal ${proposal.number}?`)) return;
    const res = await fetch(`/api/proposals/${id}`, { method: "DELETE" });
    if (res.ok) {
      toast({ type: "success", title: "Proposal deleted" });
      router.push("/dashboard/proposals");
    }
  };

  const createProject = async () => {
    if (!proposal) return;
    setCreatingProject(true);
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          proposalId: proposal.id,
          leadId: proposal.lead?.id || null,
          name: `${proposal.title} — delivery`,
          status: "PLANNING",
          milestones: [
            { title: "Kick-off & requirements", status: "PENDING" },
            { title: "Delivery", status: "PENDING" },
            { title: "Review & handover", status: "PENDING" },
          ],
          tasks: proposal.items.map((item, index) => ({
            title: `Deliver: ${item.description}`,
            priority: "HIGH",
            status: "TODO",
            milestoneIndex: 1,
            dueDate: new Date(Date.now() + (7 + index * 3) * 86_400_000).toISOString(),
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ type: "error", title: "Could not create project", description: data.error });
        return;
      }
      toast({ type: "success", title: "Project created" });
      router.push(`/dashboard/projects/${data.id}`);
    } finally {
      setCreatingProject(false);
    }
  };

  if (loading) {
    return <p className="py-16 text-center text-sm text-muted-foreground">Loading proposal...</p>;
  }

  if (!proposal) {
    return (
      <div className="py-16 text-center">
        <p className="text-sm text-muted-foreground">Proposal not found.</p>
        <Button variant="outline" asChild className="mt-4">
          <Link href="/dashboard/proposals">Back to proposals</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-start gap-3">
          <Button variant="ghost" size="icon" asChild>
            <Link href="/dashboard/proposals">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight">{proposal.title}</h1>
              <Badge variant={proposalStatusVariant(proposal.status)}>{proposal.status}</Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              {proposal.number}
              {proposal.lead
                ? ` · ${proposal.lead.name}${proposal.lead.company ? ` (${proposal.lead.company})` : ""}`
                : ""}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={copyLink}>
            <Copy className="h-3.5 w-3.5" /> Share link
          </Button>
          <Button size="sm" variant="outline" asChild>
            <a href={`/api/proposals/${proposal.id}/pdf`} target="_blank" rel="noreferrer">
              <Download className="h-3.5 w-3.5" /> PDF
            </a>
          </Button>
          <Button size="sm" variant="outline" asChild>
            <a
              href={`/proposal/${proposal.shareToken}`}
              target="_blank"
              rel="noreferrer"
            >
              <ExternalLink className="h-3.5 w-3.5" /> Preview
            </a>
          </Button>
          <Button size="sm" variant="gradient" onClick={() => save()}>
            <Save className="h-3.5 w-3.5" /> {saving ? "Saving..." : "Save"}
          </Button>
        </div>
      </div>

      {proposal.acceptedAt && (
        <Card className="border-teal-300 bg-teal-50/60 dark:border-teal-900 dark:bg-teal-950/20">
          <CardContent className="flex flex-wrap items-center gap-2 p-4 text-sm">
            <CheckCircle2 className="h-4 w-4 text-primary" />
            <span>
              Accepted by <strong>{proposal.signatureName}</strong> ({proposal.signatureEmail}) on{" "}
              {new Date(proposal.acceptedAt).toLocaleString()}.
            </span>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <label className="space-y-1 text-sm">
                <span className="text-muted-foreground">Title</span>
                <Input value={title} onChange={(e) => setTitle(e.target.value)} />
              </label>
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="space-y-1 text-sm">
                  <span className="text-muted-foreground">Status</span>
                  <Select value={status} onChange={(e) => setStatus(e.target.value)}>
                    {STATUSES.map((value) => (
                      <option key={value} value={value}>
                        {value}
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
                  <span className="text-muted-foreground">Tax %</span>
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    value={taxRate}
                    onChange={(e) => setTaxRate(Number(e.target.value))}
                  />
                </label>
              </div>
              <label className="space-y-1 text-sm sm:w-56">
                <span className="text-muted-foreground">Valid until</span>
                <Input type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
              </label>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <CardTitle className="text-base">Line items</CardTitle>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setItems((prev) => [...prev, { description: "", quantity: 1, unitPrice: 0 }])
                }
              >
                <Plus className="h-3.5 w-3.5" /> Add item
              </Button>
            </CardHeader>
            <CardContent className="space-y-2">
              {items.map((item, index) => (
                <div
                  key={index}
                  className="flex flex-col gap-2 rounded-lg border border-border p-2 sm:flex-row sm:items-center"
                >
                  <Input
                    value={item.description}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((row, i) =>
                          i === index ? { ...row, description: e.target.value } : row
                        )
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
                  />
                  <span className="w-32 text-right text-sm font-medium">
                    {formatMoney(item.quantity * Math.round(item.unitPrice * 100), currency)}
                  </span>
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => setItems((prev) => prev.filter((_, i) => i !== index))}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
              <div className="space-y-1 border-t border-border pt-3 text-sm">
                <div className="flex justify-between text-muted-foreground">
                  <span>Subtotal</span>
                  <span>{formatMoney(subtotal, currency)}</span>
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <span>Tax ({taxRate}%)</span>
                  <span>{formatMoney(tax, currency)}</span>
                </div>
                <div className="flex justify-between text-base font-bold">
                  <span>Total</span>
                  <span>{formatMoney(total, currency)}</span>
                </div>
              </div>
            </CardContent>
          </Card>

          <div className="grid gap-6 sm:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Notes</CardTitle>
              </CardHeader>
              <CardContent>
                <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} className="min-h-[120px]" />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Terms</CardTitle>
              </CardHeader>
              <CardContent>
                <Textarea value={terms} onChange={(e) => setTerms(e.target.value)} className="min-h-[120px]" />
              </CardContent>
            </Card>
          </div>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Send & sign</CardTitle>
              <CardDescription>Sharing the link tracks views and acceptance.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex items-center justify-between rounded-lg border border-border p-2">
                <span className="text-muted-foreground">Sent</span>
                <span>{proposal.sentAt ? new Date(proposal.sentAt).toLocaleString() : "Not sent"}</span>
              </div>
              <div className="flex items-center justify-between rounded-lg border border-border p-2">
                <span className="text-muted-foreground">Viewed</span>
                <span>{proposal.viewedAt ? new Date(proposal.viewedAt).toLocaleString() : "—"}</span>
              </div>
              <Button
                variant="gradient"
                className="w-full"
                onClick={() => save("SENT")}
                disabled={saving || proposal.status === "ACCEPTED"}
              >
                <Send className="h-4 w-4" />
                {proposal.status === "DRAFT" ? "Mark as sent" : "Resend / re-share"}
              </Button>
              <Button variant="outline" className="w-full" onClick={copyLink}>
                <Copy className="h-4 w-4" /> Copy public link
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <CreditCard className="h-4 w-4" /> Payment
              </CardTitle>
              <CardDescription>Attach a Stripe or Razorpay payment link.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Select value={paymentProvider} onChange={(e) => setPaymentProvider(e.target.value)}>
                <option value="">No payment link</option>
                <option value="STRIPE">Stripe</option>
                <option value="RAZORPAY">Razorpay</option>
                <option value="MANUAL">Manual / bank transfer</option>
              </Select>
              <Input
                value={invoiceUrl}
                onChange={(e) => setInvoiceUrl(e.target.value)}
                placeholder="https://buy.stripe.com/... or Razorpay link"
              />
              {proposal.invoiceUrl && (
                <Button variant="outline" className="w-full" asChild>
                  <a href={proposal.invoiceUrl} target="_blank" rel="noreferrer">
                    Open payment link <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </Button>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <FolderKanban className="h-4 w-4" /> Delivery
              </CardTitle>
              <CardDescription>Turn the accepted scope into a project.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {proposal.projects.length > 0 ? (
                proposal.projects.map((project) => (
                  <Button key={project.id} variant="outline" className="w-full justify-start" asChild>
                    <Link href={`/dashboard/projects/${project.id}`}>
                      {project.name} · {project.status}
                    </Link>
                  </Button>
                ))
              ) : (
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={createProject}
                  disabled={creatingProject}
                >
                  <FolderKanban className="h-4 w-4" />
                  {creatingProject ? "Creating..." : "Create project from proposal"}
                </Button>
              )}
              {proposal.lead && (
                <Button variant="ghost" className="w-full" asChild>
                  <Link href={`/dashboard/leads/${proposal.lead.id}`}>Open lead</Link>
                </Button>
              )}
              <Button variant="ghost" className="w-full text-destructive" onClick={remove}>
                <Trash2 className="h-4 w-4" /> Delete proposal
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
