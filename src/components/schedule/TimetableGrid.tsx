"use client";

import React, { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Clock, MapPin, Trash2, User } from "lucide-react";
import type { Locale } from "@/i18n/request";

export interface TimetableSlotItem {
  id: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  room: string;
  classSubject: {
    id: string;
    classId: string;
    subjectId: string;
    teacherId: string;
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
    teacher: {
      id: string;
      firstName: string;
      lastName: string;
      identifier: string;
    };
  };
}

interface TimetableGridProps {
  slots: TimetableSlotItem[];
  locale: Locale;
  canDelete?: boolean;
  onDeleteSlot?: (slotId: string) => void;
  deletingSlotId?: string | null;
  showClass?: boolean;
  showTeacher?: boolean;
  emptyMessage?: string;
}

const SCHOOL_DAYS = [0, 1, 2, 3, 4] as const;

export function TimetableGrid({
  slots,
  locale,
  canDelete = false,
  onDeleteSlot,
  deletingSlotId = null,
  showClass = true,
  showTeacher = true,
  emptyMessage,
}: TimetableGridProps) {
  const t = useTranslations("schedule");
  const [selectedMobileDay, setSelectedMobileDay] = useState<number>(0);

  const slotsByDay = useMemo(() => {
    const map = new Map<number, TimetableSlotItem[]>();
    for (const day of SCHOOL_DAYS) {
      map.set(day, []);
    }
    for (const slot of slots) {
      if (slot.dayOfWeek >= 0 && slot.dayOfWeek <= 4) {
        const list = map.get(slot.dayOfWeek);
        if (list) {
          list.push(slot);
        }
      }
    }
    for (const day of SCHOOL_DAYS) {
      const list = map.get(day);
      if (list) {
        list.sort((a, b) => a.startTime.localeCompare(b.startTime));
      }
    }
    return map;
  }, [slots]);

  const getLocalizedSubjectName = (subject: {
    nameFr: string;
    nameAr: string;
    nameEn: string;
  }) => {
    if (locale === "ar") return subject.nameAr;
    if (locale === "en") return subject.nameEn;
    return subject.nameFr;
  };

  const renderSlotCard = (slot: TimetableSlotItem) => {
    const subjectName = getLocalizedSubjectName(slot.classSubject.subject);
    const teacherName = `${slot.classSubject.teacher.firstName} ${slot.classSubject.teacher.lastName}`;
    const isDeleting = deletingSlotId === slot.id;

    return (
      <article
        key={slot.id}
        className="rounded border border-outline-variant bg-surface-container-low p-gutter-sm flex flex-col gap-gutter-xs transition-colors duration-state-change hover:bg-surface-container"
      >
        <div className="flex items-center justify-between gap-gutter-xs">
          <span className="inline-flex items-center gap-gutter-xs font-mono text-mono-md text-primary-container tabular-nums">
            <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
            <span dir="ltr">
              {slot.startTime}–{slot.endTime}
            </span>
          </span>
          {canDelete && onDeleteSlot && (
            <button
              type="button"
              disabled={isDeleting}
              onClick={() => onDeleteSlot(slot.id)}
              aria-label={t("deleteSlot")}
              title={t("deleteSlot")}
              className="p-gutter-xs rounded text-error hover:bg-error-container hover:text-on-error-container disabled:opacity-50 transition-colors duration-state-change"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden={true} />
            </button>
          )}
        </div>

        <h4 className="font-title text-title-md text-on-surface leading-snug">
          {subjectName}
        </h4>

        <div className="flex flex-wrap items-center gap-gutter-xs pt-gutter-xs">
          {showClass && (
            <span className="inline-flex items-center px-gutter-sm py-0.5 rounded-full bg-surface-container-lowest border border-outline-variant font-label text-label-sm text-on-surface">
              {slot.classSubject.class.name}
            </span>
          )}
          <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-label text-label-sm">
            <MapPin className="w-3 h-3 shrink-0" aria-hidden={true} />
            <span>{slot.room}</span>
          </span>
        </div>

        {showTeacher && (
          <div className="flex items-center gap-gutter-xs text-on-surface-variant pt-gutter-xs">
            <User className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
            <span className="font-body text-label-lg truncate">{teacherName}</span>
          </div>
        )}
      </article>
    );
  };

  if (slots.length === 0 && emptyMessage) {
    return (
      <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg text-center">
        <p className="font-body text-body-md text-on-surface-variant">
          {emptyMessage}
        </p>
      </div>
    );
  }

  const mobileDaySlots = slotsByDay.get(selectedMobileDay) ?? [];

  return (
    <div className="flex flex-col gap-gutter-md">
      {/* Mobile Day-by-Day Selector (Sunday–Thursday) */}
      <div className="md:hidden flex flex-col gap-gutter-md">
        <div
          role="tablist"
          aria-label={t("dayLabel")}
          className="grid grid-cols-5 gap-gutter-xs p-gutter-xs rounded-md bg-surface-container-lowest border border-outline-variant"
        >
          {SCHOOL_DAYS.map((day) => {
            const active = selectedMobileDay === day;
            const count = (slotsByDay.get(day) ?? []).length;
            return (
              <button
                key={day}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedMobileDay(day)}
                className={`flex flex-col items-center justify-center py-gutter-xs px-gutter-xs rounded transition-colors duration-state-change ${
                  active
                    ? "bg-primary-container text-on-primary-container"
                    : "text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface"
                }`}
              >
                <span className="font-label text-label-sm truncate max-w-full">
                  {t(`days.${day}`)}
                </span>
                <span className="font-mono text-label-sm tabular-nums opacity-80">
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between border-b border-outline-variant pb-gutter-sm">
            <h3 className="font-title text-title-lg text-on-surface">
              {t(`days.${selectedMobileDay}`)}
            </h3>
            <span className="font-mono text-label-sm text-on-surface-variant tabular-nums">
              {t("slotsCount", { count: mobileDaySlots.length })}
            </span>
          </div>
          {mobileDaySlots.length === 0 ? (
            <p className="py-gutter-md font-body text-body-md text-on-surface-variant text-center">
              {t("noSlotsDay")}
            </p>
          ) : (
            <div className="flex flex-col gap-gutter-sm">
              {mobileDaySlots.map(renderSlotCard)}
            </div>
          )}
        </section>
      </div>

      {/* Desktop 5-Column Sunday–Thursday Grid */}
      <div className="hidden md:grid md:grid-cols-5 gap-gutter-sm">
        {SCHOOL_DAYS.map((day) => {
          const daySlots = slotsByDay.get(day) ?? [];
          return (
            <section
              key={day}
              className="bg-surface-container-lowest border border-outline-variant rounded-md flex flex-col min-h-72 overflow-hidden"
            >
              <header className="bg-surface-container-low border-b border-outline-variant px-gutter-sm py-gutter-sm flex items-center justify-between gap-gutter-xs">
                <h3 className="font-title text-title-md text-on-surface truncate">
                  {t(`days.${day}`)}
                </h3>
                <span className="px-gutter-xs py-0.5 rounded-full bg-surface-container-lowest border border-outline-variant font-mono text-label-sm text-on-surface-variant tabular-nums">
                  {daySlots.length}
                </span>
              </header>
              <div className="p-gutter-sm flex flex-col gap-gutter-sm flex-1">
                {daySlots.length === 0 ? (
                  <p className="my-auto py-gutter-md font-body text-label-lg text-on-surface-variant text-center">
                    {t("noSlotsDay")}
                  </p>
                ) : (
                  daySlots.map(renderSlotCard)
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
