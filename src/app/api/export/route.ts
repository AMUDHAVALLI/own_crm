import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { z } from "zod";

const exportQuerySchema = z.object({
  format: z.enum(["csv", "json"]).optional().default("json"),
  model: z
    .enum(["leads", "calls", "follow-ups", "tasks", "linkedin"])
    .optional()
    .default("leads"),
});

function escapeCsvCell(val: unknown): string {
  if (val === null || val === undefined) return "";
  let str = val instanceof Date ? val.toISOString() : String(val);
  // Mitigate spreadsheet formula injection
  if (/^[=+\-@]/.test(str)) {
    str = `'${str}`;
  }
  return str.includes(",") || str.includes('"') || str.includes("\n") || str.includes("\r")
    ? `"${str.replace(/"/g, '""')}"`
    : str;
}

function toCsv(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return "";
  const headers = Object.keys(rows[0]);
  return [
    headers.join(","),
    ...rows.map((row) => headers.map((h) => escapeCsvCell(row[h])).join(",")),
  ].join("\n");
}

export async function GET(request: Request) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  try {
    const { searchParams } = new URL(request.url);
    const validated = exportQuerySchema.parse({
      format: searchParams.get("format") || "json",
      model: searchParams.get("model") || "leads",
    });

    const dateTag = new Date().toISOString().split("T")[0];
    let jsonData: unknown[] = [];
    let csvRows: Record<string, unknown>[] = [];
    let filename = `export_${dateTag}`;

    switch (validated.model) {
      case "leads": {
        const leads = await prisma.lead.findMany({
          where: user.role === "ADMIN" ? {} : { ownerId: user.id },
          include: {
            owner: { select: { name: true, email: true } },
            _count: { select: { calls: true, followUps: true, tasks: true } },
          },
          orderBy: { createdAt: "desc" },
        });
        jsonData = leads;
        csvRows = leads.map((l) => ({
          id: l.id,
          name: l.name,
          company: l.company,
          title: l.title,
          phone: l.phone,
          email: l.email,
          linkedinUrl: l.linkedinUrl,
          source: l.source,
          status: l.status,
          tags: l.tags,
          ownerName: l.owner?.name ?? "",
          ownerEmail: l.owner?.email ?? "",
          callsCount: l._count.calls,
          followUpsCount: l._count.followUps,
          tasksCount: l._count.tasks,
          createdAt: l.createdAt,
        }));
        filename = `leads_export_${dateTag}`;
        break;
      }
      case "calls": {
        const calls = await prisma.call.findMany({
          where: user.role === "ADMIN" ? {} : { userId: user.id },
          include: {
            lead: { select: { id: true, name: true, company: true } },
          },
          orderBy: { calledAt: "desc" },
        });
        jsonData = calls;
        csvRows = calls.map((c) => ({
          id: c.id,
          leadId: c.leadId,
          leadName: c.lead?.name ?? "",
          leadCompany: c.lead?.company ?? "",
          outcome: c.outcome,
          durationSeconds: c.duration ?? "",
          notes: c.notes ?? "",
          calledAt: c.calledAt,
        }));
        filename = `calls_export_${dateTag}`;
        break;
      }
      case "follow-ups": {
        const followUps = await prisma.followUp.findMany({
          where: user.role === "ADMIN" ? {} : { userId: user.id },
          include: {
            lead: { select: { id: true, name: true, company: true } },
          },
          orderBy: { dueAt: "asc" },
        });
        jsonData = followUps;
        csvRows = followUps.map((f) => ({
          id: f.id,
          leadId: f.leadId,
          leadName: f.lead?.name ?? "",
          leadCompany: f.lead?.company ?? "",
          type: f.type,
          status: f.status,
          dueAt: f.dueAt,
        }));
        filename = `followups_export_${dateTag}`;
        break;
      }
      case "tasks": {
        const tasks = await prisma.task.findMany({
          where: user.role === "ADMIN" ? {} : { ownerId: user.id },
          include: {
            lead: { select: { id: true, name: true, company: true } },
          },
          orderBy: { dueDate: "asc" },
        });
        jsonData = tasks;
        csvRows = tasks.map((t) => ({
          id: t.id,
          title: t.title,
          priority: t.priority,
          status: t.status,
          dueDate: t.dueDate,
          leadName: t.lead?.name ?? "",
          leadCompany: t.lead?.company ?? "",
        }));
        filename = `tasks_export_${dateTag}`;
        break;
      }
      case "linkedin": {
        const activities = await prisma.linkedInActivity.findMany({
          where: user.role === "ADMIN" ? {} : { userId: user.id },
          include: {
            lead: { select: { id: true, name: true, company: true } },
          },
          orderBy: { date: "desc" },
        });
        jsonData = activities;
        csvRows = activities.map((a) => ({
          id: a.id,
          leadId: a.leadId,
          leadName: a.lead?.name ?? "",
          leadCompany: a.lead?.company ?? "",
          type: a.type,
          status: a.status,
          date: a.date,
        }));
        filename = `linkedin_export_${dateTag}`;
        break;
      }
    }

    if (validated.format === "csv") {
      if (csvRows.length === 0) {
        return new Response("No records found for export\n", {
          status: 200,
          headers: {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": `attachment; filename="${filename}.csv"`,
          },
        });
      }

      return new Response(toCsv(csvRows), {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filename}.csv"`,
        },
      });
    }

    return new Response(JSON.stringify(jsonData, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="${filename}.json"`,
      },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.issues[0]?.message || "Invalid query" }, { status: 400 });
    }
    console.error("Export error:", error);
    return Response.json({ error: "Failed to export data" }, { status: 500 });
  }
}
