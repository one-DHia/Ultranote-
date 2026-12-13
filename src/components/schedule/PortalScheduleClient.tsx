"use client";

import React, { useState } from "react";
import { useTranslations } from "next-intl";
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

export interface LinkedChildOption {
  id: string;
  fullName: string;
  className: string;
}

interface PortalScheduleClientProps {
  role: "STUDENT" | "PARENT" | "TEACHER";
  locale: Locale;
  sessionUser: SessionUser;
  schoolName: string;
  schoolYear: string;
  trimesters: TermSummary[];
  activeTerm: "T1" | "T2" | "T3";
  unreadMailCount: number;
  notifications: AppShellNotification[];
  initialSlots: TimetableSlotItem[];
  classNameBadge?: string | null;
  linkedChildren?: LinkedChildOption[];
  initialSelectedChildId?: string;
}

export function PortalScheduleClient({
  role,
  locale,
  sessionUser,
  schoolName,
  schoolYear,
  trimesters,
  activeTerm,
  unreadMailCount,
  notifications,
  initialSlots,
  classNameBadge,
  linkedChildren = [],
  initialSelectedChildId = "",
}: PortalScheduleClientProps) {
  const t = useTranslations("schedule");
  const tCommon = useTranslations("common");

  const [selectedTerm, setSelectedTerm] = useState<"T1" | "T2" | "T3">(activeTerm);
  const [slots, setSlots] = useState<TimetableSlotItem[]>(initialSlots);
  const [selectedChildId, setSelectedChildId] = useState(initialSelectedChildId);
  const [loadingChild, setLoadingChild] = useState(false);

  const initials =
    `${sessionUser.firstName.charAt(0)}${sessionUser.lastName.charAt(0)}`.toUpperCase();

  const subtitle =
    role === "STUDENT"
      ? t("studentSubtitle")
      : role === "PARENT"
        ? t("parentSubtitle")
        : t("teacherSubtitle");

  const selectedChild = linkedChildren.find((c) => c.id === selectedChildId);

  const contextBadge =
    role === "PARENT"
      ? selectedChild?.className || t("contextParent")
      : role === "STUDENT"
        ? classNameBadge || t("contextStudent")
        : t("contextTeacher");

  const handleSelectChild = async (nextChildId: string) => {
    setSelectedChildId(nextChildId);
    setLoadingChild(true);
    try {
      const res = await fetch(
        `/api/v1/schedule?studentId=${encodeURIComponent(nextChildId)}`
      );
      if (res.ok) {
        const data = await res.json();
        setSlots(data.slots ?? []);
      }
    } finally {
      setLoadingChild(false);
    }
  };

  const emptyMessage =
    role === "PARENT" && linkedChildren.length === 0
      ? t("noLinkedChildren")
      : role === "STUDENT" && !classNameBadge
        ? t("noClassAssigned")
        : t("noSlotsAll");

  return (
    <AppShell
      role={role}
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
      unreadMailCount={unreadMailCount}
      notifications={notifications}
      childSelector={
        role === "PARENT" && linkedChildren.length > 0
          ? {
              children: linkedChildren,
              selectedChildId,
              onSelectChild: handleSelectChild,
            }
          : undefined
      }
    >
      <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md lg:p-gutter-lg flex flex-col gap-gutter-xs">
        <h2 className="font-headline text-headline-md text-on-surface">
          {t("pageTitle")}
        </h2>
        <p className="font-body text-body-md text-on-surface-variant">
          {subtitle}
        </p>
      </section>

      {loadingChild ? (
        <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg text-center font-body text-body-md text-on-surface-variant">
          {tCommon("loading")}
        </div>
      ) : (
        <TimetableGrid
          slots={slots}
          locale={locale}
          showClass={role === "TEACHER"}
          showTeacher={role !== "TEACHER"}
          emptyMessage={emptyMessage}
        />
      )}
    </AppShell>
  );
}
