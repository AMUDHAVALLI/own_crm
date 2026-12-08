import Link from "next/link";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { ArrowRight, PhoneCall, Sparkles, Clock, BarChart3 } from "lucide-react";

export default async function Home() {
  const session = await getServerSession(authOptions);

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-background px-4 py-12">
      {/* Ambient teal & sky-blue gradient glow */}
      <div className="pointer-events-none absolute -top-32 left-1/4 h-96 w-96 rounded-full bg-[oklch(60%_.118_184.704)]/15 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 right-1/4 h-96 w-96 rounded-full bg-[#0084d1]/15 blur-3xl" />

      <div className="relative z-10 w-full max-w-2xl rounded-2xl border border-border bg-card/90 p-8 shadow-xl backdrop-blur">
        <div className="mb-6 flex items-center justify-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-secondary px-3.5 py-1 text-xs font-semibold text-secondary-foreground dark:border-teal-800">
            <Sparkles className="h-3.5 w-3.5 text-[#0084d1]" />
            Outbound Sales Workspace
          </div>
        </div>

        <div className="text-center">
          <h1 className="bg-gradient-to-r from-[oklch(60%_.118_184.704)] to-[#0084d1] bg-clip-text text-4xl font-bold tracking-tight text-transparent sm:text-5xl">
            PulseCRM
          </h1>
          <p className="mx-auto mt-3 max-w-md text-sm text-muted-foreground sm:text-base">
            Streamlined outbound CRM for cold calling, smart follow-up cadences,
            LinkedIn outreach tracking, and live pipeline analytics.
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-border bg-background/70 p-4">
            <PhoneCall className="h-5 w-5 text-primary" />
            <h2 className="mt-2 text-sm font-semibold">Power Dialer</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Queue prioritized leads with live call timer and scripts.
            </p>
          </div>
          <div className="rounded-xl border border-border bg-background/70 p-4">
            <Clock className="h-5 w-5 text-[#0084d1]" />
            <h2 className="mt-2 text-sm font-semibold">Auto Follow-ups</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Outcome rules schedule your next call, email, or LinkedIn touch.
            </p>
          </div>
          <div className="rounded-xl border border-border bg-background/70 p-4">
            <BarChart3 className="h-5 w-5 text-primary" />
            <h2 className="mt-2 text-sm font-semibold">Pipeline Reports</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Real-time connect rates, funnel conversions, and source ROI.
            </p>
          </div>
        </div>

        <div className="mt-8 flex flex-col items-center gap-3">
          <Link
            href={session?.user ? "/dashboard" : "/auth/signin"}
            className="flex w-full max-w-xs items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[oklch(60%_.118_184.704)] to-[#0084d1] px-5 py-3 text-sm font-semibold text-white shadow-md transition-all hover:brightness-105"
          >
            <span>{session?.user ? "Open Dashboard" : "Sign in to Workspace"}</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
          <p className="text-xs text-muted-foreground">
            {session?.user
              ? `Signed in as ${session.user.email}`
              : "No account yet? Contact your administrator to create one."}
          </p>
        </div>
      </div>
    </div>
  );
}
