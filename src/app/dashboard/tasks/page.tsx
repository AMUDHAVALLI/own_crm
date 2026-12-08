"use client";

import * as React from "react";
import { Clock, Plus, CheckCircle, Filter, List } from "lucide-react";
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
import { Modal } from "@/components/ui/modal";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  TaskItem,
  TaskEmptyState,
  type TaskRecord,
} from "@/components/tasks/task-item";
import { TaskForm } from "@/components/tasks/task-form";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

interface TasksResponse {
  tasks: TaskRecord[];
  total: number;
  overdueCount: number;
  todayCount: number;
  upcomingCount: number;
  allCount: number;
}

type Tab = "today" | "upcoming" | "overdue" | "all";

export default function TasksPage() {
  const { toast } = useToast();
  const [tasks, setTasks] = React.useState<TaskRecord[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [tab, setTab] = React.useState<Tab>("today");
  const [priorityFilter, setPriorityFilter] = React.useState("");
  const [counts, setCounts] = React.useState({
    overdue: 0,
    today: 0,
    upcoming: 0,
    all: 0,
  });

  const [quickTitle, setQuickTitle] = React.useState("");
  const [quickAdding, setQuickAdding] = React.useState(false);

  const [showForm, setShowForm] = React.useState(false);
  const [editingTask, setEditingTask] = React.useState<TaskRecord | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [deleteTarget, setDeleteTarget] = React.useState<TaskRecord | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const [leads, setLeads] = React.useState<
    Array<{ id: string; name: string; company: string | null }>
  >([]);

  const fetchTasks = React.useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (tab === "today") params.set("today", "true");
      if (tab === "upcoming") params.set("upcoming", "true");
      if (tab === "overdue") params.set("overdue", "true");
      if (priorityFilter) params.set("priority", priorityFilter);
      params.set("page", "1");
      params.set("pageSize", "50");

      const res = await fetch(`/api/tasks?${params.toString()}`);
      if (!res.ok) return;
      const data: TasksResponse = await res.json();
      setTasks(data.tasks || []);
      setCounts({
        overdue: data.overdueCount ?? 0,
        today: data.todayCount ?? 0,
        upcoming: data.upcomingCount ?? 0,
        all: data.allCount ?? 0,
      });
    } catch {
      toast({ type: "error", title: "Failed to load tasks" });
    } finally {
      setLoading(false);
    }
  }, [tab, priorityFilter, toast]);

  React.useEffect(() => {
    void fetchTasks();
  }, [fetchTasks]);

  React.useEffect(() => {
    fetch("/api/leads?pageSize=100")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.leads) {
          setLeads(data.leads);
        }
      })
      .catch(() => {});
  }, []);

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = quickTitle.trim();
    if (!title) return;
    setQuickAdding(true);
    try {
      const due = new Date();
      if (tab === "upcoming") due.setDate(due.getDate() + 1);
      due.setHours(17, 0, 0, 0);

      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          dueDate: due,
          priority: "MEDIUM",
          status: "TODO",
        }),
      });
      if (res.ok) {
        setQuickTitle("");
        toast({ type: "success", title: "Quick task added" });
        await fetchTasks();
      } else {
        toast({ type: "error", title: "Could not add task" });
      }
    } catch {
      toast({ type: "error", title: "Network error" });
    } finally {
      setQuickAdding(false);
    }
  };

  const handleToggle = async (id: string) => {
    const task = tasks.find((t) => t.id === id);
    if (!task) return;
    try {
      const nextStatus = task.status === "DONE" ? "TODO" : "DONE";
      const res = await fetch(`/api/tasks/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (res.ok) {
        toast({
          type: "success",
          title: nextStatus === "DONE" ? "Task completed" : "Task reopened",
        });
        await fetchTasks();
      }
    } catch {
      toast({ type: "error", title: "Failed to update task" });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/tasks/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        toast({ type: "success", title: "Task deleted" });
        setDeleteTarget(null);
        await fetchTasks();
      } else {
        toast({ type: "error", title: "Failed to delete task" });
      }
    } catch {
      toast({ type: "error", title: "Network error" });
    } finally {
      setDeleting(false);
    }
  };

  const handleSave = async (data: {
    title: string;
    dueDate: Date;
    priority: string;
    status: string;
    leadId: string | null;
  }) => {
    setSaving(true);
    try {
      const isEdit = Boolean(editingTask);
      const url = isEdit ? `/api/tasks/${editingTask!.id}` : "/api/tasks";
      const method = isEdit ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });

      if (res.ok) {
        toast({
          type: "success",
          title: isEdit ? "Task updated" : "Task created",
        });
        setShowForm(false);
        setEditingTask(null);
        await fetchTasks();
      } else {
        const err = await res.json().catch(() => ({}));
        toast({
          type: "error",
          title: "Failed to save task",
          description: err.error,
        });
      }
    } catch {
      toast({ type: "error", title: "Network error" });
    } finally {
      setSaving(false);
    }
  };

  const tabMeta: Array<{
    key: Tab;
    label: string;
    count: number;
    icon: React.ElementType;
  }> = [
    { key: "today", label: "Today", count: counts.today, icon: CheckCircle },
    { key: "upcoming", label: "Upcoming", count: counts.upcoming, icon: Clock },
    { key: "overdue", label: "Overdue", count: counts.overdue, icon: Filter },
    { key: "all", label: "All Tasks", count: counts.all, icon: List },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Tasks</h1>
          <p className="text-sm text-muted-foreground">
            Track daily reminders, follow-up action items, and deal next steps
          </p>
        </div>
        <Button
          variant="gradient"
          onClick={() => {
            setEditingTask(null);
            setShowForm(true);
          }}
        >
          <Plus className="h-4 w-4" />
          New Task
        </Button>
      </div>

      {/* Quick Inline Add Bar */}
      <Card>
        <CardContent className="p-4">
          <form onSubmit={handleQuickAdd} className="flex flex-col gap-2 sm:flex-row">
            <Input
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              placeholder="Quick add a task (e.g. Send pricing sheet to Acme)... press Enter"
              className="flex-1"
            />
            <Button type="submit" variant="sky" disabled={quickAdding || !quickTitle.trim()}>
              <Plus className="h-4 w-4" />
              {quickAdding ? "Adding..." : "Quick Add"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Tabs + Priority Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {tabMeta.map((item) => {
            const Icon = item.icon;
            const isActive = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setLoading(true);
                  setTab(item.key);
                }}
                className={cn(
                  "inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition-all cursor-pointer",
                  isActive
                    ? "bg-gradient-to-r from-[oklch(60%_.118_184.704)] to-[#0084d1] text-white shadow-sm"
                    : "bg-card border border-border text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 text-[11px] font-semibold",
                    isActive
                      ? "bg-white/20 text-white"
                      : "bg-muted text-foreground"
                  )}
                >
                  {item.count}
                </span>
              </button>
            );
          })}
        </div>

        <Select
          value={priorityFilter}
          onChange={(e) => {
            setLoading(true);
            setPriorityFilter(e.target.value);
          }}
          className="h-9 w-40 text-xs"
        >
          <option value="">All Priorities</option>
          <option value="HIGH">High Priority</option>
          <option value="MEDIUM">Medium Priority</option>
          <option value="LOW">Low Priority</option>
        </Select>
      </div>

      {/* Stats Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Overdue
            </CardTitle>
            <Badge variant="destructive">{counts.overdue}</Badge>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">Tasks past due time</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Due Today
            </CardTitle>
            <Badge variant="sky">{counts.today}</Badge>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">Scheduled for today</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Tasks
            </CardTitle>
            <Badge variant="success">{counts.all}</Badge>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">Across all timeframes</p>
          </CardContent>
        </Card>
      </div>

      {/* Task List */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">
            {tab.charAt(0).toUpperCase() + tab.slice(1)} Tasks
          </CardTitle>
          <CardDescription>
            {tasks.length} task{tasks.length !== 1 ? "s" : ""} shown (sorted by priority &amp; due time)
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex h-48 items-center justify-center">
              <p className="text-sm text-muted-foreground">Loading tasks...</p>
            </div>
          ) : tasks.length === 0 ? (
            <TaskEmptyState
              title="No tasks here"
              description={
                tab === "today"
                  ? "You are all caught up for today!"
                  : tab === "overdue"
                  ? "No overdue tasks. Great job!"
                  : tab === "upcoming"
                  ? "No upcoming tasks scheduled yet."
                  : "Create your first task using Quick Add above."
              }
            />
          ) : (
            <div className="space-y-2.5">
              {tasks.map((task) => (
                <TaskItem
                  key={task.id}
                  task={task}
                  onToggle={handleToggle}
                  onDelete={(t) => setDeleteTarget(t)}
                  onEdit={(t) => {
                    setEditingTask(t);
                    setShowForm(true);
                  }}
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Modal
        open={showForm}
        onClose={() => {
          setShowForm(false);
          setEditingTask(null);
        }}
        title={editingTask ? "Edit Task" : "Create New Task"}
        description="Link tasks to leads and organize by priority."
      >
        <TaskForm
          task={editingTask}
          leads={leads}
          onSubmit={handleSave}
          onCancel={() => {
            setShowForm(false);
            setEditingTask(null);
          }}
          loading={saving}
        />
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title={`Delete task "${deleteTarget?.title || ""}"?`}
        description="This permanently removes the task from your schedule."
        confirmLabel="Delete Task"
      />
    </div>
  );
}
