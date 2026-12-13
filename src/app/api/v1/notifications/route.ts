import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { parseJsonBodyNoUploads } from "@/lib/api/guards";
import { ApiError, jsonError, requireSession } from "@/lib/auth/rbac";

const patchNotificationsSchema = z.object({
  id: z.string().trim().min(1).optional(),
  ids: z.array(z.string().trim().min(1)).min(1).optional(),
  markAll: z.boolean().optional(),
  all: z.boolean().optional(),
});

export async function GET(req: Request) {
  try {
    const session = await requireSession(req);

    const [rows, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: {
          schoolId: session.schoolId,
          targetUserId: session.id,
        },
        orderBy: { createdAt: "desc" },
        take: 50,
        select: {
          id: true,
          eventType: true,
          titleKey: true,
          payload: true,
          readAt: true,
          createdAt: true,
        },
      }),
      prisma.notification.count({
        where: {
          schoolId: session.schoolId,
          targetUserId: session.id,
          readAt: null,
        },
      }),
    ]);

    const notifications = rows.map((n) => ({
      id: n.id,
      eventType: n.eventType,
      titleKey: n.titleKey,
      payload:
        typeof n.payload === "object" && n.payload !== null && !Array.isArray(n.payload)
          ? (n.payload as Record<string, unknown>)
          : {},
      readAt: n.readAt ? n.readAt.toISOString() : null,
      createdAt: n.createdAt.toISOString(),
    }));

    return NextResponse.json(
      {
        notifications,
        unreadCount,
      },
      { status: 200 }
    );
  } catch (err) {
    return jsonError(err);
  }
}

export async function PATCH(req: Request) {
  try {
    const session = await requireSession(req);
    const body = await parseJsonBodyNoUploads(req, patchNotificationsSchema);

    const shouldMarkAll = body.markAll === true || body.all === true;

    if (!shouldMarkAll && !body.id && !body.ids) {
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "Provide id, ids, or markAll: true"
      );
    }

    const now = new Date();
    let updatedCount = 0;
    let updatedNotification: {
      id: string;
      eventType: string;
      titleKey: string;
      payload: Record<string, unknown>;
      readAt: string | null;
      createdAt: string;
    } | null = null;

    if (shouldMarkAll) {
      const result = await prisma.notification.updateMany({
        where: {
          schoolId: session.schoolId,
          targetUserId: session.id,
          readAt: null,
        },
        data: { readAt: now },
      });
      updatedCount = result.count;
    } else if (body.id) {
      const existing = await prisma.notification.findFirst({
        where: {
          id: body.id,
          schoolId: session.schoolId,
          targetUserId: session.id,
        },
        select: {
          id: true,
          readAt: true,
        },
      });

      if (!existing) {
        throw new ApiError(404, "NOT_FOUND", "Notification not found");
      }

      const updated = await prisma.notification.update({
        where: { id: existing.id },
        data: { readAt: existing.readAt ?? now },
        select: {
          id: true,
          eventType: true,
          titleKey: true,
          payload: true,
          readAt: true,
          createdAt: true,
        },
      });
      updatedCount = existing.readAt ? 0 : 1;
      updatedNotification = {
        id: updated.id,
        eventType: updated.eventType,
        titleKey: updated.titleKey,
        payload:
          typeof updated.payload === "object" &&
          updated.payload !== null &&
          !Array.isArray(updated.payload)
            ? (updated.payload as Record<string, unknown>)
            : {},
        readAt: updated.readAt ? updated.readAt.toISOString() : null,
        createdAt: updated.createdAt.toISOString(),
      };
    } else if (body.ids) {
      const result = await prisma.notification.updateMany({
        where: {
          id: { in: body.ids },
          schoolId: session.schoolId,
          targetUserId: session.id,
          readAt: null,
        },
        data: { readAt: now },
      });
      updatedCount = result.count;
    }

    const unreadCount = await prisma.notification.count({
      where: {
        schoolId: session.schoolId,
        targetUserId: session.id,
        readAt: null,
      },
    });

    return NextResponse.json(
      {
        updatedCount,
        unreadCount,
        ...(updatedNotification ? { notification: updatedNotification } : {}),
      },
      { status: 200 }
    );
  } catch (err) {
    return jsonError(err);
  }
}
