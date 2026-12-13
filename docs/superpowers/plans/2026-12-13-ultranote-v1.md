# Ultranote V1 — Plan d'Implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Construire la V1 complète d'Ultranote — plateforme scolaire algérienne (4 portails : Élève, Parent, Professeur, Administration ; 7 modules : Notes, Moyennes, Emploi du temps, Devoirs, Absences, Changement de classe, Messagerie interne texte uniquement), trilingue FR/AR/EN avec RTL strict, responsive Mobile + Desktop, et 100 % auto-hébergeable en Algérie.

**Architecture:** Application monolithique Next.js (App Router, TypeScript) avec routes API REST/JSON versionnées (`/api/v1/*`) prêtes pour une future app mobile, couche de données PostgreSQL + Prisma ORM, authentification locale JWT/cookie stockée en PostgreSQL, internationalisation `next-intl` (FR/AR/EN) avec propriétés CSS logiques Tailwind issues du design system Stitch, et infrastructure Docker Compose avec script de backup quotidien PostgreSQL.

**Tech Stack:** Next.js 15 (App Router, TypeScript), Tailwind CSS (tokens Stitch), `next-intl`, PostgreSQL 16, Prisma ORM, `bcryptjs`, `jose` (JWT sessions), `zod`, Vitest (tests unitaires & intégration API), Docker Compose.

**Spec:** `docs/superpowers/specs/2026-12-13-ultranote-design.md` (et design system `ultranote_design_system.md` issu de Stitch).

## Global Constraints

- **Souveraineté (loi 18-07) :** aucune dépendance cloud étrangère (pas de Supabase Cloud, pas d'Auth/Storage externe). 100 % auto-hébergeable via Docker + PostgreSQL + backup quotidien local.
- **Langues & RTL strict :** `fr`, `ar`, `en`. `<html dir="rtl" lang="ar">` en arabe avec police `Cairo`, `Inter` en latin, `JetBrains Mono` (`tabular-nums`) pour les notes `/20` et identifiants. Uniquement des classes CSS logiques Tailwind (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `border-e`, `text-start`).
- **Responsive :** Mobile (`390px`, barre de navigation inférieure + drawer) et Desktop (sidebar fixe `240px` + topbar `64px`).
- **Calendrier algérien :** semaine scolaire **Dimanche (0) → Jeudi (4)** ; 3 trimestres (`T1`, `T2`, `T3`) sur une année scolaire active.
- **Identifiants automatiques :** `prenom.nom.stu@ultranote.com`, `.par@ultranote.com`, `.prof@ultranote.com`, `.adm@ultranote.com`. **Aucun suffixe automatique en cas de doublon** : l'API renvoie `409 Conflict` et l'administration résout manuellement.
- **Intégrité des notes :** **seul le professeur** affecté à une `ClassSubject` peut créer/modifier/supprimer une évaluation ou saisir des notes. L'administration a uniquement une lecture générale du dossier élève.
- **Progression séquentielle des trimestres :** tant que `T1` n'est pas `CLOSED`, `T2` et `T3` sont `LOCKED` (accès refusé en lecture/écriture). Tant que `T2` n'est pas `CLOSED`, `T3` est `LOCKED`. Un trimestre `CLOSED` interdit toute modification de note (seule l'administration peut le rouvrir).
- **Messagerie & Absences :** texte uniquement (aucun upload de document/pièce jointe en V1). Élèves et Parents peuvent écrire uniquement à leurs professeurs et aux admins de type `VIE_SCOLAIRE` (jamais élève ↔ élève, jamais vers `DIRECTION`). Seule la `VIE_SCOLAIRE` gère les justifications d'absences.
- **Absences aux évaluations :** tant que le trimestre est `OPEN`, un élève marqué `isAbsent` (en attente de rattrapage) est ignoré dans la moyenne provisoire et le prof peut saisir sa note de rattrapage. À la clôture du trimestre (`CLOSED`), toute évaluation encore `isAbsent` compte automatiquement comme **`0/20`** dans la moyenne finale.
- **Notifications d'événements majeurs :** système de notifications lisible utilisateur (pas un log technique dev) uniquement pour les grands événements (clôture/ouverture d'un trimestre, résultats finaux disponibles, changement de classe, absence justifiée).
- **Construction séquentielle & Qualité (CI/CD) :** chaque Bloc ci-dessous correspond à **1 ticket GitHub** qui bloque le suivant. Tout code passe par une **Pull Request** vers `main` bloquée tant que la CI (`.github/workflows/ci.yml` : lint + `tsc --noEmit` + migrations Prisma sur PostgreSQL de test + `vitest` + `next build`) n'est pas au vert. Les tests locaux tournent sur une base PostgreSQL de test isolée (`.env.test`, port `5433`).

## Review Focus

1. **Doublon d'identifiant avec accents/espaces :** `Mohamed Ben Ali` vs `mohaméd benali` doivent produire la même normalisation `mohamed.benali.stu@ultranote.com` et lever `409 Conflict` sans créer de suffixe `2` (couvert par Bloc 2).
2. **Accès anticipé à T2/T3 ou écriture sur trimestre clôturé :** une requête directe `POST /api/v1/evaluations` ou `GET /api/v1/grades?term=T2` alors que `T1` est `OPEN` doit renvoyer `403 Forbidden` (couvert par Bloc 4).
3. **Tentative d'un Admin de modifier une note :** même un `ADMIN` (`DIRECTION` ou `VIE_SCOLAIRE`) appelant `POST`/`PATCH /api/v1/grades` doit recevoir `403 Forbidden` (couvert par Bloc 4).
4. **Changement de classe en cours de trimestre :** un élève transféré de `3AM1` vers `3AM2` conserve toutes ses notes déjà saisies sur `T1` dans son calcul de moyenne, et n'apparaît plus dans la nouvelle saisie de `3AM1` (couvert par Bloc 3 & Bloc 4).
5. **Messagerie élève → autre élève ou élève → admin `DIRECTION` :** `POST /api/v1/messages` doit rejeter avec `403 Forbidden` tout destinataire hors professeurs de l'élève et comptes `VIE_SCOLAIRE` (couvert par Bloc 6).

---

## Carte des Fichiers (Architecture Cible)

- **Infra, CI/CD & DB :** `Dockerfile`, `docker-compose.yml` (dev + `postgres-test` isolé), `scripts/backup-db.sh`, `.github/workflows/ci.yml`, `.github/workflows/docker-build.yml`, `prisma/schema.prisma`, `prisma/seed.ts`
- **Design & i18n :** `tailwind.config.ts`, `src/i18n/request.ts`, `messages/fr.json`, `messages/ar.json`, `messages/en.json`, `src/components/layout/AppShell.tsx`
- **Core / Auth / RBAC :** `src/lib/db.ts`, `src/lib/auth/password.ts`, `src/lib/auth/session.ts`, `src/lib/auth/rbac.ts`, `src/lib/accounts/identifier.ts`
- **Domaine Métier :** `src/lib/grades/averages.ts`, `src/lib/terms/guard.ts`, `src/lib/schedule/conflicts.ts`, `src/lib/messaging/policy.ts`
- **API REST (`/api/v1/*`) :** `auth/*`, `admin/users/*`, `admin/classes/*`, `admin/subjects/*`, `admin/terms/*`, `schedule/*`, `evaluations/*`, `grades/*`, `homework/*`, `attendance/*`, `messages/*`
- **Portails UI :** `src/app/[locale]/(auth)/login`, `src/app/[locale]/student/*`, `src/app/[locale]/parent/*`, `src/app/[locale]/teacher/*`, `src/app/[locale]/admin/*`

---

### Bloc 1 (Ticket #1) : Socle Next.js, Design System RTL/i18n, PostgreSQL/Prisma, Backup & CI/CD

**Files:**
- Create: `package.json`, `next.config.ts`, `tailwind.config.ts`, `vitest.config.ts`
- Create: `Dockerfile`, `docker-compose.yml`, `scripts/backup-db.sh`, `.env.example`, `.env.test.example`
- Create: `.github/workflows/ci.yml`, `.github/workflows/docker-build.yml`
- Create: `prisma/schema.prisma`, `src/lib/db.ts`
- Create: `src/i18n/request.ts`, `messages/fr.json`, `messages/ar.json`, `messages/en.json`
- Create: `src/app/[locale]/layout.tsx`, `src/components/layout/AppShell.tsx`
- Test: `tests/unit/i18n-rtl.test.ts`

**Interfaces:**
- Consumes: rien (ticket fondateur).
- Produces:
  - `prisma` singleton dans `src/lib/db.ts`
  - Schéma Prisma complet (`School`, `User`, `ParentStudent`, `Class`, `Subject`, `ClassSubject`, `StudentEnrollment`, `Term`, `Evaluation`, `Grade`, `Homework`, `ScheduleSlot`, `Attendance`, `Message`, `Notification`)
  - Pipeline CI GitHub Actions (`.github/workflows/ci.yml`) avec service `postgres:16-alpine` éphémère bloquant tout merge PR vers `main` si lint, typecheck, migrations, tests ou build échouent
  - `getLocaleDirection(locale: "fr" | "ar" | "en"): "ltr" | "rtl"` dans `src/i18n/request.ts`
  - `<AppShell role={Role} locale={Locale} trimesters={TermSummary[]} />` responsive Desktop + Mobile + RTL strict avec les tokens Stitch.

- [ ] **Step 1: Initialiser Next.js + Tailwind (tokens Stitch) + Vitest + Docker Compose (dev + DB test isolée)**
  Configurer `Dockerfile` (multi-stage standalone), `docker-compose.yml` (`postgres` dev sur `5432`, `postgres-test` isolé sur `5433`, et service `backup` exécutant `scripts/backup-db.sh` chaque jour à 02:00 avec rétention 30 jours), `.env.example`, `.env.test.example`, et reporter les tokens exacts de `ultranote_design_system.md` dans `tailwind.config.ts`.
- [ ] **Step 2: Configurer la CI/CD GitHub Actions (`.github/workflows/ci.yml` et `docker-build.yml`)**
  - `ci.yml` (sur `pull_request` et `push` sur `main`) : démarre un service `postgres:16-alpine` (`ultranote_test`), exécute `npm ci`, `npm run lint`, `npx tsc --noEmit`, `npx prisma validate`, `npx prisma migrate deploy`, `npx vitest run`, et `npm run build`.
  - `docker-build.yml` (sur `push` sur `main` et tags `v*`) : vérifie que l'image Docker de production se build proprement (prête pour déploiement démo ou VPS Algérie).
  - Documenter l'activation de la **Branch Protection** sur `main` (PR obligatoire + check `ci` requis avant merge).
- [ ] **Step 2: Écrire le schéma Prisma complet dans `prisma/schema.prisma`**
  Inclure tous les modèles de la spec (notamment `User.adminType: AdminType?` avec `DIRECTION | VIE_SCOLAIRE`, `Term.status: TermStatus` avec `LOCKED | OPEN | CLOSED`, `StudentEnrollment` avec `startDate`/`endDate`/`isActive`, `ScheduleSlot.dayOfWeek` `0..4`, `Evaluation.coefficient`, `Message` texte uniquement).
- [ ] **Step 3: Écrire le test échouant pour `getLocaleDirection` et la parité des clés `fr`/`ar`/`en`**
  ```ts
  // tests/unit/i18n-rtl.test.ts
  expect(getLocaleDirection("ar")).toBe("rtl");
  expect(getLocaleDirection("fr")).toBe("ltr");
  expect(getLocaleDirection("en")).toBe("ltr");
  expect(Object.keys(arMessages)).toEqual(Object.keys(frMessages));
  expect(Object.keys(enMessages)).toEqual(Object.keys(frMessages));
  ```
- [ ] **Step 4: Vérifier que le test échoue**
  Run: `npx vitest run tests/unit/i18n-rtl.test.ts` → Expected: FAIL.
- [ ] **Step 5: Implémenter `src/i18n/request.ts`, les dictionnaires `fr`/`ar`/`en`, `src/app/[locale]/layout.tsx` et `AppShell.tsx`**
  Appliquer `<html lang={locale} dir={getLocaleDirection(locale)}>`, polices `Inter`, `Cairo`, `JetBrains Mono`, sidebar `240px` (`border-e`), bottom bar mobile, sélecteur `FR | AR | EN` et onglets `T1 | T2 | T3`.
- [ ] **Step 6: Vérifier tests + migration Prisma**
  Run: `npx vitest run tests/unit/i18n-rtl.test.ts && npx prisma validate` → Expected: PASS.
- [ ] **Step 7: Commit**
  `git commit -m "feat(core): setup nextjs, stitch rtl design system, prisma schema and daily pg backup"`

---

### Bloc 2 (Ticket #2) : Authentification Locale, RBAC (4 Rôles) & Administration Comptes/Classes/Matières

**Dépend de :** Ticket #1.

**Files:**
- Create: `src/lib/auth/password.ts`, `src/lib/auth/session.ts`, `src/lib/auth/rbac.ts`
- Create: `src/lib/accounts/identifier.ts`, `src/lib/accounts/csv-import.ts`
- Create: `src/app/api/v1/auth/login/route.ts`, `logout/route.ts`, `change-password/route.ts`
- Create: `src/app/api/v1/admin/users/route.ts`, `src/app/api/v1/admin/users/import/route.ts`, `src/app/api/v1/admin/classes/route.ts`, `src/app/api/v1/admin/subjects/route.ts`
- Create: `src/app/[locale]/(auth)/login/page.tsx`, `src/app/[locale]/admin/accounts/page.tsx`, `src/app/[locale]/admin/classes/page.tsx`
- Create: `prisma/seed.ts`
- Test: `tests/unit/identifier.test.ts`, `tests/integration/admin-users.test.ts`

**Interfaces:**
- Consumes: `prisma` (Bloc 1), `AppShell` (Bloc 1).
- Produces:
  - `generateIdentifier(firstName: string, lastName: string, role: Role): string` (normalisation minuscules, sans accents/espaces, suffixe `.stu` / `.par` / `.prof` / `.adm` + `@ultranote.com`)
  - `requireSession(req: Request, allowedRoles?: Role[]): Promise<SessionUser>` (lève `401`/`403`)
  - `hashPassword(plain: string): Promise<string>`, `verifyPassword(plain: string, hash: string): Promise<boolean>`

- [ ] **Step 1: Écrire les tests échouants pour `generateIdentifier` et détection de doublon `409`**
  ```ts
  // tests/unit/identifier.test.ts
  expect(generateIdentifier("Mohamed", "Ben Ali", "STUDENT")).toBe("mohamed.benali.stu@ultranote.com");
  expect(generateIdentifier("Mohaméd", "Bèn   Ali", "STUDENT")).toBe("mohamed.benali.stu@ultranote.com");
  expect(generateIdentifier("Amina", "Khelifi", "PARENT")).toBe("amina.khelifi.par@ultranote.com");
  expect(generateIdentifier("Karim", "Mansouri", "TEACHER")).toBe("karim.mansouri.prof@ultranote.com");
  expect(generateIdentifier("Nadia", "Boudiaf", "ADMIN")).toBe("nadia.boudiaf.adm@ultranote.com");
  ```
  Et dans `tests/integration/admin-users.test.ts` : créer deux élèves avec le même nom/prénom doit retourner `409 Conflict` avec l'identifiant en conflit (aucun suffixe `2` généré).
- [ ] **Step 2: Vérifier que les tests échouent**
  Run: `npx vitest run tests/unit/identifier.test.ts tests/integration/admin-users.test.ts` → Expected: FAIL.
- [ ] **Step 3: Implémenter auth locale, RBAC, générateur d'identifiants, import CSV et endpoints Admin**
  Inclure le champ `adminType` (`DIRECTION | VIE_SCOLAIRE`), la liaison `ParentStudent`, le mot de passe temporaire avec flag `mustChangePassword`, la réinitialisation de mot de passe, et le CRUD Classes / Matières / `ClassSubject` (coeff matière).
- [ ] **Step 4: Implémenter les pages Login + Admin Comptes & Classes (Desktop + Mobile, RTL)**
  Afficher l'alerte de conflit de doublon pour résolution manuelle par l'admin.
- [ ] **Step 5: Vérifier que tous les tests passent**
  Run: `npx vitest run tests/unit/identifier.test.ts tests/integration/admin-users.test.ts` → Expected: PASS.
- [ ] **Step 6: Commit**
  `git commit -m "feat(auth-admin): add local auth, rbac, account generator with manual duplicate check and class setup"`

---

### Bloc 3 (Ticket #3) : Emploi du Temps (Dim–Jeu) & Changement de Classe

**Dépend de :** Ticket #2.

**Files:**
- Create: `src/lib/schedule/conflicts.ts`, `src/lib/classes/transfer.ts`
- Create: `src/app/api/v1/schedule/route.ts`, `src/app/api/v1/admin/students/[id]/transfer/route.ts`
- Create: `src/app/[locale]/admin/schedule/page.tsx`, `src/components/schedule/TimetableGrid.tsx`
- Create: `src/app/[locale]/student/schedule/page.tsx`, `src/app/[locale]/parent/schedule/page.tsx`, `src/app/[locale]/teacher/schedule/page.tsx`
- Test: `tests/unit/schedule-conflicts.test.ts`, `tests/integration/class-transfer.test.ts`

**Interfaces:**
- Consumes: `requireSession`, `prisma`, `ClassSubject`, `StudentEnrollment` (Blocs 1–2).
- Produces:
  - `detectScheduleConflict(existing: ScheduleSlot[], candidate: ScheduleSlotInput): ConflictResult` (rejette jours hors `0..4`, chevauchements prof, salle ou classe)
  - `transferStudentClass(studentId: string, targetClassId: string, adminId: string): Promise<StudentEnrollment>` (clôture l'inscription active, crée la nouvelle, préserve les `Grade` existantes)
  - `<TimetableGrid slots={ScheduleSlotView[]} locale={Locale} />` (grille Dim–Jeu sur desktop, vue jour sur mobile).

- [ ] **Step 1: Écrire les tests échouants pour conflits d'horaires et transfert de classe**
  Tester : refus jour `5` (Vendredi) / `6` (Samedi), conflit même prof ou même salle sur créneau chevauchant, et après `transferStudentClass`, `isActive` passe à `false` sur l'ancienne classe, `true` sur la nouvelle, et les notes de l'élève restent intactes.
- [ ] **Step 2: Vérifier que les tests échouent**
  Run: `npx vitest run tests/unit/schedule-conflicts.test.ts tests/integration/class-transfer.test.ts` → Expected: FAIL.
- [ ] **Step 3: Implémenter `conflicts.ts`, `transfer.ts`, les routes API et les vues Emploi du temps + modale Transfert**
- [ ] **Step 4: Vérifier que les tests passent**
  Run: `npx vitest run tests/unit/schedule-conflicts.test.ts tests/integration/class-transfer.test.ts` → Expected: PASS.
- [ ] **Step 5: Commit**
  `git commit -m "feat(schedule-transfer): add sun-thu timetable with conflict detection and student class transfer"`

---

### Bloc 4 (Ticket #4) : Notes, Calcul des Moyennes & Verrouillage Séquentiel des Trimestres (T1 → T2 → T3)

**Dépend de :** Ticket #3.

**Files:**
- Create: `src/lib/terms/guard.ts`, `src/lib/grades/averages.ts`
- Create: `src/app/api/v1/admin/terms/route.ts`
- Create: `src/app/api/v1/evaluations/route.ts`, `src/app/api/v1/grades/route.ts`
- Create: `src/app/[locale]/teacher/grades/page.tsx`, `src/app/[locale]/student/grades/page.tsx`, `src/app/[locale]/parent/grades/page.tsx`, `src/app/[locale]/admin/records/page.tsx`, `src/app/[locale]/admin/terms/page.tsx`
- Test: `tests/unit/averages.test.ts`, `tests/integration/grades-terms-rbac.test.ts`

**Interfaces:**
- Consumes: `requireSession`, `prisma`, `StudentEnrollment`, `ClassSubject` (Blocs 1–3).
- Produces:
  - `assertTermAccessible(schoolId: string, termCode: TermCode, mode: "read" | "write"): Promise<Term>` (bloque T2 si T1 ≠ `CLOSED`, bloque T3 si T2 ≠ `CLOSED`, bloque `write` si `CLOSED`)
  - `computeSubjectAverage(grades: Array<{ score: number | null; isAbsent: boolean; maxScore: number; coefficient: number }>, termStatus: TermStatus): number | null` (`isAbsent` ignoré si `OPEN`, compté `0` si `CLOSED`)
  - `computeGeneralAverage(subjects: Array<{ average: number | null; coefficient: number }>): number | null`
  - Émission de `Notification` (`TERM_CLOSED`, `TERM_OPENED`, `RESULTS_PUBLISHED`) lors des transitions de trimestre.

- [ ] **Step 1: Écrire les tests échouants pour les moyennes, le verrouillage séquentiel et l'interdiction d'édition Admin**
  - `computeSubjectAverage([{ score: 15, isAbsent: false, maxScore: 20, coefficient: 1 }, { score: 18, isAbsent: false, maxScore: 20, coefficient: 2 }], "OPEN") === 17`.
  - `computeSubjectAverage([{ score: 16, isAbsent: false, maxScore: 20, coefficient: 1 }, { score: null, isAbsent: true, maxScore: 20, coefficient: 1 }], "OPEN") === 16`, et `=== 8` quand `termStatus === "CLOSED"` (absent non rattrapé = `0/20`).
  - `GET /api/v1/grades?term=T2` quand `T1` est `OPEN` → `403`.
  - `POST /api/v1/grades` par un `ADMIN` → `403`.
  - `POST /api/v1/grades` par le `TEACHER` sur un trimestre `CLOSED` → `403`.
  - `GET /api/v1/grades` pour un élève transféré en cours de `T1` inclut ses notes d'avant transfert.
- [ ] **Step 2: Vérifier que les tests échouent**
  Run: `npx vitest run tests/unit/averages.test.ts tests/integration/grades-terms-rbac.test.ts` → Expected: FAIL.
- [ ] **Step 3: Implémenter `guard.ts`, `averages.ts`, les routes API et les écrans Notes/Moyennes/Trimestres**
  Inclure le sélecteur d'enfant pour le Portail Parent, la saisie rapide prof avec coefficient par évaluation, et la lecture générale dossier élève côté Admin.
- [ ] **Step 4: Vérifier que les tests passent**
  Run: `npx vitest run tests/unit/averages.test.ts tests/integration/grades-terms-rbac.test.ts` → Expected: PASS.
- [ ] **Step 5: Commit**
  `git commit -m "feat(grades-terms): add teacher grade entry, weighted averages and sequential trimester locking"`

---

### Bloc 5 (Ticket #5) : Devoirs & Absences (Élèves + Professeurs + Vie Scolaire)

**Dépend de :** Ticket #4.

**Files:**
- Create: `src/app/api/v1/homework/route.ts`, `src/app/api/v1/attendance/route.ts`, `src/app/api/v1/attendance/[id]/justify/route.ts`
- Create: `src/app/[locale]/teacher/homework/page.tsx`, `src/app/[locale]/teacher/attendance/page.tsx`
- Create: `src/app/[locale]/student/homework/page.tsx`, `src/app/[locale]/student/absences/page.tsx`
- Create: `src/app/[locale]/parent/homework/page.tsx`, `src/app/[locale]/parent/absences/page.tsx`
- Create: `src/app/[locale]/admin/attendance/page.tsx`
- Test: `tests/integration/homework-attendance.test.ts`

**Interfaces:**
- Consumes: `requireSession`, `prisma`, `ScheduleSlot`, `ParentStudent` (Blocs 1–3).
- Produces:
  - Endpoints `GET/POST/PATCH/DELETE /api/v1/homework`
  - Endpoints `GET/POST /api/v1/attendance` (appel prof sur ses séances, absences profs par Admin) et `PATCH /api/v1/attendance/[id]/justify` (réservé `ADMIN` avec `adminType === "VIE_SCOLAIRE"`).

- [ ] **Step 1: Écrire les tests échouants pour devoirs et justifications Vie Scolaire**
  Tester : un prof ne peut publier un devoir ou faire l'appel que sur ses classes ; un `PARENT`, `STUDENT` ou `ADMIN (DIRECTION)` appelant `/justify` reçoit `403`, seul `ADMIN (VIE_SCOLAIRE)` reçoit `200`.
- [ ] **Step 2: Vérifier que les tests échouent**
  Run: `npx vitest run tests/integration/homework-attendance.test.ts` → Expected: FAIL.
- [ ] **Step 3: Implémenter les routes API et les écrans Devoirs + Appel Prof + Contrôle Absences Admin/Vie Scolaire**
- [ ] **Step 4: Vérifier que les tests passent**
  Run: `npx vitest run tests/integration/homework-attendance.test.ts` → Expected: PASS.
- [ ] **Step 5: Commit**
  `git commit -m "feat(homework-attendance): add homework publisher, roll-call and vie scolaire justifications"`

---

### Bloc 6 (Ticket #6) : Messagerie Interne (`@ultranote.com`, Texte Uniquement) & Tableaux de Bord Finaux

**Dépend de :** Ticket #5.

**Files:**
- Create: `src/lib/messaging/policy.ts`
- Create: `src/app/api/v1/messages/route.ts`, `src/app/api/v1/messages/[id]/read/route.ts`
- Create: `src/app/[locale]/student/page.tsx`, `src/app/[locale]/parent/page.tsx`, `src/app/[locale]/teacher/page.tsx`, `src/app/[locale]/admin/page.tsx`
- Create: `src/components/messaging/InboxView.tsx`
- Test: `tests/unit/messaging-policy.test.ts`, `tests/integration/messages.test.ts`

**Interfaces:**
- Consumes: `requireSession`, `prisma`, `computeGeneralAverage`, `AppShell` (Blocs 1–5).
- Produces:
  - `canSendMessage(sender: SessionUser, recipient: RecipientTarget): Promise<boolean>`
  - `<InboxView role={Role} />` (texte uniquement, compteur de non-lus dans la topbar).

- [ ] **Step 1: Écrire les tests échouants pour `canSendMessage`**
  - `STUDENT` → `STUDENT` : `false` (`403`).
  - `STUDENT` → `ADMIN (DIRECTION)` : `false` (`403`).
  - `STUDENT` → `ADMIN (VIE_SCOLAIRE)` : `true`.
  - `STUDENT` → prof d'une autre classe : `false` (`403`).
  - `STUDENT` → son prof : `true`.
  - `PARENT` → prof de son enfant ou `VIE_SCOLAIRE` : `true`.
  - Rejet de toute pièce jointe / payload fichier.
- [ ] **Step 2: Vérifier que les tests échouent**
  Run: `npx vitest run tests/unit/messaging-policy.test.ts tests/integration/messages.test.ts` → Expected: FAIL.
- [ ] **Step 3: Implémenter `policy.ts`, routes API Messagerie, `InboxView.tsx` et les 4 Dashboards de synthèse (Élève, Parent, Prof, Admin)**
- [ ] **Step 4: Lancer toute la suite de tests + build de production**
  Run: `npx vitest run && npm run build` → Expected: PASS (0 erreur).
- [ ] **Step 5: Commit**
  `git commit -m "feat(messaging-dashboards): add text-only internal mail with vie scolaire policy and portal dashboards"`
