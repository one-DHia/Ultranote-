# Ultranote

**Plateforme moderne de gestion scolaire conçue pour les établissements en Algérie (CEM, lycées et écoles privées).**
demo:https://ultranote-rust.vercel.app
-


---

## Vue d'ensemble

Ultranote réunit **élèves, parents, professeurs et administration** autour d'un outil unique, rapide sur téléphone comme sur ordinateur,

### 4 Portails dédiés (RBAC strict)
- **Portail Élève (`/student`) :** consultation des notes sur 20, moyennes pondérées, emploi du temps (Dimanche–Jeudi), devoirs, historique d'absences et messagerie interne.
- **Portail Parent (`/parent`) :** suivi multi-enfants en lecture seule (sélecteur d'enfant), notes, devoirs, absences/retards et contact direct avec les professeurs et la Vie Scolaire.
- **Portail Professeur (`/teacher`) :** saisie rapide des notes avec coefficients libres par évaluation, gestion des absences aux évaluations (rattrapage avant clôture), feuille d'appel par séance, publication de devoirs et messagerie de classe.
- **Portail Administration (`/admin`) :**
  - **Direction :** comptes automatisés `@ultranote.com` (détection manuelle des doublons sans suffixe auto), import CSV en masse, gestion des classes/matières/coefficients, éditeur d'emploi du temps anti-conflits, changement de classe en cours d'année (conservation des notes), lecture du dossier élève et contrôle séquentiel des trimestres (`T1 → T2 → T3`).
  - **Vie Scolaire :** gestion et justification exclusive des absences élèves et messagerie dédiée élèves/parents.

---

## Règles métier & Souveraineté (Algérie)

- **Intégrité des notes :** seul le professeur affecté à une classe/matière peut créer ou modifier ses évaluations et notes. Les absences aux évaluations restent rattrapables tant que le trimestre est `OPEN` et comptent automatiquement `0/20` si non rattrapées à la clôture (`CLOSED`).
- **Messagerie interne maîtrisée :** texte uniquement (`@ultranote.com`, aucun upload de fichier en V1), pas de chat élève ↔ élève, et ciblage restreint aux professeurs affectés et à la Vie Scolaire pour les élèves/parents.
- **Trilingue & RTL strict :** `fr`, `ar` (`dir="rtl"`, police `Cairo`) et `en` (`Inter` + `JetBrains Mono` `tabular-nums`), utilisant exclusivement des propriétés CSS logiques Tailwind (`ms-`, `me-`, `ps-`, `pe-`, `border-e`, `start-`, `end-`).

---

## Stack technique

- **Framework :** Next.js 15 (App Router, TypeScript)
- **UI & i18n :** Tailwind CSS (design system institutionnel RTL), `next-intl`, `lucide-react`
- **Base de données :** PostgreSQL 16 + Prisma ORM
- **Authentification :** Locale en PostgreSQL (`bcryptjs` + sessions JWT HTTP-only `jose`), RBAC strict sur `/api/v1/*`
- **Tests & Qualité :** Vitest (118 tests unitaires & d'intégration PostgreSQL), ESLint, TypeScript strict
- **CI/CD & Conteneurisation :** GitHub Actions (`.github/workflows/ci.yml` + `docker-build.yml`), `Dockerfile` multi-stage, `docker-compose.yml`


### Comptes de démonstration (données fictives — `Lycée El Mokrani`)
Mot de passe commun : `Ultranote2026!`

| Rôle | Identifiant |
|---|---|
| Administration (Direction) | `rachid.saadi.adm@ultranote.com` |
| Administration (Vie Scolaire) | `nadia.khelifi.adm@ultranote.com` |
| Professeur (Mathématiques) | `karim.meziane.prof@ultranote.com` |
| Élève (3AS-SE1) | `yasmine.mansouri.stu@ultranote.com` |
| Parent (2 enfants liés) | `fatima.mansouri.par@ultranote.com` |


## Tests & Vérifications

---

## Contact

**Dhia Nouibet** — `nouibetdhia@gmail.com`
