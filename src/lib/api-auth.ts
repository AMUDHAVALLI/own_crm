import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import type { Role } from "@/types";

export interface AuthenticatedUser {
  id: string;
  role: Role;
  email: string | null | undefined;
  name: string | null | undefined;
}

export async function requireAuth(): Promise<
  | { user: AuthenticatedUser; errorResponse?: never }
  | { user?: never; errorResponse: Response }
> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return {
      errorResponse: Response.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  return {
    user: {
      id: session.user.id,
      role: session.user.role === "ADMIN" ? "ADMIN" : "USER",
      email: session.user.email,
      name: session.user.name,
    },
  };
}

export function isRecordOwnerOrAdmin(
  user: AuthenticatedUser,
  recordOwnerId: string
): boolean {
  return user.role === "ADMIN" || recordOwnerId === user.id;
}

export function isPrismaNotFound(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2025"
  );
}
