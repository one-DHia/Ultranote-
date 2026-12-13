"use client";

import React, { useState } from "react";
import { useTranslations } from "next-intl";
import { ArrowLeftRight, BookOpen, GraduationCap, Plus, Users, X } from "lucide-react";
import {
  AppShell,
  type AppShellNotification,
  type TermSummary,
} from "@/components/layout/AppShell";
import type { Locale } from "@/i18n/request";
import type { SessionUser } from "@/lib/auth/session";

export interface AdminClassItem {
  id: string;
  name: string;
  level: string;
  academicYear: string;
  _count: {
    enrollments: number;
  };
  classSubjects: Array<{
    id: string;
    coefficient: number;
    subject: {
      id: string;
      nameFr: string;
      nameAr: string;
      nameEn: string;
      defaultCoefficient: number;
    };
    teacher: {
      id: string;
      firstName: string;
      lastName: string;
      identifier: string;
    };
  }>;
}

export interface AdminSubjectItem {
  id: string;
  nameFr: string;
  nameAr: string;
  nameEn: string;
  defaultCoefficient: number;
}

export interface AdminTeacherOption {
  id: string;
  firstName: string;
  lastName: string;
  identifier: string;
}

export interface AdminStudentTransferOption {
  id: string;
  firstName: string;
  lastName: string;
  identifier: string;
  currentClassId: string | null;
  currentClassName: string | null;
}

interface AdminClassesClientProps {
  locale: Locale;
  sessionUser: SessionUser;
  schoolName: string;
  schoolYear: string;
  trimesters: TermSummary[];
  activeTerm: "T1" | "T2" | "T3";
  unreadMailCount: number;
  notifications: AppShellNotification[];
  initialClasses: AdminClassItem[];
  initialSubjects: AdminSubjectItem[];
  teachers: AdminTeacherOption[];
  initialStudents: AdminStudentTransferOption[];
}

export function AdminClassesClient({
  locale,
  sessionUser,
  schoolName,
  schoolYear,
  trimesters,
  activeTerm,
  unreadMailCount,
  notifications,
  initialClasses,
  initialSubjects,
  teachers,
  initialStudents,
}: AdminClassesClientProps) {
  const t = useTranslations("adminClasses");
  const tCommon = useTranslations("common");

  const [selectedTerm, setSelectedTerm] = useState<"T1" | "T2" | "T3">(activeTerm);
  const [classes, setClasses] = useState<AdminClassItem[]>(initialClasses);
  const [subjects, setSubjects] = useState<AdminSubjectItem[]>(initialSubjects);
  const [students, setStudents] = useState<AdminStudentTransferOption[]>(initialStudents);

  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Transfer Student modal state
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [transferStudentId, setTransferStudentId] = useState(
    initialStudents[0]?.id ?? ""
  );
  const [transferTargetClassId, setTransferTargetClassId] = useState(() => {
    const firstStu = initialStudents[0];
    const diffClass = initialClasses.find(
      (c) => c.id !== firstStu?.currentClassId
    );
    return diffClass?.id ?? initialClasses[0]?.id ?? "";
  });
  const [transferring, setTransferring] = useState(false);
  const [transferError, setTransferError] = useState<string | null>(null);

  // Create Class state
  const [className, setClassName] = useState("");
  const [classLevel, setClassLevel] = useState("");
  const [academicYear, setAcademicYear] = useState(schoolYear);
  const [savingClass, setSavingClass] = useState(false);

  // Create Subject state
  const [nameFr, setNameFr] = useState("");
  const [nameAr, setNameAr] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [defaultCoeff, setDefaultCoeff] = useState("2");
  const [savingSubject, setSavingSubject] = useState(false);

  // Assign ClassSubject state
  const [assignClassId, setAssignClassId] = useState(initialClasses[0]?.id ?? "");
  const [assignSubjectId, setAssignSubjectId] = useState(
    initialSubjects[0]?.id ?? ""
  );
  const [assignTeacherId, setAssignTeacherId] = useState(teachers[0]?.id ?? "");
  const [assignCoeff, setAssignCoeff] = useState(
    initialSubjects[0] ? String(initialSubjects[0].defaultCoefficient) : "2"
  );
  const [savingAssignment, setSavingAssignment] = useState(false);

  const initials = `${sessionUser.firstName.charAt(0)}${sessionUser.lastName.charAt(0)}`.toUpperCase();

  const refreshData = async () => {
    const [classesRes, subjectsRes, studentsRes] = await Promise.all([
      fetch("/api/v1/admin/classes"),
      fetch("/api/v1/admin/subjects"),
      fetch("/api/v1/admin/users?role=STUDENT"),
    ]);
    if (classesRes.ok) {
      const cData = await classesRes.json();
      setClasses(cData.classes ?? []);
      if (!assignClassId && cData.classes?.[0]?.id) {
        setAssignClassId(cData.classes[0].id);
      }
    }
    if (subjectsRes.ok) {
      const sData = await subjectsRes.json();
      setSubjects(sData.subjects ?? []);
      if (!assignSubjectId && sData.subjects?.[0]?.id) {
        setAssignSubjectId(sData.subjects[0].id);
        setAssignCoeff(String(sData.subjects[0].defaultCoefficient));
      }
    }
    if (studentsRes.ok) {
      const uData = await studentsRes.json();
      const nextStudents: AdminStudentTransferOption[] = (uData.users ?? []).map(
        (u: {
          id: string;
          firstName: string;
          lastName: string;
          identifier: string;
          enrollments?: Array<{
            classId: string;
            class: { id: string; name: string };
          }>;
        }) => ({
          id: u.id,
          firstName: u.firstName,
          lastName: u.lastName,
          identifier: u.identifier,
          currentClassId: u.enrollments?.[0]?.classId ?? null,
          currentClassName: u.enrollments?.[0]?.class.name ?? null,
        })
      );
      setStudents(nextStudents);
    }
  };

  const openTransferModal = () => {
    setTransferError(null);
    const selectedStu =
      students.find((s) => s.id === transferStudentId) ?? students[0];
    if (selectedStu) {
      setTransferStudentId(selectedStu.id);
      const differentClass = classes.find(
        (c) => c.id !== selectedStu.currentClassId
      );
      setTransferTargetClassId(differentClass?.id ?? classes[0]?.id ?? "");
    }
    setTransferModalOpen(true);
  };

  const handleTransferStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferStudentId || !transferTargetClassId) return;
    setTransferError(null);
    setErrorMsg(null);
    setFeedback(null);
    setTransferring(true);

    try {
      const res = await fetch(
        `/api/v1/admin/students/${encodeURIComponent(transferStudentId)}/transfer`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ targetClassId: transferTargetClassId }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setTransferError(data?.error?.message ?? t("transferFailed"));
        return;
      }
      setTransferModalOpen(false);
      setFeedback(t("transferSuccess"));
      await refreshData();
    } catch {
      setTransferError(tCommon("networkError"));
    } finally {
      setTransferring(false);
    }
  };

  const getLocalizedSubjectName = (sub: {
    nameFr: string;
    nameAr: string;
    nameEn: string;
  }) => {
    if (locale === "ar") return sub.nameAr;
    if (locale === "en") return sub.nameEn;
    return sub.nameFr;
  };

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setFeedback(null);
    setSavingClass(true);

    try {
      const res = await fetch("/api/v1/admin/classes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: className.trim(),
          level: classLevel.trim(),
          academicYear: academicYear.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data?.error?.message ?? t("createClassFailed"));
        return;
      }
      setClassName("");
      setClassLevel("");
      setFeedback(t("savedSuccess"));
      await refreshData();
    } catch {
      setErrorMsg(tCommon("networkError"));
    } finally {
      setSavingClass(false);
    }
  };

  const handleCreateSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setFeedback(null);
    setSavingSubject(true);

    try {
      const res = await fetch("/api/v1/admin/subjects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "SUBJECT",
          nameFr: nameFr.trim(),
          nameAr: nameAr.trim(),
          nameEn: nameEn.trim(),
          defaultCoefficient: Number(defaultCoeff),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data?.error?.message ?? t("createSubjectFailed"));
        return;
      }
      setNameFr("");
      setNameAr("");
      setNameEn("");
      setDefaultCoeff("2");
      setFeedback(t("savedSuccess"));
      await refreshData();
    } catch {
      setErrorMsg(tCommon("networkError"));
    } finally {
      setSavingSubject(false);
    }
  };

  const handleAssignClassSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setFeedback(null);
    setSavingAssignment(true);

    try {
      const res = await fetch("/api/v1/admin/subjects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "CLASS_SUBJECT",
          classId: assignClassId,
          subjectId: assignSubjectId,
          teacherId: assignTeacherId,
          coefficient: Number(assignCoeff),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data?.error?.message ?? t("assignFailed"));
        return;
      }
      setFeedback(t("savedSuccess"));
      await refreshData();
    } catch {
      setErrorMsg(tCommon("networkError"));
    } finally {
      setSavingAssignment(false);
    }
  };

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
      contextBadge={t("contextBadge")}
      trimesters={trimesters}
      activeTerm={selectedTerm}
      onTermChange={setSelectedTerm}
      unreadMailCount={unreadMailCount}
      notifications={notifications}
    >
      {/* Header Banner */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md lg:p-gutter-lg flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h2 className="font-headline text-headline-md text-on-surface">
            {t("pageTitle")}
          </h2>
          <p className="font-body text-body-md text-on-surface-variant">
            {t("pageSubtitle")}
          </p>
        </div>
        <button
          type="button"
          onClick={openTransferModal}
          disabled={students.length === 0 || classes.length === 0}
          className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-primary-container text-on-primary-container hover:bg-primary disabled:opacity-60 font-label text-label-lg shrink-0 transition-colors duration-state-change"
        >
          <ArrowLeftRight className="w-4 h-4 shrink-0" aria-hidden={true} />
          <span>{t("transferBtn")}</span>
        </button>
      </section>

      {errorMsg && (
        <div
          role="alert"
          className="p-gutter-md rounded-md bg-error-container text-on-error-container border border-outline-variant font-label text-label-lg"
        >
          {errorMsg}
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

      {/* Creation & Assignment Forms */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-gutter-md">
        {/* Create Class */}
        <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex items-center gap-gutter-xs text-primary-container">
            <Users className="w-4 h-4 shrink-0" aria-hidden={true} />
            <h3 className="font-title text-title-lg text-on-surface">
              {t("createClassTitle")}
            </h3>
          </div>
          <form onSubmit={handleCreateClass} className="flex flex-col gap-gutter-sm">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-lg text-on-surface">
                {t("className")}
              </span>
              <input
                type="text"
                required
                value={className}
                onChange={(e) => setClassName(e.target.value)}
                placeholder={t("classNamePlaceholder")}
                className="rounded border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm font-body text-body-md text-on-surface"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-lg text-on-surface">
                {t("classLevel")}
              </span>
              <input
                type="text"
                required
                value={classLevel}
                onChange={(e) => setClassLevel(e.target.value)}
                placeholder={t("classLevelPlaceholder")}
                className="rounded border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm font-body text-body-md text-on-surface"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-lg text-on-surface">
                {t("academicYear")}
              </span>
              <input
                type="text"
                required
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                className="rounded border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm font-mono text-mono-md text-on-surface"
              />
            </label>
            <button
              type="submit"
              disabled={savingClass}
              className="mt-gutter-xs inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-primary-container text-on-primary-container hover:bg-primary disabled:opacity-60 font-label text-label-lg"
            >
              <Plus className="w-4 h-4 shrink-0" aria-hidden={true} />
              <span>{t("createClassBtn")}</span>
            </button>
          </form>
        </article>

        {/* Create Subject */}
        <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex items-center gap-gutter-xs text-primary-container">
            <BookOpen className="w-4 h-4 shrink-0" aria-hidden={true} />
            <h3 className="font-title text-title-lg text-on-surface">
              {t("createSubjectTitle")}
            </h3>
          </div>
          <form onSubmit={handleCreateSubject} className="flex flex-col gap-gutter-sm">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-lg text-on-surface">
                {t("nameFr")}
              </span>
              <input
                type="text"
                required
                value={nameFr}
                onChange={(e) => setNameFr(e.target.value)}
                className="rounded border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm font-body text-body-md text-on-surface"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-lg text-on-surface">
                {t("nameAr")}
              </span>
              <input
                type="text"
                required
                dir="rtl"
                value={nameAr}
                onChange={(e) => setNameAr(e.target.value)}
                className="rounded border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm font-arabic text-arabic-body text-on-surface"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-lg text-on-surface">
                {t("nameEn")}
              </span>
              <input
                type="text"
                required
                value={nameEn}
                onChange={(e) => setNameEn(e.target.value)}
                className="rounded border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm font-body text-body-md text-on-surface"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-lg text-on-surface">
                {t("defaultCoefficient")}
              </span>
              <input
                type="number"
                required
                min="0.5"
                step="0.5"
                value={defaultCoeff}
                onChange={(e) => setDefaultCoeff(e.target.value)}
                className="rounded border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm font-mono text-mono-md text-on-surface tabular-nums"
              />
            </label>
            <button
              type="submit"
              disabled={savingSubject}
              className="mt-gutter-xs inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-primary-container text-on-primary-container hover:bg-primary disabled:opacity-60 font-label text-label-lg"
            >
              <Plus className="w-4 h-4 shrink-0" aria-hidden={true} />
              <span>{t("createSubjectBtn")}</span>
            </button>
          </form>
        </article>

        {/* Assign ClassSubject */}
        <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex items-center gap-gutter-xs text-primary-container">
            <GraduationCap className="w-4 h-4 shrink-0" aria-hidden={true} />
            <h3 className="font-title text-title-lg text-on-surface">
              {t("assignTitle")}
            </h3>
          </div>
          <form
            onSubmit={handleAssignClassSubject}
            className="flex flex-col gap-gutter-sm"
          >
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-lg text-on-surface">
                {t("selectClass")}
              </span>
              <select
                required
                value={assignClassId}
                onChange={(e) => setAssignClassId(e.target.value)}
                className="rounded border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm font-body text-body-md text-on-surface"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.academicYear})
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-lg text-on-surface">
                {t("selectSubject")}
              </span>
              <select
                required
                value={assignSubjectId}
                onChange={(e) => {
                  const id = e.target.value;
                  setAssignSubjectId(id);
                  const found = subjects.find((s) => s.id === id);
                  if (found) setAssignCoeff(String(found.defaultCoefficient));
                }}
                className="rounded border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm font-body text-body-md text-on-surface"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {getLocalizedSubjectName(s)}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-lg text-on-surface">
                {t("selectTeacher")}
              </span>
              <select
                required
                value={assignTeacherId}
                onChange={(e) => setAssignTeacherId(e.target.value)}
                className="rounded border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm font-body text-body-md text-on-surface"
              >
                {teachers.map((teacher) => (
                  <option key={teacher.id} value={teacher.id}>
                    {teacher.firstName} {teacher.lastName}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-lg text-on-surface">
                {t("coefficient")}
              </span>
              <input
                type="number"
                required
                min="0.5"
                step="0.5"
                value={assignCoeff}
                onChange={(e) => setAssignCoeff(e.target.value)}
                className="rounded border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm font-mono text-mono-md text-on-surface tabular-nums"
              />
            </label>
            <button
              type="submit"
              disabled={
                savingAssignment ||
                classes.length === 0 ||
                subjects.length === 0 ||
                teachers.length === 0
              }
              className="mt-gutter-xs inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-primary-container text-on-primary-container hover:bg-primary disabled:opacity-60 font-label text-label-lg"
            >
              <span>{t("assignBtn")}</span>
            </button>
          </form>
        </article>
      </section>

      {/* Classes Overview */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
        <h3 className="font-title text-title-lg text-on-surface">
          {t("classesListTitle")}
        </h3>

        {classes.length === 0 ? (
          <p className="font-body text-body-md text-on-surface-variant">
            {tCommon("empty")}
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-md">
            {classes.map((cls) => (
              <article
                key={cls.id}
                className="p-gutter-md rounded border border-outline-variant bg-surface-container-low flex flex-col gap-gutter-xs"
              >
                <div className="flex items-center justify-between gap-gutter-sm">
                  <span className="font-headline text-title-lg text-on-surface">
                    {cls.name}
                  </span>
                  <span className="px-gutter-sm py-0.5 rounded-full bg-surface-container-lowest border border-outline-variant font-mono text-label-sm text-primary-container">
                    {cls.level}
                  </span>
                </div>
                <span className="font-mono text-label-sm text-on-surface-variant">
                  {cls.academicYear}
                </span>
                <div className="flex items-center gap-gutter-md pt-gutter-xs font-label text-label-sm text-on-surface-variant">
                  <span>{t("studentsCount", { count: cls._count.enrollments })}</span>
                  <span>
                    {t("subjectsCount", { count: cls.classSubjects.length })}
                  </span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* ClassSubject Assignments Table */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
        <h3 className="font-title text-title-lg text-on-surface">
          {t("assignmentsTitle")}
        </h3>

        <div className="w-full overflow-x-auto border border-outline-variant rounded">
          <table className="w-full text-start border-collapse">
            <thead className="bg-surface-container-low border-b border-outline-variant">
              <tr>
                <th scope="col" className="px-gutter-md py-gutter-sm text-start">
                  <span className="font-label text-label-sm text-on-surface-variant uppercase">
                    {t("colClass")}
                  </span>
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm text-start">
                  <span className="font-label text-label-sm text-on-surface-variant uppercase">
                    {t("colSubject")}
                  </span>
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm text-start">
                  <span className="font-label text-label-sm text-on-surface-variant uppercase">
                    {t("colTeacher")}
                  </span>
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm text-end">
                  <span className="font-label text-label-sm text-on-surface-variant uppercase">
                    {t("colCoeff")}
                  </span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {classes.flatMap((cls) =>
                cls.classSubjects.map((cs) => (
                  <tr
                    key={cs.id}
                    className="hover:bg-surface-container-low transition-colors duration-state-change"
                  >
                    <td className="px-gutter-md py-gutter-sm">
                      <span className="font-title text-title-md text-on-surface">
                        {cls.name}
                      </span>
                    </td>
                    <td className="px-gutter-md py-gutter-sm">
                      <div className="flex flex-col">
                        <span className="font-title text-title-md text-on-surface">
                          {getLocalizedSubjectName(cs.subject)}
                        </span>
                        <span className="font-label text-label-sm text-on-surface-variant">
                          {cs.subject.nameFr} · {cs.subject.nameAr} · {cs.subject.nameEn}
                        </span>
                      </div>
                    </td>
                    <td className="px-gutter-md py-gutter-sm">
                      <div className="flex flex-col">
                        <span className="font-body text-body-md text-on-surface">
                          {cs.teacher.firstName} {cs.teacher.lastName}
                        </span>
                        <span className="font-mono text-label-sm text-on-surface-variant">
                          {cs.teacher.identifier}
                        </span>
                      </div>
                    </td>
                    <td className="px-gutter-md py-gutter-sm text-end">
                      <span className="font-mono text-mono-md text-on-surface tabular-nums">
                        {cs.coefficient}
                      </span>
                    </td>
                  </tr>
                ))
              )}
              {classes.every((c) => c.classSubjects.length === 0) && (
                <tr>
                  <td
                    colSpan={4}
                    className="px-gutter-md py-gutter-lg text-center font-body text-body-md text-on-surface-variant"
                  >
                    {t("noAssignments")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Transfer Student Modal */}
      {transferModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-gutter-md">
          <div
            className="fixed inset-0 bg-scrim opacity-40"
            onClick={() => setTransferModalOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="transfer-student-modal-title"
            className="relative z-10 w-full max-w-lg rounded-md bg-surface-container-lowest border border-outline-variant p-gutter-lg flex flex-col gap-gutter-md"
          >
            <div className="flex items-center justify-between gap-gutter-sm border-b border-outline-variant pb-gutter-sm">
              <div className="flex items-center gap-gutter-xs text-primary-container">
                <ArrowLeftRight className="w-4 h-4 shrink-0" aria-hidden={true} />
                <h3
                  id="transfer-student-modal-title"
                  className="font-title text-title-lg text-on-surface"
                >
                  {t("transferTitle")}
                </h3>
              </div>
              <button
                type="button"
                aria-label={tCommon("close")}
                onClick={() => setTransferModalOpen(false)}
                className="p-gutter-xs rounded text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface"
              >
                <X className="w-4 h-4" aria-hidden={true} />
              </button>
            </div>

            <p className="font-body text-body-md text-on-surface-variant">
              {t("transferDescription")}
            </p>

            {transferError && (
              <div
                role="alert"
                className="p-gutter-sm rounded bg-error-container text-on-error-container border border-outline-variant font-label text-label-lg"
              >
                {transferError}
              </div>
            )}

            {students.length === 0 ? (
              <p className="font-body text-body-md text-on-surface-variant">
                {t("noStudentsAvailable")}
              </p>
            ) : (
              <form
                onSubmit={handleTransferStudent}
                className="flex flex-col gap-gutter-md"
              >
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-lg text-on-surface">
                    {t("selectStudentLabel")}
                  </span>
                  <select
                    required
                    value={transferStudentId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setTransferStudentId(nextId);
                      const stu = students.find((s) => s.id === nextId);
                      if (stu) {
                        const diff = classes.find(
                          (c) => c.id !== stu.currentClassId
                        );
                        if (diff) setTransferTargetClassId(diff.id);
                      }
                    }}
                    className="rounded border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm font-body text-body-md text-on-surface"
                  >
                    {students.map((stu) => (
                      <option key={stu.id} value={stu.id}>
                        {stu.firstName} {stu.lastName} ({stu.identifier})
                      </option>
                    ))}
                  </select>
                </label>

                <div className="px-gutter-sm py-gutter-xs rounded bg-surface-container-low border border-outline-variant font-label text-label-lg text-on-surface-variant">
                  {(() => {
                    const currentStu = students.find(
                      (s) => s.id === transferStudentId
                    );
                    return currentStu?.currentClassName
                      ? t("currentClassLabel", {
                          className: currentStu.currentClassName,
                        })
                      : t("noCurrentClass");
                  })()}
                </div>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-lg text-on-surface">
                    {t("targetClassLabel")}
                  </span>
                  <select
                    required
                    value={transferTargetClassId}
                    onChange={(e) => setTransferTargetClassId(e.target.value)}
                    className="rounded border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm font-body text-body-md text-on-surface"
                  >
                    {classes.map((cls) => (
                      <option key={cls.id} value={cls.id}>
                        {cls.name} ({cls.academicYear})
                      </option>
                    ))}
                  </select>
                </label>

                <div className="flex items-center justify-end gap-gutter-sm pt-gutter-xs">
                  <button
                    type="button"
                    onClick={() => setTransferModalOpen(false)}
                    className="px-gutter-md py-gutter-sm rounded border border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container-low font-label text-label-lg"
                  >
                    {tCommon("cancel")}
                  </button>
                  <button
                    type="submit"
                    disabled={transferring || classes.length === 0}
                    className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-primary-container text-on-primary-container hover:bg-primary disabled:opacity-60 font-label text-label-lg"
                  >
                    <ArrowLeftRight className="w-4 h-4 shrink-0" aria-hidden={true} />
                    <span>
                      {transferring ? t("transferring") : t("transferSubmit")}
                    </span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}
