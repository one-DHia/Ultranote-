# Ultranote

**Plateforme moderne de gestion scolaire conçue pour les établissements en Algérie (CEM, lycées et écoles privées).**

- **Démo en ligne (accès 1 clic sans mot de passe) :** https://ultranote-rust.vercel.app/fr
- **Version Arabe (RTL) :** https://ultranote-rust.vercel.app/ar
- **Version Anglaise :** https://ultranote-rust.vercel.app/en

---

## Vue d'ensemble

Ultranote réunit **élèves, parents, professeurs et administration** autour d'un outil unique, rapide sur téléphone comme sur ordinateur, **trilingue (FR / AR RTL / EN)** et **100 % auto-hébergeable en Algérie** (conformité loi 18-07).

### 4 Portails dédiés (RBAC strict)
- **Portail Élève (`/student`) :** consultation des notes sur 20, moyennes pondérées, emploi du temps (Dimanche–Jeudi), devoirs, historique d'absences et messagerie interne.
- **Portail Parent (`/parent`) :** suivi multi-enfants en lecture seule (sélecteur d'enfant), notes, devoirs, absences/retards et contact direct avec les professeurs et la Vie Scolaire.
- **Portail Professeur (`/teacher`) :** saisie rapide des notes avec coefficients libres par évaluation, gestion des absences aux évaluations (rattrapage avant clôture), feuille d'appel par séance, publication de devoirs et messagerie de classe.
- **Portail Administration (`/admin`) :**
  - **Direction :** comptes automatisés `@ultranote.com` (détection manuelle des doublons sans suffixe auto), import CSV en masse, gestion des classes/matières/coefficients, éditeur d'emploi du temps anti-conflits, changement de classe en cours d'année (conservation des notes), lecture du dossier élève et contrôle séquentiel des trimestres (`T1 → T2 → T3`).
  - **Vie Scolaire :** gestion et justification exclusive des absences élèves et messagerie dédiée élèves/parents.

---

## Règles métier & Souveraineté (Algérie)

- **Souveraineté des données (Loi 18-07) :** aucune dépendance cloud propriétaire ; déployable en quelques minutes sur un VPS en Algérie via Docker Compose + PostgreSQL 16 + sauvegardes quotidiennes automatisées (`scripts/backup-db.sh`).
- **Calendrier algérien :** semaine scolaire **Dimanche → Jeudi** et verrouillage séquentiel strict des trimestres (`T2` inaccessible tant que `T1` n'est pas clôturé ; `T3` inaccessible tant que `T2` n'est pas clôturé).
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

---

## Démarrage rapide (Local)

```bash
# 1. Installer les dépendances
npm ci

# 2. Configurer les variables d'environnement
cp .env.example .env

# 3. Démarrer PostgreSQL (dev + backup quotidien)
docker compose up -d postgres

# 4. Appliquer les migrations et charger les données de démo
npx prisma migrate deploy
npx --yes tsx prisma/seed.ts

# 5. Lancer le serveur de développement
npm run dev
```

Ouvrir http://localhost:3000 (ou http://localhost:3000/fr/demo pour accéder directement aux 5 rôles de démonstration en 1 clic).

### Comptes de démonstration (données fictives — `Lycée El Mokrani`)
Mot de passe commun : `Ultranote2026!`

| Rôle | Identifiant |
|---|---|
| Administration (Direction) | `rachid.saadi.adm@ultranote.com` |
| Administration (Vie Scolaire) | `nadia.khelifi.adm@ultranote.com` |
| Professeur (Mathématiques) | `karim.meziane.prof@ultranote.com` |
| Élève (3AS-SE1) | `yasmine.mansouri.stu@ultranote.com` |
| Parent (2 enfants liés) | `fatima.mansouri.par@ultranote.com` |

> **Production réelle :** définir `NEXT_PUBLIC_DEMO_MODE=false` pour désactiver totalement le bouton et l'endpoint `/api/v1/auth/demo`.

---

## Tests & Vérifications

```bash
npm run lint
npx tsc --noEmit
npx prisma validate
npx vitest run
npm run build
```

---

## Documentation

- Cahier des charges V1 : [`docs/superpowers/specs/2026-12-13-ultranote-design.md`](docs/superpowers/specs/2026-12-13-ultranote-design.md)
- Plan d'implémentation (6 blocs) : [`docs/superpowers/plans/2026-12-13-ultranote-v1.md`](docs/superpowers/plans/2026-12-13-ultranote-v1.md)

## Contact

**Dhia Nouibet** — `nouibetdhia@gmail.com`
