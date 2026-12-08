"use client";

import * as React from "react";
import Link from "next/link";
import {
  Sparkles,
  Search,
  Target,
  ArrowRight,
  Check,
  X,
  Brain,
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
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

interface NextLead {
  id: string;
  name: string;
  company: string | null;
  status: string;
  priority: string | null;
  email: string | null;
  score: number;
  reasons: string[];
  nextStep: string;
}

interface SearchLead {
  id: string;
  name: string;
  company: string | null;
  status: string;
  priority: string | null;
  score: number;
}

interface Generation {
  id: string;
  kind: string;
  output: string;
  prompt: string;
  approvedAt: string | null;
  sentAt: string | null;
  createdAt: string;
  lead: { id: string; name: string } | null;
}

const KIND_LABELS: Record<string, string> = {
  CALL_SUMMARY: "Call summary",
  EMAIL_DRAFT: "Email draft",
  MEETING_BRIEF: "Meeting brief",
  REPLY_SUGGESTION: "Reply suggestion",
  SEARCH: "Search",
  SCORE: "Score",
};

export default function AiAssistantPage() {
  const { toast } = useToast();
  const [nextLeads, setNextLeads] = React.useState<NextLead[]>([]);
  const [generations, setGenerations] = React.useState<Generation[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [query, setQuery] = React.useState("");
  const [searching, setSearching] = React.useState(false);
  const [searchResult, setSearchResult] = React.useState<{
    explanation: string;
    usedAI: boolean;
    leads: SearchLead[];
    count: number;
  } | null>(null);

  const load = React.useCallback(async () => {
    try {
      const [nextRes, generationsRes] = await Promise.all([
        fetch("/api/leads/next-best?take=12"),
        fetch("/api/ai/generations"),
      ]);
      if (nextRes.ok) {
        const data = await nextRes.json();
        setNextLeads(data.leads || []);
      }
      if (generationsRes.ok) {
        const data = await generationsRes.json();
        setGenerations(data.generations || []);
      }
    } catch {
      toast({ type: "error", title: "Could not load assistant data" });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const runSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim().length < 2) return;
    setSearching(true);
    try {
      const res = await fetch("/api/ai/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ type: "error", title: "Search failed", description: data.error });
        return;
      }
      setSearchResult(data);
      await load();
    } catch {
      toast({ type: "error", title: "Network error" });
    } finally {
      setSearching(false);
    }
  };

  const updateGeneration = async (generation: Generation, action: "approve" | "dismiss") => {
    const res = await fetch("/api/ai/generations", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: generation.id, action }),
    });
    if (res.ok) {
      toast({
        type: "success",
        title: action === "approve" ? "Approved" : "Dismissed",
      });
      await load();
    } else {
      toast({ type: "error", title: "Could not update" });
    }
  };

  const parseOutput = (generation: Generation) => {
    try {
      const parsed = JSON.parse(generation.output);
      return JSON.stringify(parsed, null, 2);
    } catch {
      return generation.output;
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">AI assistant</h1>
        <p className="text-sm text-muted-foreground">
          Prioritise who to call next, search in plain English, and review every AI output before it
          is used.
        </p>
      </div>

      <Card className="border-teal-200 bg-teal-50/60 dark:border-teal-900 dark:bg-teal-950/20">
        <CardContent className="flex items-start gap-3 p-4 text-sm">
          <Brain className="mt-0.5 h-4 w-4 text-primary" />
          <p className="text-muted-foreground">
            AI suggestions never send email or change a lead on their own. Every generation is
            logged, and you approve or dismiss it here. Without an API key, deterministic helpers
            still prioritise and search your pipeline.
          </p>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Search className="h-4 w-4" /> Natural-language search
            </CardTitle>
            <CardDescription>
              Try “interested leads in Mumbai with no contact in 14 days”.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={runSearch} className="flex gap-2">
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Who should I follow up with this week?"
              />
              <Button type="submit" variant="gradient" disabled={searching || query.trim().length < 2}>
                {searching ? "Searching..." : "Search"}
              </Button>
            </form>
            {searchResult && (
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">
                  {searchResult.explanation}
                  {searchResult.usedAI ? " · AI interpreted" : " · rule-based"}
                </p>
                <p className="text-sm font-medium">{searchResult.count} matching leads</p>
                <div className="max-h-64 space-y-1 overflow-y-auto">
                  {searchResult.leads.map((lead) => (
                    <Link
                      key={lead.id}
                      href={`/dashboard/leads/${lead.id}`}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-sm hover:bg-muted"
                    >
                      <span className="min-w-0 truncate">
                        {lead.name}
                        {lead.company ? ` · ${lead.company}` : ""}
                      </span>
                      <Badge variant="outline">{lead.status}</Badge>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Target className="h-4 w-4" /> Who to call next
            </CardTitle>
            <CardDescription>
              Ranked by stage, priority, engagement, and time since last contact.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <p className="text-sm text-muted-foreground">Scoring pipeline...</p>
            ) : nextLeads.length === 0 ? (
              <p className="text-sm text-muted-foreground">Add leads to see prioritisation.</p>
            ) : (
              <div className="space-y-2">
                {nextLeads.map((lead) => (
                  <div
                    key={lead.id}
                    className="rounded-xl border border-border p-3 transition-colors hover:bg-muted/40"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <Link
                          href={`/dashboard/leads/${lead.id}`}
                          className="truncate font-medium hover:underline"
                        >
                          {lead.name}
                        </Link>
                        <p className="truncate text-xs text-muted-foreground">
                          {lead.company || "—"} · {lead.status}
                        </p>
                      </div>
                      <div
                        className={cn(
                          "flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                          lead.score >= 70
                            ? "bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300"
                            : lead.score >= 40
                            ? "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300"
                            : "bg-muted text-muted-foreground"
                        )}
                      >
                        {lead.score}
                      </div>
                    </div>
                    <p className="mt-1 flex items-start gap-1 text-xs text-muted-foreground">
                      <TrendingUp className="mt-0.5 h-3 w-3 shrink-0" />
                      {lead.nextStep}
                    </p>
                    {lead.reasons.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {lead.reasons.slice(0, 3).map((reason) => (
                          <Badge key={reason} variant="outline" className="font-normal">
                            {reason}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Sparkles className="h-4 w-4" /> AI content log
          </CardTitle>
          <CardDescription>
            Every generation is stored for review and audit. Approved content can be sent from the
            composer.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {generations.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No AI content yet. Draft an email or summarise a call from a lead page.
            </p>
          ) : (
            <div className="space-y-2">
              {generations.map((generation) => (
                <div key={generation.id} className="rounded-xl border border-border p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="sky">{KIND_LABELS[generation.kind] || generation.kind}</Badge>
                    {generation.lead && (
                      <Link
                        href={`/dashboard/leads/${generation.lead.id}`}
                        className="text-sm font-medium hover:underline"
                      >
                        {generation.lead.name}
                      </Link>
                    )}
                    <span className="text-xs text-muted-foreground">
                      {new Date(generation.createdAt).toLocaleString()}
                    </span>
                    {generation.approvedAt ? (
                      <Badge variant="success">
                        <Check className="mr-1 h-3 w-3" /> Approved
                      </Badge>
                    ) : (
                      <Badge variant="warning">Awaiting review</Badge>
                    )}
                    <div className="ml-auto flex gap-1">
                      {!generation.approvedAt && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => updateGeneration(generation, "approve")}
                        >
                          <Check className="h-3.5 w-3.5" /> Approve
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => updateGeneration(generation, "dismiss")}
                      >
                        <X className="h-3.5 w-3.5" /> Dismiss
                      </Button>
                    </div>
                  </div>
                  <pre className="mt-2 max-h-40 overflow-y-auto whitespace-pre-wrap rounded-lg bg-muted/40 p-2 text-xs text-muted-foreground">
                    {parseOutput(generation)}
                  </pre>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="flex flex-wrap gap-2">
        <Button variant="outline" asChild>
          <Link href="/dashboard/emails">
            Compose with AI <ArrowRight className="h-4 w-4" />
          </Link>
        </Button>
        <Button variant="outline" asChild>
          <Link href="/dashboard/automations">Build a rule</Link>
        </Button>
      </div>
    </div>
  );
}
