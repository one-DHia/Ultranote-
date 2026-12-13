"use client";

import React, { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import {
  AlertTriangle,
  KeyRound,
  Link2,
  LogOut,
  Printer,
  Upload,
  UserPlus,
  X,
} from "lucide-react";
import {
  AppShell,
  type AppShellNotification,
  type TermSummary,
} from "@/components/layout/AppShell";
import { useRouter } from "@/i18n/routing";
import type { Locale } from "@/i18n/request";
import type { SessionUser } from "@/lib/auth/session";

export interface AdminUserItem {
  id: string;
  schoolId: string;
  role: "STUDENT" | "PARENT" | "TEACHER" | "ADMIN";
  adminType: "DIRECTION" | "VIE_SCOLAIRE" | null;
  identifier: string;
  firstName: string;
  lastName: string;
  locale: string;
  mustChangePassword: boolean;
  isActive: boolean;
  enrollments: Array<{
    id: string;
    classId: string;
    academicYear: string;
    class: {
      id: string;
      name: string;
      level: string;
      academicYear: string;
    };
  }>;
  parentLinks: Array<{
    id: string;
    studentId: string;
    student: {
      id: string;
      firstName: string;
      lastName: string;
      identifier: string;
    };
  }>;
  studentLinks: Array<{
    id: string;
    parentId: string;
    parent: {
      id: string;
      firstName: string;
      lastName: string;
      identifier: string;
    };
  }>;
}

export interface AdminClassOption {
  id: string;
  name: string;
  level: string;
  academicYear: string;
}

interface AdminAccountsClientProps {
  locale: Locale;
  sessionUser: SessionUser;
  schoolName: string;
  schoolYear: string;
  trimesters: TermSummary[];
  activeTerm: "T1" | "T2" | "T3";
  unreadMailCount: number;
  notifications: AppShellNotification[];
  initialUsers: AdminUserItem[];
  classes: AdminClassOption[];
}

interface CsvConflictItem {
  rowNumber: number;
  firstName: string;
  lastName: string;
  identifier: string;
  reason: string;
}

interface CreatedPasswordEntry {
  identifier: string;
  fullName: string;
  temporaryPassword: string;
  className?: string;
}

export function AdminAccountsClient({
  locale,
  sessionUser,
  schoolName,
  schoolYear,
  trimesters,
  activeTerm,
  unreadMailCount,
  notifications,
  initialUsers,
  classes,
}: AdminAccountsClientProps) {
  const t = useTranslations("adminAccounts");
  const tCommon = useTranslations("common");
  const router = useRouter();

  const [selectedTerm, setSelectedTerm] = useState<"T1" | "T2" | "T3">(activeTerm);
  const [users, setUsers] = useState<AdminUserItem[]>(initialUsers);
  const [roleFilter, setRoleFilter] = useState<string>("");
  const [classFilter, setClassFilter] = useState<string>("");

  const [activePanel, setActivePanel] = useState<
    "NONE" | "CREATE" | "CSV" | "LINK" | "PRINT"
  >("NONE");

  // Create form state
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [role, setRole] = useState<"STUDENT" | "PARENT" | "TEACHER" | "ADMIN">("STUDENT");
  const [adminType, setAdminType] = useState<"DIRECTION" | "VIE_SCOLAIRE">("DIRECTION");
  const [classId, setClassId] = useState(classes[0]?.id ?? "");
  const [customIdentifier, setCustomIdentifier] = useState("");
  const [userLocale, setUserLocale] = useState<"fr" | "ar" | "en">("fr");
  const [creatingUser, setCreatingUser] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Duplicate 409 manual conflict resolution state (NO auto-suffix suggested)
  const [conflictIdentifier, setConflictIdentifier] = useState<string | null>(null);
  const [manualResolveIdentifier, setManualResolveIdentifier] = useState("");

  // Temporary password display
  const [generatedPasswords, setGeneratedPasswords] = useState<CreatedPasswordEntry[]>([]);

  // CSV bulk import state
  const [csvText, setCsvText] = useState("");
  const [importingCsv, setImportingCsv] = useState(false);
  const [csvError, setCsvError] = useState<string | null>(null);
  const [csvSuccessMsg, setCsvSuccessMsg] = useState<string | null>(null);
  const [csvConflicts, setCsvConflicts] = useState<CsvConflictItem[]>([]);

  // Parent-student link state
  const parents = useMemo(() => users.filter((u) => u.role === "PARENT"), [users]);
  const students = useMemo(() => users.filter((u) => u.role === "STUDENT"), [users]);
  const [linkParentId, setLinkParentId] = useState(parents[0]?.id ?? "");
  const [linkStudentId, setLinkStudentId] = useState(students[0]?.id ?? "");
  const [linking, setLinking] = useState(false);
  const [linkMessage, setLinkMessage] = useState<string | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);

  // Print class filter
  const [printClassId, setPrintClassId] = useState<string>(classes[0]?.id ?? "");

  const initials = `${sessionUser.firstName.charAt(0)}${sessionUser.lastName.charAt(0)}`.toUpperCase();

  const refreshUsers = async () => {
    const res = await fetch("/api/v1/admin/users");
    if (res.ok) {
      const data = await res.json();
      setUsers(data.users ?? []);
    }
  };

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      if (roleFilter && u.role !== roleFilter) return false;
      if (classFilter) {
        const enrolledInClass = u.enrollments.some((e) => e.classId === classFilter);
        if (!enrolledInClass) return false;
      }
      return true;
    });
  }, [users, roleFilter, classFilter]);

  const printableStudents = useMemo(() => {
    return users.filter((u) => {
      if (u.role !== "STUDENT") return false;
      if (!printClassId) return true;
      return u.enrollments.some((e) => e.classId === printClassId);
    });
  }, [users, printClassId]);

  const handleSignOut = async () => {
    await fetch("/api/v1/auth/logout", { method: "POST" });
    router.replace("/login", { locale });
  };

  const submitCreateUser = async (overrideIdentifier?: string) => {
    setFormError(null);
    setCreatingUser(true);

    try {
      const payload: Record<string, unknown> = {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        role,
        locale: userLocale,
      };
      if (role === "ADMIN") {
        payload.adminType = adminType;
      }
      if (role === "STUDENT" && classId) {
        payload.classId = classId;
      }
      const idToUse = (overrideIdentifier ?? customIdentifier).trim();
      if (idToUse) {
        payload.customIdentifier = idToUse;
      }

      const res = await fetch("/api/v1/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (res.status === 409 && data?.error?.code === "DUPLICATE_IDENTIFIER") {
        const conflicting = data?.error?.details?.identifier ?? "";
        setConflictIdentifier(conflicting);
        setManualResolveIdentifier("");
        return;
      }

      if (!res.ok) {
        setFormError(data?.error?.message ?? t("createError"));
        return;
      }

      setConflictIdentifier(null);
      setManualResolveIdentifier("");
      setFirstName("");
      setLastName("");
      setCustomIdentifier("");
      setGeneratedPasswords([
        {
          identifier: data.user.identifier,
          fullName: `${data.user.firstName} ${data.user.lastName}`,
          temporaryPassword: data.temporaryPassword,
        },
      ]);
      await refreshUsers();
    } catch {
      setFormError(tCommon("networkError"));
    } finally {
      setCreatingUser(false);
    }
  };

  const handleCreateFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitCreateUser();
  };

  const handleResolveConflictSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualResolveIdentifier.trim()) return;
    void submitCreateUser(manualResolveIdentifier.trim());
  };

  const handleResetPassword = async (user: AdminUserItem) => {
    const res = await fetch("/api/v1/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "RESET_PASSWORD", userId: user.id }),
    });
    const data = await res.json();
    if (res.ok) {
      setGeneratedPasswords([
        {
          identifier: data.user.identifier,
          fullName: `${data.user.firstName} ${data.user.lastName}`,
          temporaryPassword: data.temporaryPassword,
        },
      ]);
      await refreshUsers();
    }
  };

  const handleCsvFileUploadLocal = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
    e.target.value = "";
  };

  const handleCsvImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCsvError(null);
    setCsvSuccessMsg(null);
    setCsvConflicts([]);
    setImportingCsv(true);

    try {
      const res = await fetch("/api/v1/admin/users/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csv: csvText }),
      });
      const data = await res.json();

      if (res.status === 409 && data?.error?.details?.conflicts) {
        setCsvConflicts(data.error.details.conflicts);
        return;
      }

      if (!res.ok) {
        setCsvError(data?.error?.message ?? t("csvImportFailed"));
        return;
      }

      const createdList = (data.created ?? []) as Array<{
        user: { firstName: string; lastName: string; identifier: string };
        temporaryPassword: string;
        className: string;
      }>;

      setGeneratedPasswords(
        createdList.map((item) => ({
          identifier: item.user.identifier,
          fullName: `${item.user.firstName} ${item.user.lastName}`,
          temporaryPassword: item.temporaryPassword,
          className: item.className,
        }))
      );
      setCsvSuccessMsg(t("csvSuccess", { count: createdList.length }));
      setCsvText("");
      await refreshUsers();
    } catch {
      setCsvError(tCommon("networkError"));
    } finally {
      setImportingCsv(false);
    }
  };

  const handleLinkParentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLinkError(null);
    setLinkMessage(null);
    setLinking(true);

    try {
      const res = await fetch("/api/v1/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "LINK_PARENT",
          parentId: linkParentId,
          studentId: linkStudentId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLinkError(data?.error?.message ?? t("linkFailed"));
        return;
      }
      setLinkMessage(t("linkSuccess"));
      await refreshUsers();
    } catch {
      setLinkError(tCommon("networkError"));
    } finally {
      setLinking(false);
    }
  };

  const getRoleLabel = (u: AdminUserItem): string => {
    if (u.role === "STUDENT") {
      const activeClass = u.enrollments[0]?.class?.name;
      return activeClass ? `${t("roleStudent")} · ${activeClass}` : t("roleStudent");
    }
    if (u.role === "TEACHER") return t("roleTeacher");
    if (u.role === "PARENT") {
      const childrenCount = u.parentLinks.length;
      return childrenCount > 0
        ? `${t("roleParent")} (${childrenCount})`
        : t("roleParent");
    }
    if (u.adminType === "VIE_SCOLAIRE") {
      return `${t("roleAdmin")} · ${t("adminVieScolaire")}`;
    }
    return `${t("roleAdmin")} · ${t("adminDirection")}`;
  };

  const getRoleBadgeClasses = (roleValue: AdminUserItem["role"]): string => {
    switch (roleValue) {
      case "STUDENT":
        return "bg-surface-container-low text-primary-container";
      case "TEACHER":
        return "bg-success-container text-on-success-container";
      case "PARENT":
        return "bg-warning-container text-on-warning-container";
      case "ADMIN":
        return "bg-secondary-container text-on-secondary-container";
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
      {/* Action Toolbar */}
      <section className="print:hidden bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md lg:p-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h2 className="font-headline text-headline-md text-on-surface">
            {t("pageTitle")}
          </h2>
          <p className="font-body text-body-md text-on-surface-variant">
            {t("pageSubtitle")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          <button
            type="button"
            onClick={() =>
              setActivePanel((p) => (p === "CREATE" ? "NONE" : "CREATE"))
            }
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-primary-container text-on-primary-container hover:bg-primary transition-colors duration-state-change font-label text-label-lg"
          >
            <UserPlus className="w-4 h-4 shrink-0" aria-hidden={true} />
            <span>{t("newAccountBtn")}</span>
          </button>

          <button
            type="button"
            onClick={() => setActivePanel((p) => (p === "CSV" ? "NONE" : "CSV"))}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-surface-container-lowest text-on-surface border border-outline-variant hover:bg-surface-container-low transition-colors duration-state-change font-label text-label-lg"
          >
            <Upload className="w-4 h-4 shrink-0" aria-hidden={true} />
            <span>{t("importCsvBtn")}</span>
          </button>

          <button
            type="button"
            onClick={() => setActivePanel((p) => (p === "LINK" ? "NONE" : "LINK"))}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-surface-container-lowest text-on-surface border border-outline-variant hover:bg-surface-container-low transition-colors duration-state-change font-label text-label-lg"
          >
            <Link2 className="w-4 h-4 shrink-0" aria-hidden={true} />
            <span>{t("linkParentBtn")}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setActivePanel((p) => (p === "PRINT" ? "NONE" : "PRINT"))
            }
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-surface-container-lowest text-on-surface border border-outline-variant hover:bg-surface-container-low transition-colors duration-state-change font-label text-label-lg"
          >
            <Printer className="w-4 h-4 shrink-0" aria-hidden={true} />
            <span>{t("printCardsBtn")}</span>
          </button>

          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-sm rounded bg-surface-container-low text-on-surface-variant border border-outline-variant hover:text-error transition-colors duration-state-change font-label text-label-lg"
          >
            <LogOut className="w-4 h-4 shrink-0" aria-hidden={true} />
            <span>{tCommon("signOut")}</span>
          </button>
        </div>
      </section>

      {/* Generated Temporary Passwords Banner */}
      {generatedPasswords.length > 0 && (
        <section
          role="status"
          className="print:hidden bg-success-container text-on-success-container border border-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm"
        >
          <div className="flex items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-xs">
              <KeyRound className="w-4 h-4 shrink-0" aria-hidden={true} />
              <span className="font-title text-title-md">
                {t("tempPasswordTitle")}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setGeneratedPasswords([])}
              className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded bg-surface-container-lowest text-on-surface border border-outline-variant font-label text-label-sm"
            >
              <X className="w-3 h-3" aria-hidden={true} />
              <span>{t("dismiss")}</span>
            </button>
          </div>
          <p className="font-body text-body-md">{t("tempPasswordHint")}</p>
          <ul className="divide-y divide-outline-variant bg-surface-container-lowest text-on-surface rounded border border-outline-variant">
            {generatedPasswords.map((entry) => (
              <li
                key={entry.identifier}
                className="px-gutter-md py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm"
              >
                <div className="flex flex-col">
                  <span className="font-title text-title-md">
                    {entry.fullName}
                    {entry.className ? ` · ${entry.className}` : ""}
                  </span>
                  <span className="font-mono text-mono-md text-on-surface-variant">
                    {entry.identifier}
                  </span>
                </div>
                <span className="px-gutter-sm py-gutter-xs rounded bg-surface-container-low border border-outline-variant font-mono text-mono-md tabular-nums">
                  {entry.temporaryPassword}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Duplicate 409 Manual Resolution Alert (NEVER auto-suggests ...2) */}
      {conflictIdentifier && (
        <section
          role="alert"
          className="print:hidden p-gutter-md rounded-md bg-warning-container text-on-warning-container border border-outline-variant flex flex-col gap-gutter-md"
        >
          <div className="flex items-start justify-between gap-gutter-sm">
            <div className="flex items-start gap-gutter-sm">
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden={true} />
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-title text-title-md">
                  {t("conflictTitle")}
                </span>
                <p className="font-body text-body-md">
                  {t("conflictDescription", { identifier: conflictIdentifier })}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setConflictIdentifier(null)}
              aria-label={t("dismiss")}
              className="text-on-warning-container"
            >
              <X className="w-4 h-4" aria-hidden={true} />
            </button>
          </div>

          <form
            onSubmit={handleResolveConflictSubmit}
            className="flex flex-wrap items-end gap-gutter-sm"
          >
            <label className="flex-1 min-w-64 flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm">
                {t("resolveIdentifierLabel")}
              </span>
              <input
                type="text"
                required
                value={manualResolveIdentifier}
                onChange={(e) => setManualResolveIdentifier(e.target.value)}
                placeholder={t("customIdentifierHint")}
                className="w-full rounded border border-outline-variant bg-surface-container-lowest px-gutter-md py-gutter-sm font-mono text-mono-md text-on-surface"
              />
            </label>
            <button
              type="submit"
              disabled={creatingUser}
              className="px-gutter-md py-gutter-sm rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-lg"
            >
              {t("resolveConflictBtn")}
            </button>
          </form>
        </section>
      )}

      {/* Create Single Account Panel */}
      {activePanel === "CREATE" && (
        <section className="print:hidden bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between">
            <h3 className="font-title text-title-lg text-on-surface">
              {t("newAccountBtn")}
            </h3>
            <button
              type="button"
              onClick={() => setActivePanel("NONE")}
              aria-label={tCommon("close")}
              className="text-on-surface-variant hover:text-on-surface"
            >
              <X className="w-4 h-4" aria-hidden={true} />
            </button>
          </div>

          {formError && (
            <div
              role="alert"
              className="p-gutter-sm rounded bg-error-container text-on-error-container font-label text-label-lg"
            >
              {formError}
            </div>
          )}

          <form
            onSubmit={handleCreateFormSubmit}
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-md"
          >
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-lg text-on-surface">
                {t("firstName")}
              </span>
              <input
                type="text"
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="rounded border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm font-body text-body-md text-on-surface"
              />
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-lg text-on-surface">
                {t("lastName")}
              </span>
              <input
                type="text"
                required
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="rounded border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm font-body text-body-md text-on-surface"
              />
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-lg text-on-surface">
                {t("role")}
              </span>
              <select
                value={role}
                onChange={(e) =>
                  setRole(
                    e.target.value as "STUDENT" | "PARENT" | "TEACHER" | "ADMIN"
                  )
                }
                className="rounded border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm font-body text-body-md text-on-surface"
              >
                <option value="STUDENT">{t("roleStudent")}</option>
                <option value="PARENT">{t("roleParent")}</option>
                <option value="TEACHER">{t("roleTeacher")}</option>
                <option value="ADMIN">{t("roleAdmin")}</option>
              </select>
            </label>

            {role === "ADMIN" && (
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-lg text-on-surface">
                  {t("adminType")}
                </span>
                <select
                  value={adminType}
                  onChange={(e) =>
                    setAdminType(
                      e.target.value as "DIRECTION" | "VIE_SCOLAIRE"
                    )
                  }
                  className="rounded border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm font-body text-body-md text-on-surface"
                >
                  <option value="DIRECTION">{t("adminDirection")}</option>
                  <option value="VIE_SCOLAIRE">{t("adminVieScolaire")}</option>
                </select>
              </label>
            )}

            {role === "STUDENT" && (
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-lg text-on-surface">
                  {t("classLabel")}
                </span>
                <select
                  value={classId}
                  onChange={(e) => setClassId(e.target.value)}
                  className="rounded border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm font-body text-body-md text-on-surface"
                >
                  <option value="">{t("noClass")}</option>
                  {classes.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name} ({cls.academicYear})
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-lg text-on-surface">
                {t("localeLabel")}
              </span>
              <select
                value={userLocale}
                onChange={(e) =>
                  setUserLocale(e.target.value as "fr" | "ar" | "en")
                }
                className="rounded border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm font-body text-body-md text-on-surface"
              >
                <option value="fr">FR</option>
                <option value="ar">AR</option>
                <option value="en">EN</option>
              </select>
            </label>

            <label className="flex flex-col gap-gutter-xs md:col-span-2 lg:col-span-2">
              <span className="font-label text-label-lg text-on-surface">
                {t("customIdentifier")}
              </span>
              <input
                type="text"
                value={customIdentifier}
                onChange={(e) => setCustomIdentifier(e.target.value)}
                placeholder={t("customIdentifierHint")}
                className="rounded border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm font-mono text-mono-md text-on-surface"
              />
            </label>

            <div className="md:col-span-2 lg:col-span-3 flex justify-end">
              <button
                type="submit"
                disabled={creatingUser}
                className="px-gutter-lg py-gutter-sm rounded bg-primary-container text-on-primary-container hover:bg-primary disabled:opacity-60 font-label text-label-lg"
              >
                {creatingUser ? t("creating") : t("createSubmit")}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* CSV Bulk Import Panel */}
      {activePanel === "CSV" && (
        <section className="print:hidden bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between">
            <div className="flex flex-col gap-gutter-xs">
              <h3 className="font-title text-title-lg text-on-surface">
                {t("csvTitle")}
              </h3>
              <p className="font-body text-body-md text-on-surface-variant">
                {t("csvHint")}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActivePanel("NONE")}
              aria-label={tCommon("close")}
              className="text-on-surface-variant hover:text-on-surface"
            >
              <X className="w-4 h-4" aria-hidden={true} />
            </button>
          </div>

          {csvError && (
            <div
              role="alert"
              className="p-gutter-sm rounded bg-error-container text-on-error-container font-label text-label-lg"
            >
              {csvError}
            </div>
          )}

          {csvSuccessMsg && (
            <div
              role="status"
              className="p-gutter-sm rounded bg-success-container text-on-success-container font-label text-label-lg"
            >
              {csvSuccessMsg}
            </div>
          )}

          {csvConflicts.length > 0 && (
            <div
              role="alert"
              className="p-gutter-md rounded bg-warning-container text-on-warning-container border border-outline-variant flex flex-col gap-gutter-xs"
            >
              <span className="font-title text-title-md">
                {t("csvConflictTitle")}
              </span>
              <ul className="flex flex-col gap-gutter-xs">
                {csvConflicts.map((c, idx) => (
                  <li
                    key={`${c.rowNumber}-${c.identifier}-${idx}`}
                    className="font-mono text-mono-md"
                  >
                    {t("csvConflictRow", {
                      row: c.rowNumber,
                      name: `${c.firstName} ${c.lastName}`,
                      identifier: c.identifier,
                    })}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <form onSubmit={handleCsvImportSubmit} className="flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <label className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-surface-container-low border border-outline-variant cursor-pointer hover:bg-surface-container font-label text-label-lg text-on-surface">
                <Upload className="w-4 h-4 shrink-0" aria-hidden={true} />
                <span>{t("csvLoadFile")}</span>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleCsvFileUploadLocal}
                  className="sr-only"
                />
              </label>
            </div>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-lg text-on-surface">
                {t("csvTextareaLabel")}
              </span>
              <textarea
                rows={6}
                required
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder={t("csvPlaceholder")}
                className="w-full rounded border border-outline-variant bg-surface-container-low p-gutter-md font-mono text-mono-md text-on-surface"
              />
            </label>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={importingCsv}
                className="px-gutter-lg py-gutter-sm rounded bg-primary-container text-on-primary-container hover:bg-primary disabled:opacity-60 font-label text-label-lg"
              >
                {t("csvSubmit")}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Parent-Student Link Panel */}
      {activePanel === "LINK" && (
        <section className="print:hidden bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between">
            <h3 className="font-title text-title-lg text-on-surface">
              {t("linkTitle")}
            </h3>
            <button
              type="button"
              onClick={() => setActivePanel("NONE")}
              aria-label={tCommon("close")}
              className="text-on-surface-variant hover:text-on-surface"
            >
              <X className="w-4 h-4" aria-hidden={true} />
            </button>
          </div>

          {linkError && (
            <div
              role="alert"
              className="p-gutter-sm rounded bg-error-container text-on-error-container font-label text-label-lg"
            >
              {linkError}
            </div>
          )}

          {linkMessage && (
            <div
              role="status"
              className="p-gutter-sm rounded bg-success-container text-on-success-container font-label text-label-lg"
            >
              {linkMessage}
            </div>
          )}

          <form
            onSubmit={handleLinkParentSubmit}
            className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md items-end"
          >
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-lg text-on-surface">
                {t("selectParent")}
              </span>
              <select
                required
                value={linkParentId}
                onChange={(e) => setLinkParentId(e.target.value)}
                className="rounded border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm font-body text-body-md text-on-surface"
              >
                {parents.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.firstName} {p.lastName} ({p.identifier})
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-lg text-on-surface">
                {t("selectStudent")}
              </span>
              <select
                required
                value={linkStudentId}
                onChange={(e) => setLinkStudentId(e.target.value)}
                className="rounded border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm font-body text-body-md text-on-surface"
              >
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.firstName} {s.lastName} ({s.identifier})
                  </option>
                ))}
              </select>
            </label>

            <button
              type="submit"
              disabled={linking || parents.length === 0 || students.length === 0}
              className="px-gutter-lg py-gutter-sm rounded bg-primary-container text-on-primary-container hover:bg-primary disabled:opacity-60 font-label text-label-lg"
            >
              {t("linkSubmit")}
            </button>
          </form>
        </section>
      )}

      {/* Print-Friendly Class Card List */}
      {activePanel === "PRINT" && (
        <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
          <div className="print:hidden flex flex-wrap items-center justify-between gap-gutter-md">
            <h3 className="font-title text-title-lg text-on-surface">
              {t("printCardsTitle")}
            </h3>
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <select
                value={printClassId}
                onChange={(e) => setPrintClassId(e.target.value)}
                className="rounded border border-outline-variant bg-surface-container-low px-gutter-sm py-gutter-xs font-label text-label-lg text-on-surface"
              >
                <option value="">{t("allClasses")}</option>
                {classes.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-primary-container text-on-primary-container font-label text-label-lg"
              >
                <Printer className="w-4 h-4 shrink-0" aria-hidden={true} />
                <span>{t("printNow")}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-md">
            {printableStudents.map((stu) => (
              <article
                key={stu.id}
                className="p-gutter-md rounded border border-outline-variant bg-surface-container-low flex flex-col gap-gutter-xs"
              >
                <div className="flex items-center justify-between gap-gutter-xs">
                  <span className="font-title text-title-md text-on-surface">
                    {stu.firstName} {stu.lastName}
                  </span>
                  <span className="font-label text-label-sm text-primary-container">
                    {stu.enrollments[0]?.class?.name ?? "-"}
                  </span>
                </div>
                <span className="font-mono text-mono-md text-on-surface-variant break-all">
                  {stu.identifier}
                </span>
                <span className="font-label text-label-sm text-on-surface-variant">
                  {schoolName} · {schoolYear}
                </span>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Accounts Directory Table + Filters */}
      <section className="print:hidden bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md lg:p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <label className="inline-flex items-center gap-gutter-xs">
              <span className="sr-only">{t("filterRole")}</span>
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="rounded border border-outline-variant bg-surface-container-low px-gutter-sm py-gutter-xs font-label text-label-lg text-on-surface"
              >
                <option value="">{t("allRoles")}</option>
                <option value="STUDENT">{t("roleStudent")}</option>
                <option value="PARENT">{t("roleParent")}</option>
                <option value="TEACHER">{t("roleTeacher")}</option>
                <option value="ADMIN">{t("roleAdmin")}</option>
              </select>
            </label>

            <label className="inline-flex items-center gap-gutter-xs">
              <span className="sr-only">{t("filterClass")}</span>
              <select
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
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
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block w-full overflow-x-auto border border-outline-variant rounded">
          <table className="w-full text-start border-collapse">
            <thead className="bg-surface-container-low border-b border-outline-variant">
              <tr>
                <th scope="col" className="px-gutter-md py-gutter-sm text-start">
                  <span className="font-label text-label-sm text-on-surface-variant uppercase">
                    {t("colUser")}
                  </span>
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm text-start">
                  <span className="font-label text-label-sm text-on-surface-variant uppercase">
                    {t("colIdentifier")}
                  </span>
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm text-start">
                  <span className="font-label text-label-sm text-on-surface-variant uppercase">
                    {t("colRole")}
                  </span>
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm text-start">
                  <span className="font-label text-label-sm text-on-surface-variant uppercase">
                    {t("colStatus")}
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
              {filteredUsers.map((u) => (
                <tr
                  key={u.id}
                  className="hover:bg-surface-container-low transition-colors duration-state-change"
                >
                  <td className="px-gutter-md py-gutter-sm">
                    <span className="font-title text-title-md text-on-surface">
                      {u.firstName} {u.lastName}
                    </span>
                  </td>
                  <td className="px-gutter-md py-gutter-sm">
                    <span className="font-mono text-mono-md text-on-surface-variant">
                      {u.identifier}
                    </span>
                  </td>
                  <td className="px-gutter-md py-gutter-sm">
                    <span
                      className={`inline-flex px-gutter-sm py-0.5 rounded-full font-label text-label-sm ${getRoleBadgeClasses(u.role)}`}
                    >
                      {getRoleLabel(u)}
                    </span>
                  </td>
                  <td className="px-gutter-md py-gutter-sm">
                    <span
                      className={`inline-flex px-gutter-sm py-0.5 rounded-full font-label text-label-sm ${
                        u.mustChangePassword
                          ? "bg-warning-container text-on-warning-container"
                          : "bg-success-container text-on-success-container"
                      }`}
                    >
                      {u.mustChangePassword ? t("statusTempPwd") : t("statusActive")}
                    </span>
                  </td>
                  <td className="px-gutter-md py-gutter-sm text-end">
                    <button
                      type="button"
                      onClick={() => handleResetPassword(u)}
                      className="px-gutter-sm py-gutter-xs rounded text-primary-container hover:bg-surface-container font-label text-label-lg"
                    >
                      {t("resetPwd")}
                    </button>
                  </td>
                </tr>
              ))}
              {filteredUsers.length === 0 && (
                <tr>
                  <td
                    colSpan={5}
                    className="px-gutter-md py-gutter-lg text-center font-body text-body-md text-on-surface-variant"
                  >
                    {tCommon("empty")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards */}
        <div className="md:hidden divide-y divide-outline-variant">
          {filteredUsers.map((u) => (
            <div key={u.id} className="py-gutter-sm flex flex-col gap-gutter-xs">
              <div className="flex items-center justify-between gap-gutter-sm">
                <span className="font-title text-title-md text-on-surface">
                  {u.firstName} {u.lastName}
                </span>
                <span
                  className={`px-gutter-sm py-0.5 rounded-full font-label text-label-sm ${getRoleBadgeClasses(u.role)}`}
                >
                  {getRoleLabel(u)}
                </span>
              </div>
              <span className="font-mono text-label-sm text-on-surface-variant break-all">
                {u.identifier}
              </span>
              <div className="flex items-center justify-between gap-gutter-sm pt-gutter-xs">
                <span
                  className={`px-gutter-sm py-0.5 rounded-full font-label text-label-sm ${
                    u.mustChangePassword
                      ? "bg-warning-container text-on-warning-container"
                      : "bg-success-container text-on-success-container"
                  }`}
                >
                  {u.mustChangePassword ? t("statusTempPwd") : t("statusActive")}
                </span>
                <button
                  type="button"
                  onClick={() => handleResetPassword(u)}
                  className="px-gutter-sm py-gutter-xs rounded text-primary-container bg-surface-container-low border border-outline-variant font-label text-label-sm"
                >
                  {t("resetPwd")}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </AppShell>
  );
}
