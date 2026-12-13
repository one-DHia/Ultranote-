"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import type { AttendanceStatus, TermCode } from "@prisma/client";
import { CheckCircle2, CheckSquare, Clock } from "lucide-react";
import {
  AppShell,
  type AppShellNotification,
  type TermSummary,
} from "@/components/layout/AppShell";
import {
  getStatusBadgeClass,
  type AttendanceRecordItem,
} from "@/components/attendance/StudentAbsencesClient";
import type { Locale } from "@/i18n/request";
import type { SessionUser } from "@/lib/auth/session";

export interface TeacherSlotOption {
  id: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  room: string;
  classSubject: {
    id: string;
    classId: string;
    class: {
      id: string;
      name: string;
      level: string;
      academicYear: string;
    };
    subject: {
      id: string;
      nameFr: string;
      nameAr: string;
      nameEn: string;
    };
  };
}

export interface RollCallStudentItem {
  id: string;
  firstName: string;
  lastName: string;
  identifier: string;
}

type RollCallChoice = "PRESENT" | "ABSENT" | "LATE";

interface TeacherAttendanceClientProps {
  locale: Locale;
  sessionUser: SessionUser;
  schoolName: string;
  schoolYear: string;
  trimesters: TermSummary[];
  activeTerm: TermCode;
  unreadMailCount: number;
  notifications: AppShellNotification[];
  slots: TeacherSlotOption[];
  studentsByClassId: Record<string, RollCallStudentItem[]>;
  initialDate: string;
  initialSlotAttendances: AttendanceRecordItem[];
  teacherAbsences: AttendanceRecordItem[];
}

export function TeacherAttendanceClient({
  locale,
  sessionUser,
  schoolName,
  schoolYear,
  trimesters,
  activeTerm,
  unreadMailCount,
  notifications,
  slots,
  studentsByClassId,
  initialDate,
  initialSlotAttendances,
  teacherAbsences,
}: TeacherAttendanceClientProps) {
  const t = useTranslations("attendance");
  const tDays = useTranslations("schedule.days");
  const tCommon = useTranslations("common");

  const [selectedTerm, setSelectedTerm] = useState<TermCode>(activeTerm);
  const [selectedSlotId, setSelectedSlotId] = useState<string>(
    slots[0]?.id ?? ""
  );
  const [selectedDate, setSelectedDate] = useState<string>(initialDate);

  const [slotAttendances, setSlotAttendances] = useState<
    AttendanceRecordItem[]
  >(initialSlotAttendances);
  const [choices, setChoices] = useState<Record<string, RollCallChoice>>({});
  const [excusedStudentIds, setExcusedStudentIds] = useState<Set<string>>(
    () => new Set()
  );

  const [loadingSlot, setLoadingSlot] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const initials =
    `${sessionUser.firstName.charAt(0)}${sessionUser.lastName.charAt(0)}`.toUpperCase();

  const getLocalizedSubjectName = useCallback(
    (sub: { nameFr: string; nameAr: string; nameEn: string }) => {
      if (locale === "ar") return sub.nameAr;
      if (locale === "en") return sub.nameEn;
      return sub.nameFr;
    },
    [locale]
  );

  const formatDate = useCallback(
    (iso: string) => {
      try {
        return new Intl.DateTimeFormat(locale === "ar" ? "ar-DZ" : locale, {
          dateStyle: "medium",
          timeZone: "UTC",
        }).format(new Date(iso));
      } catch {
        return iso.slice(0, 10);
      }
    },
    [locale]
  );

  const selectedSlot = useMemo(
    () => slots.find((s) => s.id === selectedSlotId) ?? null,
    [slots, selectedSlotId]
  );

  const classStudents = useMemo(() => {
    if (!selectedSlot) return [];
    return studentsByClassId[selectedSlot.classSubject.classId] ?? [];
  }, [selectedSlot, studentsByClassId]);

  // Sync choices & excused set whenever slotAttendances or classStudents update
  useEffect(() => {
    const byStudent = new Map<string, AttendanceStatus>();
    for (const row of slotAttendances) {
      byStudent.set(row.targetUserId, row.status);
    }

    const nextChoices: Record<string, RollCallChoice> = {};
    const nextExcused = new Set<string>();
    for (const stu of classStudents) {
      const existingStatus = byStudent.get(stu.id);
      if (existingStatus === "EXCUSED") {
        nextExcused.add(stu.id);
      } else if (
        existingStatus === "PRESENT" ||
        existingStatus === "ABSENT" ||
        existingStatus === "LATE"
      ) {
        nextChoices[stu.id] = existingStatus;
      } else {
        nextChoices[stu.id] = "PRESENT";
      }
    }
    setChoices(nextChoices);
    setExcusedStudentIds(nextExcused);
  }, [slotAttendances, classStudents]);

  const loadSlotAttendance = useCallback(
    async (slotId: string, dateStr: string) => {
      if (!slotId || !dateStr) return;
      setLoadingSlot(true);
      setErrorMsg(null);
      try {
        const params = new URLSearchParams({
          scheduleSlotId: slotId,
          date: dateStr,
          role: "STUDENT",
        });
        const res = await fetch(`/api/v1/attendance?${params.toString()}`);
        const data = await res.json();
        if (!res.ok) {
          setErrorMsg(data?.error?.message ?? t("genericError"));
          return;
        }
        setSlotAttendances(data.attendances ?? []);
      } catch {
        setErrorMsg(t("genericError"));
      } finally {
        setLoadingSlot(false);
      }
    },
    [t]
  );

  const handleSlotChange = async (nextSlotId: string) => {
    setSelectedSlotId(nextSlotId);
    setFeedback(null);
    await loadSlotAttendance(nextSlotId, selectedDate);
  };

  const handleDateChange = async (nextDate: string) => {
    setSelectedDate(nextDate);
    setFeedback(null);
    await loadSlotAttendance(selectedSlotId, nextDate);
  };

  const handleChoiceClick = (studentId: string, status: RollCallChoice) => {
    setExcusedStudentIds((prev) => {
      if (!prev.has(studentId)) return prev;
      const copy = new Set(prev);
      copy.delete(studentId);
      return copy;
    });
    setChoices((prev) => ({
      ...prev,
      [studentId]: status,
    }));
  };

  const handleSubmitRollCall = async () => {
    if (!selectedSlot || !selectedDate) return;
    const entries = classStudents
      .filter((stu) => !excusedStudentIds.has(stu.id))
      .map((stu) => ({
        targetUserId: stu.id,
        status: choices[stu.id] ?? "PRESENT",
      }));

    if (entries.length === 0) return;

    setSaving(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/v1/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scheduleSlotId: selectedSlot.id,
          date: selectedDate,
          entries,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data?.error?.message ?? t("genericError"));
        return;
      }
      setFeedback(t("rollcallSaved"));
      await loadSlotAttendance(selectedSlot.id, selectedDate);
    } catch {
      setErrorMsg(t("genericError"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell
      role="TEACHER"
      locale={locale}
      schoolName={schoolName}
      schoolYear={schoolYear}
      user={{
        id: sessionUser.id,
        fullName: `${sessionUser.firstName} ${sessionUser.lastName}`,
        identifier: sessionUser.identifier,
        initials,
      }}
      pageTitle={t("teacherPageTitle")}
      contextBadge={t("contextTeacher")}
      trimesters={trimesters}
      activeTerm={selectedTerm}
      onTermChange={setSelectedTerm}
      unreadMailCount={unreadMailCount}
      notifications={notifications}
    >
      <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md lg:p-gutter-lg flex flex-col gap-gutter-xs">
        <h2 className="font-headline text-headline-md text-on-surface">
          {t("teacherPageTitle")}
        </h2>
        <p className="font-body text-body-md text-on-surface-variant">
          {t("teacherPageSubtitle")}
        </p>
      </section>

      {feedback && (
        <div
          role="status"
          className="p-gutter-md rounded-md bg-success-container text-on-success-container border border-outline-variant flex items-center gap-gutter-sm font-label text-label-lg"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden={true} />
          <span>{feedback}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="p-gutter-md rounded-md bg-error-container text-on-error-container border border-outline-variant font-label text-label-lg"
        >
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        {/* Slot Roll-Call Sheet */}
        <section className="lg:col-span-7 bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
          <header className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <div className="flex flex-col gap-gutter-xs">
              <div className="flex items-center gap-gutter-sm">
                <CheckSquare
                  className="w-5 h-5 text-primary-container shrink-0"
                  aria-hidden={true}
                />
                <h3 className="font-headline text-headline-md text-on-surface">
                  {t("rollcallTitle")}
                </h3>
              </div>
              <p className="font-body text-body-md text-on-surface-variant">
                {t("rollcallSubtitle")}
              </p>
            </div>

            {selectedSlot && classStudents.length > 0 && (
              <button
                type="button"
                disabled={saving || loadingSlot}
                onClick={handleSubmitRollCall}
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-primary-container text-on-primary-container hover:bg-primary disabled:opacity-60 transition-colors duration-state-change font-label text-label-lg"
              >
                <span>
                  {saving ? t("savingRollcall") : t("validateRollcall")}
                </span>
              </button>
            )}
          </header>

          {slots.length === 0 ? (
            <p className="py-gutter-lg text-center font-body text-body-md text-on-surface-variant">
              {t("noSlotsAssigned")}
            </p>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-lg text-on-surface">
                    {t("slotLabel")}
                  </span>
                  <select
                    value={selectedSlotId}
                    onChange={(e) => handleSlotChange(e.target.value)}
                    className="rounded border border-outline-variant bg-surface-container-lowest px-gutter-sm py-gutter-sm font-body text-body-md text-on-surface"
                  >
                    {slots.map((slot) => (
                      <option key={slot.id} value={slot.id}>
                        {tDays(String(slot.dayOfWeek))} {slot.startTime}–
                        {slot.endTime} · {slot.classSubject.class.name} ·{" "}
                        {getLocalizedSubjectName(slot.classSubject.subject)}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-lg text-on-surface">
                    {t("dateLabel")}
                  </span>
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => handleDateChange(e.target.value)}
                    className="rounded border border-outline-variant bg-surface-container-lowest px-gutter-sm py-gutter-sm font-mono text-mono-md tabular-nums text-on-surface"
                  />
                </label>
              </div>

              {loadingSlot ? (
                <p className="py-gutter-lg text-center font-body text-body-md text-on-surface-variant">
                  {tCommon("loading")}
                </p>
              ) : classStudents.length === 0 ? (
                <p className="py-gutter-lg text-center font-body text-body-md text-on-surface-variant">
                  {t("noStudentsInClass")}
                </p>
              ) : (
                <div className="divide-y divide-outline-variant border border-outline-variant rounded">
                  {classStudents.map((stu) => {
                    const isExcused = excusedStudentIds.has(stu.id);
                    const choice = choices[stu.id] ?? "PRESENT";

                    return (
                      <div
                        key={stu.id}
                        className="px-gutter-md py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm hover:bg-surface-container-low transition-colors duration-state-change"
                      >
                        <div className="flex flex-col min-w-0">
                          <span className="font-title text-title-md text-on-surface">
                            {stu.firstName} {stu.lastName}
                          </span>
                          <span className="font-mono text-label-sm text-on-surface-variant truncate">
                            {stu.identifier}
                          </span>
                        </div>

                        <div className="flex items-center gap-gutter-sm">
                          {isExcused && (
                            <span className="px-gutter-sm py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-label text-label-sm">
                              {t("statuses.EXCUSED")}
                            </span>
                          )}
                          <div
                            role="group"
                            aria-label={`${stu.firstName} ${stu.lastName}`}
                            className="inline-flex items-center gap-gutter-xs"
                          >
                            <button
                              type="button"
                              onClick={() => handleChoiceClick(stu.id, "PRESENT")}
                              aria-pressed={!isExcused && choice === "PRESENT"}
                              className={`px-gutter-sm py-gutter-xs rounded font-label text-label-sm transition-colors duration-state-change ${
                                !isExcused && choice === "PRESENT"
                                  ? "bg-success-container text-on-success-container"
                                  : "bg-surface-container-low text-on-surface-variant hover:bg-surface-container"
                              }`}
                            >
                              {t("shortCodes.PRESENT")}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleChoiceClick(stu.id, "ABSENT")}
                              aria-pressed={!isExcused && choice === "ABSENT"}
                              className={`px-gutter-sm py-gutter-xs rounded font-label text-label-sm transition-colors duration-state-change ${
                                !isExcused && choice === "ABSENT"
                                  ? "bg-error-container text-on-error-container"
                                  : "bg-surface-container-low text-on-surface-variant hover:bg-surface-container"
                              }`}
                            >
                              {t("shortCodes.ABSENT")}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleChoiceClick(stu.id, "LATE")}
                              aria-pressed={!isExcused && choice === "LATE"}
                              className={`px-gutter-sm py-gutter-xs rounded font-label text-label-sm transition-colors duration-state-change ${
                                !isExcused && choice === "LATE"
                                  ? "bg-warning-container text-on-warning-container"
                                  : "bg-surface-container-low text-on-surface-variant hover:bg-surface-container"
                              }`}
                            >
                              {t("shortCodes.LATE")}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="p-gutter-sm rounded bg-surface-container-low border border-outline-variant flex items-center justify-between gap-gutter-sm">
                <span className="font-body text-body-md text-on-surface-variant">
                  {t("rollcallLegend")}
                </span>
              </div>
            </>
          )}
        </section>

        {/* Teacher's Own Recorded Absences (Read-Only) */}
        <section className="lg:col-span-5 bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
          <header className="flex flex-col gap-gutter-xs">
            <div className="flex items-center gap-gutter-sm">
              <Clock
                className="w-5 h-5 text-secondary shrink-0"
                aria-hidden={true}
              />
              <h3 className="font-headline text-headline-md text-on-surface">
                {t("myTeacherAbsencesTitle")}
              </h3>
            </div>
            <p className="font-body text-body-md text-on-surface-variant">
              {t("myTeacherAbsencesSubtitle")}
            </p>
          </header>

          {teacherAbsences.length === 0 ? (
            <p className="py-gutter-md text-center font-body text-body-md text-on-surface-variant">
              {t("noTeacherAbsences")}
            </p>
          ) : (
            <div className="divide-y divide-outline-variant border border-outline-variant rounded">
              {teacherAbsences.map((row) => (
                <div
                  key={row.id}
                  className="p-gutter-sm flex flex-col gap-gutter-xs"
                >
                  <div className="flex items-center justify-between gap-gutter-sm">
                    <span className="font-mono text-mono-md tabular-nums text-on-surface">
                      {formatDate(row.date)}
                    </span>
                    <span
                      className={`inline-flex items-center px-gutter-sm py-0.5 rounded-full font-label text-label-sm ${getStatusBadgeClass(
                        row.status
                      )}`}
                    >
                      {t(`statuses.${row.status}`)}
                    </span>
                  </div>
                  {row.scheduleSlot && (
                    <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
                      {tDays(String(row.scheduleSlot.dayOfWeek))}{" "}
                      {row.scheduleSlot.startTime}–{row.scheduleSlot.endTime} ·{" "}
                      {row.scheduleSlot.classSubject.class.name}
                    </span>
                  )}
                  {row.justificationNote && (
                    <p className="font-body text-body-md text-on-surface">
                      {row.justificationNote}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
