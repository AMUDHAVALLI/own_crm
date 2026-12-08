import { prisma } from "@/lib/prisma";

interface NotifyInput {
  userId: string;
  title: string;
  message: string;
  type?: "INFO" | "SUCCESS" | "WARNING" | "ERROR";
  link?: string;
}

export async function notify(input: NotifyInput): Promise<void> {
  try {
    await prisma.notification.create({
      data: {
        userId: input.userId,
        title: input.title,
        message: input.message,
        type: input.type || "INFO",
        link: input.link || null,
      },
    });
  } catch (error) {
    console.error("Notification write failed:", error);
  }
}
