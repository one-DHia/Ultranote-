"use client";

import React, { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import {
  CheckCircle2,
  Inbox,
  Mail,
  PenSquare,
  Send,
  ShieldCheck,
  Users,
} from "lucide-react";
import {
  AppShell,
  type AppShellNotification,
  type TermSummary,
} from "@/components/layout/AppShell";
import type { Locale } from "@/i18n/request";
import type { SessionUser } from "@/lib/auth/session";
import type {
  InboxPayload,
  SerializedMessage,
} from "@/lib/messaging/loader";

interface InboxViewProps {
  role: "STUDENT" | "PARENT" | "TEACHER" | "ADMIN";
  adminType?: "DIRECTION" | "VIE_SCOLAIRE" | null;
  locale: Locale;
  sessionUser: SessionUser;
  schoolName: string;
  schoolYear: string;
  trimesters: TermSummary[];
  activeTerm: "T1" | "T2" | "T3";
  notifications: AppShellNotification[];
  initialPayload: InboxPayload;
}

export function InboxView({
  role,
  adminType,
  locale,
  sessionUser,
  schoolName,
  schoolYear,
  trimesters,
  activeTerm,
  notifications,
  initialPayload,
}: InboxViewProps) {
  const t = useTranslations("mail");
  const tRoles = useTranslations("roles");

  const [selectedTerm, setSelectedTerm] = useState<"T1" | "T2" | "T3">(
    activeTerm
  );
  const [inbox, setInbox] = useState<SerializedMessage[]>(initialPayload.inbox);
  const [sent, setSent] = useState<SerializedMessage[]>(initialPayload.sent);
  const [unreadCount, setUnreadCount] = useState<number>(
    initialPayload.unreadCount
  );
  const [allowedRecipients, setAllowedRecipients] = useState(
    initialPayload.allowedRecipients
  );

  const [activeTab, setActiveTab] = useState<"INBOX" | "SENT">("INBOX");
  const [selectedMessageId, setSelectedMessageId] = useState<string | null>(
    initialPayload.inbox[0]?.id ?? null
  );
  const [composing, setComposing] = useState(false);

  const defaultRecipientValue = useMemo(() => {
    if (allowedRecipients.users.length > 0) {
      return `USER:${allowedRecipients.users[0].id}`;
    }
    if (allowedRecipients.classes.length > 0) {
      return `CLASS:${allowedRecipients.classes[0].id}`;
    }
    return "";
  }, [allowedRecipients]);

  const [recipientValue, setRecipientValue] = useState<string>(
    defaultRecipientValue
  );
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const initials =
    `${sessionUser.firstName.charAt(0)}${sessionUser.lastName.charAt(0)}`.toUpperCase();

  const displayedList = activeTab === "INBOX" ? inbox : sent;

  const selectedMessage = useMemo(
    () =>
      displayedList.find((m) => m.id === selectedMessageId) ??
      displayedList[0] ??
      null,
    [displayedList, selectedMessageId]
  );

  const formatDate = (iso: string) => {
    return new Date(iso).toLocaleString(
      locale === "ar" ? "ar-DZ" : locale === "en" ? "en-GB" : "fr-FR",
      {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      }
    );
  };

  const formatRoleLabel = (
    userRole: "STUDENT" | "PARENT" | "TEACHER" | "ADMIN",
    userAdminType: "DIRECTION" | "VIE_SCOLAIRE" | null
  ) => {
    if (userRole === "ADMIN" && userAdminType) {
      return `${tRoles("ADMIN")} · ${tRoles(userAdminType)}`;
    }
    return tRoles(userRole);
  };

  const handleSelectMessage = async (msg: SerializedMessage) => {
    setSelectedMessageId(msg.id);
    if (activeTab === "INBOX" && !msg.isRead) {
      const optimisticNow = new Date().toISOString();
      setInbox((prev) =>
        prev.map((item) =>
          item.id === msg.id
            ? { ...item, isRead: true, readAt: optimisticNow }
            : item
        )
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
      try {
        await fetch(`/api/v1/messages/${encodeURIComponent(msg.id)}/read`, {
          method: "PATCH",
        });
      } catch {
        // Keep UI responsive on transient errors
      }
    }
  };

  const refreshMessages = async () => {
    const res = await fetch("/api/v1/messages");
    if (!res.ok) return;
    const data = (await res.json()) as InboxPayload;
    setInbox(data.inbox);
    setSent(data.sent);
    setUnreadCount(data.unreadCount);
    setAllowedRecipients(data.allowedRecipients);
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!recipientValue) {
      setFeedback({ type: "error", text: t("noRecipientsAvailable") });
      return;
    }

    const [kind, targetId] = recipientValue.split(":");
    if (!kind || !targetId) {
      setFeedback({ type: "error", text: t("genericError") });
      return;
    }

    setSending(true);
    try {
      const payload =
        kind === "CLASS"
          ? { classId: targetId, subject, body }
          : { recipientId: targetId, subject, body };

      const res = await fetch("/api/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data?.error?.message ?? t("genericError"),
        });
        return;
      }

      setSubject("");
      setBody("");
      setComposing(false);
      setFeedback({ type: "success", text: t("sentSuccess") });
      await refreshMessages();
      setActiveTab("SENT");
      if (data?.message?.id) {
        setSelectedMessageId(data.message.id);
      }
    } catch {
      setFeedback({ type: "error", text: t("genericError") });
    } finally {
      setSending(false);
    }
  };

  const contextBadge =
    role === "ADMIN" && adminType
      ? `${t("contextBadge")} · ${tRoles(adminType)}`
      : t("contextBadge");

  const hasAnyRecipient =
    allowedRecipients.users.length > 0 || allowedRecipients.classes.length > 0;

  return (
    <AppShell
      role={role}
      adminType={adminType}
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
      contextBadge={contextBadge}
      trimesters={trimesters}
      activeTerm={selectedTerm}
      onTermChange={setSelectedTerm}
      unreadMailCount={unreadCount}
      notifications={notifications}
    >
      {/* Header Card */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md lg:p-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md">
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
          onClick={() => {
            setComposing((prev) => !prev);
            setFeedback(null);
            if (!recipientValue && defaultRecipientValue) {
              setRecipientValue(defaultRecipientValue);
            }
          }}
          disabled={!hasAnyRecipient}
          className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-primary-container text-on-primary-container hover:bg-primary disabled:opacity-50 transition-colors duration-state-change font-label text-label-lg"
        >
          <PenSquare className="w-4 h-4 shrink-0" aria-hidden={true} />
          <span>{composing ? t("closeCompose") : t("composeBtn")}</span>
        </button>
      </section>

      {/* Text-Only & Policy Sovereignty Banner */}
      <div className="bg-surface-container-low border border-outline-variant rounded-md px-gutter-md py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm">
        <div className="flex items-center gap-gutter-xs text-on-surface-variant">
          <ShieldCheck className="w-4 h-4 text-primary-container shrink-0" aria-hidden={true} />
          <span className="font-body text-body-md">{t("textOnlyNotice")}</span>
        </div>
        <span className="font-mono text-label-sm text-on-surface-variant">
          {sessionUser.identifier}
        </span>
      </div>

      {feedback && (
        <div
          role="alert"
          className={`p-gutter-md rounded-md border border-outline-variant font-label text-label-lg ${
            feedback.type === "success"
              ? "bg-success-container text-on-success-container"
              : "bg-error-container text-on-error-container"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Compose Form */}
      {composing && (
        <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md lg:p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between gap-gutter-sm">
            <h3 className="font-title text-title-lg text-on-surface">
              {t("composeTitle")}
            </h3>
            <span className="font-label text-label-sm text-on-surface-variant">
              {t("policyFilteredHint")}
            </span>
          </div>

          <form onSubmit={handleSend} className="flex flex-col gap-gutter-md">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-lg text-on-surface">
                {t("recipientLabel")}
              </span>
              <select
                value={recipientValue}
                onChange={(e) => setRecipientValue(e.target.value)}
                required
                className="w-full rounded border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm font-body text-body-md text-on-surface focus:outline-none focus:border-primary-container"
              >
                {allowedRecipients.users.length > 0 && (
                  <optgroup label={t("usersGroupLabel")}>
                    {allowedRecipients.users.map((u) => (
                      <option key={u.id} value={`USER:${u.id}`}>
                        {u.firstName} {u.lastName} · {u.identifier} (
                        {formatRoleLabel(u.role, u.adminType)})
                      </option>
                    ))}
                  </optgroup>
                )}
                {allowedRecipients.classes.length > 0 && (
                  <optgroup label={t("classesGroupLabel")}>
                    {allowedRecipients.classes.map((c) => (
                      <option key={c.id} value={`CLASS:${c.id}`}>
                        {t("classBroadcastPrefix")} {c.name} ({c.level})
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-lg text-on-surface">
                {t("subjectLabel")}
              </span>
              <input
                type="text"
                required
                maxLength={200}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder={t("subjectPlaceholder")}
                className="w-full rounded border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm font-body text-body-md text-on-surface focus:outline-none focus:border-primary-container"
              />
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-lg text-on-surface">
                {t("bodyLabel")}
              </span>
              <textarea
                rows={5}
                required
                maxLength={5000}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder={t("bodyPlaceholder")}
                className="w-full rounded border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm font-body text-body-md text-on-surface focus:outline-none focus:border-primary-container"
              />
            </label>

            <div className="flex items-center justify-end gap-gutter-sm">
              <button
                type="button"
                onClick={() => setComposing(false)}
                className="px-gutter-md py-gutter-sm rounded bg-surface-container-low text-on-surface border border-outline-variant hover:bg-surface-container font-label text-label-lg"
              >
                {t("cancelBtn")}
              </button>
              <button
                type="submit"
                disabled={sending}
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-primary-container text-on-primary-container hover:bg-primary disabled:opacity-60 font-label text-label-lg"
              >
                <Send className="w-4 h-4 shrink-0" aria-hidden={true} />
                <span>{sending ? t("sending") : t("sendBtn")}</span>
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Split Mail Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        {/* Left: Tabs + Thread List */}
        <section className="lg:col-span-5 bg-surface-container-lowest border border-outline-variant rounded-md overflow-hidden flex flex-col">
          <div
            role="tablist"
            aria-label={t("foldersLabel")}
            className="grid grid-cols-2 border-b border-outline-variant bg-surface-container-low p-gutter-xs gap-gutter-xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "INBOX"}
              onClick={() => {
                setActiveTab("INBOX");
                setSelectedMessageId(inbox[0]?.id ?? null);
              }}
              className={`flex items-center justify-center gap-gutter-xs py-gutter-sm px-gutter-sm rounded font-label text-label-lg transition-colors duration-state-change ${
                activeTab === "INBOX"
                  ? "bg-primary-container text-on-primary-container"
                  : "text-on-surface-variant hover:bg-surface-container-lowest"
              }`}
            >
              <Inbox className="w-4 h-4 shrink-0" aria-hidden={true} />
              <span>{t("inboxTab")}</span>
              {unreadCount > 0 && (
                <span className="inline-flex items-center justify-center min-w-5 h-5 px-gutter-xs rounded-full bg-error text-on-error tabular-nums font-label text-label-sm">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "SENT"}
              onClick={() => {
                setActiveTab("SENT");
                setSelectedMessageId(sent[0]?.id ?? null);
              }}
              className={`flex items-center justify-center gap-gutter-xs py-gutter-sm px-gutter-sm rounded font-label text-label-lg transition-colors duration-state-change ${
                activeTab === "SENT"
                  ? "bg-primary-container text-on-primary-container"
                  : "text-on-surface-variant hover:bg-surface-container-lowest"
              }`}
            >
              <Send className="w-4 h-4 shrink-0" aria-hidden={true} />
              <span>{t("sentTab")}</span>
              <span className="font-label text-label-sm tabular-nums opacity-80">
                ({sent.length})
              </span>
            </button>
          </div>

          {displayedList.length === 0 ? (
            <div className="p-gutter-lg text-center flex flex-col items-center gap-gutter-sm">
              <Mail className="w-6 h-6 text-on-surface-variant" aria-hidden={true} />
              <p className="font-body text-body-md text-on-surface-variant">
                {activeTab === "INBOX" ? t("emptyInbox") : t("emptySent")}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-outline-variant max-h-[32rem] overflow-y-auto">
              {displayedList.map((msg) => {
                const isSelected = selectedMessage?.id === msg.id;
                const isUnread = activeTab === "INBOX" && !msg.isRead;
                const counterparty =
                  activeTab === "INBOX" ? msg.sender : msg.recipient;

                return (
                  <li key={msg.id}>
                    <button
                      type="button"
                      onClick={() => handleSelectMessage(msg)}
                      className={`w-full text-start p-gutter-md flex flex-col gap-gutter-xs transition-colors duration-state-change ${
                        isSelected
                          ? "bg-surface-container"
                          : isUnread
                            ? "bg-surface-container-low hover:bg-surface-container"
                            : "hover:bg-surface-container-low"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-gutter-xs">
                        <span className="font-title text-title-md text-on-surface truncate">
                          {activeTab === "SENT" && msg.class
                            ? `${t("classBroadcastPrefix")} ${msg.class.name}`
                            : counterparty
                              ? `${counterparty.firstName} ${counterparty.lastName}`
                              : "—"}
                        </span>
                        <div className="flex items-center gap-gutter-xs shrink-0">
                          {isUnread && (
                            <span className="px-gutter-xs py-0.5 rounded-full bg-primary-container text-on-primary-container font-label text-label-sm">
                              {t("unreadBadge")}
                            </span>
                          )}
                          <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
                            {formatDate(msg.createdAt)}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-gutter-xs">
                        <span className="font-mono text-label-sm text-on-surface-variant truncate">
                          {activeTab === "SENT" && msg.class
                            ? msg.class.level
                            : counterparty?.identifier ?? ""}
                        </span>
                        {msg.class && activeTab === "INBOX" && (
                          <span className="inline-flex items-center gap-gutter-xs px-gutter-xs py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-label text-label-sm shrink-0">
                            <Users className="w-3 h-3" aria-hidden={true} />
                            <span>{msg.class.name}</span>
                          </span>
                        )}
                      </div>

                      <p
                        className={`font-body text-body-md truncate ${
                          isUnread
                            ? "text-on-surface font-semibold"
                            : "text-on-surface-variant"
                        }`}
                      >
                        {msg.subject}
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Right: Message Reader */}
        <section className="lg:col-span-7 bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg min-h-[20rem] flex flex-col gap-gutter-md">
          {!selectedMessage ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-gutter-sm py-gutter-xl text-center">
              <Mail className="w-8 h-8 text-on-surface-variant" aria-hidden={true} />
              <p className="font-body text-body-md text-on-surface-variant">
                {t("selectMessageHint")}
              </p>
            </div>
          ) : (
            <>
              <header className="flex flex-col gap-gutter-sm pb-gutter-md border-b border-outline-variant">
                <div className="flex flex-wrap items-start justify-between gap-gutter-sm">
                  <h3 className="font-headline text-headline-md text-on-surface">
                    {selectedMessage.subject}
                  </h3>
                  {selectedMessage.isRead && (
                    <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden={true} />
                      <span>{t("readBadge")}</span>
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm text-body-md">
                  <div className="flex flex-col gap-gutter-xs bg-surface-container-low rounded p-gutter-sm border border-outline-variant">
                    <span className="font-label text-label-sm text-on-surface-variant">
                      {t("fromLabel")}
                    </span>
                    <span className="font-title text-title-md text-on-surface">
                      {selectedMessage.sender.firstName}{" "}
                      {selectedMessage.sender.lastName}
                    </span>
                    <span className="font-mono text-label-sm text-on-surface-variant">
                      {selectedMessage.sender.identifier}
                    </span>
                  </div>

                  <div className="flex flex-col gap-gutter-xs bg-surface-container-low rounded p-gutter-sm border border-outline-variant">
                    <span className="font-label text-label-sm text-on-surface-variant">
                      {t("toLabel")}
                    </span>
                    {selectedMessage.class ? (
                      <>
                        <span className="font-title text-title-md text-on-surface">
                          {t("classBroadcastPrefix")} {selectedMessage.class.name}
                        </span>
                        <span className="font-label text-label-sm text-on-surface-variant">
                          {selectedMessage.class.level} ·{" "}
                          {selectedMessage.class.academicYear}
                        </span>
                      </>
                    ) : selectedMessage.recipient ? (
                      <>
                        <span className="font-title text-title-md text-on-surface">
                          {selectedMessage.recipient.firstName}{" "}
                          {selectedMessage.recipient.lastName}
                        </span>
                        <span className="font-mono text-label-sm text-on-surface-variant">
                          {selectedMessage.recipient.identifier}
                        </span>
                      </>
                    ) : null}
                  </div>
                </div>

                <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
                  {t("sentAtLabel")} {formatDate(selectedMessage.createdAt)}
                </span>
              </header>

              <div className="flex-1 whitespace-pre-wrap font-body text-body-lg text-on-surface leading-relaxed">
                {selectedMessage.body}
              </div>
            </>
          )}
        </section>
      </div>
    </AppShell>
  );
}
