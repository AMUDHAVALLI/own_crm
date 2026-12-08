"use client";

import * as React from "react";
import {
  Mail,
  Calendar,
  RefreshCw,
  Link2,
  CheckCircle2,
  AlertCircle,
  Copy,
  Trash2,
  ExternalLink,
  Clock,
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
import { Input, Select } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

interface IntegrationAccount {
  id: string;
  provider: string;
  accountEmail: string | null;
  syncEnabled: boolean;
  lastSyncedAt: string | null;
  expiresAt: string | null;
}

interface Features {
  google: boolean;
  microsoft: boolean;
  smtp: boolean;
  tracking: boolean;
  ai: boolean;
  stripe: boolean;
  razorpay: boolean;
}

interface AvailabilityWindow {
  day: number;
  start: string;
  end: string;
}

interface SchedulingLink {
  id: string;
  slug: string;
  title: string;
  durationMinutes: number;
  bufferMinutes: number;
  timezone: string;
  availability: string;
  isActive: boolean;
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const TIMEZONES = [
  "Asia/Kolkata",
  "Asia/Dubai",
  "Asia/Singapore",
  "Europe/London",
  "Europe/Berlin",
  "America/New_York",
  "America/Chicago",
  "America/Los_Angeles",
  "Australia/Sydney",
];

function parseAvailability(value: string | undefined): AvailabilityWindow[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function IntegrationsPage() {
  const { toast } = useToast();
  const [accounts, setAccounts] = React.useState<IntegrationAccount[]>([]);
  const [features, setFeatures] = React.useState<Features | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [syncing, setSyncing] = React.useState(false);

  const [link, setLink] = React.useState<SchedulingLink | null>(null);
  const [availability, setAvailability] = React.useState<AvailabilityWindow[]>([]);
  const [savingLink, setSavingLink] = React.useState(false);
  const [title, setTitle] = React.useState("Book a call");
  const [duration, setDuration] = React.useState(30);
  const [buffer, setBuffer] = React.useState(10);
  const [timezone, setTimezone] = React.useState("Asia/Kolkata");
  const [isActive, setIsActive] = React.useState(true);

  const load = React.useCallback(async () => {
    try {
      const [integrationsRes, schedulingRes] = await Promise.all([
        fetch("/api/integrations"),
        fetch("/api/scheduling"),
      ]);
      if (integrationsRes.ok) {
        const data = await integrationsRes.json();
        setAccounts(data.accounts || []);
        setFeatures(data.features || null);
      }
      if (schedulingRes.ok) {
        const data = await schedulingRes.json();
        setLink(data.link || null);
        const windows: AvailabilityWindow[] = data.link
          ? parseAvailability(data.link.availability)
          : data.defaultAvailability || [];
        setAvailability(windows);
        if (data.link) {
          setTitle(data.link.title);
          setDuration(data.link.durationMinutes);
          setBuffer(data.link.bufferMinutes);
          setTimezone(data.link.timezone);
          setIsActive(data.link.isActive);
        }
      }
    } catch {
      toast({ type: "error", title: "Could not load integrations" });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const handleSync = async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/integrations/sync", { method: "POST" });
      const data = await res.json();
      if (res.ok) {
        toast({
          type: "success",
          title: "Mailbox synced",
          description: `${data.emails || 0} emails and ${data.events || 0} events imported.`,
        });
        if (data.errors?.length) {
          toast({ type: "error", title: "Some accounts failed", description: data.errors[0] });
        }
        await load();
      } else {
        toast({ type: "error", title: "Sync failed", description: data.error });
      }
    } catch {
      toast({ type: "error", title: "Network error" });
    } finally {
      setSyncing(false);
    }
  };

  const toggleSync = async (account: IntegrationAccount) => {
    const res = await fetch(`/api/integrations/${account.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ syncEnabled: !account.syncEnabled }),
    });
    if (res.ok) {
      setAccounts((prev) =>
        prev.map((item) =>
          item.id === account.id ? { ...item, syncEnabled: !item.syncEnabled } : item
        )
      );
    } else {
      toast({ type: "error", title: "Could not update sync" });
    }
  };

  const disconnect = async (account: IntegrationAccount) => {
    if (!window.confirm(`Disconnect ${account.provider} (${account.accountEmail})?`)) return;
    const res = await fetch(`/api/integrations/${account.id}`, { method: "DELETE" });
    if (res.ok) {
      toast({ type: "success", title: "Disconnected" });
      await load();
    } else {
      toast({ type: "error", title: "Could not disconnect" });
    }
  };

  const toggleDay = (day: number, enabled: boolean) => {
    setAvailability((prev) => {
      const without = prev.filter((window) => window.day !== day);
      return enabled ? [...without, { day, start: "09:00", end: "18:00" }] : without;
    });
  };

  const setWindowTime = (day: number, key: "start" | "end", value: string) => {
    setAvailability((prev) =>
      prev.map((window) => (window.day === day ? { ...window, [key]: value } : window))
    );
  };

  const saveLink = async () => {
    setSavingLink(true);
    try {
      const res = await fetch("/api/scheduling", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          durationMinutes: duration,
          bufferMinutes: buffer,
          timezone,
          availability: availability.sort((a, b) => a.day - b.day),
          isActive,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setLink(data.link);
        toast({ type: "success", title: "Scheduling link saved" });
      } else {
        toast({ type: "error", title: "Could not save link", description: data.error });
      }
    } catch {
      toast({ type: "error", title: "Network error" });
    } finally {
      setSavingLink(false);
    }
  };

  const copyLink = (slug: string) => {
    const url = `${window.location.origin}/book/${slug}`;
    void navigator.clipboard.writeText(url);
    toast({ type: "success", title: "Link copied", description: url });
  };

  const google = accounts.find((account) => account.provider === "GOOGLE");
  const microsoft = accounts.find((account) => account.provider === "MICROSOFT");
  const connectedCount = accounts.length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Integrations</h1>
          <p className="text-sm text-muted-foreground">
            Connect email and calendar, sync conversations to leads, and share a booking link.
          </p>
        </div>
        <Button variant="sky" onClick={handleSync} disabled={syncing || connectedCount === 0}>
          <RefreshCw className={cn("h-4 w-4", syncing && "animate-spin")} />
          {syncing ? "Syncing..." : "Sync now"}
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <ProviderCard
          provider="Google"
          description="Gmail and Google Calendar two-way sync, plus meeting links."
          connected={google}
          available={features?.google ?? false}
          envKey="GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET"
          onConnect={() => {
            window.location.href = "/api/integrations/connect/google";
          }}
          onToggle={() => google && toggleSync(google)}
          onDisconnect={() => google && disconnect(google)}
          icon={<Mail className="h-5 w-5" />}
        />
        <ProviderCard
          provider="Microsoft"
          description="Outlook mail and Microsoft 365 calendar with Teams meetings."
          connected={microsoft}
          available={features?.microsoft ?? false}
          envKey="MICROSOFT_CLIENT_ID / MICROSOFT_CLIENT_SECRET"
          onConnect={() => {
            window.location.href = "/api/integrations/connect/microsoft";
          }}
          onToggle={() => microsoft && toggleSync(microsoft)}
          onDisconnect={() => microsoft && disconnect(microsoft)}
          icon={<Calendar className="h-5 w-5" />}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <CheckCircle2 className="h-4 w-4 text-primary" />
            What syncs automatically
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 text-sm text-muted-foreground sm:grid-cols-2">
          <p>• Sent and received email on the lead timeline</p>
          <p>• Meeting events linked to matching leads</p>
          <p>• Reply detection stops sequences and fires rules</p>
          <p>• Open and click tracking on CRM-sent email</p>
        </CardContent>
      </Card>

      {loading ? null : (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Link2 className="h-4 w-4 text-[#0084d1]" />
              Scheduling link
            </CardTitle>
            <CardDescription>
              Share one link; leads pick an open slot and the meeting is created on your calendar.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {link ? (
              <div className="flex flex-col gap-2 rounded-xl border border-border bg-muted/40 p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2 text-sm">
                  <Clock className="h-4 w-4 text-muted-foreground" />
                  <span className="font-mono text-xs sm:text-sm">
                    {typeof window !== "undefined"
                      ? `${window.location.origin}/book/${link.slug}`
                      : `/book/${link.slug}`}
                  </span>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => copyLink(link.slug)}>
                    <Copy className="h-3.5 w-3.5" />
                    Copy
                  </Button>
                  <Button size="sm" variant="ghost" asChild>
                    <a href={`/book/${link.slug}`} target="_blank" rel="noreferrer">
                      <ExternalLink className="h-3.5 w-3.5" />
                      Preview
                    </a>
                  </Button>
                </div>
              </div>
            ) : (
              <p className="rounded-xl border border-dashed border-border p-3 text-sm text-muted-foreground">
                Save the settings below to generate your public booking link.
              </p>
            )}

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <label className="space-y-1 text-sm">
                <span className="text-muted-foreground">Title</span>
                <Input value={title} onChange={(e) => setTitle(e.target.value)} />
              </label>
              <label className="space-y-1 text-sm">
                <span className="text-muted-foreground">Duration</span>
                <Select
                  value={duration}
                  onChange={(e) => setDuration(Number(e.target.value))}
                >
                  {[15, 20, 30, 45, 60].map((value) => (
                    <option key={value} value={value}>
                      {value} minutes
                    </option>
                  ))}
                </Select>
              </label>
              <label className="space-y-1 text-sm">
                <span className="text-muted-foreground">Buffer</span>
                <Select value={buffer} onChange={(e) => setBuffer(Number(e.target.value))}>
                  {[0, 5, 10, 15, 30].map((value) => (
                    <option key={value} value={value}>
                      {value} minutes
                    </option>
                  ))}
                </Select>
              </label>
              <label className="space-y-1 text-sm">
                <span className="text-muted-foreground">Timezone</span>
                <Select value={timezone} onChange={(e) => setTimezone(e.target.value)}>
                  {TIMEZONES.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </Select>
              </label>
            </div>

            <div className="space-y-2">
              <p className="text-sm font-medium">Weekly availability</p>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {DAYS.map((label, day) => {
                  const window = availability.find((item) => item.day === day);
                  return (
                    <div
                      key={day}
                      className={cn(
                        "flex items-center gap-2 rounded-lg border p-2 text-sm",
                        window ? "border-primary/40 bg-primary/5" : "border-border"
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(window)}
                        onChange={(e) => toggleDay(day, e.target.checked)}
                        className="h-4 w-4 accent-[#0084d1]"
                        aria-label={`Toggle ${label}`}
                      />
                      <span className="w-9 font-medium">{label}</span>
                      {window ? (
                        <div className="flex items-center gap-1">
                          <Input
                            type="time"
                            value={window.start}
                            onChange={(e) => setWindowTime(day, "start", e.target.value)}
                            className="h-8 w-[92px] px-1 text-xs"
                          />
                          <span className="text-muted-foreground">–</span>
                          <Input
                            type="time"
                            value={window.end}
                            onChange={(e) => setWindowTime(day, "end", e.target.value)}
                            className="h-8 w-[92px] px-1 text-xs"
                          />
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">Unavailable</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-4 w-4 accent-[#0084d1]"
                />
                Accept new bookings
              </label>
              <Button variant="gradient" onClick={saveLink} disabled={savingLink}>
                {savingLink ? "Saving..." : "Save scheduling link"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Configuration status</CardTitle>
          <CardDescription>
            Features activate as soon as their credentials are present. Everything else keeps
            working with safe local fallbacks.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <StatusRow label="Google OAuth" ok={features?.google ?? false} />
          <StatusRow label="Microsoft OAuth" ok={features?.microsoft ?? false} />
          <StatusRow label="SMTP sending" ok={features?.smtp ?? false} />
          <StatusRow label="AI assistant" ok={features?.ai ?? false} optional />
          <StatusRow label="Email tracking" ok={features?.tracking ?? true} />
          <StatusRow label="Stripe" ok={features?.stripe ?? false} optional />
          <StatusRow label="Razorpay" ok={features?.razorpay ?? false} optional />
        </CardContent>
      </Card>
    </div>
  );
}

function ProviderCard({
  provider,
  description,
  connected,
  available,
  envKey,
  onConnect,
  onToggle,
  onDisconnect,
  icon,
}: {
  provider: string;
  description: string;
  connected?: IntegrationAccount;
  available: boolean;
  envKey: string;
  onConnect: () => void;
  onToggle: () => void;
  onDisconnect: () => void;
  icon: React.ReactNode;
}) {
  return (
    <Card className={cn(connected && "border-primary/40")}>
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-primary/10 p-2.5 text-primary">{icon}</div>
          <div>
            <CardTitle className="text-base">{provider}</CardTitle>
            <CardDescription className="mt-1">{description}</CardDescription>
          </div>
        </div>
        <Badge variant={connected ? "success" : available ? "warning" : "secondary"}>
          {connected ? "Connected" : available ? "Ready" : "Not configured"}
        </Badge>
      </CardHeader>
      <CardContent className="space-y-3">
        {connected ? (
          <>
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="truncate text-muted-foreground">{connected.accountEmail}</span>
              <Button size="sm" variant="ghost" onClick={onDisconnect}>
                <Trash2 className="h-3.5 w-3.5" />
                Disconnect
              </Button>
            </div>
            <div className="flex items-center justify-between gap-2 rounded-lg border border-border p-2 text-sm">
              <span>
                Auto-sync{" "}
                <span className="text-muted-foreground">
                  {connected.lastSyncedAt
                    ? `last ${new Date(connected.lastSyncedAt).toLocaleString()}`
                    : "not synced yet"}
                </span>
              </span>
              <button
                type="button"
                onClick={onToggle}
                className={cn(
                  "relative h-5 w-9 rounded-full transition-colors",
                  connected.syncEnabled ? "bg-[#0084d1]" : "bg-muted"
                )}
                aria-label="Toggle auto-sync"
              >
                <span
                  className={cn(
                    "absolute top-0.5 h-4 w-4 rounded-full bg-white transition-transform",
                    connected.syncEnabled ? "left-[18px]" : "left-0.5"
                  )}
                />
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="flex items-start gap-2 text-xs text-muted-foreground">
              {available ? (
                <>
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 text-amber-500" />
                  Credentials detected. Authorize the account to start syncing.
                </>
              ) : (
                <>
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 text-muted-foreground" />
                  Add <code className="mx-1 rounded bg-muted px-1">{envKey}</code> to .env, then
                  restart the app.
                </>
              )}
            </p>
            <Button variant="gradient" onClick={onConnect} disabled={!available}>
              Connect {provider}
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function StatusRow({ label, ok, optional }: { label: string; ok: boolean; optional?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2">
      <span>{label}</span>
      <Badge variant={ok ? "success" : optional ? "secondary" : "warning"}>
        {ok ? "Active" : optional ? "Optional" : "Fallback"}
      </Badge>
    </div>
  );
}
