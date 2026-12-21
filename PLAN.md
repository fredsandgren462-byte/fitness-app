# PLAN — Personal fitness app

Status: **draft, waiting for your OK** · Track **A** (Expo / React Native) · Target device: **iPhone via Expo Go (free, no Apple Developer account)**

---

## 0. Decisions from your answers

| Topic                  | Decision                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Stack                  | Track A: Expo + TypeScript strict + Expo Router, SQLite (expo-sqlite) + Drizzle, Zustand, Zod, Jest + React Native Testing Library                                                                                                                                                                                                                                                                                       |
| Running on your iPhone | **Expo Go** from the App Store. Free. You run `npx expo start` on your computer and scan the QR code. No Apple fee, no paid account.                                                                                                                                                                                                                                                                                     |
| Apple Health           | **Dropped.** A live HealthKit sync needs a custom build, and on iPhone that needs the $99/yr Apple Developer Program (or a Mac with Xcode and a re-install every 7 days). The architecture keeps an `ImportSource` seam so a free file-based import (Health app → "Export All Health Data") can be added later as a stretch item.                                                                                        |
| Languages              | Built for many languages from day 1: every string is in locale files, numbers and dates use `Intl`, plurals follow CLDR, and layouts use start/end instead of left/right so right-to-left works. **English + Swedish ship in Phase 1** and stay complete every phase. **~20 more languages are added in Phase 7**, once the wording has stopped changing (translating churning text every phase is wasted work). See §8. |
| Repo                   | New GitHub repo (you create it from the form I opened; private is fine for Track A).                                                                                                                                                                                                                                                                                                                                     |
| Personal details       | **Nothing about you goes in code.** Goal, split, diet etc. are entered once in onboarding and stay on the phone. Demo data uses a made-up person.                                                                                                                                                                                                                                                                        |

## 1. Verified versions (checked 2026-12-20 against npm + official docs sources on GitHub)

Expo Go in the App Store only runs the **latest SDK**, so versions follow Expo SDK 58's bundled list, not "latest on npm".

| Package                                                                                                             | Version                         | Note                                                                                                                                                                                           |
| ------------------------------------------------------------------------------------------------------------------- | ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| expo                                                                                                                | ~58.1                           | SDK 58 = current `latest`. SDK 59 is in preview (see risks R1).                                                                                                                                |
| react-native / react                                                                                                | 0.88.2 / 19.3.0                 | pinned by SDK 58                                                                                                                                                                               |
| expo-router                                                                                                         | ~58.1                           | file-based routes in `src/app/`                                                                                                                                                                |
| expo-sqlite                                                                                                         | ~58.0                           | `openDatabaseSync`; SQLCipher not available in Expo Go (DB is protected by iOS data protection, not app-level encryption)                                                                      |
| drizzle-orm / drizzle-kit                                                                                           | 0.45.x / 0.31.x                 | Latest stable. 1.0 is still `rc` → not used. Setup per Drizzle's Expo guide: `driver: 'expo'`, Metro `sourceExts.push('sql')`, Babel `inline-import` for `.sql`, `useMigrations()` at startup. |
| zod                                                                                                                 | 4.x                             |                                                                                                                                                                                                |
| zustand                                                                                                             | 5.x                             | UI state only                                                                                                                                                                                  |
| i18next / react-i18next                                                                                             | 27.x / 18.x                     | + `expo-localization` (device locale & time zone) + `intl-pluralrules` polyfill (Hermes has no `Intl.PluralRules`; i18next's docs say plurals break without it and name this polyfill)         |
| expo-camera                                                                                                         | ~58.0                           | `CameraView` barcode scanning (EAN-13/8, UPC-A/E)                                                                                                                                              |
| expo-notifications                                                                                                  | ~58.1                           | **local** scheduled notifications (rest timer). Expo's docs: local notifications remain available in Expo Go.                                                                                  |
| expo-haptics, expo-keep-awake, expo-secure-store, expo-crypto, expo-file-system, expo-sharing, expo-document-picker | SDK 58 versions                 | all included in Expo Go                                                                                                                                                                        |
| react-native-svg                                                                                                    | 15.16.0                         | **Charts are drawn by us on SVG** (see R2)                                                                                                                                                     |
| @shopify/flash-list                                                                                                 | ~2.3                            | virtualized lists                                                                                                                                                                              |
| jest / jest-expo / @testing-library/react-native                                                                    | 30.x / ~58.0 / 14.x             | RNTL 14 uses `test-renderer`                                                                                                                                                                   |
| better-sqlite3                                                                                                      | 13.x (dev only)                 | runs the **same Drizzle schema + migrations** in Node so repositories are tested against real SQLite                                                                                           |
| typescript                                                                                                          | ~6.0                            | what the SDK 58 template pins (TS 7 exists but Expo tooling targets 6.0)                                                                                                                       |
| eslint / eslint-config-expo / prettier                                                                              | 9.x / ~58.0 (flat config) / 3.x | ESLint 10 is out, but `eslint-plugin-react` (pulled in by eslint-config-expo) crashes on it; revisit when Expo's config supports 10                                                            |

Anything not in this table needs a reason in the PR/commit that adds it.

## 2. Architecture

```
┌──────────────── src/app (Expo Router: thin route files only) ────────────────┐
│                                                                               │
│  src/features/<feature>/  screens · components · hooks                        │
│        │ calls hooks ─────────────┐                                           │
│        ▼                          ▼                                           │
│  src/state (Zustand, UI only)   src/db/repositories  ── change bus ──► hooks  │
│                                   │  (Drizzle, transactions, derived tables)  │
│                                   ▼                                           │
│                               SQLite (expo-sqlite)  ← source of truth         │
│                                                                               │
│  src/services/  OFF API client · notifications · haptics · secure store · files│
│                                                                               │
│  src/domain/  PURE TypeScript: time, units, training, nutrition, energy,      │
│               sleep, insights, csv, import-mapping   (no React/Expo/DB)       │
└───────────────────────────────────────────────────────────────────────────────┘
```

**Rules (enforced by ESLint `no-restricted-imports` + a test):**

1. `src/domain/**` imports only `src/domain/**`. No React, React Native, Expo, Drizzle, `Date.now()` or randomness: the clock and ID generators are passed in. 100% of exported functions have unit tests.
2. `src/db/**` imports `src/domain` types/functions + Drizzle. Never UI.
3. `src/features/**` reaches data **only through hooks that call repositories**. No Drizzle imports in features or `src/app`.
4. `src/app/**` route files only render a screen from `src/features`.
5. Zod validates every boundary: form input, Open Food Facts responses, JSON/CSV imports, JSON columns read from the DB, AI responses.
6. Canonical units in storage: **kg, g, kcal, min (durations), s (rest), m (distance), UTC epoch ms**. Conversion only in `src/domain/units` for display.

**Reactivity.** Repositories publish "table X changed" events on a tiny in-process change bus after each committed write. `useRepoQuery(query, deps, tables)` re-runs when a table it depends on changes. This works the same with expo-sqlite on the phone and better-sqlite3 in tests (no dependence on driver-specific live queries).

**Precomputed stats.** Heavy numbers (`daily_summary`, `exercise_session_stat`, `muscle_week_volume`, `personal_record`, trend weight) are derived tables updated **in the same transaction** as the write that changes them. Charts read derived tables only. `rebuildDerived()` recomputes everything (used after import, migrations and day-boundary changes) and is tested to give identical results to the incremental path.

### 2.1 Time, days and DST

- Every timestamped record stores `*_at` (**UTC epoch ms**), `tz_offset_min` (the device's UTC offset **at that instant**) and `day_key` (`YYYY-MM-DD`, the "logical day"). The profile stores your IANA time zone separately (from `expo-localization`).
- `day_key = utcDate(at + offset − dayBoundary)` with the default boundary **04:00**. Example: food logged Tue 01:30 → Monday. This is pure arithmetic, needs no time-zone database, and is DST-correct because the offset was captured for that exact instant.
- Changing the day boundary recomputes all `day_key`s with the same pure function (+ `rebuildDerived()`).
- Converting a time you type ("bedtime 23:30 yesterday") into UTC goes through `resolveLocalTime(parts, offsetResolver)`. On the phone, the resolver is the device's own DST rules. In tests it's a fixed rule set, so DST gaps (02:30 doesn't exist on 2026-03-29 in Europe/Stockholm → snapped forward, with a visible note) and overlaps (02:30 happens twice on 2026-10-25 → earlier instant) are covered.
- Durations (sleep, workouts) are always `wake_at − bed_at` on UTC instants, so a DST night is correctly 7 h or 9 h of clock time.
- Weeks are keyed by their start `day_key` (default Monday, configurable).

### 2.2 IDs and sync-readiness

Every user record has `id` (UUID v4 via `expo-crypto`), `created_at`, `updated_at`, `deleted_at` (null = live; soft delete). Every read filters `deleted_at IS NULL`. Derived tables have none of these (they can always be rebuilt).

### 2.3 Demo data

`src/db/seed/` holds a **deterministic** generator (seeded random number generator) that builds 90 days of realistic data for a fictional person: progressive training with stalls and a deload, food logs with gaps and weekend variation, weigh-ins with water noise and missed days, sleep with a few bad nights. It writes into a **separate `demo.db`**. Settings → Developer → "Demo mode" switches databases; your real `app.db` is never touched. `npm run seed` runs the same generator in Node against better-sqlite3 (used by tests and to check that every chart and insight has data). The generator grows with each phase.

## 3. Data model

All tables marked 👤 also have `created_at`, `updated_at`, `deleted_at`. Tables marked ⚙️ are derived (rebuildable, no soft delete). JSON columns are Zod-validated on read.

```mermaid
erDiagram
    PROFILE ||--|| SETTINGS : "configures"
    PROFILE ||--o{ TARGET : "history of"
    TARGET  |o--o| CHECK_IN : "created by"

    EXERCISE ||--o{ EXERCISE_MUSCLE : "works"
    ROUTINE  ||--o{ ROUTINE_EXERCISE : "contains"
    EXERCISE ||--o{ ROUTINE_EXERCISE : "used in"
    ROUTINE  |o--o{ WORKOUT : "template for"
    WORKOUT  ||--o{ WORKOUT_EXERCISE : "contains"
    EXERCISE ||--o{ WORKOUT_EXERCISE : "performed as"
    WORKOUT_EXERCISE ||--o{ SET_ENTRY : "has"
    SET_ENTRY |o--o{ PERSONAL_RECORD : "sets"
    WORKOUT ||--o{ EXERCISE_SESSION_STAT : "one per exercise"

    FOOD ||--o{ FOOD_SERVING : "has portions"
    RECIPE ||--o{ RECIPE_ITEM : "made of"
    FOOD ||--o{ RECIPE_ITEM : "ingredient in"
    MEAL_SLOT ||--o{ FOOD_LOG : "groups"
    FOOD |o--o{ FOOD_LOG : "logged as"
    RECIPE |o--o{ FOOD_LOG : "logged as"

    DAY_STATUS ||--o| DAILY_SUMMARY : "feeds"

    PROFILE {
        text id PK
        int  birth_year "only the year is needed; less sensitive"
        text sex "male|female|unspecified"
        real height_cm
        text activity_level "sedentary..very_active"
        text goal "build_muscle|lose_fat|recomp|strength"
        real target_rate_pct_bw_per_week "neg = loss"
        text experience "novice|intermediate|advanced"
        text diet_tags "json: vegetarian, lactose_free..."
        text time_zone "IANA, e.g. Europe/Stockholm"
        int  onboarded_at
    }
    SETTINGS {
        text id PK
        text locale "null = follow device"
        text theme "system|dark|light"
        int  day_boundary_min "default 240"
        int  week_start "1 = Monday"
        text effort_scale "rir|rpe"
        int  rest_compound_s "120"
        int  rest_isolation_s "90"
        real progression_upper_kg "2.5"
        real progression_lower_kg "5"
        real protein_g_per_kg
        real fat_min_pct "25"
        int  sleep_target_min "480"
        int  check_in_weekday "1"
        int  water_enabled "0"
        text plates_kg "json"
        real bar_kg "20"
        int  ai_enabled "0"
    }
    TARGET {
        text id PK
        text effective_day_key
        real kcal
        real protein_g
        real fat_g
        real carbs_g
        real fibre_g
        text source "formula|adaptive|check_in|manual"
        text reason "i18n key + params json"
        int  below_bmr_override "0|1"
    }
    CHECK_IN {
        text id PK
        text week_key
        real trend_change_kg
        real avg_intake_kcal
        real adherence_pct
        real tdee_estimate_kcal
        text confidence "low|medium|high"
        real suggested_delta_kcal
        text decision "accepted|declined|pending"
        text target_id FK
    }
    EXERCISE {
        text id PK
        text seed_key "null for custom"
        text name "custom only; seeded names come from i18n"
        text equipment
        text movement_pattern "squat|hinge|push_h|push_v|pull_h|pull_v|carry|lunge|isolation|core|cardio"
        text load_type "external|bodyweight_plus|assisted|time|distance_time"
        text body_region "upper|lower|core|full"
        int  default_rest_s
        real increment_kg "null = settings default"
        int  is_custom
    }
    EXERCISE_MUSCLE {
        text exercise_id FK
        text muscle "chest|lats|quads|..."
        text role "primary|secondary"
    }
    ROUTINE {
        text id PK
        text name
        text notes
        int  position
    }
    ROUTINE_EXERCISE {
        text id PK
        text routine_id FK
        text exercise_id FK
        int  position
        text superset_group "null = none"
        int  target_sets
        int  rep_min
        int  rep_max
        int  rest_s
        text notes
    }
    WORKOUT {
        text id PK
        text routine_id FK "null = freestyle"
        text title "routine name when started"
        int  started_at
        int  ended_at "null = in progress"
        int  tz_offset_min
        text day_key
        real bodyweight_kg "snapshot for BW/assisted lifts"
        text notes
        int  rest_started_at "running rest timer (null = none)"
        int  rest_duration_s
    }
    WORKOUT_EXERCISE {
        text id PK
        text workout_id FK
        text exercise_id FK
        int  position
        text superset_group
        int  target_sets
        int  rep_min
        int  rep_max
        int  rest_s "null = exercise/settings default"
        text notes
    }
    SET_ENTRY {
        text id PK
        text workout_exercise_id FK
        int  position
        text set_type "warmup|working|drop|failure"
        real load_kg "external, added, or assistance per load_type"
        int  reps
        real rir
        real rpe
        int  duration_s
        real distance_m
        int  completed_at
        text notes
    }
    PERSONAL_RECORD {
        text id PK "workout:exercise:kind"
        text exercise_id
        text workout_id
        text set_entry_id "null for session volume"
        text kind "max_load|reps_at_load|e1rm|session_volume"
        real value
        real previous_value
        real load_kg
        int  reps
        int  achieved_at
    }
    EXERCISE_SESSION_STAT {
        text workout_id PK
        text exercise_id PK
        text day_key
        int  started_at
        real best_e1rm_kg "Epley"
        real best_e1rm_brzycki_kg
        real top_load_kg
        int  top_reps
        real volume_kg
        int  hard_sets
        int  working_sets
        int  best_duration_s
        real total_distance_m
    }
    DERIVED_STATE {
        text name PK
        int  version "rebuild when rules change"
    }
    FOOD {
        text id PK
        text source "off|generic_db|custom|quick"
        text source_ref "barcode / database id"
        text source_url
        text source_license
        text name
        text brand
        text lang
        real kcal_100g
        real protein_100g
        real carbs_100g
        real fat_100g
        real fibre_100g
        real sugar_100g
        real sat_fat_100g
        real salt_100g
        text micros_100g "json, only what the source has"
        real default_serving_g
        int  is_favourite
        int  fetched_at
    }
    FOOD_SERVING {
        text id PK
        text food_id FK
        text label
        real grams
    }
    RECIPE {
        text id PK
        text name
        real servings
        text notes
        int  is_favourite
    }
    RECIPE_ITEM {
        text id PK
        text recipe_id FK
        text food_id FK
        real grams
    }
    MEAL_SLOT {
        text id PK
        text name
        int  position
        int  typical_time_min
    }
    FOOD_LOG {
        text id PK
        int  logged_at
        int  tz_offset_min
        text day_key
        text meal_slot_id FK
        text kind "food|recipe|quick"
        text food_id FK
        text recipe_id FK
        real grams
        real servings
        real kcal "snapshot at log time"
        real protein_g
        real carbs_g
        real fat_g
        real fibre_g
        text micros "json snapshot"
        text note
    }
    WATER_LOG {
        text id PK
        int  logged_at
        int  tz_offset_min
        text day_key
        real ml
    }
    DAY_STATUS {
        text id PK
        text day_key UK
        text intake_status "complete|partial|unknown"
    }
    WEIGHT_ENTRY {
        text id PK
        int  measured_at
        int  tz_offset_min
        text day_key
        real weight_kg
        text note
    }
    SLEEP_ENTRY {
        text id PK
        int  bed_at
        int  wake_at
        int  tz_offset_min "at wake"
        text day_key "wake day"
        int  quality "1-5"
        int  latency_min
        int  awakenings
        text note
    }
    DAILY_SUMMARY {
        text day_key PK
        real kcal
        real protein_g
        real carbs_g
        real fat_g
        real fibre_g
        int  food_entries
        real weight_kg
        real trend_kg
        int  sleep_min
        int  sleep_quality
        real hard_sets
        real volume_kg
    }
    MUSCLE_WEEK_VOLUME {
        text week_key PK
        text muscle PK
        real hard_sets
    }
    TIP_FEEDBACK {
        text id PK
        text tip_key
        text day_key
        text action "dismissed|done"
    }
```

👤 user tables: PROFILE, SETTINGS, TARGET, CHECK_IN, EXERCISE (custom), EXERCISE_MUSCLE, ROUTINE, ROUTINE_EXERCISE, WORKOUT, WORKOUT_EXERCISE, SET_ENTRY, FOOD, FOOD_SERVING, RECIPE, RECIPE_ITEM, MEAL_SLOT, FOOD_LOG, WATER_LOG, DAY_STATUS, WEIGHT_ENTRY, SLEEP_ENTRY, TIP_FEEDBACK.
⚙️ derived: PERSONAL_RECORD, EXERCISE_SESSION_STAT, DAILY_SUMMARY, MUSCLE_WEEK_VOLUME (plus DERIVED_STATE, their version marker).

Notes:

- **Food log rows snapshot their nutrients**, so editing a food later never rewrites your history.
- **Every food row records where its numbers came from** (`source`, `source_ref`, `source_url`, `source_license`). There is no path that creates nutrient values without a source or your own input.
- Missing intake days count as **unknown, not 0 kcal**. `DAY_STATUS` lets you mark a day complete or partial.
- Assisted lifts: effective load = bodyweight − assistance. Bodyweight-plus: bodyweight + added load. The bodyweight snapshot is taken per workout.
- Tables arrive with the phase that needs them; each phase adds a versioned Drizzle migration (that also proves migrations work on existing data).

## 4. Folder structure

```
fitness-app/
├─ CLAUDE.md                 conventions, commands, architecture rules (Phase 1)
├─ PLAN.md                   this file; known gaps logged per phase
├─ app.json · babel.config.js · metro.config.js · drizzle.config.ts
├─ eslint.config.js · .prettierrc · tsconfig.json · jest.config.js
├─ .github/workflows/ci.yml  typecheck + lint + test on every push
├─ scripts/
│  ├─ seed.ts                demo data → demo.db (Node, better-sqlite3)
│  └─ build-generic-foods.ts official download → bundled JSON with source ids (Phase 3)
├─ assets/
│  └─ data/generic-foods.json  (Phase 3, cited)
├─ src/
│  ├─ app/                   Expo Router routes (thin)
│  │  ├─ _layout.tsx         providers: theme, i18n, db + migrations
│  │  ├─ onboarding/…
│  │  ├─ (tabs)/_layout.tsx  Today · Train · Food · Body · More
│  │  ├─ (tabs)/index.tsx …
│  │  └─ workout/[id].tsx    live workout (full screen)
│  ├─ domain/                PURE TS + *.test.ts next to each file
│  │  ├─ time/               dayKey, resolveLocalTime, weeks, ranges
│  │  ├─ units/              conversions, locale number parsing ("82,5")
│  │  ├─ training/           e1rm, volume, hardSets, prs, progression, stalls, plates
│  │  ├─ nutrition/          scaling, recipes, remaining, ranking
│  │  ├─ energy/             bmr, tdee, trendWeight, adaptiveTdee, macros, checkIn, guardrails
│  │  ├─ sleep/              duration, consistency (circular SD), debt
│  │  ├─ insights/           tips, timing, correlations, weeklySummary
│  │  ├─ charts/             scales, ticks, path builders (pure, for SVG charts)
│  │  ├─ csv/                RFC 4180 read/write
│  │  └─ import/             Strong/Hevy column mapping, JSON import diff
│  ├─ db/
│  │  ├─ schema/             Drizzle tables, one file per area
│  │  ├─ migrations/         drizzle-kit output (committed, never edited by hand)
│  │  ├─ client.ts           expo-sqlite connection (app.db / demo.db)
│  │  ├─ bus.ts              change bus
│  │  ├─ repositories/       one per aggregate; + *.test.ts (better-sqlite3)
│  │  ├─ derived/            incremental updaters + rebuildDerived()
│  │  └─ seed/               exercise library seed + demo generator
│  ├─ services/              off/ (client + rate limiter + Zod), notifications, haptics, secureStore, files
│  ├─ features/
│  │  ├─ onboarding/ today/ workouts/ exercises/ routines/ nutrition/
│  │  ├─ body/ (sleep + weight) targets/ insights/ charts/ settings/ data/
│  │  └─ <feature>/{screens,components,hooks}/
│  ├─ ui/                    shared components: Button, Text, NumberField, Stepper, Sheet, EmptyState, Chart*
│  ├─ theme/                 tokens.ts (ALL colors, spacing, type, radii), ThemeProvider
│  ├─ i18n/                  index.ts, locales/<lang>/{common,training,nutrition,…}.json; i18n.test.ts checks key parity, placeholders, plural forms
│  └─ state/                 Zustand stores (UI only: live-workout UI, drafts, filters)
└─ test/                     test helpers (in-memory DB with real migrations, fake clock)
```

## 5. Phases & acceptance criteria

Every phase ends with: typecheck, lint and tests green locally **and in CI** → the 5-line summary + "how to try it on your iPhone" + test checklist → commit(s) pushed to a `claude/phase-N` branch, which you merge into `main` with a pull request → **I stop until you say go**. Known gaps are logged in §7 of this file.

**How you try each phase** (same every time): on your computer `git pull && npm install && npx expo start` → scan the QR with the iPhone Camera → it opens in Expo Go. (Phone and computer on the same Wi-Fi; if that's awkward, `npx expo start --tunnel`.)

### Phase 1 — Foundation

Scaffold (SDK 58, TS strict + `noUncheckedIndexedAccess`, Expo Router), ESLint + Prettier + boundary rules, Jest + RNTL, CI workflow, CLAUDE.md · theme tokens (dark default, light, system) + base UI kit · i18n infrastructure with **en + sv** · DB client, Drizzle schema v1 (profile, settings, target), migration runner, repository base (ids, timestamps, soft delete), change bus, better-sqlite3 test harness · domain: time/day keys/DST, units + locale number parsing, BMR/TDEE/initial macros, BMR-floor guardrail · onboarding (age, sex, height, weight, activity, goal, rate, experience, diet) → profile + first target, all editable in Settings · Settings with "not medical advice" note · tabs with teaching empty states · seed framework + Demo mode switch.

Acceptance (✔ = covered by automated tests; 📱 = check on your iPhone):

- [ ] 📱 App opens in Expo Go on your iPhone. Onboarding takes < 1 min. ✔ Targets match the worked example in the tests (30 y, male, 180 cm, 80 kg, moderate → BMR 1780 kcal, TDEE 2759 kcal). ✔ The iOS bundle compiles (`npm run bundle:check`).
- [ ] 📱 Force-quit + reopen → data is still there. ✔ Migrations run once (repository test).
- [ ] 📱 Switching en ↔ sv in Settings works live. ✔ Language follows the phone; "82,5" is accepted as 82.5 kg (unit + screen tests).
- [x] ✔ Dark / light / system themes (all colour pairs pass WCAG contrast). Every control has a screen-reader label and a ≥ 44 pt tap target (`expectAccessibleControls` in RNTL tests).
- [x] ✔ Domain tests cover: no data, the 04:00 boundary, DST spring-forward 2026-03-29 and fall-back 2026-10-25 (Europe/Stockholm), unit conversion.
- [x] ✔ Demo mode swaps to demo.db and back without touching real data (app-shell test boots the real router).

### Phase 2A — Workout logging

Exercise library (~100 seeded, translated names, muscles/equipment/pattern/load type) + custom exercises · routines (create, reorder, supersets, rep ranges, rest) · **live workout**: start from routine or freestyle, set row pre-filled from last time, **log a set in 1 tap (✓) or 2 (adjust + ✓)**, "last: 80 kg × 8, 8, 7" inline, one-tap repeat last set, set type, RIR/RPE, notes, supersets, rest timer that auto-starts (in-app countdown + haptics, plus a **local notification so it fires with the phone locked**), screen kept awake, survives force-quit mid-workout · plate calculator · bodyweight / assisted / cardio (time, distance) · history list (virtualized) + session detail, edit/delete with undo · **basic "Export everything (JSON)"** (share sheet). This is brought forward from Phase 7 because your real data starts here and lives inside Expo Go (see R5).

Acceptance (✔ = covered by automated tests; 📱 = check on your iPhone):

- [x] ✔ Logging a pre-filled set = 1 tap; changed reps/weight = 2 taps (RNTL test counts presses).
- [ ] 📱 Rest-timer notification arrives with the phone locked. ✔ It is scheduled for the timer's end, replaced when you log the next set early, and cancelled on Skip, inside a superset and on Finish.
- [ ] 📱 Force-quit mid-workout → reopen → workout and timer resume. ✔ Remount test: sets, remaining rest (timestamp-based) and the alert come back from the database.
- [x] ✔ Previous-session numbers are correct across freestyle and routine workouts (both directions).
- [ ] 📱 JSON export opens the iOS share sheet. ✔ The file validates against the export schema and holds every table.

### Phase 2B — Training progress

e1RM (Epley and Brzycki, both labelled; Epley is the one number used for charts, PRs and stall checks; only sets ≤ 10 reps) · PR detection (max load, reps-at-load, e1RM, session volume) with a small celebration (haptic + animation, respects Reduce Motion) · **SVG chart component** + per-exercise chart · weekly hard sets per muscle vs 10–20 target · double-progression suggestions (+2.5 kg upper / +5 kg lower, configurable) · stall flag (no e1RM gain over ≥ 3 weeks and ≥ 3 sessions) → deload or variation suggestion · **every suggestion shows its reasoning** · demo data: 90 days of training.

Acceptance:

- [x] ✔ Each suggestion and PR states its rule and numbers (e.g. "Last time every set at 80 kg reached the top of 8–12 reps (12, 12, 12). Rule: then add 2.5 kg and start again at 8 reps.").
- [x] ✔ Warm-ups never count toward PRs or hard sets; secondary muscles count ½.
- [x] ✔ Charts are readable by VoiceOver (summary label + data table fallback).
- [x] ✔ Domain tests cover: no history, single session, gaps of weeks, bodyweight/assisted loads.
- [ ] 📱 The record celebration (haptic + badge pop) feels right, and with Reduce Motion on the badge just appears.

### Phase 3 — Nutrition

Open Food Facts client: **API v3** product-by-barcode (v2 is deprecated), name search via OFF's search service; Zod-validated, cached locally, **rate-limited client-side to stay under OFF's 15 product / 10 search requests per minute**. Search runs when you submit, not as you type (OFF forbids search-as-you-type). Your local foods are searched first. · barcode scanner (expo-camera) · **bundled generic-food table** (offline, every item with its official source id; see R4) · custom foods + named servings · recipes/saved meals with per-serving macros computed from ingredients · configurable meal slots · quick add (kcal/macros) · recents & favourites · daily view with remaining kcal/macros, fibre, micros where the source has them · optional water · copy yesterday's meal · day marked complete/partial.

Acceptance:

- [ ] A scanned product's values match its OFF page; the food shows its source and licence (ODbL).
- [ ] A recent food is logged in ≤ 3 taps (RNTL test).
- [ ] Airplane mode: recents, favourites, custom, generic and cached foods all work; scan/search show a clear offline message.
- [ ] Recipe per-serving math is unit-tested, including zero/missing nutrients.

### Phase 4 — Sleep, body weight, trend weight

Sleep log (bed, wake, quality 1–5; optional latency, awakenings, notes) · metrics: duration, 7-day average, consistency (circular standard deviation of bed/wake times, so 23:30 vs 00:30 is 1 h apart, not 23 h), sleep debt vs target over 14 days · daily weigh-ins · trend weight (exponential smoothing, α = 0.1/day, gap-aware: weight of new reading = 1 − 0.9^days-since-last) · charts: trend vs raw weight, sleep · `ImportSource` seam documented (no Health sync).

Acceptance:

- [ ] A sleep crossing midnight and a DST night give correct durations.
- [ ] Trend handles missing days and the very first weigh-in.
- [ ] Logging a weight is ≤ 2 taps from Today.

### Phase 5 — Targets engine & weekly check-in

Adaptive TDEE from ≥ 14 days: intake on complete days vs trend-weight change × 7700 kcal/kg, blended with the formula estimate, weighted by days of data × completeness, with low/medium/high confidence shown · macro rules (protein 1.6–2.2 g/kg, default by goal; fat ≥ 25%; carbs fill the rest; all editable) · weekly check-in (trend change, average intake, adherence → suggestion of ±100–200 kcal, at most once a week, accept/decline) · guardrails: never below estimated BMR without explicit override, no deficit > 25% of TDEE, warning when trend loss > 1% of body weight per week.

Acceptance:

- [ ] Each guardrail has a test that tries to break it.
- [ ] The check-in explains its numbers and confidence; declining keeps the current target.
- [ ] Days with no food logged are ignored (not treated as 0 kcal).

### Phase 6 — Insights, suggestions, dashboard & charts

Today: today's workout or rest day, remaining macros, last night's sleep, trend weight, one top tip · meal suggestions: rank **your** meals, favourites and recents by how well they fill remaining protein/kcal without overshooting · late-day protein additions · timing tips on training days (carbs + protein 1–3 h before, protein after) · pattern spotting (e.g. low-protein breakfasts) · correlations (sleep → next-day performance, intake → performance, late eating → sleep quality) shown only with ≥ 14 paired days, always with n and phrased as associations · weekly summary (volume, PRs, avg kcal/protein, avg sleep, top 3 actions) · all charts with 4w / 12w / 1y / all.

Acceptance:

- [ ] Every tip shows WHY (its rule and your numbers); same inputs → same tips (deterministic tests).
- [ ] Correlations are hidden below the minimum sample and never use causal wording (a test checks the copy).
- [ ] Today screen renders from derived tables only; with 1 year of demo data it opens in < 500 ms on your phone.

### Phase 7 — Data ownership, polish, accessibility, languages

Full JSON export/import (Zod, **dry-run preview**: what will be added, updated or skipped, merged by id + `updated_at`) · CSV per table · Strong/Hevy CSV import with column mapping + list of unmatched exercises · accessibility pass (VoiceOver walk-through, largest Dynamic Type, contrast, colour never the only signal) · performance pass · **~20 more languages** (incl. Arabic for right-to-left) with English fallback and key parity tests.

Acceptance:

- [ ] Export → wipe → import restores identical data (round-trip test).
- [ ] Bad files are rejected with a readable reason; nothing is written in dry-run.
- [ ] Every screen is usable at the largest text size and with VoiceOver.

### Phase 8 — Optional: AI tips

Off by default. You paste your own Anthropic API key (stored in `expo-secure-store`). Only aggregated summaries are sent (weekly numbers, never raw logs). Responses are Zod-validated, must cite the computed numbers they rely on, and pass the same guardrails as the rule engine. The tips stay labelled as AI-generated. (Apple Health sync is dropped; a free file-based import of Apple Health's export is a possible stretch item.)

## 6. Evidence base (defaults; each becomes a cited constant in `src/domain` when implemented)

| Rule             | Default                                                                       | Source                                                                                               |
| ---------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| BMR              | Mifflin–St Jeor; "unspecified" sex uses the midpoint of the two constants     | Mifflin MD, St Jeor ST et al., _Am J Clin Nutr_ 1990                                                 |
| TDEE             | BMR × 1.2 / 1.375 / 1.55 / 1.725 / 1.9                                        | Standard activity multipliers (labelled as estimates)                                                |
| Protein          | 1.6–2.2 g/kg; default 2.0 (fat loss, recomp), 1.8 (muscle, strength)          | Morton RW et al., _Br J Sports Med_ 2018; Helms ER et al., _IJSNEM_ 2014 (higher needs in a deficit) |
| Protein per meal | ≈ 0.4 g/kg per meal across ≥ 4 meals (drives the "low-protein breakfast" tip) | Schoenfeld BJ & Aragon AA, _JISSN_ 2018                                                              |
| Nutrient timing  | carbs + protein 1–3 h pre-workout, protein post-workout                       | Kerksick CM et al., ISSN position stand, _JISSN_ 2017                                                |
| Weekly volume    | 10–20 hard sets per muscle per week                                           | Schoenfeld BJ, Ogborn D, Krieger JW, _J Sports Sci_ 2017                                             |
| e1RM             | Epley; Brzycki shown alongside; sets ≤ 10 reps only                           | Epley 1985; Brzycki, _JOPERD_ 1993                                                                   |
| Energy per kg    | ≈ 7700 kcal/kg, labelled as an approximation                                  | Hall KD, _Int J Obes_ 2008 discusses its limits                                                      |
| Sleep            | target 8 h (≥ 7 h recommended for adults)                                     | Watson NF et al., AASM/SRS consensus, _Sleep_ 2015                                                   |

Full references (with DOIs) are written into the code and Settings → "Sources" as each rule is implemented; I'll verify each one then rather than rely on memory.

## 7. Known gaps & risks

| #   | Risk                                                                                                                                                                                                                                                                | Mitigation                                                                                                                                                                                                                                                                                                |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | **Expo Go only runs the latest SDK.** SDK 59 has been in preview since 2026-12-09. When it becomes stable, the App Store Expo Go updates and an SDK 58 app won't open until upgraded.                                                                               | The upgrade (`npx expo install expo@^59 --fix` + re-run checks) is a planned chore between phases. I'll tell you when it's needed.                                                                                                                                                                        |
| R2  | The usual chart library (Victory Native) needs Skia ≥ 2.15.5, but Expo Go SDK 58 ships Skia 2.14.0.                                                                                                                                                                 | Our own small chart components on react-native-svg (bundled in Expo Go). Scale/tick/path maths live in `src/domain/charts` and are unit-tested. One fewer dependency.                                                                                                                                     |
| R3  | Hermes (the JS engine) has no `Intl.PluralRules`, and Hermes's docs don't confirm `Intl.DateTimeFormat` `timeZone` support on iOS.                                                                                                                                  | Plural polyfill. Day/DST logic never depends on `Intl` time zones (see §2.1).                                                                                                                                                                                                                             |
| R4  | Open Food Facts covers packaged products but is patchy for plain foods ("oats"), and its data is crowd-sourced (OFF's docs: no accuracy guarantee).                                                                                                                 | Bundle an official generic table. Candidates: **USDA FoodData Central** or **Livsmedelsverket**. Their licence pages and download hosts are blocked in this cloud session, so I couldn't verify them yet. Phase 3 needs you to allow those hosts (I'll ask then). Until verified, no generic values ship. |
| R5  | **Your data lives inside Expo Go's storage on the phone.** Deleting Expo Go deletes it; there is no cloud backup by design.                                                                                                                                         | JSON export from Phase 2A (share to Files/iCloud Drive). Full import in Phase 7.                                                                                                                                                                                                                          |
| R6  | Expo Go limitations: notifications and permission prompts show "Expo Go" as the app; no custom app icon; in-app language override doesn't flip right-to-left layout (RTL follows the phone's language in Expo Go); no lock-screen Live Activity for the rest timer. | Acceptable for v1. All go away with a real build if you ever buy the developer account.                                                                                                                                                                                                                   |
| R7  | OFF asks every app to send `User-Agent: AppName/Version (ContactEmail)`.                                                                                                                                                                                            | Phase 3 decision for you: your email, or a project contact. I won't add an email without asking.                                                                                                                                                                                                          |
| R8  | Translations beyond en/sv are machine-generated by me, not reviewed by native speakers.                                                                                                                                                                             | Marked as such in Settings. Strings live in plain JSON, so corrections are easy.                                                                                                                                                                                                                          |
| R9  | I can't run the app on a real iPhone from here.                                                                                                                                                                                                                     | Logic and screens are covered by Jest/RNTL; each phase ends with a short checklist you run on the phone.                                                                                                                                                                                                  |

### Phase log

**Phase 1 (2026-12-20).** 215 tests in 13 suites; typecheck, lint, format and iOS bundle all pass.
Deviations from the plan above, and why:

- Profile stores **birth year**, not birth date: Mifflin–St Jeor only needs age in years, and a
  year is less sensitive. Age can be off by up to one year before your birthday (≈ 5 kcal/day).
- i18n checks are a Jest test (`src/i18n/i18n.test.ts`) rather than a separate script, so CI and
  `npm test` run them with no extra step.
- ESLint 9, not 10 (see §1). Plural polyfill is `intl-pluralrules`, the one i18next's docs name.
- Settings rows with a switch are a single accessible element (the whole row toggles), like iOS
  Settings, so the tap target is the full row.
- Not yet done on purpose (later phases): exercise/food/sleep logging, charts, export.
  The Train/Food/Body tabs show teaching empty states.

Open questions carried forward: R1 (SDK 59 upgrade), R4 (generic food table licence), R7 (OFF contact).

**Phase 2A (2026-12-20).** 293 tests in 16 suites; typecheck, lint, format and iOS bundle pass.
Deviations and decisions:

- Library: 104 exercises (en + sv names). A `core` movement pattern was added so planks and
  crunches get isolation-length rest, not compound rest.
- New routine exercises start at 3 sets × 8–12 reps (cited in `src/domain/training/constants.ts`).
- `workout.title` keeps the routine's name as it was when you started, so renaming or deleting a
  routine never rewrites history. The running rest timer lives on the workout row
  (`rest_started_at`, `rest_duration_s`), which is what makes it survive a force-quit.
- Pre-fill (in order): the same set last time → today's previous set of that type → last time's
  last set → **today's last set of any type** (so the first working set after warm-ups starts from
  the last warm-up) → the routine's lower rep bound.
- Set type and RIR/RPE chips sit under the ✓ button; leaving them alone logs a working set with no
  effort, so the 1-tap path is unchanged. "Repeat" (copy icon) logs today's last set exactly.
- Rest alerts: one fixed notification id, so a new rest replaces the pending alert; permission is
  asked the first time you start a workout, not at launch. In the app the end of rest is a haptic
  instead of a banner. Expo Go prints a "not fully supported" warning for expo-notifications
  (that is about remote push); it is filtered from the on-screen log in `logbox.ts`.
- Times of day follow the phone's region format (18:05 or 6:05 PM) instead of a fixed 24-hour clock.
- Pushes to `main` and tag pushes are refused from this cloud session, so each phase is a branch
  and a pull request you merge. No `phase-N` tags.
- Not yet (Phase 2B as planned): PRs, e1RM, charts, progression suggestions, 90-day training demo
  data. The export is one-way until the import in Phase 7.

**Phase 2B (2026-12-21).** 371 tests in 20 suites; typecheck, lint, format and iOS bundle pass.
Deviations and decisions:

- Derived tables (migration 0002): one stats row per exercise per **workout** (two blocks of the
  same exercise in one workout are one session), records, weekly hard sets per muscle. They are
  rewritten in the same transaction as every set write, have no soft delete and are left out of
  the export. `rebuildDerived()` runs after a day-boundary or week-start change and once on launch
  when `derived_state.version` is older than the code's (so Phase 2A data gets its stats on first
  open). Tests check that incremental updates equal a full rebuild after edits, deletes and undo.
- Records: one per kind per exercise per workout (the best set that session). Your first session
  is the baseline, not a record. The live celebration compares each set with everything before it,
  including earlier sets today. Timed and cardio exercises get stats and charts but no records yet.
- A "hard set" is any non-warm-up set unless its logged effort says it was easier than 4 reps in
  reserve (RPE 6); no effort logged counts as hard (Refalo 2023). The 10–20 range is a cited
  constant, not a setting (the settings table in §3 listed it as editable; say if you want that).
- Suggestions are computed from the last session when you open the exercise, shown with their rule
  and numbers, and an "add weight" step pre-fills the next working set, so following it is still
  one tap. Dumbbells, kettlebells and bands use their own step; settings hold the upper/lower step.
- Stall: at least 3 sessions and 21 days since the best e1RM; a break of more than 14 days starts
  the count again. Deload weight is 10 % off rounded **down** to a loadable step; if a lighter
  week was already taken, it suggests a variation instead.
- Charts: our own react-native-svg line chart (the only new dependency, Expo Go compatible).
  VoiceOver reads one summary sentence; "Show data" opens the full table. Tap the plot to read a
  point. Metrics without data are hidden (no e1RM for sets above 10 reps).
- Exercise screen: `/exercises/[id]` is now the progress page; editing your own exercise moved to
  `/exercises/[id]/edit`.
- Demo data: an upper/lower split 4×/week that follows the same progression rule, with a bench
  stall in the last month and a squat deload mid-way. A demo opened before this phase keeps its old
  data until you tap "Regenerate demo data".

## 8. Languages

Phase 1: English (source) + Swedish. Phase 7 adds: Spanish, Portuguese (BR), French, German, Italian, Dutch, Polish, Danish, Norwegian Bokmål, Finnish, Turkish, Russian, Ukrainian, Arabic (RTL), Hindi, Indonesian, Vietnamese, Japanese, Korean, Chinese (Simplified). Adding another later = one folder of JSON files; `src/i18n/i18n.test.ts` fails CI on missing keys, broken `{{placeholders}}` or missing plural forms. Exercise names are translated; food names come from OFF in your language when available, otherwise as published by the source.

## 9. Other defaults (change any of these by saying so)

- Units: metric (kg, cm, kcal), clock format from the phone's region, week starts Monday, day ends at 04:00. Stored canonically, so lb/ft display could be added later without migrations.
- Effort: RIR by default, RPE switchable. Rest: 2:00 compounds, 1:30 isolation, per-exercise override. Bar 20 kg; plates 25/20/15/10/5/2.5/1.25 kg.
- Meal slots: Breakfast, Lunch, Dinner, Snacks (editable). Water tracking off.
- Check-in day: Monday. Max one target change per 7 days.
- Privacy: no accounts, analytics or crash reporting. Network only for food lookups (and AI if you turn it on).
- Git: each phase on a `claude/phase-N` branch, merged into `main` by you through a pull request; CI runs on every push and pull request.
- App display name: "Fitness" (placeholder; rename any time).
