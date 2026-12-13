# Ultranote — Document de Conception (V1)

Date : 2026-12-13

## 1. Intention & Contexte

En Algérie, il n'existe pas d'équivalent unifié de Pronote pour les établissements scolaires (hors quelques solutions universitaires ou privées isolées). **Ultranote** vise à combler ce manque en proposant une plateforme moderne de suivi scolaire avec quatre portails dédiés : **Élève**, **Parent**, **Professeur** et **Administration**.

Le lancement pilote cible en priorité les **écoles privées algériennes** (décision rapide, besoin immédiat de suivi pour les parents), tout en restant 100 % compatible avec le système **public algérien** (CEM / Lycée, semaine Dimanche–Jeudi, trimestres, coefficients).

## 2. Objectifs, Non-objectifs et Anti-objectifs

### Objectifs (V1)
- **4 portails distincts par rôle :** Élève, Parent, Professeur, Administration.
  - Le **Portail Parent** reprend la même structure que le Portail Élève (en lecture seule sur les notes, moyennes, emploi du temps, devoirs, absences, documents) avec un sélecteur d'enfant si le parent a plusieurs enfants dans l'établissement, plus la messagerie interne vers les profs et l'administration.
- **7 modules métier complets :**
  1. **Notes** (saisie par le prof, consultation par l'élève, le parent et l'admin).
  2. **Moyennes** (calcul automatique par matière avec coefficients par évaluation décidés par le prof, et moyenne générale pondérée par matière).
  3. **Emploi du temps** (création/gestion par l'administration, semaine Dimanche–Jeudi, consultation par les élèves, parents et profs).
  4. **Devoirs** (publication par le prof avec date limite, consultation par l'élève et le parent).
  5. **Absences (élèves & profs)** (appel par séance côté prof, gestion des justifications et absences profs uniquement côté administration / Vie Scolaire).
  6. **Changement de classe** (transfert d'un élève d'une classe à une autre en cours d'année par l'administration, avec historique et conservation des notes acquises).
  7. **Messagerie interne (email sur l'app)** (échanges **texte uniquement** entre comptes `@ultranote.com`, sans serveur mail externe ; élèves/parents peuvent écrire uniquement à leurs profs et à la **Vie Scolaire**).
- **Trilingue natif :** Français (`fr`), Arabe (`ar`) et Anglais (`en`).
- **Support RTL strict :** chaque composant, navigation, tableau et emploi du temps bascule proprement en droite-à-gauche lorsque l'arabe est sélectionné.
- **Responsive Mobile + Desktop :** expérience fluide sur smartphone (usage principal des élèves/profs) et sur ordinateur (saisie rapide et gestion administrative).
- **Souveraineté des données (Algérie) :** hébergement 100 % auto-hébergeable en Algérie (conformité loi 18-07), sans dépendance à un cloud étranger (PostgreSQL auto-hébergé + backup quotidien).

### Non-objectifs (reportés en V2+)
- Application mobile native iOS/Android (envisagée plus tard si les établissements la demandent).
- Système de documents / pièces jointes (interdit sur la V1 — texte uniquement).
- Génération de bulletins PDF officiels.
- Facturation / gestion financière (spécifique au privé).

### Anti-objectifs (ce qui ferait échouer le projet)
- Une interface RTL « bricolée » où des icônes, marges ou tableaux restent alignés à gauche en arabe.
- Un couplage fort à un service cloud étranger rendant impossible l'hébergement sur un serveur en Algérie.
- Une interface desktop illisible sur mobile (ou inversement).

## 3. Approches Étudiées & Choix Retenu

| Approche | Description | Compromis |
|---|---|---|
| **Approche 1 (Retenue)** : Next.js Full-Stack + Tailwind CSS + PostgreSQL/Prisma | Une seule codebase servant les 3 portails (web responsive + PWA) et des routes API propres, connectée à une base PostgreSQL auto-hébergée. | Pas d'app native sur les stores en V1 (web mobile / PWA uniquement). |
| **Approche 2** : Frontend Next.js + Backend API séparé (NestJS/FastAPI) | Deux projets distincts dès le départ. | Plus lourd à développer, tester et déployer pour une V1. |
| **Approche 3** : Flutter (Mobile natif + Web) + Backend | Une base de code mobile + web. | Moins naturel sur Web Desktop pour les tableaux de notes et emplois du temps d'administration. |

**Pourquoi l'Approche 1 :** accès immédiat depuis n'importe quel téléphone ou PC sans installation, développement rapide pour la V1, souveraineté totale des données avec PostgreSQL auto-hébergé, et routes API JSON propres permettant de brancher une app mobile native (Flutter) plus tard sans réécrire le backend.

## 4. Architecture & Décisions Techniques

### Stack retenue *(propositions à valider)*
- **Framework :** Next.js (App Router, TypeScript).
- **UI & RTL :** Tailwind CSS avec propriétés logiques uniquement (`ms-`, `me-`, `ps-`, `pe-`, `start`, `end`, `text-start`, `text-end`) + attribut dynamique `dir="rtl"` / `dir="ltr"` sur `<html>`.
- **Internationalisation :** `next-intl` avec dictionnaires `fr.json`, `ar.json`, `en.json` et police arabe adaptée (ex. Cairo ou IBM Plex Sans Arabic) + police latine (Inter).
- **Base de données :** PostgreSQL (auto-hébergeable en Algérie via Docker / VPS local) + **Prisma ORM**.
- **Sauvegardes (Backups) :** backup automatique **quotidien** de PostgreSQL (avec rétention configurable, stocké en Algérie). *(Pas de stockage de fichiers/MinIO nécessaire en V1 puisque les documents sont reportés en V2.)*
- **Authentification :** Authentification locale stockée dans PostgreSQL (identifiant/matricule ou email + mot de passe haché avec `bcrypt`/`argon2`, sessions JWT/cookies sécurisés via Auth.js ou gestionnaire léger). Aucune dépendance externe.
- **API :** Routes REST/JSON sous `/api/v1/*` pour préparer une future app mobile.

### Modèle de Données (V1)
*(Proposition prête pour le multi-établissement ultérieur via `schoolId`)*
- `School` : id, name, type (`PUBLIC` | `PRIVATE`).
- `User` : id, schoolId, role (`STUDENT` | `PARENT` | `TEACHER` | `ADMIN`), adminType (`DIRECTION` | `VIE_SCOLAIRE`, optionnel pour les admins), identifier (matricule ou email), passwordHash, firstName, lastName, locale (`fr` | `ar` | `en`).
- `ParentStudent` : lie un `Parent` (User) à un ou plusieurs `Student` (User).
- `Class` : id, schoolId, name (ex. `3AM1`, `2AS-SE`), level, academicYear.
- `Subject` : id, schoolId, nameFr, nameAr, nameEn, defaultCoefficient (pour la moyenne générale).
- `ClassSubject` : lie une `Class`, une `Subject`, un `Teacher` (User) et un `coefficient` spécifique à cette classe/filière.
- `StudentEnrollment` : lie un `Student` (User) à une `Class` pour une année scolaire (`startDate`, `endDate`, `isActive`) — permet l'historique complet lors d'un **changement de classe** par l'administration.
- `Evaluation` : id, classSubjectId, title, type (Devoir, Examen, Contrôle continu…), **coefficient** *(décidé librement par le prof)*, maxScore (ex. `20`), term (Trimestre 1, 2, 3), date.
- `Grade` : id, evaluationId, studentId, score (nullable si `isAbsent`), `isAbsent` (boolean), comment (optionnel).
  - **Règle d'absence à une évaluation :** tant que le trimestre est `OPEN`, un élève marqué `Absent` peut rattraper et le prof peut remplacer l'absence par sa note. Si l'élève est toujours marqué `Absent` au moment où le trimestre est clôturé (`CLOSED`), la note compte automatiquement comme **`0/20`** dans le calcul final.
- `Homework` : id, classSubjectId, title, description, dueDate, createdAt.
- `ScheduleSlot` : id, classSubjectId, dayOfWeek (Dimanche–Jeudi, semaine scolaire algérienne), startTime, endTime, room.
- `Attendance` : id, targetUserId (élève ou prof), role (`STUDENT` | `TEACHER`), scheduleSlotId (optionnel), date, status (`ABSENT` | `LATE` | `EXCUSED`), justificationNote, recordedById.
- `Message` : id, senderId, recipientId (ou `classId` pour annonce de classe), subject, body (texte uniquement), readAt, createdAt.
- `Term` : id, schoolId, academicYear, code (`T1` | `T2` | `T3`), status (`LOCKED` | `OPEN` | `CLOSED`) — assure l'ouverture séquentielle (`T1` → `T2` → `T3`).
- `Notification` : id, schoolId, targetUserId (ou `targetRole` / `targetClassId`), eventType (`TERM_CLOSED` | `TERM_OPENED` | `RESULTS_PUBLISHED` | `CLASS_TRANSFERRED` | `ABSENCE_JUSTIFIED`), titleKey, payload, readAt, createdAt — fil de notifications lisible pour les événements majeurs (pas un log technique dev).

### Calcul des Moyennes
- **Moyenne d'une matière (par trimestre) :** moyenne pondérée des évaluations de cette matière :
  $$\text{Moyenne matière} = \frac{\sum (\text{note}_i / \text{maxScore}_i \times 20) \times \text{coeff}_i}{\sum \text{coeff}_i}$$
- **Moyenne générale (par trimestre) :** moyenne pondérée des moyennes de chaque matière par le coefficient de la matière dans la classe (`ClassSubject.coefficient`).

## 5. Expérience Utilisateur par Portail

- **Navigation commune :**
  - Desktop : barre latérale fixe (qui passe automatiquement à droite en RTL) + en-tête avec sélecteur de langue (`FR` / `AR` / `EN`) et profil.
  - Mobile : barre de navigation inférieure (bottom tab bar) pour un accès au pouce aux 4 sections principales.
- **Portail Élève (`/student`) :**
  - Tableau de bord : moyenne générale du trimestre, prochaines séances du jour, devoirs à venir.
  - Notes & Moyennes : liste par matière avec détail de chaque évaluation et son coefficient.
  - Emploi du temps : vue semaine (Dimanche → Jeudi) sur desktop, vue jour par jour sur mobile.
  - Devoirs : liste filtrable par matière / échéance.
- **Portail Professeur (`/teacher`) :**
  - Mes classes & matières.
  - Saisie des notes : création d'une évaluation (titre, trimestre, **coefficient**, barème) puis saisie rapide en tableau pour toute la classe.
  - Devoirs : publier / modifier / supprimer un devoir pour une classe.
  - Mon emploi du temps : vue de toutes ses séances.
- **Portail Administration (`/admin`) :**
  - Gestion des comptes (Élèves, Profs) : création, réinitialisation de mot de passe, affectation aux classes.
  - Gestion des classes et matières (association prof ↔ classe ↔ matière + coefficient matière).
  - Éditeur d'emploi du temps par classe (avec détection de conflits prof/salle).

## 6. Décisions Validées & Automatisation des Comptes

- **Semaine scolaire :** Dimanche → Jeudi (calendrier algérien).
- **Coefficients :** le prof choisit le coefficient de chaque évaluation/devoir ; l'administration définit le coefficient de chaque matière pour la moyenne générale.
- **Génération automatique des comptes (Administration) :**
  - Format d'identifiant généré automatiquement à partir du prénom, nom et rôle :
    - Élève : `prenom.nom.stu@ultranote.com`
    - Parent : `prenom.nom.par@ultranote.com`
    - Professeur : `prenom.nom.prof@ultranote.com`
    - Administration : `prenom.nom.adm@ultranote.com`
  - **Normalisation :** minuscules, suppression des accents et espaces (ex. `Mohamed Ben Ali` → `mohamed.benali.stu@ultranote.com`).
  - **Gestion des doublons :** pas de suffixe automatique — si l'identifiant existe déjà, le système affiche une alerte et laisse l'administration résoudre le conflit manuellement.
  - **Mot de passe temporaire :** généré automatiquement à la création, avec option de changement obligatoire à la première connexion et export/impression des fiches d'identifiants par classe pour l'administration.
  - **Import en masse (CSV/Excel) :** possibilité pour l'administration d'importer une liste d'élèves d'une classe en une fois pour générer tous les comptes automatiquement.

## 7. Règles Métier & Matrice des Permissions (RBAC)

| Action | Élève | Parent | Professeur | Administration |
|---|---|---|---|---|
| Voir les notes / moyennes | Oui (ses propres notes) | Oui (ses enfants) | Oui (sa classe / ses élèves) | Oui (lecture générale du dossier de tous les élèves) |
| Créer une évaluation & saisir / modifier les notes | Non | Non | Oui (uniquement ses classes/matières, hors trimestre clôturé) | Lecture seule (ne peut jamais modifier une note) |
| Publier / modifier des devoirs | Non (lecture seule) | Non (lecture seule) | Oui (uniquement ses classes/matières) | Lecture seule |
| Voir l'emploi du temps | Oui (sa classe) | Oui (ses enfants) | Oui (ses cours) | Oui (toutes les classes & profs) |
| Créer / modifier l'emploi du temps | Non | Non | Non | Oui |
| Gérer comptes, classes, matières & coeff matières | Non | Non | Non | Oui |
| Changer un élève de classe | Non | Non | Non | Oui |
| Marquer les absences élèves | Non (voit ses absences) | Non (voit celles de ses enfants) | Oui (sur ses séances) | Oui (Vie Scolaire : gère les justifications) |
| Marquer les absences professeurs | Non | Non | Non (voit ses absences) | Oui |
| Messagerie interne (`@ultranote.com`, texte uniquement) | Oui (vers ses profs & Vie Scolaire uniquement) | Oui (vers les profs de ses enfants & Vie Scolaire uniquement) | Oui (vers ses classes, élèves, parents & admin) | Oui (vers tous) |
| Clôturer / rouvrir un trimestre | Non | Non | Non | Oui |
| Changer son propre mot de passe | Oui | Oui | Oui | Oui |

## 8. Méthode de Construction (Blocs & Tickets GitHub)

Le projet est découpé en **blocs séquentiels sur GitHub Issues** (chaque ticket dépend du précédent et doit être validé avant d'ouvrir le suivant) :
1. **Bloc 1 — Socle & Souveraineté :** setup Next.js + Tailwind (RTL strict) + `next-intl` (FR/AR/EN) + PostgreSQL/Prisma + Docker + script de backup quotidien.
2. **Bloc 2 — Auth & Administration de base :** connexion locale, RBAC (4 rôles), gestion des comptes (`@ultranote.com`, détection manuelle des doublons, import CSV), classes, matières & coefficients, liens Parent ↔ Élève.
3. **Bloc 3 — Emploi du temps & Changement de classe :** éditeur d'emploi du temps (Dim–Jeu) avec détection de conflits + transfert d'élève avec historique.
4. **Bloc 4 — Notes, Moyennes & Clôture de trimestre :** saisie prof avec coeff par évaluation, calcul automatique des moyennes, vues Élève/Parent/Admin, verrouillage par trimestre.
5. **Bloc 5 — Devoirs & Absences :** publication de devoirs + appel par séance (élèves) et gestion des absences profs/justifications (admin).
6. **Bloc 6 — Messagerie interne :** messagerie texte uniquement `@ultranote.com` (avec ciblage Vie Scolaire pour élèves/parents).

### Règles de sécurité clés
- **Intégrité des notes :** seul le professeur affecté à une matière/classe peut créer ou modifier des notes. L'administration n'a qu'un accès en lecture sur les notes.
- **Progression séquentielle des trimestres (`T1` → `T2` → `T3`) :** tant que `T1` n'est pas clôturé par l'administration, aucun accès n'est autorisé à `T2` (ni à `T3`). Même règle pour `T2` avant d'ouvrir `T3`. Une fois un trimestre clôturé, ses notes sont figées (seule l'administration peut le rouvrir exceptionnellement).
- **Isolation par rôle & Vie Scolaire :** chaque route API (`/api/v1/*`) vérifie strictement le rôle, l'appartenance (élève/parent/prof) et le type d'admin (`VIE_SCOLAIRE` vs `DIRECTION`) pour la messagerie et les justifications d'absences.
