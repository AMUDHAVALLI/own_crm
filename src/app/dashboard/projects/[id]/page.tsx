"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Plus,
  Copy,
  Trash2,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Flag,
  ExternalLink,
  Settings,
  Milestone,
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
import { cn } from "@/lib/utils";

interface Task {
  id: string;
  milestoneId: string | null;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  assigneeId: string | null;
  dueDate: string | null;
  sortOrder: number;
}

interface MilestoneRecord {
  id: string;
  title: string;
  dueDate: string | null;
  status: string;
  sortOrder: number;
  tasks: Task[];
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
  proposal: { id: string; number: string; title: string } | null;
  milestones: MilestoneRecord[];
  tasks: Task[];
}

interface UserOption {
  id: string;
  name: string | null;
  email: string | null;
}

const COLUMNS = [
  { key: "BACKLOG", label: "Backlog" },
  { key: "TODO", label: "To do" },
  { key: "IN_PROGRESS", label: "In progress" },
  { key: "DONE", label: "Done" },
];

const PROJECT_STATUSES = ["PLANNING", "ACTIVE", "ON_HOLD", "COMPLETED", "CANCELLED"];
const ORDER = ["BACKLOG", "TODO", "IN_PROGRESS", "DONE"];

export default function ProjectBoardPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { toast } = useToast();
  const id = params.id;

  const [project, setProject] = React.useState<Project | null>(null);
  const [users, setUsers] = React.useState<UserOption[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [busyTaskId, setBusyTaskId] = React.useState<string | null>(null);

  const [taskModal, setTaskModal] = React.useState(false);
  const [taskTitle, setTaskTitle] = React.useState("");
  const [taskPriority, setTaskPriority] = React.useState("MEDIUM");
  const [taskStatus, setTaskStatus] = React.useState("TODO");
  const [taskMilestone, setTaskMilestone] = React.useState("");
  const [taskAssignee, setTaskAssignee] = React.useState("");
  const [taskDue, setTaskDue] = React.useState("");
  const [savingTask, setSavingTask] = React.useState(false);

  const [milestoneModal, setMilestoneModal] = React.useState(false);
  const [milestoneTitle, setMilestoneTitle] = React.useState("");
  const [milestoneDue, setMilestoneDue] = React.useState("");
  const [savingMilestone, setSavingMilestone] = React.useState(false);

  const [settingsOpen, setSettingsOpen] = React.useState(false);
  const [editName, setEditName] = React.useState("");
  const [editDescription, setEditDescription] = React.useState("");
  const [editStatus, setEditStatus] = React.useState("PLANNING");
  const [editStart, setEditStart] = React.useState("");
  const [editDue, setEditDue] = React.useState("");
  const [savingSettings, setSavingSettings] = React.useState(false);

  const load = React.useCallback(async () => {
    try {
      const res = await fetch(`/api/projects/${id}`);
      if (!res.ok) {
        setLoading(false);
        return;
      }
      const data: Project = await res.json();
      setProject(data);
      setEditName(data.name);
      setEditDescription(data.description || "");
      setEditStatus(data.status);
      setEditStart(data.startDate ? data.startDate.slice(0, 10) : "");
      setEditDue(data.dueDate ? data.dueDate.slice(0, 10) : "");
    } catch {
      toast({ type: "error", title: "Could not load project" });
    } finally {
      setLoading(false);
    }
  }, [id, toast]);

  React.useEffect(() => {
    void load();
    fetch("/api/users")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setUsers(data?.users || []))
      .catch(() => {});
  }, [load]);

  const moveTask = async (task: Task, direction: -1 | 1) => {
    const index = ORDER.indexOf(task.status);
    const nextStatus = ORDER[index + direction];
    if (!nextStatus) return;
    setBusyTaskId(task.id);
    try {
      const res = await fetch(`/api/projects/tasks/${task.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (res.ok) {
        await load();
      } else {
        toast({ type: "error", title: "Could not move task" });
      }
    } finally {
      setBusyTaskId(null);
    }
  };

  const deleteTask = async (task: Task) => {
    if (!window.confirm(`Delete task "${task.title}"?`)) return;
    const res = await fetch(`/api/projects/tasks/${task.id}`, { method: "DELETE" });
    if (res.ok) {
      toast({ type: "success", title: "Task deleted" });
      await load();
    }
  };

  const addTask = async () => {
    if (!taskTitle.trim()) {
      toast({ type: "error", title: "Add a task title" });
      return;
    }
    setSavingTask(true);
    try {
      const res = await fetch(`/api/projects/${id}/tasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: taskTitle,
          priority: taskPriority,
          status: taskStatus,
          milestoneId: taskMilestone || null,
          assigneeId: taskAssignee || null,
          dueDate: taskDue ? new Date(taskDue).toISOString() : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ type: "error", title: "Could not add task", description: data.error });
        return;
      }
      toast({ type: "success", title: "Task added" });
      setTaskModal(false);
      setTaskTitle("");
      setTaskDue("");
      setTaskMilestone("");
      setTaskAssignee("");
      await load();
    } finally {
      setSavingTask(false);
    }
  };

  const addMilestone = async () => {
    if (!milestoneTitle.trim()) {
      toast({ type: "error", title: "Add a milestone title" });
      return;
    }
    setSavingMilestone(true);
    try {
      const res = await fetch(`/api/projects/${id}/milestones`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: milestoneTitle,
          dueDate: milestoneDue ? new Date(milestoneDue).toISOString() : null,
        }),
      });
      if (!res.ok) {
        toast({ type: "error", title: "Could not add milestone" });
        return;
      }
      toast({ type: "success", title: "Milestone added" });
      setMilestoneModal(false);
      setMilestoneTitle("");
      setMilestoneDue("");
      await load();
    } finally {
      setSavingMilestone(false);
    }
  };

  const cycleMilestone = async (milestone: MilestoneRecord) => {
    const next =
      milestone.status === "PENDING"
        ? "IN_PROGRESS"
        : milestone.status === "IN_PROGRESS"
        ? "DONE"
        : "PENDING";
    const res = await fetch(`/api/projects/milestones/${milestone.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: next }),
    });
    if (res.ok) await load();
  };

  const deleteMilestone = async (milestone: MilestoneRecord) => {
    if (
      !window.confirm(
        `Delete milestone "${milestone.title}"? Tasks will be unlinked, not deleted.`
      )
    )
      return;
    const res = await fetch(`/api/projects/milestones/${milestone.id}`, { method: "DELETE" });
    if (res.ok) {
      toast({ type: "success", title: "Milestone deleted" });
      await load();
    }
  };

  const saveSettings = async () => {
    setSavingSettings(true);
    try {
      const res = await fetch(`/api/projects/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName,
          description: editDescription || null,
          status: editStatus,
          startDate: editStart ? new Date(editStart).toISOString() : null,
          dueDate: editDue ? new Date(editDue).toISOString() : null,
        }),
      });
      if (!res.ok) {
        toast({ type: "error", title: "Could not save project" });
        return;
      }
      toast({ type: "success", title: "Project updated" });
      setSettingsOpen(false);
      await load();
    } finally {
      setSavingSettings(false);
    }
  };

  const deleteProject = async () => {
    if (!project) return;
    if (!window.confirm(`Delete project "${project.name}" and all its tasks?`)) return;
    const res = await fetch(`/api/projects/${id}`, { method: "DELETE" });
    if (res.ok) {
      toast({ type: "success", title: "Project deleted" });
      router.push("/dashboard/projects");
    }
  };

  const copyLink = () => {
    if (!project) return;
    void navigator.clipboard.writeText(
      `${window.location.origin}/project/${project.shareToken}`
    );
    toast({ type: "success", title: "Client link copied" });
  };

  if (loading) {
    return <p className="py-16 text-center text-sm text-muted-foreground">Loading project...</p>;
  }

  if (!project) {
    return (
      <div className="py-16 text-center">
        <p className="text-sm text-muted-foreground">Project not found.</p>
        <Button variant="outline" asChild className="mt-4">
          <Link href="/dashboard/projects">Back to projects</Link>
        </Button>
      </div>
    );
  }

  const done = project.tasks.filter((task) => task.status === "DONE").length;
  const progress =
    project.tasks.length === 0 ? 0 : Math.round((done / project.tasks.length) * 100);
  const milestoneName = (milestoneId: string | null) =>
    project.milestones.find((milestone) => milestone.id === milestoneId)?.title || "";
  const userName = (userId: string | null) => {
    const user = users.find((item) => item.id === userId);
    return user ? user.name || user.email : "";
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-start gap-3">
          <Button variant="ghost" size="icon" asChild>
            <Link href="/dashboard/projects">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight">{project.name}</h1>
              <Badge variant="outline">{project.status}</Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              {project.lead ? `${project.lead.name}${project.lead.company ? ` · ${project.lead.company}` : ""}` : "Internal project"}
              {project.proposal ? ` · ${project.proposal.number}` : ""}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={copyLink}>
            <Copy className="h-3.5 w-3.5" /> Client link
          </Button>
          <Button size="sm" variant="outline" asChild>
            <a href={`/project/${project.shareToken}`} target="_blank" rel="noreferrer">
              <ExternalLink className="h-3.5 w-3.5" /> Preview
            </a>
          </Button>
          <Button size="sm" variant="outline" onClick={() => setSettingsOpen(true)}>
            <Settings className="h-3.5 w-3.5" /> Settings
          </Button>
          <Button size="sm" variant="gradient" onClick={() => setTaskModal(true)}>
            <Plus className="h-3.5 w-3.5" /> Add task
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="grid gap-4 p-4 sm:grid-cols-3">
          <div>
            <p className="text-xs text-muted-foreground">Progress</p>
            <div className="mt-1 flex items-center gap-2">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[oklch(60%_.118_184.704)] to-[#0084d1]"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <span className="text-sm font-semibold">{progress}%</span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {done} of {project.tasks.length} tasks done
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Timeline</p>
            <p className="mt-1 flex items-center gap-1.5 text-sm">
              <Calendar className="h-3.5 w-3.5" />
              {project.startDate ? new Date(project.startDate).toLocaleDateString() : "No start"}
              {" → "}
              {project.dueDate ? new Date(project.dueDate).toLocaleDateString() : "No due date"}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Milestones</p>
            <p className="mt-1 text-sm">
              {project.milestones.filter((milestone) => milestone.status === "DONE").length} of{" "}
              {project.milestones.length} complete
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Milestone className="h-4 w-4" /> Milestones
            </CardTitle>
            <CardDescription>Click a status badge to advance it.</CardDescription>
          </div>
          <Button size="sm" variant="outline" onClick={() => setMilestoneModal(true)}>
            <Plus className="h-3.5 w-3.5" /> Add milestone
          </Button>
        </CardHeader>
        <CardContent>
          {project.milestones.length === 0 ? (
            <p className="text-sm text-muted-foreground">No milestones yet.</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {project.milestones.map((milestone) => (
                <div key={milestone.id} className="rounded-xl border border-border p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-medium">{milestone.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {milestone.dueDate
                          ? `Due ${new Date(milestone.dueDate).toLocaleDateString()}`
                          : "No due date"}
                      </p>
                    </div>
                    <Button size="icon" variant="ghost" onClick={() => deleteMilestone(milestone)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                  <button type="button" onClick={() => cycleMilestone(milestone)} className="mt-2">
                    <Badge
                      variant={
                        milestone.status === "DONE"
                          ? "success"
                          : milestone.status === "IN_PROGRESS"
                          ? "sky"
                          : "secondary"
                      }
                    >
                      {milestone.status.replace("_", " ")}
                    </Badge>
                  </button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-4">
        {COLUMNS.map((column) => {
          const tasks = project.tasks.filter((task) => task.status === column.key);
          return (
            <div key={column.key} className="rounded-xl border border-border bg-muted/20">
              <div className="flex items-center justify-between border-b border-border px-3 py-2">
                <p className="text-sm font-semibold">{column.label}</p>
                <Badge variant="secondary">{tasks.length}</Badge>
              </div>
              <div className="space-y-2 p-2">
                {tasks.length === 0 ? (
                  <p className="px-1 py-6 text-center text-xs text-muted-foreground">No tasks</p>
                ) : (
                  tasks.map((task) => {
                    const index = ORDER.indexOf(task.status);
                    return (
                      <div
                        key={task.id}
                        className={cn(
                          "rounded-lg border border-border bg-card p-2.5 shadow-sm",
                          busyTaskId === task.id && "opacity-60"
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-medium leading-snug">{task.title}</p>
                          <Button size="icon" variant="ghost" onClick={() => deleteTask(task)}>
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1">
                          <Badge
                            variant={
                              task.priority === "HIGH"
                                ? "destructive"
                                : task.priority === "LOW"
                                ? "secondary"
                                : "warning"
                            }
                            className="font-normal"
                          >
                            <Flag className="mr-1 h-2.5 w-2.5" />
                            {task.priority}
                          </Badge>
                          {task.milestoneId && (
                            <Badge variant="outline" className="font-normal">
                              {milestoneName(task.milestoneId)}
                            </Badge>
                          )}
                        </div>
                        <div className="mt-1.5 space-y-0.5 text-[11px] text-muted-foreground">
                          {task.assigneeId && <p>Assignee: {userName(task.assigneeId) || "—"}</p>}
                          {task.dueDate && (
                            <p className="flex items-center gap-1">
                              <Calendar className="h-2.5 w-2.5" />
                              {new Date(task.dueDate).toLocaleDateString()}
                            </p>
                          )}
                        </div>
                        <div className="mt-2 flex justify-between">
                          <Button
                            size="icon"
                            variant="ghost"
                            disabled={index === 0}
                            onClick={() => moveTask(task, -1)}
                            aria-label="Move left"
                          >
                            <ChevronLeft className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            disabled={index === ORDER.length - 1}
                            onClick={() => moveTask(task, 1)}
                            aria-label="Move right"
                          >
                            <ChevronRight className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>

      <Modal open={taskModal} onClose={() => setTaskModal(false)} title="Add task">
        <div className="space-y-3">
          <Input
            value={taskTitle}
            onChange={(e) => setTaskTitle(e.target.value)}
            placeholder="Task title"
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-sm">
              <span className="text-muted-foreground">Column</span>
              <Select value={taskStatus} onChange={(e) => setTaskStatus(e.target.value)}>
                {COLUMNS.map((column) => (
                  <option key={column.key} value={column.key}>
                    {column.label}
                  </option>
                ))}
              </Select>
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-muted-foreground">Priority</span>
              <Select value={taskPriority} onChange={(e) => setTaskPriority(e.target.value)}>
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
              </Select>
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-muted-foreground">Milestone</span>
              <Select value={taskMilestone} onChange={(e) => setTaskMilestone(e.target.value)}>
                <option value="">None</option>
                {project.milestones.map((milestone) => (
                  <option key={milestone.id} value={milestone.id}>
                    {milestone.title}
                  </option>
                ))}
              </Select>
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-muted-foreground">Assignee</span>
              <Select value={taskAssignee} onChange={(e) => setTaskAssignee(e.target.value)}>
                <option value="">Unassigned</option>
                {users.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.name || user.email}
                  </option>
                ))}
              </Select>
            </label>
            <label className="space-y-1 text-sm sm:col-span-2">
              <span className="text-muted-foreground">Due date</span>
              <Input type="date" value={taskDue} onChange={(e) => setTaskDue(e.target.value)} />
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setTaskModal(false)}>
              Cancel
            </Button>
            <Button variant="gradient" onClick={addTask} disabled={savingTask}>
              {savingTask ? "Adding..." : "Add task"}
            </Button>
          </div>
        </div>
      </Modal>

      <Modal open={milestoneModal} onClose={() => setMilestoneModal(false)} title="Add milestone">
        <div className="space-y-3">
          <Input
            value={milestoneTitle}
            onChange={(e) => setMilestoneTitle(e.target.value)}
            placeholder="Milestone title"
          />
          <Input type="date" value={milestoneDue} onChange={(e) => setMilestoneDue(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setMilestoneModal(false)}>
              Cancel
            </Button>
            <Button variant="gradient" onClick={addMilestone} disabled={savingMilestone}>
              {savingMilestone ? "Adding..." : "Add milestone"}
            </Button>
          </div>
        </div>
      </Modal>

      <Modal open={settingsOpen} onClose={() => setSettingsOpen(false)} title="Project settings">
        <div className="space-y-3">
          <Input value={editName} onChange={(e) => setEditName(e.target.value)} />
          <Textarea
            value={editDescription}
            onChange={(e) => setEditDescription(e.target.value)}
            className="min-h-[80px]"
          />
          <div className="grid gap-3 sm:grid-cols-3">
            <Select value={editStatus} onChange={(e) => setEditStatus(e.target.value)}>
              {PROJECT_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </Select>
            <Input type="date" value={editStart} onChange={(e) => setEditStart(e.target.value)} />
            <Input type="date" value={editDue} onChange={(e) => setEditDue(e.target.value)} />
          </div>
          <div className="flex items-center justify-between pt-1">
            <Button variant="ghost" className="text-destructive" onClick={deleteProject}>
              <Trash2 className="h-4 w-4" /> Delete project
            </Button>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setSettingsOpen(false)}>
                Cancel
              </Button>
              <Button variant="gradient" onClick={saveSettings} disabled={savingSettings}>
                {savingSettings ? "Saving..." : "Save"}
              </Button>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
