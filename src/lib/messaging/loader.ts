import type { AdminType, Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import type { SessionUser } from "@/lib/auth/session";
import {
  getAllowedRecipientsForUser,
  getReadableClassIdsForUser,
  type AllowedRecipients,
} from "@/lib/messaging/policy";

export interface MessageParty {
  id: string;
  firstName: string;
  lastName: string;
  identifier: string;
  role: Role;
  adminType: AdminType | null;
}

export interface MessageClassInfo {
  id: string;
  name: string;
  level: string;
  academicYear: string;
}

export interface SerializedMessage {
  id: string;
  schoolId: string;
  senderId: string;
  recipientId: string | null;
  classId: string | null;
  subject: string;
  body: string;
  readAt: string | null;
  isRead: boolean;
  createdAt: string;
  sender: MessageParty;
  recipient: MessageParty | null;
  class: MessageClassInfo | null;
}

export interface InboxPayload {
  inbox: SerializedMessage[];
  sent: SerializedMessage[];
  unreadCount: number;
  allowedRecipients: AllowedRecipients;
}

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

export async function loadInboxPayload(
  session: Pick<SessionUser, "id" | "schoolId" | "role" | "adminType">
): Promise<InboxPayload> {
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

  const inbox: SerializedMessage[] = inboxRows.map((m) => {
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

  const sent: SerializedMessage[] = sentRows.map((m) => ({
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

  return {
    inbox,
    sent,
    unreadCount: inbox.filter((m) => !m.isRead).length,
    allowedRecipients,
  };
}
