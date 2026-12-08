# PulseCRM — outbound sales CRM

A production-minded outbound sales CRM built with **Next.js 16 (App Router)**, **PostgreSQL**, **Prisma**, and **NextAuth**. It covers prospecting-to-delivery: lead research, call queue, email and calendar sync, automation, AI assistance, proposals with e-signature, and project delivery.

## Feature overview

**Core sales workspace**
- Leads with research fields, tags, priority, owner, consent status, and lead scoring.
- CSV/Excel import, call queue, call outcomes, follow-ups, tasks, notes, and a unified activity timeline.
- Manual-only LinkedIn activity logging (no scraping, bots, or automated messaging).
- Reports, search, dashboard stats, and per-user row-level access (admins see the workspace).

**Email & calendar (V2)**
- Google and Microsoft OAuth; tokens encrypted with AES-256-GCM and signed OAuth state.
- Two-way email sync on the lead timeline, templates with merge fields, and optional open/click tracking.
- SMTP fallback and a manual “save as draft / mark sent” path when no mailbox is connected.
- Calendar sync, availability windows, public scheduling links (`/book/[slug]`), and automatic meeting logs.

**Automation & sequences (V2)**
- Trigger → condition → action rules with enable/disable, test runs, run history, and error logs.
- Triggers: status changed, call outcome, email replied, no activity, lead created, proposal accepted.
- Actions: create task, send email, change status, assign owner, add tag, notify, enroll in sequence.
- Multi-step, time-delayed sequences with stop-on-reply and lead enrollment.

**AI assistant (V2)**
- Call-note summarisation with suggested next steps and suggested stage.
- Email drafting/reply suggestions, meeting prep briefs, lead scoring, “who to call next”, and natural-language search.
- Human approval guardrails: every generation is stored in an AI audit log and must be approved before use.
- Works with any OpenAI-compatible endpoint. Without a key, deterministic fallbacks keep every feature usable.

**Proposals, e-signature & delivery (V2)**
- Proposal builder with line items, tax, currencies, notes, terms, PDF export, and shareable links.
- Sent/viewed/accepted tracking, public e-signature acceptance, automatic lead → Won, and notifications.
- Optional Stripe/Razorpay payment links (stored as URLs; no card data touches the CRM).
- Won-deal → project conversion, milestones, Kanban tasks, assignees, deadlines, and a client status page (`/project/[token]`).

**Security, privacy & operations**
- Hashed passwords (bcrypt), encrypted OAuth tokens, HMAC-signed OAuth state.
- Server-side authorization on every API route; deny by default; per-record ownership checks.
- Audit log for sends, exports, consent changes, erasures, proposal acceptance, and more.
- Consent tracking (UNKNOWN/GRANTED/WITHDRAWN), full lead JSON export, anonymize, and delete (GDPR / India DPDP).
- Indexed queries, pagination, in-memory rate limiting on public endpoints, and daily `pg_dump` backups with retention.

## Tech stack

- Next.js 16.5 App Router, React 19, TypeScript, Tailwind CSS 4
- PostgreSQL + Prisma 6
- NextAuth 4 (credentials + optional Google)
- Zod validation, Vitest, nodemailer, pdf-lib

## Local setup

```bash
npm install --legacy-peer-deps
cp .env.example .env      # Windows: copy .env.example .env
```

Set at minimum:

```env
DATABASE_URL="postgresql://postgres:password@localhost:5432/crm?schema=public"
NEXTAUTH_URL="http://localhost:3000"
NEXTAUTH_SECRET="<openssl rand -base64 32>"
```

Then:

```bash
npx prisma migrate deploy     # or: npx prisma migrate dev
npx prisma generate
npm run dev
```

Open <http://localhost:3000/auth/signin>. Create the first user with Prisma Studio (`npx prisma studio`) or a short script that hashes the password with bcrypt and inserts a `User` with `role: "ADMIN"`.

## Integrations

All integrations are optional; the CRM stays usable without credentials.

### Google (Gmail + Calendar)
- Create an OAuth client in Google Cloud Console.
- Redirect URI: `{APP_URL}/api/integrations/callback/google`
- Enable Gmail API and Google Calendar API.
- Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.

### Microsoft 365 / Outlook
- Register an app in Entra ID with delegated Mail.Read, Mail.Send, Calendars.ReadWrite, offline_access.
- Redirect URI: `{APP_URL}/api/integrations/callback/microsoft`
- Set `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET`, and optionally `MICROSOFT_TENANT_ID` (default `common`).

Connect mailboxes from **Dashboard → Integrations**, then run **Sync**. Tokens are encrypted at rest.

### SMTP fallback
Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and `SMTP_FROM`. Without a connected mailbox or SMTP, emails are saved as drafts with a clear message instead of failing silently.

### AI
Set `AI_API_KEY` (or `OPENAI_API_KEY`) plus optional `AI_BASE_URL` and `AI_MODEL`. Any OpenAI-compatible chat endpoint works.

## Automation scheduling

`POST /api/cron` processes due sequence steps and no-activity rules. Protect it with:

```bash
curl -X POST http://localhost:3000/api/cron \
  -H "Authorization: Bearer $CRON_SECRET"
```

Schedule it daily (or more often) with cron, Windows Task Scheduler, or your hosting scheduler. The endpoint requires `CRON_SECRET`; it is disabled without it.

## Backups

```bash
npm run backup
```

- Uses `pg_dump --format=custom` (must be on `PATH`).
- Writes to `BACKUP_DIR` (default `backups/`) and keeps `BACKUP_KEEP` files (default 14).
- Reads `DATABASE_URL` from the environment or `.env`.

Windows Task Scheduler example:

```bat
schtasks /Create /SC DAILY /TN "CRM Backup" /TR "D:\Personal\Projects\CRM\scripts\backup.bat" /ST 02:00
```

Restore:

```bash
pg_restore --clean --no-owner --dbname "$DATABASE_URL" backups/crm-<stamp>.dump
```

Store backups off-machine and test restores regularly. The provided schedule is only a starting point — backups are not automatic until you register the task.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm start` | Start the production server |
| `npm run lint` | ESLint |
| `npm run test` | Vitest unit tests |
| `npm run backup` | Daily PostgreSQL dump + retention |

## Deployment notes

- Run behind Nginx/HTTPS and set `NEXTAUTH_URL` and `NEXT_PUBLIC_APP_URL` to the public origin.
- Use a dedicated PostgreSQL role with only the privileges the app needs.
- Run `npx prisma migrate deploy` during release, before starting the new version.
- Keep `ENCRYPTION_KEY`/`NEXTAUTH_SECRET` stable; rotating them invalidates sessions and encrypted OAuth tokens.
- Public booking and proposal endpoints are rate-limited in memory. For multi-instance deployments, move rate limiting to Redis or the edge.
- Schedule `POST /api/cron` and `npm run backup` at the infrastructure level.

## Known limitations

- LinkedIn is **manual logging only** — no scraping or automation, by design and for compliance.
- Email tracking is optional and can be disabled with `ENABLE_EMAIL_TRACKING=false`; clients that block pixels will not report opens.
- Payment links are stored, not processed. Use Stripe/Razorpay hosted links and reconcile payments outside the CRM.
- In-memory rate limiting is per process; use a shared store for horizontal scaling.
- Tests cover core utilities; end-to-end flows should be added with Playwright before production rollout.
