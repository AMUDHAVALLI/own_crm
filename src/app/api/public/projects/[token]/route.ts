import { prisma } from "@/lib/prisma";

/** Read-only client-facing project status view. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  const project = await prisma.project.findUnique({
    where: { shareToken: token },
    include: {
      user: { select: { name: true, email: true } },
      milestones: {
        orderBy: { sortOrder: "asc" },
        include: { tasks: { orderBy: { sortOrder: "asc" } } },
      },
      tasks: { orderBy: { sortOrder: "asc" } },
    },
  });
  if (!project) return Response.json({ error: "Project not found" }, { status: 404 });

  const tasks = project.tasks;
  const done = tasks.filter((task) => task.status === "DONE").length;

  return Response.json({
    project: {
      name: project.name,
      description: project.description,
      status: project.status,
      startDate: project.startDate,
      dueDate: project.dueDate,
      owner: { name: project.user.name, email: project.user.email },
      progress: tasks.length === 0 ? 0 : Math.round((done / tasks.length) * 100),
      done,
      total: tasks.length,
      milestones: project.milestones.map((milestone) => ({
        title: milestone.title,
        dueDate: milestone.dueDate,
        status: milestone.status,
        tasks: milestone.tasks.map((task) => ({
          title: task.title,
          status: task.status,
          dueDate: task.dueDate,
          priority: task.priority,
        })),
      })),
      ungroupedTasks: tasks
        .filter((task) => !task.milestoneId)
        .map((task) => ({
          title: task.title,
          status: task.status,
          dueDate: task.dueDate,
          priority: task.priority,
        })),
    },
  });
}
