"use client";

import React, { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import type { TermCode, TermStatus } from "@prisma/client";
import {
  AlertTriangle,
  CheckCircle2,
  Lock,
  LockOpen,
  RotateCcw,
} from "lucide-react";
import {
  AppShell,
  type AppShellNotification,
  type TermSummary,
} from "@/components/layout/AppShell";
import type { Locale } from "@/i18n/request";
import type { SessionUser } from "@/lib/auth/session";

export interface AdminTermRecord {
  id: string;
  code: TermCode;
  status: TermStatus;
  academicYear: string;
  openedAt: string | null;
  closedAt: string | null;
}

interface AdminTermsClientProps {
  locale: Locale;
  sessionUser: SessionUser;
  schoolName: string;
  schoolYear: string;
  initialTerms: AdminTermRecord[];
  activeTerm: TermCode;
  unreadMailCount: number;
  notifications: AppShellNotification[];
}

export function AdminTermsClient({
  locale,
  sessionUser,
  schoolName,
  schoolYear,
  initialTerms,
  activeTerm,
  unreadMailCount,
  notifications,
}: AdminTermsClientProps) {
  const t = useTranslations("adminTerms");
  const tTrimesters = useTranslations("trimesters");

  const [terms, setTerms] = useState<AdminTermRecord[]>(initialTerms);
  const [selectedTerm, setSelectedTerm] = useState<TermCode>(activeTerm);
  const [pendingCode, setPendingCode] = useState<TermCode | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const initials =
    `${sessionUser.firstName.charAt(0)}${sessionUser.lastName.charAt(0)}`.toUpperCase();

  const termSummaries: TermSummary[] = useMemo(
    () =>
      terms.map((tr) => ({
        code: tr.code,
        status: tr.status,
      })),
    [terms]
  );

  const termsByCode = useMemo(
    () => new Map(terms.map((tr) => [tr.code, tr])),
    [terms]
  );

  const formatTimestamp = (iso: string | null): string | null => {
    if (!iso) return null;
    try {
      return new Intl.DateTimeFormat(locale === "ar" ? "ar-DZ" : locale, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  };

  const handleTransition = async (code: TermCode, action: "CLOSE" | "OPEN") => {
    setPendingCode(code);
    setFeedback(null);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/v1/admin/terms", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, action, academicYear: schoolYear }),
      });
      const data = await res.json();
      if (!res.ok) {
        const errCode = data?.error?.code as string | undefined;
        if (
          errCode === "TERM_LOCKED" ||
          errCode === "TERM_REOPEN_CONFLICT" ||
          errCode === "INVALID_TERM_TRANSITION"
        ) {
          setErrorMsg(t(`errors.${errCode}`));
        } else {
          setErrorMsg(data?.error?.message ?? t("errors.generic"));
        }
        return;
      }

      const nextTerms: AdminTermRecord[] = data.terms ?? [];
      setTerms(nextTerms);
      const nextOpen = nextTerms.find((item) => item.status === "OPEN");
      if (nextOpen) {
        setSelectedTerm(nextOpen.code);
      }
      setFeedback(t("transitionSuccess"));
    } catch {
      setErrorMsg(t("errors.generic"));
    } finally {
      setPendingCode(null);
    }
  };

  const canReopen = (code: TermCode): boolean => {
    const t2 = termsByCode.get("T2");
    const t3 = termsByCode.get("T3");
    if (code === "T1") {
      return t2?.status !== "CLOSED" && t3?.status === "LOCKED";
    }
    if (code === "T2") {
      return t3?.status !== "CLOSED";
    }
    return true;
  };

  const canOpenFromLocked = (code: TermCode): boolean => {
    const t1 = termsByCode.get("T1");
    const t2 = termsByCode.get("T2");
    if (code === "T1") return true;
    if (code === "T2") return t1?.status === "CLOSED";
    return t1?.status === "CLOSED" && t2?.status === "CLOSED";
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
      trimesters={termSummaries}
      activeTerm={selectedTerm}
      onTermChange={setSelectedTerm}
      unreadMailCount={unreadMailCount}
      notifications={notifications}
    >
      {/* Header Banner */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md lg:p-gutter-lg flex flex-col gap-gutter-xs">
        <h2 className="font-headline text-headline-md text-on-surface">
          {t("pageTitle")}
        </h2>
        <p className="font-body text-body-md text-on-surface-variant">
          {t("pageSubtitle")}
        </p>
      </section>

      {/* Sequential Progression Rule Banner */}
      <section className="bg-surface-container-low border border-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-xs">
        <h3 className="font-title text-title-md text-on-surface">
          {t("sequentialRuleTitle")}
        </h3>
        <p className="font-body text-body-md text-on-surface-variant">
          {t("sequentialRuleDescription")}
        </p>
      </section>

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

      {/* T1 -> T2 -> T3 Cards */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md items-stretch">
        {terms.map((term) => {
          const isOpen = term.status === "OPEN";
          const isClosed = term.status === "CLOSED";
          const isLocked = term.status === "LOCKED";
          const isBusy = pendingCode === term.code;

          const openedFormatted = formatTimestamp(term.openedAt);
          const closedFormatted = formatTimestamp(term.closedAt);

          const reopenAllowed = isClosed && canReopen(term.code);
          const unlockAllowed = isLocked && canOpenFromLocked(term.code);

          return (
            <article
              key={term.id}
              className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md"
            >
              <div className="flex flex-col gap-gutter-md">
                <header className="flex items-center justify-between gap-gutter-sm">
                  <span className="font-headline text-headline-lg text-on-surface">
                    {tTrimesters(term.code)}
                  </span>
                  <span
                    className={`inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full font-label text-label-sm ${
                      isOpen
                        ? "bg-success-container text-on-success-container"
                        : isClosed
                          ? "bg-secondary-container text-on-secondary-container"
                          : "bg-error-container text-on-error-container"
                    }`}
                  >
                    {isOpen ? (
                      <LockOpen className="w-3 h-3" aria-hidden={true} />
                    ) : (
                      <Lock className="w-3 h-3" aria-hidden={true} />
                    )}
                    <span>{tTrimesters(term.status)}</span>
                  </span>
                </header>

                <dl className="flex flex-col gap-gutter-xs font-body text-body-md text-on-surface-variant">
                  <div className="flex items-center justify-between gap-gutter-sm">
                    <dt>{t("openedAtLabel")}</dt>
                    <dd className="font-mono text-label-sm text-on-surface tabular-nums">
                      {openedFormatted ?? t("notYetOpened")}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-gutter-sm">
                    <dt>{t("closedAtLabel")}</dt>
                    <dd className="font-mono text-label-sm text-on-surface tabular-nums">
                      {closedFormatted ?? t("notClosed")}
                    </dd>
                  </div>
                </dl>

                {isOpen && (
                  <p className="font-body text-body-md text-on-surface-variant">
                    {t("closeConfirmNotice")}
                  </p>
                )}

                {isClosed && !reopenAllowed && (
                  <p className="font-body text-body-md text-warning">
                    {t("reopenConflictHint")}
                  </p>
                )}

                {isLocked && !unlockAllowed && (
                  <p className="font-body text-body-md text-on-surface-variant">
                    {t("lockedNotice")}
                  </p>
                )}
              </div>

              <div className="pt-gutter-sm border-t border-outline-variant">
                {isOpen ? (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleTransition(term.code, "CLOSE")}
                    className="w-full inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-primary-container text-on-primary-container hover:bg-primary disabled:opacity-50 font-label text-label-lg transition-colors duration-state-change"
                  >
                    <Lock className="w-4 h-4 shrink-0" aria-hidden={true} />
                    <span>{t("closeTermBtn")}</span>
                  </button>
                ) : isClosed ? (
                  <button
                    type="button"
                    disabled={isBusy || !reopenAllowed}
                    onClick={() => handleTransition(term.code, "OPEN")}
                    className="w-full inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded border border-outline-variant bg-surface-container-low text-on-surface hover:bg-surface-container disabled:opacity-50 disabled:cursor-not-allowed font-label text-label-lg transition-colors duration-state-change"
                  >
                    <RotateCcw
                      className="w-4 h-4 shrink-0"
                      aria-hidden={true}
                    />
                    <span>{t("reopenTermBtn")}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isBusy || !unlockAllowed}
                    onClick={() => handleTransition(term.code, "OPEN")}
                    className="w-full inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded border border-outline-variant bg-surface-container-low text-on-surface hover:bg-surface-container disabled:opacity-50 disabled:cursor-not-allowed font-label text-label-lg transition-colors duration-state-change"
                  >
                    <LockOpen className="w-4 h-4 shrink-0" aria-hidden={true} />
                    <span>{t("unlockTermBtn")}</span>
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </section>
    </AppShell>
  );
}
