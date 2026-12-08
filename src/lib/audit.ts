import { prisma } from "@/lib/prisma";

interface AuditInput {
  userId?: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
  ip?: string | null;
}

/** Writes a durable security/audit trail entry. Never throws into callers. */
export async function auditLog(input: AuditInput): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        userId: input.userId || null,
        action: input.action,
        entity: input.entity,
        entityId: input.entityId || null,
        metadata: input.metadata ? (input.metadata as object) : undefined,
        ip: input.ip || null,
      },
    });
  } catch (error) {
    console.error("Audit log write failed:", error);
  }
}

export function requestIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
}
