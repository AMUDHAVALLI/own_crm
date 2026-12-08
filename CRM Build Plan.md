# CRM Build Plan

A phased plan for Version 1 (your own working CRM) and Version 2 (business automation).

## Assumptions

- Solo user or small team (1-5 people) for Version 1
- Web app, mobile-friendly
- Focus is outbound sales: cold calling, LinkedIn, follow-ups

## Recommended tech stack

| Layer | Choice | Why |
| --- | --- | --- |
| Frontend | Next.js + React + Tailwind | Fast to build, easy to deploy |
| Backend | Next.js API routes, or Node/NestJS | One codebase to start |
| Database | PostgreSQL (Supabase or Neon) | Relational data fits CRM well |
| Auth | Supabase Auth, Clerk, or NextAuth | Don't build login from scratch |
| Background jobs | Inngest, BullMQ, or cron | Needed for follow-up automation |
| Charts | Recharts | Dashboards and reports |
| Hosting | Vercel + managed Postgres | Low cost, simple |

## Core data model (build this first)

- **users**: id, name, email, role
- **leads**: name, company, title, phone, email, LinkedIn URL, source, status, owner, tags
- **calls**: lead\_id, outcome (no answer / connected / interested / not interested / callback), notes, duration, called\_at
- **follow\_ups**: lead\_id, due\_at, type (call/email/LinkedIn), status, rule\_id
- **tasks**: title, due\_date, lead\_id (optional), priority, status
- **linkedin\_activities**: lead\_id, type (connection request / message / comment / profile view), status, date
- **activity\_log**: a unified timeline per lead (calls, tasks, notes, LinkedIn)

## Version 1: Your own working CRM (about 6-8 weeks)

### Phase 1: Foundation (Week 1)

- Project setup, database schema, migrations
- Authentication (email/password or Google), protected routes
- Basic layout: sidebar, top bar, responsive design
- **Dashboard shell** with today's tasks, calls due, and follow-ups due

### Phase 2: Lead management and import (Week 2)

- Lead list with search, filters, sorting, and pagination
- Lead detail page with a timeline
- **CSV/Excel import**: upload, column mapping, preview, validation
- Duplicate detection (by email, phone, or LinkedIn URL)
- Bulk actions: assign, tag, change status, delete
- Pipeline statuses: New → Contacted → Interested → Meeting → Proposal → Won/Lost

### Phase 3: Cold call management (Weeks 3-4)

- Call queue: "next lead to call" view
- One-click call logging with outcome, notes, and next step
- Click-to-call links (`tel:`)
- Call scripts and notes templates
- Automatic status change based on outcome
- Daily call targets and a progress counter

### Phase 4: Follow-up automation (Week 4)

- Auto-create a follow-up when a call outcome is logged (e.g. "No answer" → retry in 2 days)
- Simple rule table: outcome → delay → action type
- Cadence sequences (e.g. Day 1 call, Day 3 LinkedIn, Day 7 call)
- Overdue follow-ups highlighted
- Daily in-app reminders, plus an optional email digest

### Phase 5: Daily task tracking (Week 5)

- Task list: Today / Upcoming / Overdue
- Link tasks to leads, with recurring tasks
- Combined "Today" view merging tasks, follow-ups, and calls

### Phase 6: LinkedIn activity tracking (Weeks 5-6)

- Manual logging of connection requests, messages, replies, and comments
- Daily and weekly limits tracker (to avoid account restrictions)
- Connection-to-reply funnel per lead
- Optional Chrome extension to capture a profile into a lead (later, not required)
- *Note:* avoid automated scraping or bots on LinkedIn, since it violates their terms and risks your account.

### Phase 7: Reports and analytics (Weeks 6-7)

- Activity reports: calls made, connect rate, conversations, meetings booked
- Funnel: leads → contacted → interested → meeting → won
- LinkedIn metrics: requests sent, acceptance rate, reply rate
- Source performance (which lead lists convert best)
- Date range filters and CSV export

### Phase 8: Polish and launch (Week 8)

- Role-based access, if you have teammates
- Data backup and export
- Error monitoring (Sentry), basic tests on critical flows
- Deploy, and use it yourself for 2 weeks

**Version 1 success criteria:** you can import 500 leads, work a full day of calls from the queue, and see accurate daily and weekly reports without touching a spreadsheet.

## Version 2: Business automation (about 10-14 weeks)

### Phase 1: Email and calendar integrations (Weeks 1-4)

- Google and Microsoft OAuth
- Two-way email sync: sent and received emails appear on the lead timeline
- Send email from within the CRM, with templates and merge fields
- Open and click tracking (optional)
- Calendar sync: book meetings, show availability, a scheduling link
- Auto-log meetings to the lead record

### Phase 2: Configurable automation rules (Weeks 4-7)

- Rule builder: **Trigger → Condition → Action**
  - Triggers: status changed, call outcome logged, email replied, no activity for X days
  - Actions: create task, send email, change status, assign owner, add tag, notify
- Multi-step sequences with stop-on-reply logic
- Rule run history and error logs, with enable/disable toggles

### Phase 3: AI sales assistant (Weeks 7-10)

- Call note summarization and automatic next-step suggestions
- Email drafting and reply suggestions based on lead history
- Lead scoring and "who to call next" prioritization
- Meeting prep briefs (lead history + company summary)
- Natural language search: "show interested leads I haven't contacted in 14 days"
- Guardrails: human approval before anything is sent, and a log of AI-generated content

### Phase 4: Proposals and project management (Weeks 10-14)

- Proposal builder with templates, line items, pricing, and PDF export
- Shareable proposal link with status (sent / viewed / accepted)
- E-signature integration (e.g. a third-party API)
- Convert a won deal into a project: milestones, tasks, deadlines, assignees
- Simple project board (Kanban) and a client-facing status view
- Basic invoicing links (Stripe or Razorpay), if needed

## Cross-cutting concerns

- **Security:** hashed passwords, encrypted OAuth tokens, row-level access, audit logs
- **Data privacy:** consent tracking and a delete-lead option (relevant for GDPR and India's DPDP Act)
- **Performance:** indexes on lead search fields, paginated queries
- **Backups:** daily database backups from day one

## Key risks and mitigations

| Risk | Mitigation |
| --- | --- |
| Scope creep | Ship Version 1 fully before starting Version 2 |
| Messy imported data | Strong validation and a duplicate-merge tool early |
| LinkedIn account bans | Manual logging only, with daily limit tracking |
| Email deliverability | Use the Gmail/Outlook APIs, not a custom SMTP server |
| AI errors | Always require human review before sending |

## Suggested first steps this week

1. Finalize the lead fields and pipeline statuses to match your sales process
2. Collect a sample CSV of your real leads for import testing
3. Choose the stack and set up the repo, database, and auth
4. Build the schema and the lead import first, since everything else depends on them
