"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import type { EvaluationType, TermCode, TermStatus } from "@prisma/client";
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Lock,
  LockOpen,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";
import {
  AppShell,
  type AppShellNotification,
  type TermSummary,
} from "@/components/layout/AppShell";
import type { Locale } from "@/i18n/request";
import type { SessionUser } from "@/lib/auth/session";
import { computeSubjectAverage } from "@/lib/grades/averages";

export interface TeacherClassSubjectOption {
  id: string;
  classId: string;
  coefficient: number;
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
}

export interface TeacherEvaluationItem {
  id: string;
  classSubjectId: string;
  title: string;
  type: EvaluationType;
  coefficient: number;
  maxScore: number;
  date: string;
  term: {
    id: string;
    code: TermCode;
    status: TermStatus;
  };
}

export interface TeacherStudentItem {
  id: string;
  firstName: string;
  lastName: string;
  identifier: string;
}

export interface TeacherGradeRow {
  id: string;
  evaluationId: string;
  studentId: string;
  score: number | null;
  isAbsent: boolean;
  comment: string | null;
}

interface DraftEntry {
  scoreText: string;
  isAbsent: boolean;
  comment: string;
}

interface TeacherGradesClientProps {
  locale: Locale;
  sessionUser: SessionUser;
  schoolName: string;
  schoolYear: string;
  trimesters: TermSummary[];
  activeTerm: TermCode;
  unreadMailCount: number;
  notifications: AppShellNotification[];
  classSubjects: TeacherClassSubjectOption[];
  initialEvaluations: TeacherEvaluationItem[];
  initialStudents: TeacherStudentItem[];
  initialGrades: TeacherGradeRow[];
}

export function TeacherGradesClient({
  locale,
  sessionUser,
  schoolName,
  schoolYear,
  trimesters,
  activeTerm,
  unreadMailCount,
  notifications,
  classSubjects,
  initialEvaluations,
  initialStudents,
  initialGrades,
}: TeacherGradesClientProps) {
  const t = useTranslations("grades");
  const tTrimesters = useTranslations("trimesters");
  const tCommon = useTranslations("common");

  const [selectedTerm, setSelectedTerm] = useState<TermCode>(activeTerm);
  const [selectedClassSubjectId, setSelectedClassSubjectId] = useState<string>(
    classSubjects[0]?.id ?? ""
  );
  const [evaluations, setEvaluations] =
    useState<TeacherEvaluationItem[]>(initialEvaluations);
  const [selectedEvalId, setSelectedEvalId] = useState<string>(
    initialEvaluations.find(
      (ev) => ev.classSubjectId === (classSubjects[0]?.id ?? "")
    )?.id ?? ""
  );
  const [students, setStudents] =
    useState<TeacherStudentItem[]>(initialStudents);
  const [grades, setGrades] = useState<TeacherGradeRow[]>(initialGrades);
  const [drafts, setDrafts] = useState<Record<string, DraftEntry>>({});

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [creatingEval, setCreatingEval] = useState(false);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // New Evaluation form state
  const [newTitle, setNewTitle] = useState("");
  const [newType, setNewType] = useState<EvaluationType>("TEST");
  const [newCoeff, setNewCoeff] = useState("2");
  const [newMaxScore, setNewMaxScore] = useState("20");
  const [newDate, setNewDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );

  const initials =
    `${sessionUser.firstName.charAt(0)}${sessionUser.lastName.charAt(0)}`.toUpperCase();

  const currentTermObj = useMemo(
    () =>
      trimesters.find((tr) => tr.code === selectedTerm) ?? {
        code: selectedTerm,
        status: "LOCKED" as TermStatus,
      },
    [trimesters, selectedTerm]
  );

  const isTermReadOnly = currentTermObj.status !== "OPEN";

  const getLocalizedSubjectName = useCallback(
    (sub: { nameFr: string; nameAr: string; nameEn: string }) => {
      if (locale === "ar") return sub.nameAr;
      if (locale === "en") return sub.nameEn;
      return sub.nameFr;
    },
    [locale]
  );

  const selectedClassSubject = useMemo(
    () => classSubjects.find((cs) => cs.id === selectedClassSubjectId) ?? null,
    [classSubjects, selectedClassSubjectId]
  );

  const filteredEvaluations = useMemo(
    () =>
      evaluations.filter((ev) => ev.classSubjectId === selectedClassSubjectId),
    [evaluations, selectedClassSubjectId]
  );

  const selectedEvaluation = useMemo(
    () => filteredEvaluations.find((ev) => ev.id === selectedEvalId) ?? null,
    [filteredEvaluations, selectedEvalId]
  );

  // Sync drafts whenever students, grades, or selectedEvaluation change
  useEffect(() => {
    const gradeByStudent = new Map(
      grades
        .filter((g) => g.evaluationId === selectedEvalId)
        .map((g) => [g.studentId, g])
    );

    const nextDrafts: Record<string, DraftEntry> = {};
    for (const stu of students) {
      const existing = gradeByStudent.get(stu.id);
      nextDrafts[stu.id] = {
        scoreText:
          existing && !existing.isAbsent && existing.score !== null
            ? String(existing.score)
            : "",
        isAbsent: existing ? existing.isAbsent : false,
        comment: existing?.comment ?? "",
      };
    }
    setDrafts(nextDrafts);
  }, [students, grades, selectedEvalId]);

  const loadTermAndClassSubjectData = useCallback(
    async (
      termCode: TermCode,
      classSubjectId: string,
      preferredEvalId?: string
    ) => {
      if (!classSubjectId) return;
      setLoading(true);
      setErrorMsg(null);
      try {
        const [evalRes, gradesRes] = await Promise.all([
          fetch(
            `/api/v1/evaluations?term=${encodeURIComponent(termCode)}&classSubjectId=${encodeURIComponent(classSubjectId)}`
          ),
          fetch(
            `/api/v1/grades?term=${encodeURIComponent(termCode)}&classSubjectId=${encodeURIComponent(classSubjectId)}`
          ),
        ]);

        const evalData = await evalRes.json();
        const gradesData = await gradesRes.json();

        if (!evalRes.ok) {
          setErrorMsg(evalData?.error?.message ?? t("loadEvaluationsFailed"));
          setEvaluations([]);
          setSelectedEvalId("");
          return;
        }
        if (!gradesRes.ok) {
          setErrorMsg(gradesData?.error?.message ?? t("loadGradesFailed"));
          return;
        }

        const nextEvals: TeacherEvaluationItem[] = evalData.evaluations ?? [];
        setEvaluations(nextEvals);
        setStudents(gradesData.enrolledStudents ?? []);
        setGrades(gradesData.grades ?? []);

        const resolvedEvalId =
          preferredEvalId && nextEvals.some((ev) => ev.id === preferredEvalId)
            ? preferredEvalId
            : nextEvals[0]?.id ?? "";
        setSelectedEvalId(resolvedEvalId);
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
    setFeedback(null);
    await loadTermAndClassSubjectData(nextTerm, selectedClassSubjectId);
  };

  const handleClassSubjectChange = async (nextCsId: string) => {
    setSelectedClassSubjectId(nextCsId);
    setFeedback(null);
    await loadTermAndClassSubjectData(selectedTerm, nextCsId);
  };

  const handleCreateEvaluation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClassSubjectId || isTermReadOnly) return;

    setCreatingEval(true);
    setErrorMsg(null);
    setFeedback(null);

    try {
      const res = await fetch("/api/v1/evaluations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          classSubjectId: selectedClassSubjectId,
          termCode: selectedTerm,
          title: newTitle.trim(),
          type: newType,
          coefficient: Number(newCoeff),
          maxScore: Number(newMaxScore),
          date: new Date(`${newDate}T12:00:00.000Z`).toISOString(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data?.error?.message ?? t("createEvalFailed"));
        return;
      }

      setCreateModalOpen(false);
      setNewTitle("");
      setNewCoeff("2");
      setNewMaxScore("20");
      setFeedback(t("evalCreated"));
      await loadTermAndClassSubjectData(
        selectedTerm,
        selectedClassSubjectId,
        data.evaluation?.id
      );
    } catch {
      setErrorMsg(tCommon("networkError"));
    } finally {
      setCreatingEval(false);
    }
  };

  const handleDeleteEvaluation = async () => {
    if (!selectedEvalId || isTermReadOnly) return;
    setErrorMsg(null);
    setFeedback(null);

    try {
      const res = await fetch(
        `/api/v1/evaluations?id=${encodeURIComponent(selectedEvalId)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data?.error?.message ?? t("deleteEvalFailed"));
        return;
      }
      setFeedback(t("evalDeleted"));
      await loadTermAndClassSubjectData(selectedTerm, selectedClassSubjectId);
    } catch {
      setErrorMsg(tCommon("networkError"));
    }
  };

  const handleSaveGrades = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEvaluation || isTermReadOnly) return;

    setErrorMsg(null);
    setFeedback(null);

    const entries: Array<{
      studentId: string;
      score: number | null;
      isAbsent: boolean;
      comment?: string;
    }> = [];

    for (const stu of students) {
      const draft = drafts[stu.id];
      if (!draft) continue;

      if (draft.isAbsent) {
        entries.push({
          studentId: stu.id,
          score: null,
          isAbsent: true,
          ...(draft.comment.trim() ? { comment: draft.comment.trim() } : {}),
        });
      } else if (draft.scoreText.trim() !== "") {
        const numeric = Number(draft.scoreText);
        if (
          !Number.isFinite(numeric) ||
          numeric < 0 ||
          numeric > selectedEvaluation.maxScore
        ) {
          setErrorMsg(
            `${stu.firstName} ${stu.lastName}: 0 – ${selectedEvaluation.maxScore}`
          );
          return;
        }
        entries.push({
          studentId: stu.id,
          score: numeric,
          isAbsent: false,
          ...(draft.comment.trim() ? { comment: draft.comment.trim() } : {}),
        });
      }
    }

    if (entries.length === 0) {
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/v1/grades", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          evaluationId: selectedEvaluation.id,
          entries,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data?.error?.message ?? t("saveGradesFailed"));
        return;
      }
      setFeedback(t("gradesSaved"));
      await loadTermAndClassSubjectData(
        selectedTerm,
        selectedClassSubjectId,
        selectedEvaluation.id
      );
    } catch {
      setErrorMsg(tCommon("networkError"));
    } finally {
      setSaving(false);
    }
  };

  const evaluationAverage = useMemo(() => {
    if (!selectedEvaluation) return null;
    const evalGrades = grades.filter(
      (g) => g.evaluationId === selectedEvaluation.id
    );
    return computeSubjectAverage(
      evalGrades.map((g) => ({
        score: g.score,
        isAbsent: g.isAbsent,
        maxScore: selectedEvaluation.maxScore,
        coefficient: 1,
      })),
      currentTermObj.status
    );
  }, [grades, selectedEvaluation, currentTermObj.status]);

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
      contextBadge={
        selectedClassSubject
          ? `${selectedClassSubject.class.name} · ${getLocalizedSubjectName(selectedClassSubject.subject)}`
          : t("contextTeacher")
      }
      trimesters={trimesters}
      activeTerm={selectedTerm}
      onTermChange={handleTermChange}
      unreadMailCount={unreadMailCount}
      notifications={notifications}
    >
      {/* Header Banner */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md lg:p-gutter-lg flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h2 className="font-headline text-headline-md text-on-surface">
            {t("teacherPageTitle")}
          </h2>
          <p className="font-body text-body-md text-on-surface-variant">
            {t("teacherPageSubtitle")}
          </p>
        </div>

        <button
          type="button"
          disabled={isTermReadOnly || !selectedClassSubjectId}
          onClick={() => setCreateModalOpen(true)}
          className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-primary-container text-on-primary-container hover:bg-primary disabled:opacity-50 disabled:cursor-not-allowed font-label text-label-lg shrink-0 transition-colors duration-state-change"
        >
          <Plus className="w-4 h-4 shrink-0" aria-hidden={true} />
          <span>{t("newEvaluationBtn")}</span>
        </button>
      </section>

      {/* Term Closed / Locked Read-Only Banner */}
      {currentTermObj.status === "CLOSED" && (
        <div
          role="status"
          className="p-gutter-md rounded-md bg-warning-container text-on-warning-container border border-outline-variant flex items-center gap-gutter-sm font-label text-label-lg"
        >
          <Lock className="w-4 h-4 shrink-0" aria-hidden={true} />
          <span>{t("termClosedBanner")}</span>
        </div>
      )}

      {currentTermObj.status === "LOCKED" && (
        <div
          role="status"
          className="p-gutter-md rounded-md bg-error-container text-on-error-container border border-outline-variant flex items-center gap-gutter-sm font-label text-label-lg"
        >
          <Lock className="w-4 h-4 shrink-0" aria-hidden={true} />
          <span>{t("termLockedBanner")}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="p-gutter-md rounded-md bg-error-container text-on-error-container border border-outline-variant flex items-center gap-gutter-sm font-label text-label-lg"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden={true} />
          <span>{errorMsg}</span>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className="p-gutter-md rounded-md bg-success-container text-on-success-container border border-outline-variant flex items-center gap-gutter-sm font-label text-label-lg"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden={true} />
          <span>{feedback}</span>
        </div>
      )}

      {classSubjects.length === 0 ? (
        <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg text-center font-body text-body-md text-on-surface-variant">
          {t("noAssignments")}
        </section>
      ) : (
        <>
          {/* KPI Strip */}
          <section className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md items-stretch">
            <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
              <header className="flex items-center justify-between gap-gutter-sm">
                <span className="font-title text-title-md text-on-surface-variant">
                  {t("classAverage")}
                </span>
                <Award
                  className="w-4 h-4 text-primary-container shrink-0"
                  aria-hidden={true}
                />
              </header>
              <div className="flex items-baseline gap-gutter-xs">
                <span className="font-headline text-headline-lg text-on-surface tabular-nums font-mono">
                  {evaluationAverage !== null
                    ? evaluationAverage.toFixed(2)
                    : "—"}
                </span>
                <span className="font-body text-body-md text-on-surface-variant tabular-nums">
                  / 20
                </span>
              </div>
            </article>

            <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
              <header className="flex items-center justify-between gap-gutter-sm">
                <span className="font-title text-title-md text-on-surface-variant">
                  {t("activeEvaluation")}
                </span>
                <span
                  className={`inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full font-label text-label-sm ${
                    currentTermObj.status === "OPEN"
                      ? "bg-success-container text-on-success-container"
                      : "bg-error-container text-on-error-container"
                  }`}
                >
                  {currentTermObj.status === "OPEN" ? (
                    <LockOpen className="w-3 h-3" aria-hidden={true} />
                  ) : (
                    <Lock className="w-3 h-3" aria-hidden={true} />
                  )}
                  <span>
                    {tTrimesters(selectedTerm)} ·{" "}
                    {tTrimesters(currentTermObj.status)}
                  </span>
                </span>
              </header>
              {selectedEvaluation ? (
                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-title text-title-lg text-on-surface truncate">
                    {selectedEvaluation.title}
                  </span>
                  <span className="font-mono text-label-sm text-on-surface-variant tabular-nums">
                    {t(`types.${selectedEvaluation.type}`)} · {t("colCoeff")}{" "}
                    {selectedEvaluation.coefficient} · /
                    {selectedEvaluation.maxScore}
                  </span>
                </div>
              ) : (
                <span className="font-body text-body-md text-on-surface-variant">
                  {t("noEvaluations")}
                </span>
              )}
            </article>

            <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-lg text-on-surface">
                  {t("classSubjectLabel")}
                </span>
                <select
                  value={selectedClassSubjectId}
                  onChange={(e) => handleClassSubjectChange(e.target.value)}
                  className="rounded border border-outline-variant bg-surface-container-low px-gutter-sm py-gutter-xs font-body text-body-md text-on-surface"
                >
                  {classSubjects.map((cs) => (
                    <option key={cs.id} value={cs.id}>
                      {cs.class.name} — {getLocalizedSubjectName(cs.subject)} (
                      {t("colCoeff")} {cs.coefficient})
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-lg text-on-surface">
                  {t("evaluationLabel")}
                </span>
                <div className="flex items-center gap-gutter-xs">
                  <select
                    value={selectedEvalId}
                    onChange={(e) => setSelectedEvalId(e.target.value)}
                    disabled={filteredEvaluations.length === 0}
                    className="flex-1 min-w-0 rounded border border-outline-variant bg-surface-container-low px-gutter-sm py-gutter-xs font-body text-body-md text-on-surface disabled:opacity-60"
                  >
                    {filteredEvaluations.length === 0 ? (
                      <option value="">{t("noEvaluations")}</option>
                    ) : (
                      filteredEvaluations.map((ev) => (
                        <option key={ev.id} value={ev.id}>
                          {ev.title} ({t("colCoeff")} {ev.coefficient})
                        </option>
                      ))
                    )}
                  </select>
                  {selectedEvaluation && !isTermReadOnly && (
                    <button
                      type="button"
                      onClick={handleDeleteEvaluation}
                      aria-label={t("deleteEvalBtn")}
                      title={t("deleteEvalBtn")}
                      className="inline-flex items-center justify-center p-gutter-xs rounded border border-outline-variant text-error hover:bg-error-container"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden={true} />
                    </button>
                  )}
                </div>
              </label>
            </article>
          </section>

          {/* Fast Grade Entry Table */}
          <form
            onSubmit={handleSaveGrades}
            className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md"
          >
            <header className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <div className="flex flex-col gap-gutter-xs">
                <h3 className="font-headline text-headline-md text-on-surface">
                  {selectedEvaluation
                    ? selectedEvaluation.title
                    : t("teacherPageTitle")}
                </h3>
                <p className="font-body text-body-md text-on-surface-variant">
                  {currentTermObj.status === "OPEN"
                    ? t("absentOpenHint")
                    : t("absentClosedHint")}
                </p>
              </div>
              {selectedEvaluation && (
                <button
                  type="submit"
                  disabled={saving || isTermReadOnly || students.length === 0}
                  className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-primary-container text-on-primary-container hover:bg-primary disabled:opacity-50 disabled:cursor-not-allowed font-label text-label-lg transition-colors duration-state-change"
                >
                  <Save className="w-4 h-4 shrink-0" aria-hidden={true} />
                  <span>{saving ? t("savingGrades") : t("saveGradesBtn")}</span>
                </button>
              )}
            </header>

            {loading ? (
              <p className="py-gutter-lg text-center font-body text-body-md text-on-surface-variant">
                {tCommon("loading")}
              </p>
            ) : !selectedEvaluation ? (
              <p className="py-gutter-lg text-center font-body text-body-md text-on-surface-variant">
                {t("noEvaluations")}
              </p>
            ) : students.length === 0 ? (
              <p className="py-gutter-lg text-center font-body text-body-md text-on-surface-variant">
                {t("noStudentsInClass")}
              </p>
            ) : (
              <div className="w-full overflow-x-auto border border-outline-variant rounded">
                <table className="w-full text-start border-collapse">
                  <thead className="bg-surface-container-low border-b border-outline-variant">
                    <tr>
                      <th
                        scope="col"
                        className="px-gutter-md py-gutter-sm text-start"
                      >
                        <span className="font-label text-label-sm text-on-surface-variant uppercase">
                          {t("colStudent")}
                        </span>
                      </th>
                      <th
                        scope="col"
                        className="px-gutter-md py-gutter-sm text-start"
                      >
                        <span className="font-label text-label-sm text-on-surface-variant uppercase">
                          {t("colAbsent")}
                        </span>
                      </th>
                      <th
                        scope="col"
                        className="px-gutter-md py-gutter-sm text-end"
                      >
                        <span className="font-label text-label-sm text-on-surface-variant uppercase tabular-nums">
                          {t("colScore")} / {selectedEvaluation.maxScore}
                        </span>
                      </th>
                      <th
                        scope="col"
                        className="px-gutter-md py-gutter-sm text-start"
                      >
                        <span className="font-label text-label-sm text-on-surface-variant uppercase">
                          {t("colComment")}
                        </span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {students.map((stu) => {
                      const draft = drafts[stu.id] ?? {
                        scoreText: "",
                        isAbsent: false,
                        comment: "",
                      };
                      const numericScore = Number(draft.scoreText);
                      const isLow =
                        !draft.isAbsent &&
                        draft.scoreText !== "" &&
                        Number.isFinite(numericScore) &&
                        (numericScore / selectedEvaluation.maxScore) * 20 < 10;

                      return (
                        <tr
                          key={stu.id}
                          className="hover:bg-surface-container-low transition-colors duration-state-change"
                        >
                          <td className="px-gutter-md py-gutter-sm">
                            <div className="flex flex-col">
                              <span className="font-title text-title-md text-on-surface">
                                {stu.firstName} {stu.lastName}
                              </span>
                              <span className="font-mono text-label-sm text-on-surface-variant">
                                {stu.identifier}
                              </span>
                            </div>
                          </td>
                          <td className="px-gutter-md py-gutter-sm">
                            <button
                              type="button"
                              disabled={isTermReadOnly}
                              aria-pressed={draft.isAbsent}
                              onClick={() =>
                                setDrafts((prev) => ({
                                  ...prev,
                                  [stu.id]: {
                                    ...draft,
                                    isAbsent: !draft.isAbsent,
                                    scoreText: !draft.isAbsent
                                      ? ""
                                      : draft.scoreText,
                                  },
                                }))
                              }
                              className={`px-gutter-sm py-gutter-xs rounded border font-label text-label-sm transition-colors duration-state-change disabled:opacity-50 ${
                                draft.isAbsent
                                  ? "bg-warning-container text-on-warning-container border-outline-variant"
                                  : "bg-surface-container-low text-on-surface-variant border-outline-variant hover:text-on-surface"
                              }`}
                            >
                              {draft.isAbsent
                                ? currentTermObj.status === "CLOSED"
                                  ? t("absentZeroBadge")
                                  : t("absentBadge")
                                : t("colAbsent")}
                            </button>
                          </td>
                          <td className="px-gutter-md py-gutter-sm text-end">
                            <input
                              type="number"
                              step="0.25"
                              min={0}
                              max={selectedEvaluation.maxScore}
                              disabled={isTermReadOnly || draft.isAbsent}
                              value={draft.isAbsent ? "" : draft.scoreText}
                              placeholder={draft.isAbsent ? "ABS" : "—"}
                              aria-label={`${t("colScore")} ${stu.firstName} ${stu.lastName}`}
                              onChange={(e) =>
                                setDrafts((prev) => ({
                                  ...prev,
                                  [stu.id]: {
                                    ...draft,
                                    scoreText: e.target.value,
                                  },
                                }))
                              }
                              className={`w-24 text-end font-mono text-mono-md tabular-nums rounded border border-outline-variant bg-surface-container-lowest px-gutter-sm py-gutter-xs disabled:opacity-50 ${
                                isLow ? "text-error" : "text-on-surface"
                              }`}
                            />
                          </td>
                          <td className="px-gutter-md py-gutter-sm">
                            <input
                              type="text"
                              maxLength={500}
                              disabled={isTermReadOnly}
                              value={draft.comment}
                              aria-label={`${t("colComment")} ${stu.firstName} ${stu.lastName}`}
                              onChange={(e) =>
                                setDrafts((prev) => ({
                                  ...prev,
                                  [stu.id]: {
                                    ...draft,
                                    comment: e.target.value,
                                  },
                                }))
                              }
                              className="w-full min-w-36 rounded border border-outline-variant bg-surface-container-lowest px-gutter-sm py-gutter-xs font-body text-body-md text-on-surface disabled:opacity-50"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </form>
        </>
      )}

      {/* Create Evaluation Modal */}
      {createModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-gutter-md">
          <div
            className="fixed inset-0 bg-scrim opacity-40"
            onClick={() => setCreateModalOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-eval-modal-title"
            className="relative z-10 w-full max-w-lg rounded-md bg-surface-container-lowest border border-outline-variant p-gutter-lg flex flex-col gap-gutter-md"
          >
            <div className="flex items-center justify-between border-b border-outline-variant pb-gutter-sm">
              <h3
                id="create-eval-modal-title"
                className="font-title text-title-lg text-on-surface"
              >
                {t("createEvaluationTitle")}
              </h3>
              <button
                type="button"
                aria-label={tCommon("close")}
                onClick={() => setCreateModalOpen(false)}
                className="p-gutter-xs rounded text-on-surface-variant hover:bg-surface-container-low"
              >
                <X className="w-4 h-4" aria-hidden={true} />
              </button>
            </div>

            <form
              onSubmit={handleCreateEvaluation}
              className="flex flex-col gap-gutter-sm"
            >
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-lg text-on-surface">
                  {t("evalTitleLabel")}
                </span>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder={t("evalTitlePlaceholder")}
                  className="rounded border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm font-body text-body-md text-on-surface"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-lg text-on-surface">
                  {t("evalTypeLabel")}
                </span>
                <select
                  value={newType}
                  onChange={(e) =>
                    setNewType(e.target.value as EvaluationType)
                  }
                  className="rounded border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm font-body text-body-md text-on-surface"
                >
                  <option value="HOMEWORK">{t("types.HOMEWORK")}</option>
                  <option value="TEST">{t("types.TEST")}</option>
                  <option value="EXAM">{t("types.EXAM")}</option>
                  <option value="CONTINUOUS">{t("types.CONTINUOUS")}</option>
                </select>
              </label>

              <div className="grid grid-cols-2 gap-gutter-sm">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-lg text-on-surface">
                    {t("evalCoeffLabel")}
                  </span>
                  <input
                    type="number"
                    required
                    min="0.25"
                    step="0.25"
                    value={newCoeff}
                    onChange={(e) => setNewCoeff(e.target.value)}
                    className="rounded border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm font-mono text-mono-md text-on-surface tabular-nums"
                  />
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-lg text-on-surface">
                    {t("evalMaxScoreLabel")}
                  </span>
                  <input
                    type="number"
                    required
                    min="1"
                    step="1"
                    value={newMaxScore}
                    onChange={(e) => setNewMaxScore(e.target.value)}
                    className="rounded border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm font-mono text-mono-md text-on-surface tabular-nums"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-lg text-on-surface">
                  {t("evalDateLabel")}
                </span>
                <input
                  type="date"
                  required
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                  className="rounded border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm font-mono text-mono-md text-on-surface tabular-nums"
                />
              </label>

              <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm">
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  className="px-gutter-md py-gutter-sm rounded border border-outline-variant bg-surface-container-lowest text-on-surface font-label text-label-lg"
                >
                  {tCommon("cancel")}
                </button>
                <button
                  type="submit"
                  disabled={creatingEval}
                  className="px-gutter-md py-gutter-sm rounded bg-primary-container text-on-primary-container hover:bg-primary disabled:opacity-50 font-label text-label-lg"
                >
                  {creatingEval ? t("creatingEval") : t("createEvalSubmit")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
