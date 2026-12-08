"use client";

import * as React from "react";
import { useParams } from "next/navigation";
import { Calendar, Clock, CheckCircle2, ArrowRight, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { toLocalDateString } from "@/lib/utils";

interface Slot {
  startsAt: string;
  endsAt: string;
  label: string;
  time: string;
}

interface LinkInfo {
  slug: string;
  title: string;
  durationMinutes: number;
  timezone: string;
  hostName: string | null;
}

export default function BookingPage() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug;

  const [link, setLink] = React.useState<LinkInfo | null>(null);
  const [notFound, setNotFound] = React.useState(false);
  const [date, setDate] = React.useState(() => toLocalDateString(new Date(Date.now() + 86_400_000)));
  const [slots, setSlots] = React.useState<Slot[]>([]);
  const [loadingSlots, setLoadingSlots] = React.useState(false);
  const [selectedTime, setSelectedTime] = React.useState("");

  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [company, setCompany] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState("");
  const [confirmed, setConfirmed] = React.useState<{ meetingUrl?: string } | null>(null);

  React.useEffect(() => {
    fetch(`/api/public/scheduling/${slug}`)
      .then((res) => {
        if (!res.ok) {
          setNotFound(true);
          return null;
        }
        return res.json();
      })
      .then((data) => {
        if (data?.link) setLink(data.link);
      })
      .catch(() => setNotFound(true));
  }, [slug]);

  React.useEffect(() => {
    if (!date || notFound) return;
    setLoadingSlots(true);
    setSelectedTime("");
    fetch(`/api/public/scheduling/${slug}?date=${date}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setSlots(data?.slots || []))
      .catch(() => setSlots([]))
      .finally(() => setLoadingSlots(false));
  }, [date, slug, notFound]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!name.trim() || !email.trim() || !selectedTime) {
      setError("Enter your name, email, and choose a time.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch(`/api/public/scheduling/${slug}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          company: company || undefined,
          notes: notes || undefined,
          date,
          time: selectedTime,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not book that slot.");
        return;
      }
      setConfirmed({ meetingUrl: data.meetingUrl });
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
            <p className="font-semibold">This booking link is not available.</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Ask the sender for a new link.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!link) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted/30 p-4 text-sm text-muted-foreground">
        Loading booking page...
      </div>
    );
  }

  if (confirmed) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-teal-50 to-sky-50 p-4 dark:from-teal-950/30 dark:to-sky-950/30">
        <Card className="w-full max-w-lg">
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <div className="rounded-full bg-teal-100 p-3 text-teal-700 dark:bg-teal-900 dark:text-teal-300">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <h1 className="text-xl font-bold">You're booked</h1>
            <p className="text-sm text-muted-foreground">
              {link.title} with {link.hostName || "the team"} on {date} at {selectedTime} (
              {link.timezone}).
            </p>
            <p className="text-sm text-muted-foreground">
              A calendar invite has been created. We look forward to speaking with you.
            </p>
            {confirmed.meetingUrl && (
              <Button asChild variant="gradient">
                <a href={confirmed.meetingUrl} target="_blank" rel="noreferrer">
                  <Video className="h-4 w-4" /> Join meeting
                </a>
              </Button>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  const maxDate = toLocalDateString(new Date(Date.now() + 45 * 86_400_000));

  return (
    <div className="min-h-screen bg-gradient-to-br from-teal-50 to-sky-50 px-4 py-10 dark:from-teal-950/30 dark:to-sky-950/30">
      <div className="mx-auto grid max-w-4xl gap-6 lg:grid-cols-[1fr_1.1fr]">
        <div className="space-y-3">
          <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[oklch(60%_.118_184.704)] to-[#0084d1] text-white">
            <Calendar className="h-5 w-5" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">{link.title}</h1>
          <p className="text-sm text-muted-foreground">
            {link.durationMinutes} minutes with {link.hostName || "the team"} · {link.timezone}
          </p>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Clock className="h-4 w-4" />
            Choose a date and time that works for you.
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Pick a time</CardTitle>
            <CardDescription>Times shown in {link.timezone}.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Input
              type="date"
              value={date}
              min={toLocalDateString(new Date())}
              max={maxDate}
              onChange={(e) => setDate(e.target.value)}
            />
            {loadingSlots ? (
              <p className="py-6 text-center text-sm text-muted-foreground">Checking availability...</p>
            ) : slots.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
                No open slots on this day. Try another date.
              </p>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {slots.map((slot) => (
                  <button
                    key={slot.startsAt}
                    type="button"
                    onClick={() => setSelectedTime(slot.time)}
                    className={`rounded-lg border px-2 py-2 text-sm transition-colors ${
                      selectedTime === slot.time
                        ? "border-[#0084d1] bg-[#0084d1] text-white"
                        : "border-border bg-card hover:border-[#0084d1]/50"
                    }`}
                  >
                    {slot.label}
                  </button>
                ))}
              </div>
            )}

            <form onSubmit={submit} className="space-y-3 border-t border-border pt-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" required />
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                  required
                />
              </div>
              <Input value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Company (optional)" />
              <Textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Anything you'd like to cover?"
                className="min-h-[80px]"
              />
              {error && <p className="text-sm text-destructive">{error}</p>}
              <Button type="submit" variant="gradient" className="w-full" disabled={submitting}>
                {submitting ? "Booking..." : "Confirm booking"}
                <ArrowRight className="h-4 w-4" />
              </Button>
              <p className="text-center text-xs text-muted-foreground">
                By booking you consent to being contacted about this meeting.
              </p>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
