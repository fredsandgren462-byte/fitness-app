# CLAUDE.md

A personal fitness app (iPhone, Expo Go): gym workouts and progress, calories and macros, sleep, body
weight, and evidence-based tips. No backend, no account: every byte of health data stays on the
device. `PLAN.md` holds the architecture, ER diagram, phases with acceptance criteria and the risk
log. Read it before starting a phase.

## Commands

| What                       | Command                                                     |
| -------------------------- | ----------------------------------------------------------- |
| Start dev server (Expo Go) | `npx expo start` (scan the QR code with the iPhone Camera)  |
| Typecheck                  | `npm run typecheck`                                         |
| Lint (0 warnings allowed)  | `npm run lint`                                              |
| Format / check formatting  | `npm run format` / `npm run format:check`                   |
| Tests                      | `npm test` (`npm test -- path/or/pattern` for a subset)     |
| Everything CI runs         | `npm run verify` then `npm run bundle:check`                |
| New DB migration           | edit `src/db/schema/*`, then `npm run db:generate`          |
| Demo data file             | `npm run seed` (writes `./demo.db` for inspection)          |
| Install an Expo package    | `npx expo install <pkg>` (picks the SDK-compatible version) |

In the cloud sandbox api.expo.dev is blocked: prefix Expo CLI commands with `EXPO_OFFLINE=1`.

## Workflow rules

- One phase at a time (see PLAN.md §5). A phase ends with typecheck, lint, format:check, tests and
  bundle:check all green, a 5-line summary with phone test steps, and commits pushed to a
  `claude/phase-N` branch (pushes to `main` and tags are refused from the cloud session; the user
  merges a pull request). Do not start the next phase until the user says go.
- Check library versions and APIs against official docs or the installed package, not memory.
  Prefer no new dependency; any new one must work in **Expo Go** (no custom native code).
- **Never invent nutrition data.** Every food value comes from a cited source (Open Food Facts,
  an official table with a source id) or from the user's own input. The same goes for exercise
  science defaults: each is a named constant with a citation comment in `src/domain`.
- Nothing personal goes in code: goals, split and diet are entered once in the app (onboarding).
- Do not send any health data off the device. The only network calls planned are Open Food Facts
  lookups (Phase 3) and the optional AI tips with the user's own key (Phase 8, aggregates only).

## Architecture (enforced by `eslint.config.js`)

```
src/app        Expo Router routes. Thin: re-export a screen from src/features. No @/db imports.
src/features   <feature>/ screens, components, hooks. Reads/writes data only via @/db/react hooks.
src/ui         Shared, data-free components (Button, NumberField, ChoiceList, Stepper, Toast…).
src/theme      tokens.ts holds ALL colours, spacing, type and radii. Contrast is unit-tested.
src/i18n       locales/<lang>/<namespace>.json, provider, formatters.
src/state      Zustand: UI state only (drafts, toasts, which DB is open). Never a copy of DB data.
src/services   Device adapters (clock, ids, locale/time zone); later OFF client, notifications.
src/db         schema/, migrations/ (generated), repositories/, bus.ts, client.ts, react/ hooks, seed/.
src/domain     Pure TypeScript. No React/RN/Expo/Drizzle/Zod/i18n, no I/O, no Date.now/Math.random.
```

- **Domain is pure and fully unit-tested.** Pass the clock, time-zone offsets and randomness in.
  Every exported function gets tests, including no data, gaps, unit conversion, the day boundary
  and DST (Europe/Stockholm, America/New_York and Lord Howe's 30-minute shift in `test/timezones.ts`).
- **The UI never touches the database.** Screens use `useRepoQuery(query, tables, key?)` and
  `useRepos()`. Writes go through repository methods, which wrap `writeTx(deps, tables, fn)`: one
  transaction, then one change-bus event that refreshes the affected queries.
- **Zod at every boundary**: repository inputs, JSON columns read back from SQLite, form steps,
  imports and (later) network responses.
- **Every record** has `id` (UUID text), `created_at`, `updated_at`, `deleted_at` (soft delete).
  Deleting is soft and offers Undo through a toast; restore clears `deleted_at`. The exception is
  **derived tables** (`src/db/schema/derived.ts`): caches with no soft delete, never exported.
- **Canonical units in storage**: kg, cm, g, kcal, minutes. Convert only for display/input.
- **Time**: instants are UTC epoch ms. Each record also stores `tz_offset_min` (minutes east of
  UTC at that instant) and a `day_key` (`YYYY-MM-DD`) computed with the user's day boundary
  (default 04:00). Use `dayKeyFor` / `resolveLocalTime` from `src/domain/time`; never derive days
  from `Intl` time zones (Hermes support is unconfirmed). Changing the boundary recomputes keys.
- **Heavy stats are computed at save time** (derived tables), never while rendering. Any write
  that changes logged sets, their workout or an exercise's muscles/load type calls the refreshers
  in `src/db/derived/` inside the same transaction and lists `DERIVED_TABLES` in `writeTx`.
  Changing a derivation rule? Bump `DERIVED_VERSION`: every database rebuilds once on launch.
  Tests compare the incremental result with `rebuildDerived()`.
- **Lists are virtualized** (FlatList/SectionList) once they can grow.
- Demo mode uses a separate `demo.db`, seeded deterministically (`src/db/seed/demo.ts`). Real data
  in `app.db` is never touched by it.

## Conventions

- TypeScript strict with `noUncheckedIndexedAccess`; no `any` (lint error). Prefer `type`-only imports.
- Path alias `@/` = `src/`. Tests live next to the code (`*.test.ts(x)`); helpers in `test/`.
- Prettier: single quotes, width 100, trailing commas. Do not hand-format.
- Component tests use RNTL v14: `render`, `fireEvent` and `act` are **async**, always `await` them.
  `test/render.tsx` renders a screen with all providers on a real in-memory database
  (better-sqlite3 + the same migrations), and `expectAccessibleControls()` checks names and
  tap targets. `src/features/app-shell/AppShell.test.tsx` boots the real router.
  `await screen.unmount()` too, and wrap direct repository writes made after rendering in
  `await act(async () => …)`. Device services (notifications, haptics, share, keep-awake) are
  mocked for every test in `test/setupAfterEnv.ts`; assert on those mocks.
- Screens read the time with `useClock()` (the same clock the repositories use; fake in tests),
  never `Date.now()`. Route files read params (`useLocalSearchParams`) and pass them as props, so
  feature screens are testable without the router. Tests mock `expo-router` as
  `{ useRouter: () => mockRouter, Stack: { Screen: () => null } }`.
- Migrations: change the schema, run `npm run db:generate`, commit the generated SQL and
  `meta/`. Never edit a generated migration. Add a repository test for the new table.
- i18n: every user-facing string goes in `src/i18n/locales/en/*.json` first, with the same keys in
  every other language (the i18n test fails on missing keys, placeholders or plural forms). Use
  i18next plural suffixes (`_one`, `_other`) and never end a non-plural key in `_zero`, `_one`,
  `_two`, `_few`, `_many` or `_other`. Format numbers and dates with `useFormat()`; parse typed
  numbers with `parseLocaleNumber` (accepts "82,5" and "82.5").

## UX and accessibility bar

- Dark mode first; light and "match phone" supported. Colours only from theme tokens.
- Log a set in ≤ 2 taps; log a recent food in ≤ 3 taps.
- Dynamic Type (no fixed text heights), screen-reader label on every control, tap targets
  ≥ 44 pt (`MIN_TAP_TARGET`; controls use `CONTROL_HEIGHT` 52), and colour is never the only signal
  (pair it with an icon, text or shape).
- Empty states teach what to do next. Undo (toast) instead of confirm dialogs.
- Settings contains the "not medical advice" note and the cited sources (About screen).

## Gotchas

- Expo Go runs only the newest SDK. When SDK 59 becomes stable, upgrade before the user's Expo Go
  updates (`npx expo install expo@^59 --fix`, then the full check). See PLAN.md R1.
- `expo-notifications` works in Expo Go for LOCAL notifications only (the rest timer). Its
  import-time warning about Expo Go is about remote push and is filtered in `logbox.ts`.
- Hermes lacks `Intl.PluralRules` (polyfilled by `intl-pluralrules` in `index.ts`) and
  `formatToParts`/`timeZone` on iOS are unconfirmed: don't use them.
- Victory Native needs a newer Skia than Expo Go ships: charts are our own react-native-svg
  components (`src/ui/LineChart.tsx`, `TargetBars.tsx`) with pure maths in `src/domain/charts`.
  VoiceOver must be able to read every chart: a spoken summary plus a data table (LineChart) or
  one labelled element per bar (TargetBars). Colours come from the `chart*` tokens.
- Animations check Reduce Motion (`useReduceMotion` in `src/ui`). React Native's Jest setup mocks
  `AccessibilityInfo.isReduceMotionEnabled` as resolving `false`; a test that changes it must put
  that back (`mockResolvedValue(false)`), not `mockRestore()`.
- ESLint stays on v9: `eslint-plugin-react` (via eslint-config-expo) does not run on ESLint 10 yet.
- Drizzle's expo-sqlite driver is synchronous; repositories are typed against
  `BaseSQLiteDatabase<'sync', …>` so the same code runs on better-sqlite3 in Jest.
