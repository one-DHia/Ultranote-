import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { parseJsonBodyNoUploads } from "@/lib/api/guards";
import { ApiError, jsonError, requireSession } from "@/lib/auth/rbac";
import {
  canSendMessage,
  getAllowedRecipientsForUser,
  getReadableClassIdsForUser,
  type RecipientTarget,
} from "@/lib/messaging/policy";

const MESSAGE_INCLUDE = {
  sender: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      identifier: true,
      role: true,
      adminType: true,
    },
  },
  recipient: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      identifier: true,
      role: true,
      adminType: true,
    },
  },
  class: {
    select: {
      id: true,
      name: true,
      level: true,
      academicYear: true,
    },
  },
} as const;

const createMessageSchema = z.object({
  recipientId: z.string().trim().min(1).optional(),
  classId: z.string().trim().min(1).optional(),
  subject: z.string().trim().min(1).max(200),
  body: z.string().trim().min(1).max(5000),
});

export async function GET(req: Request) {
  try {
    const session = await requireSession(req);
    const readableClassIds = await getReadableClassIdsForUser(session);

    const [inboxRows, sentRows, allowedRecipients] = await Promise.all([
      prisma.message.findMany({
        where: {
          schoolId: session.schoolId,
          OR: [
            { recipientId: session.id },
            ...(readableClassIds.length > 0
              ? [
                  {
                    classId: { in: readableClassIds },
                    senderId: { not: session.id },
                  },
                ]
              : []),
          ],
        },
        include: {
          ...MESSAGE_INCLUDE,
          reads: {
            where: { userId: session.id },
            select: { readAt: true },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.message.findMany({
        where: {
          schoolId: session.schoolId,
          senderId: session.id,
        },
        include: MESSAGE_INCLUDE,
        orderBy: { createdAt: "desc" },
      }),
      getAllowedRecipientsForUser(session),
    ]);

    const inbox = inboxRows.map((m) => {
      const isBroadcast = m.classId !== null;
      const broadcastReadAt = m.reads[0]?.readAt ?? null;
      const effectiveReadAt = isBroadcast ? broadcastReadAt : m.readAt;
      return {
        id: m.id,
        schoolId: m.schoolId,
        senderId: m.senderId,
        recipientId: m.recipientId,
        classId: m.classId,
        subject: m.subject,
        body: m.body,
        readAt: effectiveReadAt ? effectiveReadAt.toISOString() : null,
        isRead: effectiveReadAt !== null,
        createdAt: m.createdAt.toISOString(),
        sender: m.sender,
        recipient: m.recipient,
        class: m.class,
      };
    });

    const sent = sentRows.map((m) => ({
      id: m.id,
      schoolId: m.schoolId,
      senderId: m.senderId,
      recipientId: m.recipientId,
      classId: m.classId,
      subject: m.subject,
      body: m.body,
      readAt: m.readAt ? m.readAt.toISOString() : null,
      isRead: m.readAt !== null,
      createdAt: m.createdAt.toISOString(),
      sender: m.sender,
      recipient: m.recipient,
      class: m.class,
    }));

    const unreadCount = inbox.filter((m) => !m.isRead).length;

    return NextResponse.json(
      {
        inbox,
        sent,
        unreadCount,
        allowedRecipients,
      },
      { status: 200 }
    );
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(req: Request) {
  try {
    const session = await requireSession(req);
    const payload = await parseJsonBodyNoUploads(req, createMessageSchema);

    const hasRecipient = Boolean(payload.recipientId);
    const hasClass = Boolean(payload.classId);

    if (hasRecipient === hasClass) {
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "Exactly one of recipientId or classId must be provided"
      );
    }

    let target: RecipientTarget;

    if (payload.recipientId) {
      const targetUser = await prisma.user.findUnique({
        where: { id: payload.recipientId },
        select: {
          id: true,
          schoolId: true,
          role: true,
          adminType: true,
          isActive: true,
        },
      });

      if (!targetUser || !targetUser.isActive) {
        throw new ApiError(404, "NOT_FOUND", "Recipient user not found");
      }

      target = {
        kind: "USER",
        user: {
          id: targetUser.id,
          schoolId: targetUser.schoolId,
          role: targetUser.role,
          adminType: targetUser.adminType,
        },
      };
    } else {
      const targetClass = await prisma.class.findUnique({
        where: { id: payload.classId! },
        select: {
          id: true,
          schoolId: true,
        },
      });

      if (!targetClass) {
        throw new ApiError(404, "NOT_FOUND", "Target class not found");
      }

      target = {
        kind: "CLASS",
        classId: targetClass.id,
        schoolId: targetClass.schoolId,
      };
    }

    const allowed = await canSendMessage(session, target);
    if (!allowed) {
      throw new ApiError(
        403,
        "FORBIDDEN",
        "You are not authorized to send a message to this recipient"
      );
    }

    const created = await prisma.message.create({
      data: {
        schoolId: session.schoolId,
        senderId: session.id,
        recipientId: payload.recipientId ?? null,
        classId: payload.classId ?? null,
        subject: payload.subject,
        body: payload.body,
      },
      include: MESSAGE_INCLUDE,
    });

    return NextResponse.json(
      {
        message: {
          id: created.id,
          schoolId: created.schoolId,
          senderId: created.senderId,
          recipientId: created.recipientId,
          classId: created.classId,
          subject: created.subject,
          body: created.body,
          readAt: created.readAt ? created.readAt.toISOString() : null,
          isRead: false,
          createdAt: created.createdAt.toISOString(),
          sender: created.sender,
          recipient: created.recipient,
          class: created.class,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return jsonError(err);
  }
}
