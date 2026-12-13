"use client";

import React, { useCallback, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import type { AttendanceRole, AttendanceStatus, TermCode } from "@prisma/client";
import {
  CheckCircle2,
  Lock,
  Plus,
  ShieldCheck,
  X,
} from "lucide-react";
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

export interface AdminAttendanceUserOption {
  id: string;
  firstName: string;
  lastName: string;
  identifier: string;
  role: "TEACHER" | "STUDENT";
  activeClassId?: string | null;
  activeClassName?: string | null;
}

export interface AdminAttendanceClassOption {
  id: string;
  name: string;
}

export interface AdminAttendanceSlotOption {
  id: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  room: string;
  classSubject: {
    classId: string;
    teacherId: string;
    class: { id: string; name: string };
    subject: { nameFr: string; nameAr: string; nameEn: string };
  };
}

interface AdminAttendanceClientProps {
  locale: Locale;
  sessionUser: SessionUser;
  schoolName: string;
  schoolYear: string;
  trimesters: TermSummary[];
  activeTerm: TermCode;
  unreadMailCount: number;
  notifications: AppShellNotification[];
  initialAttendances: AttendanceRecordItem[];
  teachers: AdminAttendanceUserOption[];
  students: AdminAttendanceUserOption[];
  classes: AdminAttendanceClassOption[];
  slots: AdminAttendanceSlotOption[];
}

export function AdminAttendanceClient({
  locale,
  sessionUser,
  schoolName,
  schoolYear,
  trimesters,
  activeTerm,
  unreadMailCount,
  notifications,
  initialAttendances,
  teachers,
  students,
  classes,
  slots,
}: AdminAttendanceClientProps) {
  const t = useTranslations("attendance");
  const tDays = useTranslations("schedule.days");
  const tCommon = useTranslations("common");

  const isVieScolaire = sessionUser.adminType === "VIE_SCOLAIRE";

  const [selectedTerm, setSelectedTerm] = useState<TermCode>(activeTerm);
  const [attendances, setAttendances] =
    useState<AttendanceRecordItem[]>(initialAttendances);

  // Filters
  const [filterRole, setFilterRole] = useState<"" | AttendanceRole>("");
  const [filterStatus, setFilterStatus] = useState<"" | AttendanceStatus>("");
  const [filterClassId, setFilterClassId] = useState<string>("");

  // Record absence form
  const [targetRole, setTargetRole] = useState<AttendanceRole>("TEACHER");
  const [targetUserId, setTargetUserId] = useState<string>(
    teachers[0]?.id ?? ""
  );
  const [scheduleSlotId, setScheduleSlotId] = useState<string>("");
  const [recordDate, setRecordDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [recordStatus, setRecordStatus] = useState<"ABSENT" | "LATE">("ABSENT");
  const [recording, setRecording] = useState(false);

  // Justify modal (VIE_SCOLAIRE only)
  const [justifyTarget, setJustifyTarget] =
    useState<AttendanceRecordItem | null>(null);
  const [justificationNote, setJustificationNote] = useState("");
  const [justifying, setJustifying] = useState(false);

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

  const selectableUsers = targetRole === "TEACHER" ? teachers : students;
  const selectedUser = useMemo(
    () => selectableUsers.find((u) => u.id === targetUserId) ?? null,
    [selectableUsers, targetUserId]
  );

  const compatibleSlots = useMemo(() => {
    if (!selectedUser) return [];
    if (targetRole === "TEACHER") {
      return slots.filter((s) => s.classSubject.teacherId === selectedUser.id);
    }
    if (selectedUser.activeClassId) {
      return slots.filter(
        (s) => s.classSubject.classId === selectedUser.activeClassId
      );
    }
    return [];
  }, [slots, targetRole, selectedUser]);

  const handleTargetRoleChange = (nextRole: AttendanceRole) => {
    setTargetRole(nextRole);
    const list = nextRole === "TEACHER" ? teachers : students;
    setTargetUserId(list[0]?.id ?? "");
    setScheduleSlotId("");
  };

  const handleTargetUserChange = (nextUserId: string) => {
    setTargetUserId(nextUserId);
    setScheduleSlotId("");
  };

  const refreshAttendances = useCallback(async () => {
    const res = await fetch("/api/v1/attendance");
    if (res.ok) {
      const data = await res.json();
      setAttendances(data.attendances ?? []);
    }
  }, []);

  const handleRecordAbsence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetUserId || !recordDate) return;
    setRecording(true);
    setFeedback(null);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/v1/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetUserId,
          role: targetRole,
          scheduleSlotId: scheduleSlotId || null,
          date: recordDate,
          status: recordStatus,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data?.error?.message ?? t("genericError"));
        return;
      }
      setFeedback(t("recordedSuccess"));
      await refreshAttendances();
    } catch {
      setErrorMsg(t("genericError"));
    } finally {
      setRecording(false);
    }
  };

  const openJustifyModal = (row: AttendanceRecordItem) => {
    if (!isVieScolaire) return;
    setJustifyTarget(row);
    setJustificationNote(row.justificationNote ?? "");
    setFeedback(null);
    setErrorMsg(null);
  };

  const handleJustifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isVieScolaire || !justifyTarget) return;
    setJustifying(true);
    setFeedback(null);
    setErrorMsg(null);

    try {
      const res = await fetch(
        `/api/v1/attendance/${encodeURIComponent(justifyTarget.id)}/justify`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            justificationNote,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data?.error?.message ?? t("genericError"));
        return;
      }
      setJustifyTarget(null);
      setJustificationNote("");
      setFeedback(t("justifiedSuccess"));
      await refreshAttendances();
    } catch {
      setErrorMsg(t("genericError"));
    } finally {
      setJustifying(false);
    }
  };

  const studentClassMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of students) {
      if (s.activeClassId) {
        map.set(s.id, s.activeClassId);
      }
    }
    return map;
  }, [students]);

  const filteredAttendances = useMemo(() => {
    return attendances.filter((row) => {
      if (filterRole && row.role !== filterRole) return false;
      if (filterStatus && row.status !== filterStatus) return false;
      if (filterClassId) {
        const slotClassId = row.scheduleSlot?.classSubject.classId;
        const enrolledClassId = studentClassMap.get(row.targetUserId);
        if (slotClassId !== filterClassId && enrolledClassId !== filterClassId) {
          return false;
        }
      }
      return true;
    });
  }, [attendances, filterRole, filterStatus, filterClassId, studentClassMap]);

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
      pageTitle={t("adminPageTitle")}
      contextBadge={t("contextAdmin")}
      trimesters={trimesters}
      activeTerm={selectedTerm}
      onTermChange={setSelectedTerm}
      unreadMailCount={unreadMailCount}
      notifications={notifications}
    >
      <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md lg:p-gutter-lg flex flex-col gap-gutter-sm">
        <div className="flex flex-col gap-gutter-xs">
          <h2 className="font-headline text-headline-md text-on-surface">
            {t("adminPageTitle")}
          </h2>
          <p className="font-body text-body-md text-on-surface-variant">
            {t("adminPageSubtitle")}
          </p>
        </div>

        {/* Sub-role Permission Banner */}
        <div
          className={`px-gutter-md py-gutter-sm rounded border border-outline-variant flex items-center gap-gutter-sm font-label text-label-lg ${
            isVieScolaire
              ? "bg-success-container text-on-success-container"
              : "bg-warning-container text-on-warning-container"
          }`}
        >
          {isVieScolaire ? (
            <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden={true} />
          ) : (
            <Lock className="w-4 h-4 shrink-0" aria-hidden={true} />
          )}
          <span>
            {isVieScolaire
              ? t("vieScolaireOnlyNotice")
              : t("directionReadOnlyNotice")}
          </span>
        </div>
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

      {/* Record Absence Form */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
        <header className="flex flex-col gap-gutter-xs">
          <div className="flex items-center gap-gutter-sm">
            <Plus
              className="w-5 h-5 text-primary-container shrink-0"
              aria-hidden={true}
            />
            <h3 className="font-headline text-headline-md text-on-surface">
              {t("recordAbsenceTitle")}
            </h3>
          </div>
          <p className="font-body text-body-md text-on-surface-variant">
            {t("recordAbsenceSubtitle")}
          </p>
        </header>

        <form
          onSubmit={handleRecordAbsence}
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-gutter-md items-end"
        >
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-lg text-on-surface">
              {t("targetRoleLabel")}
            </span>
            <select
              value={targetRole}
              onChange={(e) =>
                handleTargetRoleChange(e.target.value as AttendanceRole)
              }
              className="rounded border border-outline-variant bg-surface-container-lowest px-gutter-sm py-gutter-sm font-body text-body-md text-on-surface"
            >
              <option value="TEACHER">{t("roleTeacher")}</option>
              <option value="STUDENT">{t("roleStudent")}</option>
            </select>
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-lg text-on-surface">
              {targetRole === "TEACHER"
                ? t("selectTeacherLabel")
                : t("selectStudentLabel")}
            </span>
            <select
              value={targetUserId}
              onChange={(e) => handleTargetUserChange(e.target.value)}
              required
              className="rounded border border-outline-variant bg-surface-container-lowest px-gutter-sm py-gutter-sm font-body text-body-md text-on-surface"
            >
              {selectableUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.firstName} {u.lastName}
                  {u.activeClassName ? ` (${u.activeClassName})` : ""}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-lg text-on-surface">
              {t("selectSlotOptional")}
            </span>
            <select
              value={scheduleSlotId}
              onChange={(e) => setScheduleSlotId(e.target.value)}
              className="rounded border border-outline-variant bg-surface-container-lowest px-gutter-sm py-gutter-sm font-body text-body-md text-on-surface"
            >
              <option value="">{t("noSlotSelected")}</option>
              {compatibleSlots.map((slot) => (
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
              value={recordDate}
              onChange={(e) => setRecordDate(e.target.value)}
              required
              className="rounded border border-outline-variant bg-surface-container-lowest px-gutter-sm py-gutter-sm font-mono text-mono-md tabular-nums text-on-surface"
            />
          </label>

          <div className="flex items-end gap-gutter-sm">
            <label className="flex-1 flex flex-col gap-gutter-xs">
              <span className="font-label text-label-lg text-on-surface">
                {t("statusLabel")}
              </span>
              <select
                value={recordStatus}
                onChange={(e) =>
                  setRecordStatus(e.target.value as "ABSENT" | "LATE")
                }
                className="rounded border border-outline-variant bg-surface-container-lowest px-gutter-sm py-gutter-sm font-body text-body-md text-on-surface"
              >
                <option value="ABSENT">{t("statuses.ABSENT")}</option>
                <option value="LATE">{t("statuses.LATE")}</option>
              </select>
            </label>

            <button
              type="submit"
              disabled={recording || !targetUserId}
              className="px-gutter-md py-gutter-sm rounded bg-primary-container text-on-primary-container hover:bg-primary disabled:opacity-60 transition-colors duration-state-change font-label text-label-lg whitespace-nowrap"
            >
              {recording ? t("recording") : t("recordSubmit")}
            </button>
          </div>
        </form>
      </section>

      {/* Attendance Records Table */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
        <header className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <label className="flex items-center gap-gutter-xs">
              <span className="font-label text-label-sm text-on-surface-variant">
                {t("filterRole")}
              </span>
              <select
                value={filterRole}
                onChange={(e) =>
                  setFilterRole(e.target.value as "" | AttendanceRole)
                }
                className="rounded border border-outline-variant bg-surface-container-low px-gutter-sm py-gutter-xs font-label text-label-lg text-on-surface"
              >
                <option value="">{t("allRoles")}</option>
                <option value="STUDENT">{t("roleStudent")}</option>
                <option value="TEACHER">{t("roleTeacher")}</option>
              </select>
            </label>

            <label className="flex items-center gap-gutter-xs">
              <span className="font-label text-label-sm text-on-surface-variant">
                {t("filterStatus")}
              </span>
              <select
                value={filterStatus}
                onChange={(e) =>
                  setFilterStatus(e.target.value as "" | AttendanceStatus)
                }
                className="rounded border border-outline-variant bg-surface-container-low px-gutter-sm py-gutter-xs font-label text-label-lg text-on-surface"
              >
                <option value="">{t("allStatuses")}</option>
                <option value="ABSENT">{t("statuses.ABSENT")}</option>
                <option value="LATE">{t("statuses.LATE")}</option>
                <option value="EXCUSED">{t("statuses.EXCUSED")}</option>
                <option value="PRESENT">{t("statuses.PRESENT")}</option>
              </select>
            </label>

            <label className="flex items-center gap-gutter-xs">
              <span className="font-label text-label-sm text-on-surface-variant">
                {t("filterClass")}
              </span>
              <select
                value={filterClassId}
                onChange={(e) => setFilterClassId(e.target.value)}
                className="rounded border border-outline-variant bg-surface-container-low px-gutter-sm py-gutter-xs font-label text-label-lg text-on-surface"
              >
                <option value="">{t("allClasses")}</option>
                {classes.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </header>

        <div className="w-full overflow-x-auto border border-outline-variant rounded">
          <table className="w-full text-start border-collapse">
            <thead className="bg-surface-container-low border-b border-outline-variant">
              <tr>
                <th scope="col" className="px-gutter-md py-gutter-sm text-start">
                  <span className="font-label text-label-sm text-on-surface-variant uppercase">
                    {t("colDate")}
                  </span>
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm text-start">
                  <span className="font-label text-label-sm text-on-surface-variant uppercase">
                    {t("colUser")}
                  </span>
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm text-start">
                  <span className="font-label text-label-sm text-on-surface-variant uppercase">
                    {t("colRole")}
                  </span>
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm text-start">
                  <span className="font-label text-label-sm text-on-surface-variant uppercase">
                    {t("colSubjectSlot")}
                  </span>
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm text-start">
                  <span className="font-label text-label-sm text-on-surface-variant uppercase">
                    {t("colStatus")}
                  </span>
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm text-start">
                  <span className="font-label text-label-sm text-on-surface-variant uppercase">
                    {t("colJustification")}
                  </span>
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm text-end">
                  <span className="font-label text-label-sm text-on-surface-variant uppercase">
                    {t("colActions")}
                  </span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {filteredAttendances.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-gutter-md py-gutter-lg text-center font-body text-body-md text-on-surface-variant"
                  >
                    {t("noRecordsYet")}
                  </td>
                </tr>
              ) : (
                filteredAttendances.map((row) => {
                  const canJustify =
                    isVieScolaire &&
                    (row.status === "ABSENT" || row.status === "LATE");

                  return (
                    <tr
                      key={row.id}
                      className="hover:bg-surface-container-low transition-colors duration-state-change"
                    >
                      <td className="px-gutter-md py-gutter-sm font-mono text-mono-md tabular-nums text-on-surface whitespace-nowrap">
                        {formatDate(row.date)}
                      </td>
                      <td className="px-gutter-md py-gutter-sm">
                        <div className="flex flex-col">
                          <span className="font-title text-title-md text-on-surface">
                            {row.targetUser.firstName} {row.targetUser.lastName}
                          </span>
                          <span className="font-mono text-label-sm text-on-surface-variant">
                            {row.targetUser.identifier}
                          </span>
                        </div>
                      </td>
                      <td className="px-gutter-md py-gutter-sm">
                        <span className="px-gutter-sm py-0.5 rounded bg-surface-container text-on-surface font-label text-label-sm">
                          {row.role === "TEACHER"
                            ? t("roleTeacher")
                            : t("roleStudent")}
                        </span>
                      </td>
                      <td className="px-gutter-md py-gutter-sm">
                        {row.scheduleSlot ? (
                          <div className="flex flex-col">
                            <span className="font-title text-title-md text-on-surface">
                              {row.scheduleSlot.classSubject.class.name} ·{" "}
                              {getLocalizedSubjectName(
                                row.scheduleSlot.classSubject.subject
                              )}
                            </span>
                            <span className="font-mono text-label-sm text-on-surface-variant tabular-nums">
                              {tDays(String(row.scheduleSlot.dayOfWeek))}{" "}
                              {row.scheduleSlot.startTime}–
                              {row.scheduleSlot.endTime}
                            </span>
                          </div>
                        ) : (
                          <span className="font-body text-body-md text-on-surface-variant">
                            —
                          </span>
                        )}
                      </td>
                      <td className="px-gutter-md py-gutter-sm">
                        <span
                          className={`inline-flex items-center px-gutter-sm py-0.5 rounded-full font-label text-label-sm ${getStatusBadgeClass(
                            row.status
                          )}`}
                        >
                          {t(`statuses.${row.status}`)}
                        </span>
                      </td>
                      <td className="px-gutter-md py-gutter-sm">
                        {row.justificationNote ? (
                          <div className="flex flex-col">
                            <span className="font-body text-body-md text-on-surface">
                              {row.justificationNote}
                            </span>
                            {row.justifiedBy && (
                              <span className="font-label text-label-sm text-on-surface-variant">
                                {t("justifiedByLabel", {
                                  name: `${row.justifiedBy.firstName} ${row.justifiedBy.lastName}`,
                                })}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="font-body text-body-md text-on-surface-variant">
                            —
                          </span>
                        )}
                      </td>
                      <td className="px-gutter-md py-gutter-sm text-end">
                        {canJustify ? (
                          <button
                            type="button"
                            onClick={() => openJustifyModal(row)}
                            className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded bg-primary-container text-on-primary-container hover:bg-primary transition-colors duration-state-change font-label text-label-sm"
                          >
                            <ShieldCheck
                              className="w-3.5 h-3.5"
                              aria-hidden={true}
                            />
                            <span>{t("justifyBtn")}</span>
                          </button>
                        ) : (
                          <span className="font-label text-label-sm text-on-surface-variant">
                            —
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* VIE_SCOLAIRE Justification Modal */}
      {isVieScolaire && justifyTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-gutter-md bg-scrim/40">
          <div className="w-full max-w-lg rounded-md bg-surface-container-lowest border border-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-outline-variant">
              <h3 className="font-headline text-headline-md text-on-surface">
                {t("justifyModalTitle")}
              </h3>
              <button
                type="button"
                onClick={() => setJustifyTarget(null)}
                aria-label={tCommon("close")}
                className="text-on-surface-variant hover:text-on-surface"
              >
                <X className="w-5 h-5" aria-hidden={true} />
              </button>
            </header>

            <p className="font-body text-body-md text-on-surface-variant">
              {t("justifyModalSubtitle")}
            </p>

            <div className="p-gutter-sm rounded bg-surface-container-low border border-outline-variant flex items-center justify-between gap-gutter-sm">
              <span className="font-title text-title-md text-on-surface">
                {justifyTarget.targetUser.firstName}{" "}
                {justifyTarget.targetUser.lastName}
              </span>
              <span className="font-mono text-mono-md tabular-nums text-on-surface-variant">
                {formatDate(justifyTarget.date)}
              </span>
            </div>

            <form
              onSubmit={handleJustifySubmit}
              className="flex flex-col gap-gutter-md"
            >
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-lg text-on-surface">
                  {t("justificationNoteLabel")}
                </span>
                <textarea
                  value={justificationNote}
                  onChange={(e) => setJustificationNote(e.target.value)}
                  placeholder={t("justificationNotePlaceholder")}
                  rows={3}
                  maxLength={1000}
                  required
                  className="rounded border border-outline-variant bg-surface-container-lowest px-gutter-sm py-gutter-sm font-body text-body-md text-on-surface"
                />
              </label>

              <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-outline-variant">
                <button
                  type="button"
                  onClick={() => setJustifyTarget(null)}
                  className="px-gutter-md py-gutter-sm rounded border border-outline-variant bg-surface-container-lowest text-on-surface font-label text-label-lg"
                >
                  {tCommon("cancel")}
                </button>
                <button
                  type="submit"
                  disabled={justifying}
                  className="px-gutter-md py-gutter-sm rounded bg-primary-container text-on-primary-container hover:bg-primary disabled:opacity-60 font-label text-label-lg"
                >
                  {justifying ? t("justifying") : t("justifySubmit")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
