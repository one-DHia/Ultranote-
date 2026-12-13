import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { assertNoOptionalJsonUploads } from "@/lib/api/guards";
import { ApiError, jsonError, requireSession } from "@/lib/auth/rbac";
import { canUserReadClassMessage } from "@/lib/messaging/policy";

interface ReadRouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(req: Request, context: ReadRouteContext) {
  try {
    await assertNoOptionalJsonUploads(req);
    const session = await requireSession(req);
    const { id } = await context.params;

    const message = await prisma.message.findUnique({
      where: { id },
      select: {
        id: true,
        schoolId: true,
        recipientId: true,
        classId: true,
        readAt: true,
      },
    });

    if (!message) {
      throw new ApiError(404, "NOT_FOUND", "Message not found");
    }

    if (message.schoolId !== session.schoolId) {
      throw new ApiError(
        403,
        "FORBIDDEN",
        "Cannot access messages outside your school"
      );
    }

    if (message.recipientId) {
      if (message.recipientId !== session.id) {
        throw new ApiError(
          403,
          "FORBIDDEN",
          "Only the message recipient can mark a direct message as read"
        );
      }

      const readAt = message.readAt ?? new Date();
      const updated = await prisma.message.update({
        where: { id: message.id },
        data: { readAt },
        select: {
          id: true,
          readAt: true,
        },
      });

      return NextResponse.json(
        {
          messageId: updated.id,
          isRead: true,
          readAt: updated.readAt ? updated.readAt.toISOString() : readAt.toISOString(),
        },
        { status: 200 }
      );
    }

    if (message.classId) {
      const allowed = await canUserReadClassMessage(session, message.classId);
      if (!allowed) {
        throw new ApiError(
          403,
          "FORBIDDEN",
          "You are not authorized to mark this class announcement as read"
        );
      }

      const now = new Date();
      const readRecord = await prisma.messageRead.upsert({
        where: {
          messageId_userId: {
            messageId: message.id,
            userId: session.id,
          },
        },
        update: {},
        create: {
          messageId: message.id,
          userId: session.id,
          readAt: now,
        },
        select: {
          id: true,
          messageId: true,
          userId: true,
          readAt: true,
        },
      });

      return NextResponse.json(
        {
          messageId: readRecord.messageId,
          isRead: true,
          readAt: readRecord.readAt.toISOString(),
        },
        { status: 200 }
      );
    }

    throw new ApiError(400, "INVALID_MESSAGE", "Message has no valid target");
  } catch (err) {
    return jsonError(err);
  }
}
