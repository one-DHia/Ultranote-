import { NextResponse } from "next/server";
import { z } from "zod";
import type { NotificationEvent, Prisma, Term, TermCode } from "@prisma/client";
import { prisma } from "@/lib/db";
import { parseJsonBodyNoUploads } from "@/lib/api/guards";
import { ApiError, jsonError, requireSession } from "@/lib/auth/rbac";

const TERM_ORDER: Record<TermCode, number> = {
  T1: 1,
  T2: 2,
  T3: 3,
};

function sortTerms(terms: Term[]): Term[] {
  return [...terms].sort((a, b) => TERM_ORDER[a.code] - TERM_ORDER[b.code]);
}

const patchTermSchema = z.object({
  code: z.enum(["T1", "T2", "T3"]),
  action: z.enum(["CLOSE", "OPEN"]),
  academicYear: z.string().trim().min(1).optional(),
});

export async function GET(req: Request) {
  try {
    const session = await requireSession(req);
    const url = new URL(req.url);
    const academicYearParam = url.searchParams.get("academicYear")?.trim();

    let academicYear = academicYearParam;
    if (!academicYear) {
      const school = await prisma.school.findUnique({
        where: { id: session.schoolId },
        select: { academicYear: true },
      });
      if (!school) {
        throw new ApiError(404, "NOT_FOUND", "School not found");
      }
      academicYear = school.academicYear;
    }

    const terms = await prisma.term.findMany({
      where: {
        schoolId: session.schoolId,
        academicYear,
      },
    });

    return NextResponse.json(
      { terms: sortTerms(terms), academicYear },
      { status: 200 }
    );
  } catch (err) {
    return jsonError(err);
  }
}

export async function PATCH(req: Request) {
  try {
    const session = await requireSession(req, ["ADMIN"]);
    const body = await parseJsonBodyNoUploads(req, patchTermSchema);

    const updatedTerms = await prisma.$transaction(async (tx) => {
      let academicYear = body.academicYear;
      if (!academicYear) {
        const school = await tx.school.findUnique({
          where: { id: session.schoolId },
          select: { academicYear: true },
        });
        if (!school) {
          throw new ApiError(404, "NOT_FOUND", "School not found");
        }
        academicYear = school.academicYear;
      }

      const terms = await tx.term.findMany({
        where: {
          schoolId: session.schoolId,
          academicYear,
        },
      });

      const byCode = new Map<TermCode, Term>(terms.map((t) => [t.code, t]));
      const t1 = byCode.get("T1");
      const t2 = byCode.get("T2");
      const t3 = byCode.get("T3");
      const target = byCode.get(body.code);

      if (!t1 || !t2 || !t3 || !target) {
        throw new ApiError(
          404,
          "NOT_FOUND",
          `Trimesters T1, T2, T3 are not initialized for academic year ${academicYear}`
        );
      }

      const now = new Date();
      const eventsToEmit: Array<{
        eventType: NotificationEvent;
        titleKey: string;
        termCode: TermCode;
      }> = [];

      if (body.action === "CLOSE") {
        if (target.status === "LOCKED" || target.status === "CLOSED") {
          throw new ApiError(
            409,
            "INVALID_TERM_TRANSITION",
            `Cannot close trimester ${body.code} when its status is ${target.status}`
          );
        }

        const closedTarget = await tx.term.updateMany({
          where: {
            id: target.id,
            status: "OPEN",
          },
          data: {
            status: "CLOSED",
            closedAt: now,
          },
        });

        if (closedTarget.count === 0) {
          throw new ApiError(
            409,
            "INVALID_TERM_TRANSITION",
            `Cannot close trimester ${body.code} because its status changed concurrently`
          );
        }

        eventsToEmit.push(
          {
            eventType: "TERM_CLOSED",
            titleKey: "notifications.termClosed",
            termCode: body.code,
          },
          {
            eventType: "RESULTS_PUBLISHED",
            titleKey: "notifications.resultsPublished",
            termCode: body.code,
          }
        );

        if (body.code === "T1" && t2.status === "LOCKED") {
          const unlockedT2 = await tx.term.updateMany({
            where: {
              id: t2.id,
              status: "LOCKED",
            },
            data: {
              status: "OPEN",
              openedAt: now,
              closedAt: null,
            },
          });
          if (unlockedT2.count > 0) {
            eventsToEmit.push({
              eventType: "TERM_OPENED",
              titleKey: "notifications.termOpened",
              termCode: "T2",
            });
          }
        } else if (body.code === "T2" && t3.status === "LOCKED") {
          const unlockedT3 = await tx.term.updateMany({
            where: {
              id: t3.id,
              status: "LOCKED",
            },
            data: {
              status: "OPEN",
              openedAt: now,
              closedAt: null,
            },
          });
          if (unlockedT3.count > 0) {
            eventsToEmit.push({
              eventType: "TERM_OPENED",
              titleKey: "notifications.termOpened",
              termCode: "T3",
            });
          }
        }
      } else {
        // action === "OPEN"
        if (target.status === "OPEN") {
          throw new ApiError(
            409,
            "INVALID_TERM_TRANSITION",
            `Trimester ${body.code} is already OPEN`
          );
        }

        if (body.code === "T2" && t1.status !== "CLOSED") {
          throw new ApiError(
            403,
            "TERM_LOCKED",
            "T1 must be CLOSED before opening T2"
          );
        }

        if (
          body.code === "T3" &&
          (t1.status !== "CLOSED" || t2.status !== "CLOSED")
        ) {
          throw new ApiError(
            403,
            "TERM_LOCKED",
            "T1 and T2 must be CLOSED before opening T3"
          );
        }

        if (target.status === "CLOSED") {
          if (body.code === "T1") {
            if (t2.status === "CLOSED" || t3.status !== "LOCKED") {
              throw new ApiError(
                409,
                "TERM_REOPEN_CONFLICT",
                "Cannot reopen T1 while T2 is closed or T3 is unlocked"
              );
            }
          } else if (body.code === "T2") {
            if (t3.status === "CLOSED") {
              throw new ApiError(
                409,
                "TERM_REOPEN_CONFLICT",
                "Cannot reopen T2 while T3 is closed"
              );
            }
          }
        }

        const expectedCurrentStatus = target.status;
        const openedTarget = await tx.term.updateMany({
          where: {
            id: target.id,
            status: expectedCurrentStatus,
          },
          data: {
            status: "OPEN",
            openedAt: now,
            closedAt: null,
          },
        });

        if (openedTarget.count === 0) {
          throw new ApiError(
            409,
            "INVALID_TERM_TRANSITION",
            `Cannot open trimester ${body.code} because its status changed concurrently`
          );
        }

        if (expectedCurrentStatus === "CLOSED") {
          if (body.code === "T1" && t2.status === "OPEN") {
            const relockedT2 = await tx.term.updateMany({
              where: {
                id: t2.id,
                status: "OPEN",
              },
              data: { status: "LOCKED" },
            });
            if (relockedT2.count === 0) {
              throw new ApiError(
                409,
                "TERM_REOPEN_CONFLICT",
                "Cannot reopen T1 while T2 is closed or unlocked"
              );
            }
          } else if (body.code === "T2" && t3.status === "OPEN") {
            const relockedT3 = await tx.term.updateMany({
              where: {
                id: t3.id,
                status: "OPEN",
              },
              data: { status: "LOCKED" },
            });
            if (relockedT3.count === 0) {
              throw new ApiError(
                409,
                "TERM_REOPEN_CONFLICT",
                "Cannot reopen T2 while T3 is closed"
              );
            }
          }
        }

        eventsToEmit.push({
          eventType: "TERM_OPENED",
          titleKey: "notifications.termOpened",
          termCode: body.code,
        });
      }

      if (eventsToEmit.length > 0) {
        const activeUsers = await tx.user.findMany({
          where: {
            schoolId: session.schoolId,
            isActive: true,
          },
          select: { id: true },
        });

        if (activeUsers.length > 0) {
          const notificationsData: Prisma.NotificationCreateManyInput[] = [];
          for (const event of eventsToEmit) {
            for (const user of activeUsers) {
              notificationsData.push({
                schoolId: session.schoolId,
                targetUserId: user.id,
                eventType: event.eventType,
                titleKey: event.titleKey,
                payload: {
                  term: event.termCode,
                  academicYear,
                },
              });
            }
          }
          await tx.notification.createMany({ data: notificationsData });
        }
      }

      const refreshed = await tx.term.findMany({
        where: {
          schoolId: session.schoolId,
          academicYear,
        },
      });

      return sortTerms(refreshed);
    });

    return NextResponse.json({ terms: updatedTerms }, { status: 200 });
  } catch (err) {
    return jsonError(err);
  }
}
