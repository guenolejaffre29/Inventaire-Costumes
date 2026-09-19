import type { PrismaClient } from "@prisma/client";

interface LogActivityInput {
  userId: string;
  entityType: string;
  entityId: string;
  action: "create" | "update" | "delete";
  summary: string;
}

export function logActivity(prisma: PrismaClient, input: LogActivityInput): Promise<unknown> {
  return prisma.activityLog.create({ data: input });
}
