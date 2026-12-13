"use client";

import React, { useCallback, useState } from "react";
import { useTranslations } from "next-intl";
import type { TermCode } from "@prisma/client";
import { Eye, FolderKanban, Lock, LockOpen } from "lucide-react";
import {
  AppShell,
  type AppShellNotification,
  type TermSummary,
} from "@/components/layout/AppShell";
import type { Locale } from "@/i18n/request";
import type { SessionUser } from "@/lib/auth/session";
import type { StudentTermDossier } from "@/lib/grades/dossier";

export interface AdminRecordStudentOption {
  id: string;
  firstName: string;
  lastName: string;
  identifier: string;
  className: string | null;
}

interface AdminRecordsClientProps {
  locale: Locale;
  sessionUser: SessionUser;
  schoolName: string;
  schoolYear: string;
  trimesters: TermSummary[];
  activeTerm: TermCode;
  unreadMailCount: number;
  notifications: AppShellNotification[];
  students: AdminRecordStudentOption[];
  initialStudentId: string;
  initialDossier: StudentTermDossier | null;
}

export function AdminRecordsClient({
  locale,
  sessionUser,
  schoolName,
  schoolYear,
  trimesters,
  activeTerm,
  unreadMailCount,
  notifications,
  students,
  initialStudentId,
  initialDossier,
}: AdminRecordsClientProps) {
  const t = useTranslations("grades");
  const tTrimesters = useTranslations("trimesters");
  const tCommon = useTranslations("common");

  const [selectedTerm, setSelectedTerm] = useState<TermCode>(activeTerm);
  const [selectedStudentId, setSelectedStudentId] = useState(initialStudentId);
  const [dossier, setDossier] = useState<StudentTermDossier | null>(
    initialDossier
  );
  const [loading, setLoading] = useState(false);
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

  const fetchStudentRecord = useCallback(
    async (termCode: TermCode, studentId: string) => {
      if (!studentId) return;
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await fetch(
          `/api/v1/grades?term=${encodeURIComponent(termCode)}&studentId=${encodeURIComponent(studentId)}`
        );
        const data = await res.json();
        if (!res.ok) {
          setErrorMsg(data?.error?.message ?? t("unableToLoadDossier"));
          return;
        }
        setDossier({
          term: data.term,
          activeClass: data.activeClass ?? null,
          subjects: data.subjects ?? [],
          generalAverage: data.generalAverage ?? null,
        });
      } catch {
        setErrorMsg(tCommon("networkError"));
      } finally {
        setLoading(false);
      }
    },
    [t, tCommon]
  );

  const handleTermChange = async (nextTerm: TermCode) => {
    setSelectedTerm(nextTerm);
    await fetchStudentRecord(nextTerm, selectedStudentId);
  };

  const handleStudentChange = async (nextStudentId: string) => {
    setSelectedStudentId(nextStudentId);
    await fetchStudentRecord(selectedTerm, nextStudentId);
  };

  const selectedStudent = students.find((s) => s.id === selectedStudentId);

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
      pageTitle={t("recordsPageTitle")}
      contextBadge={t("contextRecords")}
      trimesters={trimesters}
      activeTerm={selectedTerm}
      onTermChange={handleTermChange}
      unreadMailCount={unreadMailCount}
      notifications={notifications}
    >
      {/* Header Banner */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md lg:p-gutter-lg flex flex-col gap-gutter-xs">
        <h2 className="font-headline text-headline-md text-on-surface">
          {t("recordsPageTitle")}
        </h2>
        <p className="font-body text-body-md text-on-surface-variant">
          {t("recordsPageSubtitle")}
        </p>
      </section>

      {/* Strict Read-Only Notice */}
      <div
        role="status"
        className="p-gutter-md rounded-md bg-surface-container-low text-on-surface border border-outline-variant flex items-center gap-gutter-sm font-label text-label-lg"
      >
        <Eye className="w-4 h-4 text-primary-container shrink-0" aria-hidden={true} />
        <span>{t("readOnlyNotice")}</span>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="p-gutter-md rounded-md bg-error-container text-on-error-container border border-outline-variant font-label text-label-lg"
        >
          {errorMsg}
        </div>
      )}

      {/* Student Selector & General Average Summary */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md items-stretch">
        <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-lg text-on-surface">
              {t("selectStudentLabel")}
            </span>
            <select
              value={selectedStudentId}
              onChange={(e) => handleStudentChange(e.target.value)}
              disabled={students.length === 0}
              className="rounded border border-outline-variant bg-surface-container-low px-gutter-sm py-gutter-xs font-body text-body-md text-on-surface"
            >
              {students.map((stu) => (
                <option key={stu.id} value={stu.id}>
                  {stu.lastName} {stu.firstName}{" "}
                  {stu.className ? `(${stu.className})` : ""}
                </option>
              ))}
            </select>
          </label>
          {selectedStudent && (
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-mono text-label-sm text-on-surface-variant">
                {selectedStudent.identifier}
              </span>
              {dossier?.activeClass && (
                <span className="font-label text-label-sm text-primary-container">
                  {dossier.activeClass.name} · {dossier.activeClass.level}
                </span>
              )}
            </div>
          )}
        </article>

        <article className="md:col-span-2 bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-xs">
              <FolderKanban
                className="w-4 h-4 text-primary-container shrink-0"
                aria-hidden={true}
              />
              <span className="font-title text-title-md text-on-surface-variant">
                {t("generalAverage")} ({tTrimesters(selectedTerm)})
              </span>
            </div>
            {dossier && (
              <span
                className={`inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full font-label text-label-sm ${
                  dossier.term.status === "OPEN"
                    ? "bg-success-container text-on-success-container"
                    : "bg-secondary-container text-on-secondary-container"
                }`}
              >
                {dossier.term.status === "OPEN" ? (
                  <LockOpen className="w-3 h-3" aria-hidden={true} />
                ) : (
                  <Lock className="w-3 h-3" aria-hidden={true} />
                )}
                <span>{tTrimesters(dossier.term.status)}</span>
              </span>
            )}
          </header>

          <div className="flex items-baseline gap-gutter-xs">
            <span className="font-display text-display-lg text-on-surface font-mono tabular-nums">
              {dossier && dossier.generalAverage !== null
                ? dossier.generalAverage.toFixed(2)
                : "—"}
            </span>
            <span className="font-title text-title-lg text-on-surface-variant tabular-nums">
              / 20
            </span>
          </div>
        </article>
      </section>

      {/* Read-Only Dossier Table */}
      {loading ? (
        <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg text-center font-body text-body-md text-on-surface-variant">
          {tCommon("loading")}
        </section>
      ) : (
        <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
          <div className="w-full overflow-x-auto border border-outline-variant rounded">
            <table className="w-full text-start border-collapse">
              <thead className="bg-surface-container-low border-b border-outline-variant">
                <tr>
                  <th
                    scope="col"
                    className="px-gutter-md py-gutter-sm text-start"
                  >
                    <span className="font-label text-label-sm text-on-surface-variant uppercase">
                      {t("colSubject")}
                    </span>
                  </th>
                  <th
                    scope="col"
                    className="px-gutter-md py-gutter-sm text-start"
                  >
                    <span className="font-label text-label-sm text-on-surface-variant uppercase">
                      {t("colCoeff")}
                    </span>
                  </th>
                  <th
                    scope="col"
                    className="px-gutter-md py-gutter-sm text-start"
                  >
                    <span className="font-label text-label-sm text-on-surface-variant uppercase">
                      {t("colEvaluations")}
                    </span>
                  </th>
                  <th
                    scope="col"
                    className="px-gutter-md py-gutter-sm text-end"
                  >
                    <span className="font-label text-label-sm text-on-surface-variant uppercase">
                      {t("colAverage")}
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {!dossier || dossier.subjects.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-gutter-md py-gutter-lg text-center font-body text-body-md text-on-surface-variant"
                    >
                      {t("noGradesYet")}
                    </td>
                  </tr>
                ) : (
                  dossier.subjects.map((sub) => (
                    <tr
                      key={sub.subjectId}
                      className="hover:bg-surface-container-low transition-colors duration-state-change align-top"
                    >
                      <td className="px-gutter-md py-gutter-sm">
                        <div className="flex flex-col">
                          <span className="font-title text-title-md text-on-surface">
                            {getLocalizedSubjectName(sub.subject)}
                          </span>
                          {sub.teacher && (
                            <span className="font-body text-body-md text-on-surface-variant">
                              {sub.teacher.firstName} {sub.teacher.lastName}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-gutter-md py-gutter-sm">
                        <span className="font-mono text-mono-md text-on-surface-variant tabular-nums">
                          × {sub.coefficient}
                        </span>
                      </td>
                      <td className="px-gutter-md py-gutter-sm">
                        {sub.grades.length === 0 ? (
                          <span className="font-body text-body-md text-on-surface-variant">
                            —
                          </span>
                        ) : (
                          <div className="flex flex-wrap gap-gutter-xs">
                            {sub.grades.map((g) => (
                              <div
                                key={g.id}
                                className="px-gutter-sm py-gutter-xs rounded border border-outline-variant bg-surface-container-low flex flex-col gap-0.5"
                              >
                                <div className="flex items-center gap-gutter-xs">
                                  <span className="font-label text-label-sm text-on-surface">
                                    {g.title}
                                  </span>
                                  <span className="font-mono text-label-sm text-on-surface-variant tabular-nums">
                                    (×{g.coefficient})
                                  </span>
                                </div>
                                {g.isAbsent ? (
                                  <span className="px-gutter-xs py-0.5 rounded bg-warning-container text-on-warning-container font-label text-label-sm tabular-nums">
                                    {dossier.term.status === "CLOSED"
                                      ? t("absentZeroBadge")
                                      : t("recoverableBadge")}
                                  </span>
                                ) : (
                                  <span className="font-mono text-mono-md text-on-surface tabular-nums">
                                    {g.score} / {g.maxScore}
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-gutter-md py-gutter-sm text-end">
                        <span
                          className={`font-mono text-title-lg tabular-nums ${
                            sub.average === null
                              ? "text-on-surface-variant"
                              : sub.average < 10
                                ? "text-error"
                                : "text-success"
                          }`}
                        >
                          {sub.average !== null ? sub.average.toFixed(2) : "—"}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </AppShell>
  );
}
