"use client";

import React, { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { AlertTriangle, CalendarDays, Plus } from "lucide-react";
import {
  AppShell,
  type AppShellNotification,
  type TermSummary,
} from "@/components/layout/AppShell";
import {
  TimetableGrid,
  type TimetableSlotItem,
} from "@/components/schedule/TimetableGrid";
import type { Locale } from "@/i18n/request";
import type { SessionUser } from "@/lib/auth/session";

export interface ScheduleClassSubjectOption {
  id: string;
  classId: string;
  teacherId: string;
  class: {
    id: string;
    name: string;
    academicYear: string;
  };
  subject: {
    id: string;
    nameFr: string;
    nameAr: string;
    nameEn: string;
  };
  teacher: {
    id: string;
    firstName: string;
    lastName: string;
  };
}

export interface ScheduleFilterOption {
  id: string;
  label: string;
}

interface AdminScheduleClientProps {
  locale: Locale;
  sessionUser: SessionUser;
  schoolName: string;
  schoolYear: string;
  trimesters: TermSummary[];
  activeTerm: "T1" | "T2" | "T3";
  unreadMailCount: number;
  notifications: AppShellNotification[];
  initialSlots: TimetableSlotItem[];
  classSubjects: ScheduleClassSubjectOption[];
  classes: ScheduleFilterOption[];
  teachers: ScheduleFilterOption[];
}

const KNOWN_ERROR_CODES = new Set([
  "INVALID_DAY",
  "INVALID_TIME_RANGE",
  "TEACHER_CONFLICT",
  "ROOM_CONFLICT",
  "CLASS_CONFLICT",
]);

export function AdminScheduleClient({
  locale,
  sessionUser,
  schoolName,
  schoolYear,
  trimesters,
  activeTerm,
  unreadMailCount,
  notifications,
  initialSlots,
  classSubjects,
  classes,
  teachers,
}: AdminScheduleClientProps) {
  const t = useTranslations("schedule");

  const [selectedTerm, setSelectedTerm] = useState<"T1" | "T2" | "T3">(activeTerm);
  const [slots, setSlots] = useState<TimetableSlotItem[]>(initialSlots);
  const [filterClassId, setFilterClassId] = useState("");
  const [filterTeacherId, setFilterTeacherId] = useState("");

  // Add slot form state
  const [classSubjectId, setClassSubjectId] = useState(classSubjects[0]?.id ?? "");
  const [dayOfWeek, setDayOfWeek] = useState("0");
  const [startTime, setStartTime] = useState("08:00");
  const [endTime, setEndTime] = useState("09:30");
  const [room, setRoom] = useState("");
  const [saving, setSaving] = useState(false);
  const [deletingSlotId, setDeletingSlotId] = useState<string | null>(null);

  const [conflictAlert, setConflictAlert] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const initials =
    `${sessionUser.firstName.charAt(0)}${sessionUser.lastName.charAt(0)}`.toUpperCase();

  const getLocalizedSubjectName = (subject: {
    nameFr: string;
    nameAr: string;
    nameEn: string;
  }) => {
    if (locale === "ar") return subject.nameAr;
    if (locale === "en") return subject.nameEn;
    return subject.nameFr;
  };

  const fetchSlots = async (nextClassId: string, nextTeacherId: string) => {
    const params = new URLSearchParams();
    if (nextClassId) params.set("classId", nextClassId);
    if (nextTeacherId) params.set("teacherId", nextTeacherId);
    const qs = params.toString();
    const res = await fetch(`/api/v1/schedule${qs ? `?${qs}` : ""}`);
    if (res.ok) {
      const data = await res.json();
      setSlots(data.slots ?? []);
    }
  };

  const handleFilterChange = async (nextClassId: string, nextTeacherId: string) => {
    setFilterClassId(nextClassId);
    setFilterTeacherId(nextTeacherId);
    await fetchSlots(nextClassId, nextTeacherId);
  };

  const handleAddSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    setConflictAlert(null);
    setFeedback(null);
    setSaving(true);

    try {
      const res = await fetch("/api/v1/schedule", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          classSubjectId,
          dayOfWeek: Number(dayOfWeek),
          startTime: startTime.trim(),
          endTime: endTime.trim(),
          room: room.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        const code = data?.error?.code as string | undefined;
        if (code && KNOWN_ERROR_CODES.has(code)) {
          setConflictAlert(t(`errors.${code}`));
        } else {
          setConflictAlert(data?.error?.message ?? t("errors.generic"));
        }
        return;
      }

      setRoom("");
      setFeedback(t("slotAdded"));
      await fetchSlots(filterClassId, filterTeacherId);
    } catch {
      setConflictAlert(t("errors.generic"));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSlot = async (slotId: string) => {
    setConflictAlert(null);
    setFeedback(null);
    setDeletingSlotId(slotId);

    try {
      const res = await fetch(`/api/v1/schedule?id=${encodeURIComponent(slotId)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = await res.json();
        setConflictAlert(data?.error?.message ?? t("errors.generic"));
        return;
      }
      setFeedback(t("slotDeleted"));
      await fetchSlots(filterClassId, filterTeacherId);
    } catch {
      setConflictAlert(t("errors.generic"));
    } finally {
      setDeletingSlotId(null);
    }
  };

  const filteredClassSubjects = useMemo(() => {
    return classSubjects.filter((cs) => {
      if (filterClassId && cs.classId !== filterClassId) return false;
      if (filterTeacherId && cs.teacherId !== filterTeacherId) return false;
      return true;
    });
  }, [classSubjects, filterClassId, filterTeacherId]);

  const effectiveClassSubjects =
    filteredClassSubjects.length > 0 ? filteredClassSubjects : classSubjects;

  return (
    <AppShell
      role="ADMIN"
      adminType={sessionUser.adminType}
      locale={locale}
      schoolName={schoolName}
      schoolYear={schoolYear}
      user={{
        id: sessionUser.id,
        fullName: `${sessionUser.firstName} ${sessionUser.lastName}`,
        identifier: sessionUser.identifier,
        initials,
      }}
      pageTitle={t("pageTitle")}
      contextBadge={t("contextAdmin")}
      trimesters={trimesters}
      activeTerm={selectedTerm}
      onTermChange={setSelectedTerm}
      unreadMailCount={unreadMailCount}
      notifications={notifications}
    >
      {/* Header Banner */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md lg:p-gutter-lg flex flex-col lg:flex-row lg:items-center lg:justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h2 className="font-headline text-headline-md text-on-surface">
            {t("pageTitle")}
          </h2>
          <p className="font-body text-body-md text-on-surface-variant">
            {t("adminSubtitle")}
          </p>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <label className="flex flex-col gap-gutter-xs">
            <span className="sr-only">{t("filterClass")}</span>
            <select
              aria-label={t("filterClass")}
              value={filterClassId}
              onChange={(e) => handleFilterChange(e.target.value, filterTeacherId)}
              className="rounded border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm font-label text-label-lg text-on-surface"
            >
              <option value="">{t("allClasses")}</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="sr-only">{t("filterTeacher")}</span>
            <select
              aria-label={t("filterTeacher")}
              value={filterTeacherId}
              onChange={(e) => handleFilterChange(filterClassId, e.target.value)}
              className="rounded border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm font-label text-label-lg text-on-surface"
            >
              <option value="">{t("allTeachers")}</option>
              {teachers.map((teacher) => (
                <option key={teacher.id} value={teacher.id}>
                  {teacher.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      {/* Inline Conflict / Error Alert */}
      {conflictAlert && (
        <div
          role="alert"
          className="p-gutter-md rounded-md bg-error-container text-on-error-container border border-outline-variant flex items-center gap-gutter-sm font-label text-label-lg"
        >
          <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden={true} />
          <span>{conflictAlert}</span>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className="p-gutter-md rounded-md bg-success-container text-on-success-container border border-outline-variant font-label text-label-lg"
        >
          {feedback}
        </div>
      )}

      {/* Add Timetable Slot Form */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md lg:p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex items-center gap-gutter-xs text-primary-container">
          <CalendarDays className="w-4 h-4 shrink-0" aria-hidden={true} />
          <h3 className="font-title text-title-lg text-on-surface">
            {t("addSlotTitle")}
          </h3>
        </div>

        <form
          onSubmit={handleAddSlot}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-gutter-sm items-end"
        >
          <label className="flex flex-col gap-gutter-xs lg:col-span-2">
            <span className="font-label text-label-lg text-on-surface">
              {t("classSubjectLabel")}
            </span>
            <select
              required
              value={classSubjectId}
              onChange={(e) => setClassSubjectId(e.target.value)}
              className="rounded border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm font-body text-body-md text-on-surface"
            >
              {effectiveClassSubjects.map((cs) => (
                <option key={cs.id} value={cs.id}>
                  {cs.class.name} · {getLocalizedSubjectName(cs.subject)} ({cs.teacher.firstName}{" "}
                  {cs.teacher.lastName})
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-lg text-on-surface">
              {t("dayLabel")}
            </span>
            <select
              required
              value={dayOfWeek}
              onChange={(e) => setDayOfWeek(e.target.value)}
              className="rounded border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm font-body text-body-md text-on-surface"
            >
              {[0, 1, 2, 3, 4].map((d) => (
                <option key={d} value={String(d)}>
                  {t(`days.${d}`)}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-lg text-on-surface">
              {t("startTimeLabel")}
            </span>
            <input
              type="time"
              required
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="rounded border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm font-mono text-mono-md text-on-surface tabular-nums"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-lg text-on-surface">
              {t("endTimeLabel")}
            </span>
            <input
              type="time"
              required
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="rounded border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm font-mono text-mono-md text-on-surface tabular-nums"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-lg text-on-surface">
              {t("roomLabel")}
            </span>
            <input
              type="text"
              required
              value={room}
              onChange={(e) => setRoom(e.target.value)}
              placeholder={t("roomPlaceholder")}
              className="rounded border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm font-body text-body-md text-on-surface"
            />
          </label>

          <div className="sm:col-span-2 lg:col-span-6 flex justify-end pt-gutter-xs">
            <button
              type="submit"
              disabled={saving || classSubjects.length === 0}
              className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-primary-container text-on-primary-container hover:bg-primary disabled:opacity-60 font-label text-label-lg transition-colors duration-state-change"
            >
              <Plus className="w-4 h-4 shrink-0" aria-hidden={true} />
              <span>{saving ? t("addingSlot") : t("addSlotBtn")}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Weekly Sunday–Thursday Timetable Grid */}
      <TimetableGrid
        slots={slots}
        locale={locale}
        canDelete={true}
        onDeleteSlot={handleDeleteSlot}
        deletingSlotId={deletingSlotId}
        showClass={true}
        showTeacher={true}
        emptyMessage={t("noSlotsAll")}
      />
    </AppShell>
  );
}
