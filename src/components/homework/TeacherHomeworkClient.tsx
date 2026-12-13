"use client";

import React, { useCallback, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import type { TermCode } from "@prisma/client";
import {
  Calendar,
  CheckCircle2,
  ClipboardList,
  Pencil,
  Plus,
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

export interface HomeworkClassSubjectOption {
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
}

export interface HomeworkItem {
  id: string;
  classSubjectId: string;
  title: string;
  description: string;
  dueDate: string;
  createdAt: string;
  classSubject: {
    id: string;
    classId: string;
    subjectId: string;
    teacherId: string;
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
    teacher: {
      id: string;
      firstName: string;
      lastName: string;
      identifier: string;
    };
  };
}

interface TeacherHomeworkClientProps {
  locale: Locale;
  sessionUser: SessionUser;
  schoolName: string;
  schoolYear: string;
  trimesters: TermSummary[];
  activeTerm: TermCode;
  unreadMailCount: number;
  notifications: AppShellNotification[];
  classSubjects: HomeworkClassSubjectOption[];
  initialHomework: HomeworkItem[];
}

export function TeacherHomeworkClient({
  locale,
  sessionUser,
  schoolName,
  schoolYear,
  trimesters,
  activeTerm,
  unreadMailCount,
  notifications,
  classSubjects,
  initialHomework,
}: TeacherHomeworkClientProps) {
  const t = useTranslations("homework");
  const tCommon = useTranslations("common");

  const [selectedTerm, setSelectedTerm] = useState<TermCode>(activeTerm);
  const [filterClassSubjectId, setFilterClassSubjectId] = useState<string>("");
  const [items, setItems] = useState<HomeworkItem[]>(initialHomework);

  const [createClassSubjectId, setCreateClassSubjectId] = useState<string>(
    classSubjects[0]?.id ?? ""
  );
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dueDate, setDueDate] = useState(() => {
    const dt = new Date();
    dt.setDate(dt.getDate() + 3);
    return dt.toISOString().slice(0, 10);
  });

  const [editingItem, setEditingItem] = useState<HomeworkItem | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editDueDate, setEditDueDate] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [updating, setUpdating] = useState(false);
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

  const filteredItems = useMemo(() => {
    if (!filterClassSubjectId) return items;
    return items.filter((hw) => hw.classSubjectId === filterClassSubjectId);
  }, [items, filterClassSubjectId]);

  const reloadHomework = useCallback(async () => {
    const res = await fetch("/api/v1/homework");
    if (res.ok) {
      const data = await res.json();
      setItems(data.homework ?? []);
    }
  }, []);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createClassSubjectId) return;
    setSubmitting(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/v1/homework", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          classSubjectId: createClassSubjectId,
          title,
          description,
          dueDate,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data?.error?.message ?? t("genericError"));
        return;
      }
      setTitle("");
      setDescription("");
      setFeedback(t("homeworkCreated"));
      await reloadHomework();
    } catch {
      setErrorMsg(t("genericError"));
    } finally {
      setSubmitting(false);
    }
  };

  const openEditModal = (hw: HomeworkItem) => {
    setEditingItem(hw);
    setEditTitle(hw.title);
    setEditDescription(hw.description);
    setEditDueDate(hw.dueDate.slice(0, 10));
    setFeedback(null);
    setErrorMsg(null);
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    setUpdating(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/v1/homework?id=${encodeURIComponent(editingItem.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: editTitle,
            description: editDescription,
            dueDate: editDueDate,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data?.error?.message ?? t("genericError"));
        return;
      }
      setEditingItem(null);
      setFeedback(t("homeworkUpdated"));
      await reloadHomework();
    } catch {
      setErrorMsg(t("genericError"));
    } finally {
      setUpdating(false);
    }
  };

  const handleDelete = async (homeworkId: string) => {
    setFeedback(null);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/v1/homework?id=${encodeURIComponent(homeworkId)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data?.error?.message ?? t("genericError"));
        return;
      }
      setItems((prev) => prev.filter((item) => item.id !== homeworkId));
      setFeedback(t("homeworkDeleted"));
    } catch {
      setErrorMsg(t("genericError"));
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

      {classSubjects.length === 0 ? (
        <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg text-center font-body text-body-md text-on-surface-variant">
          {t("noAssignments")}
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
          {/* Publish Homework Form */}
          <section className="lg:col-span-5 bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex items-center gap-gutter-sm">
              <Plus
                className="w-5 h-5 text-primary-container shrink-0"
                aria-hidden={true}
              />
              <h3 className="font-headline text-headline-md text-on-surface">
                {t("createHomeworkTitle")}
              </h3>
            </header>

            <p className="px-gutter-sm py-gutter-xs rounded bg-surface-container-low border border-outline-variant font-label text-label-sm text-on-surface-variant">
              {t("textOnlyNotice")}
            </p>

            <form onSubmit={handlePublish} className="flex flex-col gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-lg text-on-surface">
                  {t("classSubjectLabel")}
                </span>
                <select
                  value={createClassSubjectId}
                  onChange={(e) => setCreateClassSubjectId(e.target.value)}
                  className="rounded border border-outline-variant bg-surface-container-lowest px-gutter-sm py-gutter-sm font-body text-body-md text-on-surface"
                  required
                >
                  {classSubjects.map((cs) => (
                    <option key={cs.id} value={cs.id}>
                      {cs.class.name} · {getLocalizedSubjectName(cs.subject)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-lg text-on-surface">
                  {t("titleLabel")}
                </span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={t("titlePlaceholder")}
                  maxLength={200}
                  required
                  className="rounded border border-outline-variant bg-surface-container-lowest px-gutter-sm py-gutter-sm font-body text-body-md text-on-surface"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-lg text-on-surface">
                  {t("descriptionLabel")}
                </span>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={t("descriptionPlaceholder")}
                  rows={4}
                  maxLength={4000}
                  required
                  className="rounded border border-outline-variant bg-surface-container-lowest px-gutter-sm py-gutter-sm font-body text-body-md text-on-surface"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-lg text-on-surface">
                  {t("dueDateLabel")}
                </span>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  required
                  className="rounded border border-outline-variant bg-surface-container-lowest px-gutter-sm py-gutter-sm font-mono text-mono-md tabular-nums text-on-surface"
                />
              </label>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-primary-container text-on-primary-container hover:bg-primary disabled:opacity-60 transition-colors duration-state-change font-label text-label-lg"
              >
                <ClipboardList className="w-4 h-4 shrink-0" aria-hidden={true} />
                <span>{submitting ? t("publishing") : t("publishBtn")}</span>
              </button>
            </form>
          </section>

          {/* Published Homework List */}
          <section className="lg:col-span-7 bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <h3 className="font-headline text-headline-md text-on-surface">
                {t("teacherPageTitle")}
              </h3>
              <label className="flex items-center gap-gutter-xs">
                <span className="sr-only">{t("classSubjectLabel")}</span>
                <select
                  value={filterClassSubjectId}
                  onChange={(e) => setFilterClassSubjectId(e.target.value)}
                  className="rounded border border-outline-variant bg-surface-container-low px-gutter-sm py-gutter-xs font-label text-label-lg text-on-surface"
                >
                  <option value="">{t("allClassSubjects")}</option>
                  {classSubjects.map((cs) => (
                    <option key={cs.id} value={cs.id}>
                      {cs.class.name} · {getLocalizedSubjectName(cs.subject)}
                    </option>
                  ))}
                </select>
              </label>
            </header>

            {filteredItems.length === 0 ? (
              <p className="py-gutter-lg text-center font-body text-body-md text-on-surface-variant">
                {t("noHomeworkYet")}
              </p>
            ) : (
              <div className="flex flex-col gap-gutter-md">
                {filteredItems.map((hw) => {
                  const isOverdue =
                    new Date(hw.dueDate).getTime() <
                    new Date(new Date().toISOString().slice(0, 10)).getTime();

                  return (
                    <article
                      key={hw.id}
                      className="rounded-md border border-outline-variant bg-surface-container-low p-gutter-md flex flex-col gap-gutter-sm"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-gutter-sm">
                        <div className="flex flex-col gap-gutter-xs min-w-0">
                          <div className="flex flex-wrap items-center gap-gutter-xs">
                            <span className="px-gutter-sm py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-label text-label-sm">
                              {hw.classSubject.class.name}
                            </span>
                            <span className="px-gutter-sm py-0.5 rounded-full bg-surface-container-lowest border border-outline-variant text-primary-container font-label text-label-sm">
                              {getLocalizedSubjectName(hw.classSubject.subject)}
                            </span>
                          </div>
                          <h4 className="font-title text-title-lg text-on-surface">
                            {hw.title}
                          </h4>
                        </div>

                        <span
                          className={`inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full font-label text-label-sm tabular-nums ${
                            isOverdue
                              ? "bg-warning-container text-on-warning-container"
                              : "bg-success-container text-on-success-container"
                          }`}
                        >
                          <Calendar className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
                          <span>
                            {isOverdue
                              ? t("overdueBadge", { date: formatDate(hw.dueDate) })
                              : t("dueBadge", { date: formatDate(hw.dueDate) })}
                          </span>
                        </span>
                      </div>

                      <p className="font-body text-body-md text-on-surface whitespace-pre-line">
                        {hw.description}
                      </p>

                      <footer className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-xs border-t border-outline-variant">
                        <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
                          {t("publishedOn", { date: formatDate(hw.createdAt) })}
                        </span>

                        <div className="flex items-center gap-gutter-xs">
                          <button
                            type="button"
                            onClick={() => openEditModal(hw)}
                            className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded border border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container transition-colors duration-state-change font-label text-label-sm"
                          >
                            <Pencil className="w-3.5 h-3.5" aria-hidden={true} />
                            <span>{t("editBtn")}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(hw.id)}
                            className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded border border-outline-variant bg-error-container text-on-error-container hover:opacity-90 transition-opacity duration-state-change font-label text-label-sm"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden={true} />
                            <span>{t("deleteBtn")}</span>
                          </button>
                        </div>
                      </footer>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Edit Homework Modal */}
      {editingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-gutter-md bg-scrim/40">
          <div className="w-full max-w-lg rounded-md bg-surface-container-lowest border border-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-outline-variant">
              <h3 className="font-headline text-headline-md text-on-surface">
                {t("editHomeworkTitle")}
              </h3>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                aria-label={tCommon("close")}
                className="text-on-surface-variant hover:text-on-surface"
              >
                <X className="w-5 h-5" aria-hidden={true} />
              </button>
            </header>

            <form onSubmit={handleUpdate} className="flex flex-col gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-lg text-on-surface">
                  {t("titleLabel")}
                </span>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  maxLength={200}
                  required
                  className="rounded border border-outline-variant bg-surface-container-lowest px-gutter-sm py-gutter-sm font-body text-body-md text-on-surface"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-lg text-on-surface">
                  {t("descriptionLabel")}
                </span>
                <textarea
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  rows={4}
                  maxLength={4000}
                  required
                  className="rounded border border-outline-variant bg-surface-container-lowest px-gutter-sm py-gutter-sm font-body text-body-md text-on-surface"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-lg text-on-surface">
                  {t("dueDateLabel")}
                </span>
                <input
                  type="date"
                  value={editDueDate}
                  onChange={(e) => setEditDueDate(e.target.value)}
                  required
                  className="rounded border border-outline-variant bg-surface-container-lowest px-gutter-sm py-gutter-sm font-mono text-mono-md tabular-nums text-on-surface"
                />
              </label>

              <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-outline-variant">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="px-gutter-md py-gutter-sm rounded border border-outline-variant bg-surface-container-lowest text-on-surface font-label text-label-lg"
                >
                  {tCommon("cancel")}
                </button>
                <button
                  type="submit"
                  disabled={updating}
                  className="px-gutter-md py-gutter-sm rounded bg-primary-container text-on-primary-container hover:bg-primary disabled:opacity-60 font-label text-label-lg"
                >
                  {updating ? t("updating") : t("updateBtn")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
