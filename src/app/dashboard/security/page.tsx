"use client";

import * as React from "react";
import Link from "next/link";
import {
  ShieldCheck,
  KeyRound,
  Database,
  Lock,
  ScrollText,
  Download,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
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
import { Select } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";

interface AuditLog {
  id: string;
  action: string;
  entity: string | null;
  entityId: string | null;
  metadata: string | null;
  ip: string | null;
  createdAt: string;
  user: { id: string; name: string | null; email: string | null } | null;
}

const PAGE_SIZE = 25;

const CONTROLS = [
  {
    icon: KeyRound,
    title: "Password hashing",
    body: "bcrypt hashes with per-user salts. Passwords are never stored or logged in plain text.",
  },
  {
    icon: Lock,
    title: "Encrypted OAuth tokens",
    body: "Gmail and Microsoft tokens are encrypted with AES-256-GCM before they touch the database.",
  },
  {
    icon: Database,
    title: "Row-level access",
    body: "Users only see their own leads and records. Admins can see the whole workspace.",
  },
  {
    icon: ScrollText,
    title: "Audit trail",
    body: "Sends, exports, consent changes, erasures, and proposal acceptance are recorded below.",
  },
];

function actionVariant(action: string) {
  if (action.includes("DELETE") || action.includes("ANONYMIZED")) return "destructive" as const;
  if (action.includes("EXPORTED")) return "warning" as const;
  if (action.includes("ACCEPTED") || action.includes("SEND")) return "success" as const;
  return "sky" as const;
}

export default function SecurityPage() {
  const { toast } = useToast();
  const [logs, setLogs] = React.useState<AuditLog[]>([]);
  const [total, setTotal] = React.useState(0);
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(PAGE_SIZE);
  const [loading, setLoading] = React.useState(true);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/audit-logs?page=${page}&pageSize=${pageSize}`);
      if (res.ok) {
        const data = await res.json();
        setLogs(data.logs || []);
        setTotal(data.total || 0);
      }
    } catch {
      toast({ type: "error", title: "Could not load audit log" });
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, toast]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const exportLogs = () => {
    const blob = new Blob([JSON.stringify(logs, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `audit-log-page-${page}.json`;
    link.click();
    URL.revokeObjectURL(url);
    toast({ type: "success", title: "Audit page exported" });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Security &amp; audit</h1>
          <p className="text-sm text-muted-foreground">
            How your CRM protects data, plus a reviewable trail of sensitive actions.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={exportLogs} disabled={logs.length === 0}>
            <Download className="h-4 w-4" /> Export page
          </Button>
          <Button variant="outline" onClick={() => void load()} disabled={loading}>
            <RefreshCw className="h-4 w-4" /> Refresh
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {CONTROLS.map((control) => {
          const Icon = control.icon;
          return (
            <Card key={control.title}>
              <CardContent className="flex gap-3 p-4">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Icon className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold">{control.title}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{control.body}</p>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card className="border-teal-200 bg-teal-50/60 dark:border-teal-900 dark:bg-teal-950/20">
        <CardContent className="flex flex-wrap items-center gap-3 p-4 text-sm">
          <ShieldCheck className="h-4 w-4 text-primary" />
          <span className="text-muted-foreground">
            Privacy requests are handled per lead: consent status, data export, anonymize, or delete.
          </span>
          <div className="ml-auto flex gap-2">
            <Button size="sm" variant="outline" asChild>
              <Link href="/dashboard/leads">Open leads</Link>
            </Button>
            <Button size="sm" variant="outline" asChild>
              <Link href="/dashboard/settings">Account settings</Link>
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <ScrollText className="h-4 w-4" /> Audit log
            </CardTitle>
            <CardDescription>
              {total} event{total === 1 ? "" : "s"} recorded. Admins see the whole workspace.
            </CardDescription>
          </div>
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            Show
            <Select
              value={String(pageSize)}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="h-9 w-24"
            >
              <option value="25">25</option>
              <option value="50">50</option>
              <option value="100">100</option>
            </Select>
          </label>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="py-12 text-center text-sm text-muted-foreground">Loading audit log...</p>
          ) : logs.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
              No audit events yet. Sending email, exporting a lead, or accepting a proposal will
              appear here.
            </p>
          ) : (
            <div className="divide-y divide-border">
              {logs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-col gap-1 py-3 text-sm sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={actionVariant(log.action)}>
                        {log.action.replace(/_/g, " ")}
                      </Badge>
                      {log.entity && (
                        <span className="text-xs text-muted-foreground">
                          {log.entity}
                          {log.entityId ? ` · ${log.entityId.slice(0, 8)}…` : ""}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {log.user ? log.user.name || log.user.email : "System"}
                      {log.ip ? ` · ${log.ip}` : ""}
                    </p>
                  </div>
                  <time className="shrink-0 text-xs text-muted-foreground">
                    {new Date(log.createdAt).toLocaleString()}
                  </time>
                </div>
              ))}
            </div>
          )}

          {totalPages > 1 && (
            <div className="mt-4 flex items-center justify-between border-t border-border pt-3">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                disabled={page <= 1}
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Previous
              </Button>
              <span className="text-xs text-muted-foreground">
                Page {page} of {totalPages}
              </span>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
                disabled={page >= totalPages}
              >
                Next <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
