"use client";

import * as React from "react";
import { useParams } from "next/navigation";
import { Calendar, CheckCircle2, Circle, Loader2, FolderKanban } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface PublicTask {
  title: string;
  status: string;
  dueDate: string | null;
  priority: string;
}

interface PublicMilestone {
  title: string;
  dueDate: string | null;
  status: string;
  tasks: PublicTask[];
}

interface PublicProject {
  name: string;
  description: string | null;
  status: string;
  startDate: string | null;
  dueDate: string | null;
  owner: { name: string | null; email: string | null };
  progress: number;
  done: number;
  total: number;
  milestones: PublicMilestone[];
  ungroupedTasks: PublicTask[];
}

function StatusIcon({ status }: { status: string }) {
  if (status === "DONE") return <CheckCircle2 className="h-4 w-4 text-primary" />;
  if (status === "IN_PROGRESS")
    return <Loader2 className="h-4 w-4 animate-spin text-[#0084d1]" />;
  return <Circle className="h-4 w-4 text-muted-foreground" />;
}

export default function PublicProjectPage() {
  const params = useParams<{ token: string }>();
  const token = params.token;
  const [project, setProject] = React.useState<PublicProject | null>(null);
  const [notFound, setNotFound] = React.useState(false);

  React.useEffect(() => {
    fetch(`/api/public/projects/${token}`)
      .then((res) => {
        if (!res.ok) {
          setNotFound(true);
          return null;
        }
        return res.json();
      })
      .then((data) => {
        if (data?.project) setProject(data.project);
      })
      .catch(() => setNotFound(true));
  }, [token]);

  if (notFound) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted/30 p-4">
        <Card className="w-full max-w-md text-center">
          <CardContent className="py-12">
            <p className="font-semibold">This project link is not valid.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted/30 p-4 text-sm text-muted-foreground">
        Loading project status...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-sky-50 px-4 py-10 dark:from-slate-950 dark:to-sky-950/40">
      <div className="mx-auto max-w-3xl space-y-4">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-[oklch(60%_.118_184.704)] to-[#0084d1] text-white">
            <FolderKanban className="h-4 w-4" />
          </div>
          <div>
            <p className="text-sm font-semibold">{project.owner.name || "Delivery team"}</p>
            <p className="text-xs text-muted-foreground">Client project status</p>
          </div>
        </div>

        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-xl">{project.name}</CardTitle>
              <Badge variant="outline">{project.status}</Badge>
            </div>
            <CardDescription>
              {project.description || "Project delivery progress"}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>
                  {project.done} of {project.total} tasks complete
                </span>
                <span>{project.progress}%</span>
              </div>
              <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[oklch(60%_.118_184.704)] to-[#0084d1]"
                  style={{ width: `${project.progress}%` }}
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <Calendar className="h-4 w-4" />
                Start {project.startDate ? new Date(project.startDate).toLocaleDateString() : "TBC"}
              </span>
              <span className="flex items-center gap-1.5">
                <Calendar className="h-4 w-4" />
                Due {project.dueDate ? new Date(project.dueDate).toLocaleDateString() : "TBC"}
              </span>
            </div>
          </CardContent>
        </Card>

        {project.milestones.map((milestone) => (
          <Card key={milestone.title}>
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-base">{milestone.title}</CardTitle>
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
              </div>
              <CardDescription>
                {milestone.dueDate
                  ? `Due ${new Date(milestone.dueDate).toLocaleDateString()}`
                  : "No due date"}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-1.5">
              {milestone.tasks.length === 0 ? (
                <p className="text-sm text-muted-foreground">No tasks in this milestone.</p>
              ) : (
                milestone.tasks.map((task) => (
                  <div
                    key={task.title}
                    className="flex items-start gap-2 rounded-lg border border-border p-2 text-sm"
                  >
                    <StatusIcon status={task.status} />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{task.title}</p>
                      {task.dueDate && (
                        <p className="text-xs text-muted-foreground">
                          Due {new Date(task.dueDate).toLocaleDateString()}
                        </p>
                      )}
                    </div>
                    <Badge variant="outline" className="font-normal">
                      {task.priority}
                    </Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        ))}

        {project.ungroupedTasks.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Other tasks</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1.5">
              {project.ungroupedTasks.map((task) => (
                <div
                  key={task.title}
                  className="flex items-start gap-2 rounded-lg border border-border p-2 text-sm"
                >
                  <StatusIcon status={task.status} />
                  <p className="flex-1 font-medium">{task.title}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
