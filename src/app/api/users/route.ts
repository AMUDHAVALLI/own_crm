import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import bcrypt from "bcryptjs";
import { z } from "zod";

export async function GET() {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  try {
    if (user.role !== "ADMIN") {
      const me = await prisma.user.findUnique({
        where: { id: user.id },
        select: { id: true, name: true, email: true, role: true },
      });
      return Response.json({ users: me ? [me] : [] });
    }

    const users = await prisma.user.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
        _count: { select: { leads: true, calls: true, tasks: true } },
      },
      orderBy: { createdAt: "asc" },
    });

    return Response.json({ users });
  } catch (error) {
    console.error("Users list error:", error);
    return Response.json({ error: "Failed to fetch users" }, { status: 500 });
  }
}

const createUserSchema = z.object({
  name: z.string().trim().min(1, "Name is required"),
  email: z.string().trim().email("Valid email is required"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  role: z.enum(["USER", "ADMIN"]).default("USER"),
});

export async function POST(request: Request) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  if (user.role !== "ADMIN") {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const validated = createUserSchema.parse(body);
    const normalizedEmail = validated.email.toLowerCase();

    const existing = await prisma.user.findFirst({
      where: { email: { equals: normalizedEmail, mode: "insensitive" } },
    });

    if (existing) {
      return Response.json({ error: "A user with this email already exists" }, { status: 409 });
    }

    const hashedPassword = await bcrypt.hash(validated.password, 12);

    const created = await prisma.user.create({
      data: {
        name: validated.name,
        email: normalizedEmail,
        password: hashedPassword,
        role: validated.role,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
      },
    });

    return Response.json(created, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.issues[0]?.message || "Validation error" }, { status: 400 });
    }
    console.error("Create user error:", error);
    return Response.json({ error: "Failed to create user" }, { status: 500 });
  }
}

const updateRoleSchema = z.object({
  userId: z.string().min(1),
  role: z.enum(["USER", "ADMIN"]),
});

export async function PATCH(request: Request) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  if (user.role !== "ADMIN") {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const validated = updateRoleSchema.parse(body);

    if (validated.userId === user.id && validated.role !== "ADMIN") {
      return Response.json({ error: "You cannot demote your own admin role" }, { status: 400 });
    }

    const updated = await prisma.user.update({
      where: { id: validated.userId },
      data: { role: validated.role },
      select: { id: true, name: true, email: true, role: true },
    });

    return Response.json(updated);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.issues[0]?.message || "Validation error" }, { status: 400 });
    }
    console.error("Update user role error:", error);
    return Response.json({ error: "Failed to update user" }, { status: 500 });
  }
}
