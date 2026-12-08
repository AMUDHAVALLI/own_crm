"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  FolderKanban,
  Plus,
  Copy,
  ExternalLink,
  Calendar,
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
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";

interface Task {
  id: string;
  status: string;
}

interface Project {
  id: string;
  name: string;
  description: string | null;
  status: string;
  startDate: string | null;
  dueDate: string | null;
  shareToken: string;
  lead: { id: string; name: string; company: string | null } | null;
  proposal: { id: string; number: string } | null;
  tasks: Task[];
}

interface LeadOption {
  id: string;
  name: string;
  company: string | null;
  status: string;
}

const PROJECT_STATUSES = ["PLANNING", "ACTIVE", "ON_HOLD", "COMPLETED", "CANCELLED"];

function statusVariant(status: string) {
  switch (status) {
    case "ACTIVE":
      return "sky" as const;
    case "COMPLETED":
      return "success" as const;
    case "ON_HOLD":
      return "warning" as const;
    case "CANCELLED":
      return "destructive" as const;
    default:
      return "secondary" as const;
  }
}

export default function ProjectsPage() {
  const { toast } = useToast();
  const router = useRouter();
  const [projects, setProjects] = React.useState<Project[]>([]);
  const [leads, setLeads] = React.useState<LeadOption[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [open, setOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [name, setName] = React.useState("");
  const [leadId, setLeadId] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [status, setStatus] = React.useState("PLANNING");
  const [startDate, setStartDate] = React.useState("");
  const [dueDate, setDueDate] = React.useState("");

  const load = React.useCallback(async () => {
    try {
      const res = await fetch("/api/projects");
      if (res.ok) {
        const data = await res.json();
        setProjects(data.projects || []);
      }
    } catch {
      toast({ type: "error", title: "Could not load projects" });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  React.useEffect(() => {
    void load();
    fetch("/api/leads?pageSize=100")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setLeads(data?.leads || []))
      .catch(() => {});
  }, [load]);

  const create = async () => {
    if (!name.trim()) {
      toast({ type: "error", title: "Name the project" });
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          leadId: leadId || null,
          description: description || null,
          status,
          startDate: startDate ? new Date(startDate).toISOString() : null,
          dueDate: dueDate ? new Date(dueDate).toISOString() : null,
          milestones: [
            { title: "Kick-off & requirements", status: "PENDING" },
            { title: "Delivery", status: "PENDING" },
            { title: "Review & handover", status: "PENDING" },
          ],
          tasks: [
            { title: "Schedule kick-off call", priority: "HIGH", status: "TODO", milestoneIndex: 0 },
            { title: "Confirm scope and success criteria", priority: "HIGH", status: "TODO", milestoneIndex: 0 },
          ],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ type: "error", title: "Could not create project", description: data.error });
        return;
      }
      toast({ type: "success", title: "Project created" });
      setOpen(false);
      setName("");
      setLeadId("");
      setDescription("");
      router.push(`/dashboard/projects/${data.id}`);
    } finally {
      setSaving(false);
    }
  };

  const copyLink = (project: Project) => {
    void navigator.clipboard.writeText(`${window.location.origin}/project/${project.shareToken}`);
    toast({ type: "success", title: "Client link copied" });
  };

  const wonLeads = leads.filter((lead) => lead.status === "WON");

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Projects</h1>
          <p className="text-sm text-muted-foreground">
            Turn won deals into delivery work with milestones, tasks, and a client status view.
          </p>
        </div>
        <Button variant="gradient" onClick={() => setOpen(true)}>
          <Plus className="h-4 w-4" />
          New project
        </Button>
      </div>

      {wonLeads.length > 0 && (
        <Card className="border-teal-200 bg-teal-50/60 dark:border-teal-900 dark:bg-teal-950/20">
          <CardContent className="flex flex-wrap items-center gap-3 p-4 text-sm">
            <CheckCircle2 className="h-4 w-4 text-primary" />
            <span className="font-medium">{wonLeads.length} won lead(s) ready to deliver.</span>
            <div className="flex flex-wrap gap-2">
              {wonLeads.slice(0, 4).map((lead) => (
                <Button key={lead.id} size="sm" variant="outline" asChild>
                  <Link href={`/dashboard/leads/${lead.id}`}>Convert {lead.name}</Link>
                </Button>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {loading ? (
        <p className="py-12 text-center text-sm text-muted-foreground">Loading projects...</p>
      ) : projects.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
            <div className="rounded-2xl bg-primary/10 p-3 text-primary">
              <FolderKanban className="h-6 w-6" />
            </div>
            <p className="font-semibold">No projects yet</p>
            <p className="max-w-md text-sm text-muted-foreground">
              Create a project from a proposal, or convert a won lead to start delivery.
            </p>
            <Button variant="gradient" onClick={() => setOpen(true)}>
              <Plus className="h-4 w-4" />
              Create a project
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {projects.map((project) => {
            const done = project.tasks.filter((task) => task.status === "DONE").length;
            const progress =
              project.tasks.length === 0
                ? 0
                : Math.round((done / project.tasks.length) * 100);
            return (
              <Card key={project.id}>
                <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
                  <div className="min-w-0">
                    <CardTitle className="truncate text-base">{project.name}</CardTitle>
                    <CardDescription className="mt-1 truncate">
                      {project.lead ? project.lead.name : "Internal project"}
                      {project.proposal ? ` · ${project.proposal.number}` : ""}
                    </CardDescription>
                  </div>
                  <Badge variant={statusVariant(project.status)}>{project.status}</Badge>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div>
                    <div className="flex justify-between text-xs text-muted-foreground">
                      <span>
                        {done}/{project.tasks.length} tasks
                      </span>
                      <span>{progress}%</span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[oklch(60%_.118_184.704)] to-[#0084d1]"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" />
                      {project.dueDate
                        ? `Due ${new Date(project.dueDate).toLocaleDateString()}`
                        : "No due date"}
                    </span>
                    <div className="flex gap-1">
                      <Button size="sm" variant="outline" onClick={() => copyLink(project)}>
                        <Copy className="h-3.5 w-3.5" /> Client link
                      </Button>
                      <Button size="sm" variant="ghost" asChild>
                        <Link href={`/dashboard/projects/${project.id}`}>
                          Open <ExternalLink className="h-3.5 w-3.5" />
                        </Link>
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="New project"
        description="Starts with kick-off, delivery, and handover milestones."
      >
        <div className="space-y-3">
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground">Project name</span>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Acme — onboarding" />
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground">Lead</span>
            <Select value={leadId} onChange={(e) => setLeadId(e.target.value)}>
              <option value="">No lead</option>
              {leads.map((lead) => (
                <option key={lead.id} value={lead.id}>
                  {lead.name}
                  {lead.company ? ` — ${lead.company}` : ""} {lead.status === "WON" ? "(won)" : ""}
                </option>
              ))}
            </Select>
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground">Description</span>
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} className="min-h-[80px]" />
          </label>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="space-y-1 text-sm">
              <span className="text-muted-foreground">Status</span>
              <Select value={status} onChange={(e) => setStatus(e.target.value)}>
                {PROJECT_STATUSES.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </Select>
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-muted-foreground">Start</span>
              <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-muted-foreground">Due</span>
              <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button variant="gradient" onClick={create} disabled={saving}>
              {saving ? "Creating..." : "Create project"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
