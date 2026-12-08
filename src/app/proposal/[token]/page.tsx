"use client";

import * as React from "react";
import { useParams } from "next/navigation";
import { CheckCircle2, FileText, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { formatMoney, proposalStatusVariant } from "@/lib/proposal";

interface Proposal {
  id: string;
  number: string;
  title: string;
  status: string;
  currency: string;
  taxRate: number;
  notes: string | null;
  terms: string | null;
  validUntil: string | null;
  acceptedAt: string | null;
  signatureName: string | null;
  invoiceUrl: string | null;
  paymentProvider: string | null;
  items: Array<{ id: string; description: string; quantity: number; unitPrice: number; total: number }>;
  lead: { name: string; company: string | null } | null;
  user: { name: string | null; email: string | null };
}

export default function PublicProposalPage() {
  const params = useParams<{ token: string }>();
  const token = params.token;

  const [proposal, setProposal] = React.useState<Proposal | null>(null);
  const [notFound, setNotFound] = React.useState(false);
  const [expired, setExpired] = React.useState(false);
  const [signatureName, setSignatureName] = React.useState("");
  const [signatureEmail, setSignatureEmail] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState("");
  const [accepted, setAccepted] = React.useState(false);

  React.useEffect(() => {
    fetch(`/api/public/proposals/${token}`)
      .then((res) => {
        if (!res.ok) {
          setNotFound(true);
          return null;
        }
        return res.json();
      })
      .then((data) => {
        if (data?.proposal) {
          setProposal(data.proposal);
          setExpired(Boolean(data.expired));
          setAccepted(data.proposal.status === "ACCEPTED");
        }
      })
      .catch(() => setNotFound(true));
  }, [token]);

  const accept = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!signatureName.trim() || !signatureEmail.trim()) {
      setError("Enter your name and email to sign.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch(`/api/public/proposals/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ signatureName, signatureEmail }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not accept the proposal.");
        return;
      }
      setAccepted(true);
      setProposal((prev) =>
        prev
          ? {
              ...prev,
              status: "ACCEPTED",
              acceptedAt: data.proposal.acceptedAt,
              signatureName,
            }
          : prev
      );
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (notFound) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted/30 p-4">
        <Card className="w-full max-w-md text-center">
          <CardContent className="py-12">
            <p className="font-semibold">This proposal link is not valid.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!proposal) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted/30 p-4 text-sm text-muted-foreground">
        Loading proposal...
      </div>
    );
  }

  const subtotal = proposal.items.reduce((sum, item) => sum + item.total, 0);
  const tax = Math.round((subtotal * proposal.taxRate) / 100);
  const total = subtotal + tax;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-sky-50 px-4 py-10 dark:from-slate-950 dark:to-sky-950/40">
      <div className="mx-auto max-w-3xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-[oklch(60%_.118_184.704)] to-[#0084d1] text-white">
              <FileText className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm font-semibold">{proposal.user.name || "Proposal"}</p>
              <p className="text-xs text-muted-foreground">{proposal.user.email}</p>
            </div>
          </div>
          <Badge variant={proposalStatusVariant(proposal.status)}>{proposal.status}</Badge>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-xl">{proposal.title}</CardTitle>
            <CardDescription>
              {proposal.number}
              {proposal.lead ? ` · Prepared for ${proposal.lead.name}` : ""}
              {proposal.validUntil
                ? ` · Valid until ${new Date(proposal.validUntil).toLocaleDateString()}`
                : ""}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {expired && (
              <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                This proposal has passed its validity date. Contact the sender for an updated quote.
              </p>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="py-2">Description</th>
                    <th className="py-2 text-right">Qty</th>
                    <th className="py-2 text-right">Unit</th>
                    <th className="py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {proposal.items.map((item) => (
                    <tr key={item.id} className="border-b border-border/60">
                      <td className="py-2 pr-2">{item.description}</td>
                      <td className="py-2 text-right">{item.quantity}</td>
                      <td className="py-2 text-right">{formatMoney(item.unitPrice, proposal.currency)}</td>
                      <td className="py-2 text-right font-medium">
                        {formatMoney(item.total, proposal.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="ml-auto max-w-xs space-y-1 text-sm">
              <div className="flex justify-between text-muted-foreground">
                <span>Subtotal</span>
                <span>{formatMoney(subtotal, proposal.currency)}</span>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <span>Tax ({proposal.taxRate}%)</span>
                <span>{formatMoney(tax, proposal.currency)}</span>
              </div>
              <div className="flex justify-between border-t border-border pt-1 text-base font-bold">
                <span>Total</span>
                <span>{formatMoney(total, proposal.currency)}</span>
              </div>
            </div>

            {proposal.notes && (
              <div>
                <p className="text-sm font-semibold">Notes</p>
                <p className="whitespace-pre-line text-sm text-muted-foreground">{proposal.notes}</p>
              </div>
            )}
            {proposal.terms && (
              <div>
                <p className="text-sm font-semibold">Terms</p>
                <p className="whitespace-pre-line text-sm text-muted-foreground">{proposal.terms}</p>
              </div>
            )}

            {proposal.invoiceUrl && (
              <Button variant="outline" asChild>
                <a href={proposal.invoiceUrl} target="_blank" rel="noreferrer">
                  Pay with {proposal.paymentProvider || "payment link"}
                </a>
              </Button>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              {accepted ? (
                <>
                  <CheckCircle2 className="h-4 w-4 text-primary" /> Accepted
                </>
              ) : (
                <>
                  <ShieldCheck className="h-4 w-4 text-primary" /> Accept this proposal
                </>
              )}
            </CardTitle>
            <CardDescription>
              {accepted
                ? `Signed by ${proposal.signatureName || signatureName || "the client"}${
                    proposal.acceptedAt
                      ? ` on ${new Date(proposal.acceptedAt).toLocaleString()}`
                      : ""
                  }.`
                : "Typing your name acts as an electronic signature."}
            </CardDescription>
          </CardHeader>
          {!accepted && (
            <CardContent>
              <form onSubmit={accept} className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input
                    value={signatureName}
                    onChange={(e) => setSignatureName(e.target.value)}
                    placeholder="Full name"
                    required
                  />
                  <Input
                    type="email"
                    value={signatureEmail}
                    onChange={(e) => setSignatureEmail(e.target.value)}
                    placeholder="Email"
                    required
                  />
                </div>
                {error && <p className="text-sm text-destructive">{error}</p>}
                <Button type="submit" variant="gradient" disabled={submitting || expired}>
                  {submitting ? "Accepting..." : "Accept & sign"}
                </Button>
              </form>
            </CardContent>
          )}
        </Card>
      </div>
    </div>
  );
}
