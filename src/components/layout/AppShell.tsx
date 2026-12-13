"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import {
  Award,
  Bell,
  BookOpen,
  CalendarDays,
  CalendarX2,
  CheckCheck,
  CheckSquare,
  ChevronDown,
  ClipboardList,
  FolderKanban,
  GraduationCap,
  LayoutDashboard,
  Lock,
  LogOut,
  Mail,
  Menu,
  Users,
  X,
} from "lucide-react";
import { Link, usePathname, useRouter } from "@/i18n/routing";
import { LOCALES, type Locale } from "@/i18n/request";

export interface TermSummary {
  code: "T1" | "T2" | "T3";
  status: "LOCKED" | "OPEN" | "CLOSED";
}

export interface AppShellNotification {
  id: string;
  titleKey: string;
  payload: Record<string, unknown>;
  readAt: string | null;
  createdAt: string;
}

export interface AppShellProps {
  role: "STUDENT" | "PARENT" | "TEACHER" | "ADMIN";
  adminType?: "DIRECTION" | "VIE_SCOLAIRE" | null;
  locale: Locale;
  schoolName: string;
  schoolYear: string;
  user: { id: string; fullName: string; identifier: string; initials: string };
  pageTitle: string;
  contextBadge?: string;
  trimesters: TermSummary[];
  activeTerm: "T1" | "T2" | "T3";
  onTermChange?: (code: "T1" | "T2" | "T3") => void;
  unreadMailCount?: number;
  notifications?: AppShellNotification[];
  childSelector?: {
    children: Array<{ id: string; fullName: string; className: string }>;
    selectedChildId: string;
    onSelectChild: (id: string) => void;
  };
  children: React.ReactNode;
}

interface NavItem {
  key: string;
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  badge?: number;
  primaryMobile?: boolean;
}

function getBasePortalPath(role: AppShellProps["role"]): string {
  switch (role) {
    case "STUDENT":
      return "/student";
    case "PARENT":
      return "/parent";
    case "TEACHER":
      return "/teacher";
    case "ADMIN":
      return "/admin";
  }
}

export function AppShell({
  role,
  adminType,
  locale,
  schoolName,
  schoolYear,
  user,
  pageTitle,
  contextBadge,
  trimesters,
  activeTerm,
  onTermChange,
  unreadMailCount = 0,
  notifications = [],
  childSelector,
  children,
}: AppShellProps) {
  const tApp = useTranslations("app");
  const tRoles = useTranslations("roles");
  const tNav = useTranslations("nav");
  const tTrimesters = useTranslations("trimesters");
  const tLang = useTranslations("language");
  const tCommon = useTranslations("common");
  const tNotif = useTranslations("notifications");

  const pathname = usePathname();
  const router = useRouter();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [localNotifications, setLocalNotifications] =
    useState<AppShellNotification[]>(notifications);
  const [markingNotifications, setMarkingNotifications] = useState(false);

  useEffect(() => {
    setLocalNotifications(notifications);
  }, [notifications]);

  const portalSubtitle = useMemo(() => {
    if (role === "ADMIN" && adminType) {
      return `${tRoles("ADMIN")} · ${tRoles(adminType)}`;
    }
    return tRoles(role);
  }, [role, adminType, tRoles]);

  const navItems: NavItem[] = useMemo(() => {
    const base = getBasePortalPath(role);
    if (role === "STUDENT" || role === "PARENT") {
      return [
        {
          key: "dashboard",
          label: tNav("dashboard"),
          href: base,
          icon: LayoutDashboard,
          primaryMobile: true,
        },
        {
          key: "grades",
          label: tNav("grades"),
          href: `${base}/grades`,
          icon: Award,
          primaryMobile: true,
        },
        {
          key: "timetable",
          label: tNav("timetable"),
          href: `${base}/schedule`,
          icon: CalendarDays,
          primaryMobile: true,
        },
        {
          key: "homework",
          label: tNav("homework"),
          href: `${base}/homework`,
          icon: ClipboardList,
        },
        {
          key: "absences",
          label: tNav("absences"),
          href: `${base}/absences`,
          icon: CalendarX2,
        },
        {
          key: "mail",
          label: tNav("mail"),
          href: `${base}/messages`,
          icon: Mail,
          badge: unreadMailCount,
          primaryMobile: true,
        },
      ];
    }

    if (role === "TEACHER") {
      return [
        {
          key: "dashboard",
          label: tNav("dashboard"),
          href: base,
          icon: LayoutDashboard,
          primaryMobile: true,
        },
        {
          key: "grades",
          label: tNav("grades"),
          href: `${base}/grades`,
          icon: Award,
          primaryMobile: true,
        },
        {
          key: "homework",
          label: tNav("homework"),
          href: `${base}/homework`,
          icon: ClipboardList,
        },
        {
          key: "attendance",
          label: tNav("attendance"),
          href: `${base}/attendance`,
          icon: CheckSquare,
          primaryMobile: true,
        },
        {
          key: "timetable",
          label: tNav("timetable"),
          href: `${base}/schedule`,
          icon: CalendarDays,
        },
        {
          key: "mail",
          label: tNav("mail"),
          href: `${base}/messages`,
          icon: Mail,
          badge: unreadMailCount,
          primaryMobile: true,
        },
      ];
    }

    return [
      {
        key: "dashboard",
        label: tNav("dashboard"),
        href: base,
        icon: LayoutDashboard,
        primaryMobile: true,
      },
      {
        key: "accounts",
        label: tNav("accounts"),
        href: `${base}/accounts`,
        icon: Users,
        primaryMobile: true,
      },
      {
        key: "classes",
        label: tNav("classes"),
        href: `${base}/classes`,
        icon: BookOpen,
      },
      {
        key: "timetable",
        label: tNav("timetable"),
        href: `${base}/schedule`,
        icon: CalendarDays,
        primaryMobile: true,
      },
      {
        key: "terms",
        label: tNav("terms"),
        href: `${base}/terms`,
        icon: Lock,
      },
      {
        key: "records",
        label: tNav("records"),
        href: `${base}/records`,
        icon: FolderKanban,
      },
      {
        key: "attendance",
        label: tNav("attendance"),
        href: `${base}/attendance`,
        icon: CheckSquare,
      },
      {
        key: "mail",
        label: tNav("mail"),
        href: `${base}/messages`,
        icon: Mail,
        badge: unreadMailCount,
        primaryMobile: true,
      },
    ];
  }, [role, tNav, unreadMailCount]);

  const mobilePrimaryItems = useMemo(
    () => navItems.filter((item) => item.primaryMobile).slice(0, 4),
    [navItems]
  );

  const mobileSecondaryItems = useMemo(
    () => navItems.filter((item) => !item.primaryMobile),
    [navItems]
  );

  const unreadNotificationsCount = useMemo(
    () => localNotifications.filter((n) => n.readAt === null).length,
    [localNotifications]
  );

  const formatNotificationTitle = (notif: AppShellNotification): string => {
    const termRaw = String(notif.payload?.term ?? "");
    const localizedTerm =
      termRaw === "T1" || termRaw === "T2" || termRaw === "T3"
        ? tTrimesters(termRaw)
        : termRaw;

    switch (notif.titleKey) {
      case "notifications.termClosed":
        return tNotif("termClosed", { term: localizedTerm });
      case "notifications.termOpened":
        return tNotif("termOpened", { term: localizedTerm });
      case "notifications.resultsPublished":
        return tNotif("resultsPublished", { term: localizedTerm });
      case "notifications.classTransferred":
        return tNotif("classTransferred", {
          toClassName: String(notif.payload?.toClassName ?? ""),
        });
      case "notifications.absenceJustified":
        return tNotif("absenceJustified");
      default:
        return notif.titleKey;
    }
  };

  const handleMarkNotificationRead = async (id: string) => {
    const target = localNotifications.find((n) => n.id === id);
    if (!target || target.readAt !== null) return;
    const optimisticTime = new Date().toISOString();
    setLocalNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, readAt: optimisticTime } : n))
    );
    try {
      await fetch("/api/v1/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
    } catch {
      // Keep optimistic UI state on transient failure
    }
  };

  const handleMarkAllNotificationsRead = async () => {
    if (unreadNotificationsCount === 0 || markingNotifications) return;
    setMarkingNotifications(true);
    const optimisticTime = new Date().toISOString();
    setLocalNotifications((prev) =>
      prev.map((n) => (n.readAt === null ? { ...n, readAt: optimisticTime } : n))
    );
    try {
      await fetch("/api/v1/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markAll: true }),
      });
    } finally {
      setMarkingNotifications(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await fetch("/api/v1/auth/logout", { method: "POST" });
    } finally {
      router.replace("/login", { locale });
    }
  };

  const mailHref = `${getBasePortalPath(role)}/messages`;

  const isActivePath = (href: string): boolean => {
    const cleanPath = pathname || "/";
    if (href === getBasePortalPath(role)) {
      return cleanPath === href || cleanPath === "/";
    }
    return cleanPath === href || cleanPath.startsWith(`${href}/`);
  };

  const handleLocaleSwitch = (targetLocale: Locale) => {
    if (targetLocale === locale) return;
    router.replace(pathname || "/", { locale: targetLocale });
  };

  const handleTermClick = (term: TermSummary) => {
    if (term.status === "LOCKED") return;
    onTermChange?.(term.code);
  };

  const renderTrimesterTabs = (compact = false) => (
    <div
      role="tablist"
      aria-label={tTrimesters("selectorLabel")}
      className="inline-flex items-center p-gutter-xs rounded bg-surface-container-low border border-outline-variant gap-gutter-xs"
    >
      {trimesters.map((term) => {
        const isSelected = activeTerm === term.code;
        const isLocked = term.status === "LOCKED";
        return (
          <button
            key={term.code}
            type="button"
            role="tab"
            disabled={isLocked}
            aria-selected={isSelected}
            aria-disabled={isLocked}
            onClick={() => handleTermClick(term)}
            title={`${tTrimesters(term.code)} · ${tTrimesters(term.status)}`}
            className={`inline-flex items-center gap-gutter-xs rounded transition-colors duration-state-change ${
              compact ? "px-gutter-sm py-0.5" : "px-gutter-sm py-gutter-xs"
            } ${
              isLocked
                ? "opacity-50 cursor-not-allowed text-on-surface-variant"
                : isSelected
                  ? "bg-primary-container text-on-primary-container"
                  : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-lowest"
            }`}
          >
            {isLocked && <Lock className="w-3 h-3 shrink-0" aria-hidden={true} />}
            <span className={compact ? "font-label text-label-sm" : "font-label text-label-lg"}>
              {tTrimesters(term.code)}
            </span>
          </button>
        );
      })}
    </div>
  );

  const renderLanguageSwitcher = (compact = false) => (
    <div
      role="group"
      aria-label={tLang("switcherLabel")}
      className="inline-flex items-center p-gutter-xs rounded bg-surface-container-low border border-outline-variant gap-gutter-xs"
    >
      {LOCALES.map((loc) => {
        const active = loc === locale;
        return (
          <button
            key={loc}
            type="button"
            onClick={() => handleLocaleSwitch(loc)}
            aria-pressed={active}
            className={`rounded transition-colors duration-state-change ${
              compact ? "px-gutter-xs py-0.5" : "px-gutter-sm py-gutter-xs"
            } ${
              active
                ? "bg-primary-container text-on-primary-container"
                : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-lowest"
            }`}
          >
            <span className="font-label text-label-sm">{tLang(loc)}</span>
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="min-h-screen flex bg-surface text-on-surface">
      {/* Desktop Fixed Sidebar (240px, mirrors cleanly in RTL via border-e) */}
      <aside className="hidden lg:flex w-60 shrink-0 bg-surface-container-lowest border-e border-outline-variant min-h-screen flex-col justify-between p-gutter-md">
        <div className="flex flex-col gap-gutter-lg">
          {/* Brand Mark */}
          <div className="flex items-center gap-gutter-sm px-gutter-sm py-gutter-xs">
            <div className="w-9 h-9 rounded bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5" aria-hidden={true} />
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-headline text-title-lg text-on-surface truncate">
                {tApp("name")}
              </span>
              <span className="font-label text-label-sm text-on-surface-variant truncate">
                {portalSubtitle}
              </span>
            </div>
          </div>

          {/* Primary Navigation */}
          <nav aria-label={tNav("sidebarNav")} className="flex flex-col gap-gutter-xs">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = isActivePath(item.href);
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center justify-between gap-gutter-sm px-gutter-sm py-gutter-sm rounded transition-colors duration-state-change ${
                    active
                      ? "bg-primary-container text-on-primary-container"
                      : "text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface"
                  }`}
                >
                  <span className="flex items-center gap-gutter-sm min-w-0">
                    <Icon className="w-4 h-4 shrink-0" aria-hidden={true} />
                    <span className="font-label text-label-lg truncate">
                      {item.label}
                    </span>
                  </span>
                  {typeof item.badge === "number" && item.badge > 0 && (
                    <span className="inline-flex items-center justify-center min-w-5 h-5 px-gutter-xs rounded-full bg-error text-on-error tabular-nums font-label text-label-sm">
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* School Identity Footer */}
        <div className="pt-gutter-md border-t border-outline-variant px-gutter-sm flex flex-col gap-gutter-xs">
          <span className="font-title text-title-md text-on-surface truncate">
            {schoolName}
          </span>
          <span className="font-body text-body-md text-on-surface-variant truncate">
            {tApp("schoolYearLabel")} {schoolYear}
          </span>
        </div>
      </aside>

      {/* Main Workspace Column */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        {/* Desktop Top Bar (64px) */}
        <header className="hidden lg:flex h-16 bg-surface-container-lowest border-b border-outline-variant px-gutter-lg items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-md min-w-0">
            <h1 className="font-headline text-headline-md text-on-surface truncate">
              {pageTitle}
            </h1>
            {contextBadge && (
              <span className="inline-flex items-center px-gutter-sm py-gutter-xs rounded-full bg-surface-container-low text-primary-container border border-outline-variant shrink-0">
                <span className="font-label text-label-sm">{contextBadge}</span>
              </span>
            )}
            {childSelector && childSelector.children.length > 0 && (
              <label className="inline-flex items-center gap-gutter-xs">
                <span className="sr-only">{tCommon("childSelector")}</span>
                <select
                  value={childSelector.selectedChildId}
                  onChange={(e) => childSelector.onSelectChild(e.target.value)}
                  className="rounded border border-outline-variant bg-surface-container-low px-gutter-sm py-gutter-xs font-label text-label-lg text-on-surface"
                >
                  {childSelector.children.map((child) => (
                    <option key={child.id} value={child.id}>
                      {child.fullName} ({child.className})
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          <div className="flex items-center gap-gutter-md shrink-0">
            {renderTrimesterTabs(false)}
            {renderLanguageSwitcher(false)}

            {/* Notifications Bell */}
            <div className="relative">
              <button
                type="button"
                aria-label={tCommon("notifications")}
                aria-expanded={notificationsOpen}
                onClick={() => {
                  setNotificationsOpen((prev) => !prev);
                  setProfileOpen(false);
                }}
                className="relative inline-flex items-center justify-center w-10 h-10 rounded bg-surface-container-lowest text-on-surface-variant border border-outline-variant hover:bg-surface-container-low hover:text-on-surface transition-colors duration-state-change"
              >
                <Bell className="w-4 h-4" aria-hidden={true} />
                {unreadNotificationsCount > 0 && (
                  <span className="absolute -top-1 -end-1 inline-flex items-center justify-center min-w-5 h-5 px-gutter-xs rounded-full bg-primary-container text-on-primary-container tabular-nums font-label text-label-sm">
                    {unreadNotificationsCount}
                  </span>
                )}
              </button>

              {notificationsOpen && (
                <div className="absolute end-0 mt-gutter-sm w-80 rounded-md bg-surface-container-lowest border border-outline-variant p-gutter-md z-40">
                  <div className="flex items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-outline-variant">
                    <span className="font-title text-title-md text-on-surface">
                      {tCommon("notifications")}
                    </span>
                    <div className="flex items-center gap-gutter-xs">
                      {unreadNotificationsCount > 0 && (
                        <button
                          type="button"
                          onClick={handleMarkAllNotificationsRead}
                          disabled={markingNotifications}
                          className="inline-flex items-center gap-gutter-xs px-gutter-xs py-0.5 rounded text-primary-container hover:bg-surface-container-low font-label text-label-sm transition-colors duration-state-change"
                        >
                          <CheckCheck className="w-3.5 h-3.5" aria-hidden={true} />
                          <span>{tCommon("markAllRead")}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setNotificationsOpen(false)}
                        aria-label={tCommon("close")}
                        className="text-on-surface-variant hover:text-on-surface"
                      >
                        <X className="w-4 h-4" aria-hidden={true} />
                      </button>
                    </div>
                  </div>
                  {localNotifications.length === 0 ? (
                    <p className="py-gutter-md font-body text-body-md text-on-surface-variant">
                      {tCommon("noNotifications")}
                    </p>
                  ) : (
                    <ul className="divide-y divide-outline-variant max-h-72 overflow-y-auto">
                      {localNotifications.map((notif) => {
                        const unread = notif.readAt === null;
                        return (
                          <li key={notif.id} className="py-gutter-sm">
                            <button
                              type="button"
                              onClick={() => handleMarkNotificationRead(notif.id)}
                              className={`w-full text-start flex flex-col gap-gutter-xs rounded px-gutter-xs py-gutter-xs transition-colors duration-state-change ${
                                unread
                                  ? "bg-surface-container-low hover:bg-surface-container"
                                  : "hover:bg-surface-container-low"
                              }`}
                            >
                              <div className="flex items-start justify-between gap-gutter-xs">
                                <span className="font-title text-title-md text-on-surface">
                                  {formatNotificationTitle(notif)}
                                </span>
                                {unread && (
                                  <span
                                    aria-hidden={true}
                                    className="mt-1.5 w-2 h-2 rounded-full bg-primary-container shrink-0"
                                  />
                                )}
                              </div>
                              <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
                                {new Date(notif.createdAt).toLocaleDateString(
                                  locale === "ar" ? "ar-DZ" : locale === "en" ? "en-GB" : "fr-FR",
                                  { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }
                                )}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}
            </div>

            {/* Unread Internal Messages Link */}
            <Link
              href={mailHref}
              aria-label={tCommon("unreadMail")}
              className="relative inline-flex items-center justify-center w-10 h-10 rounded bg-surface-container-lowest text-on-surface-variant border border-outline-variant hover:bg-surface-container-low hover:text-on-surface transition-colors duration-state-change"
            >
              <Mail className="w-4 h-4" aria-hidden={true} />
              {unreadMailCount > 0 && (
                <span className="absolute -top-1 -end-1 inline-flex items-center justify-center min-w-5 h-5 px-gutter-xs rounded-full bg-error text-on-error tabular-nums font-label text-label-sm">
                  {unreadMailCount}
                </span>
              )}
            </Link>

            {/* User Profile Menu */}
            <div className="relative">
              <button
                type="button"
                aria-label={tCommon("profileMenu")}
                aria-expanded={profileOpen}
                onClick={() => {
                  setProfileOpen((prev) => !prev);
                  setNotificationsOpen(false);
                }}
                className="flex items-center gap-gutter-sm ps-gutter-xs pe-gutter-sm py-gutter-xs rounded-full bg-surface-container-low border border-outline-variant hover:bg-surface-container transition-colors duration-state-change"
              >
                <span className="w-8 h-8 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center font-label text-label-sm shrink-0">
                  {user.initials}
                </span>
                <span className="flex flex-col text-start max-w-44">
                  <span className="font-title text-title-md text-on-surface truncate">
                    {user.fullName}
                  </span>
                  <span className="font-mono text-label-sm text-on-surface-variant truncate">
                    {user.identifier}
                  </span>
                </span>
                <ChevronDown
                  className="w-4 h-4 text-on-surface-variant shrink-0"
                  aria-hidden={true}
                />
              </button>

              {profileOpen && (
                <div className="absolute end-0 mt-gutter-sm w-64 rounded-md bg-surface-container-lowest border border-outline-variant p-gutter-md z-40 flex flex-col gap-gutter-xs">
                  <span className="font-title text-title-md text-on-surface truncate">
                    {user.fullName}
                  </span>
                  <span className="font-mono text-label-sm text-on-surface-variant truncate">
                    {user.identifier}
                  </span>
                  <span className="font-label text-label-sm text-primary-container pb-gutter-xs border-b border-outline-variant">
                    {portalSubtitle}
                  </span>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="mt-gutter-xs inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded text-error hover:bg-error-container hover:text-on-error-container font-label text-label-lg transition-colors duration-state-change"
                  >
                    <LogOut className="w-4 h-4 shrink-0" aria-hidden={true} />
                    <span>{tCommon("signOut")}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Mobile Sticky Top Bar */}
        <header className="lg:hidden sticky top-0 z-20 bg-surface-container-lowest border-b border-outline-variant px-gutter-md py-gutter-sm flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm min-w-0">
              <button
                type="button"
                aria-label={tCommon("openMenu")}
                onClick={() => setDrawerOpen(true)}
                className="inline-flex items-center justify-center w-10 h-10 rounded bg-surface-container-low text-on-surface border border-outline-variant shrink-0"
              >
                <Menu className="w-5 h-5" aria-hidden={true} />
              </button>
              <div className="flex items-center gap-gutter-xs min-w-0">
                <span className="w-7 h-7 rounded bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
                  <GraduationCap className="w-4 h-4" aria-hidden={true} />
                </span>
                <span className="font-headline text-title-lg text-on-surface truncate">
                  {tApp("name")}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-gutter-xs shrink-0">
              {renderLanguageSwitcher(true)}
              <div className="relative">
                <button
                  type="button"
                  aria-label={tCommon("notifications")}
                  aria-expanded={notificationsOpen}
                  onClick={() => setNotificationsOpen((prev) => !prev)}
                  className="relative w-9 h-9 rounded bg-surface-container-low border border-outline-variant flex items-center justify-center text-on-surface-variant"
                >
                  <Bell className="w-4 h-4" aria-hidden={true} />
                  {unreadNotificationsCount > 0 && (
                    <span className="absolute -top-1 -end-1 w-4 h-4 rounded-full bg-primary-container text-on-primary-container font-label text-label-sm flex items-center justify-center tabular-nums">
                      {unreadNotificationsCount}
                    </span>
                  )}
                </button>
                {notificationsOpen && (
                  <div className="absolute end-0 mt-gutter-sm w-72 max-w-[calc(100vw-2rem)] rounded-md bg-surface-container-lowest border border-outline-variant p-gutter-md z-40">
                    <div className="flex items-center justify-between gap-gutter-xs pb-gutter-sm border-b border-outline-variant">
                      <span className="font-title text-title-md text-on-surface">
                        {tCommon("notifications")}
                      </span>
                      <div className="flex items-center gap-gutter-xs">
                        {unreadNotificationsCount > 0 && (
                          <button
                            type="button"
                            onClick={handleMarkAllNotificationsRead}
                            disabled={markingNotifications}
                            className="inline-flex items-center gap-gutter-xs px-gutter-xs py-0.5 rounded text-primary-container hover:bg-surface-container-low font-label text-label-sm"
                          >
                            <CheckCheck className="w-3.5 h-3.5" aria-hidden={true} />
                            <span>{tCommon("markAllRead")}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setNotificationsOpen(false)}
                          aria-label={tCommon("close")}
                          className="text-on-surface-variant hover:text-on-surface"
                        >
                          <X className="w-4 h-4" aria-hidden={true} />
                        </button>
                      </div>
                    </div>
                    {localNotifications.length === 0 ? (
                      <p className="py-gutter-md font-body text-body-md text-on-surface-variant">
                        {tCommon("noNotifications")}
                      </p>
                    ) : (
                      <ul className="divide-y divide-outline-variant max-h-64 overflow-y-auto">
                        {localNotifications.map((notif) => {
                          const unread = notif.readAt === null;
                          return (
                            <li key={notif.id} className="py-gutter-xs">
                              <button
                                type="button"
                                onClick={() => handleMarkNotificationRead(notif.id)}
                                className={`w-full text-start flex flex-col gap-gutter-xs rounded px-gutter-xs py-gutter-xs ${
                                  unread ? "bg-surface-container-low" : ""
                                }`}
                              >
                                <span className="font-title text-title-md text-on-surface">
                                  {formatNotificationTitle(notif)}
                                </span>
                                <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
                                  {new Date(notif.createdAt).toLocaleDateString(
                                    locale === "ar" ? "ar-DZ" : locale === "en" ? "en-GB" : "fr-FR",
                                    { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }
                                  )}
                                </span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                )}
              </div>
              <span
                aria-label={user.fullName}
                className="w-9 h-9 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center font-label text-label-sm shrink-0"
              >
                {user.initials}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-gutter-sm">
            <span className="font-label text-label-lg text-on-surface-variant truncate">
              {contextBadge ?? pageTitle}
            </span>
            {renderTrimesterTabs(true)}
          </div>

          {childSelector && childSelector.children.length > 0 && (
            <label className="flex items-center gap-gutter-xs">
              <span className="sr-only">{tCommon("childSelector")}</span>
              <select
                value={childSelector.selectedChildId}
                onChange={(e) => childSelector.onSelectChild(e.target.value)}
                className="w-full rounded border border-outline-variant bg-surface-container-low px-gutter-sm py-gutter-xs font-label text-label-lg text-on-surface"
              >
                {childSelector.children.map((child) => (
                  <option key={child.id} value={child.id}>
                    {child.fullName} ({child.className})
                  </option>
                ))}
              </select>
            </label>
          )}
        </header>

        {/* Main Workspace Content */}
        <main className="flex-1 p-gutter-md lg:p-gutter-lg pb-24 lg:pb-gutter-lg flex flex-col gap-gutter-lg max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Secondary Modules Slide-Over Drawer */}
      {drawerOpen && (
        <div className="lg:hidden fixed inset-0 z-40 flex">
          <div
            className="fixed inset-0 bg-scrim opacity-40"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-50 w-72 max-w-full bg-surface-container-lowest min-h-screen border-e border-outline-variant p-gutter-md flex flex-col justify-between">
            <div className="flex flex-col gap-gutter-lg">
              <div className="flex items-center justify-between">
                <span className="font-headline text-title-lg text-on-surface">
                  {tNav("moreModules")}
                </span>
                <button
                  type="button"
                  aria-label={tCommon("closeMenu")}
                  onClick={() => setDrawerOpen(false)}
                  className="w-9 h-9 rounded flex items-center justify-center text-on-surface-variant hover:bg-surface-container-low"
                >
                  <X className="w-5 h-5" aria-hidden={true} />
                </button>
              </div>
              <nav aria-label={tNav("moreModules")} className="flex flex-col gap-gutter-xs">
                {(mobileSecondaryItems.length > 0 ? mobileSecondaryItems : navItems).map(
                  (item) => {
                    const Icon = item.icon;
                    const active = isActivePath(item.href);
                    return (
                      <Link
                        key={item.key}
                        href={item.href}
                        onClick={() => setDrawerOpen(false)}
                        className={`flex items-center gap-gutter-sm px-gutter-sm py-gutter-sm rounded transition-colors duration-state-change ${
                          active
                            ? "bg-primary-container text-on-primary-container"
                            : "text-on-surface hover:bg-surface-container-low"
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" aria-hidden={true} />
                        <span className="font-label text-label-lg truncate">
                          {item.label}
                        </span>
                      </Link>
                    );
                  }
                )}
              </nav>
            </div>
            <div className="pt-gutter-md border-t border-outline-variant flex flex-col gap-gutter-xs">
              <span className="font-title text-title-md text-on-surface truncate">
                {schoolName}
              </span>
              <span className="font-mono text-label-sm text-on-surface-variant truncate">
                {user.identifier}
              </span>
              <button
                type="button"
                onClick={handleSignOut}
                className="mt-gutter-xs inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded text-error hover:bg-error-container hover:text-on-error-container font-label text-label-lg"
              >
                <LogOut className="w-4 h-4 shrink-0" aria-hidden={true} />
                <span>{tCommon("signOut")}</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Mobile Fixed Bottom Navigation Bar (4 primary tabs) */}
      <nav
        aria-label={tNav("primaryMobileNav")}
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-surface-container-lowest border-t border-outline-variant px-gutter-sm py-gutter-xs grid grid-cols-4 gap-gutter-xs"
      >
        {mobilePrimaryItems.map((item) => {
          const Icon = item.icon;
          const active = isActivePath(item.href);
          return (
            <Link
              key={item.key}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`relative flex flex-col items-center justify-center py-gutter-xs rounded transition-colors duration-state-change ${
                active ? "text-primary-container" : "text-on-surface-variant"
              }`}
            >
              <Icon className="w-5 h-5 shrink-0" aria-hidden={true} />
              <span className="font-label text-label-sm truncate max-w-full">
                {item.label}
              </span>
              {typeof item.badge === "number" && item.badge > 0 && (
                <span
                  className="absolute top-1 end-4 w-2 h-2 rounded-full bg-error"
                  aria-hidden={true}
                />
              )}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
