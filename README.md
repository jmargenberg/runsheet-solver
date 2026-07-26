# RunSheet Solver

**Live app: <https://jmargenberg.github.io/runsheet-solver/>**

A zero-backend single-page app that helps a showcase organiser order classes (acts)
across two ticketed shows so that students performing in multiple classes have enough
time between appearances to change costume. Built from `docs/run-sheet-spec.md` to the
"Boudoir" visual design (3a) in `docs/Running order board explorations-handoff.zip`.

Everything runs in the browser; all state lives in `localStorage`. The built output is
plain static files with a relative base path — host it anywhere.

## Quick start

```bash
npm install
npm run dev        # local dev server
```

First run loads an anonymised example showcase (the real August 2026 structure with
fake names) and a short guided tour.

## Scripts

| Command          | What it does                                                               |
| ---------------- | -------------------------------------------------------------------------- |
| `npm run dev`    | Vite dev server                                                            |
| `npm run build`  | Typecheck + production build to `dist/`                                    |
| `npm test`       | Vitest unit + property tests (domain logic)                                |
| `npm run e2e`    | Playwright end-to-end suite (needs `npx playwright install chromium` once) |
| `npm run lint`   | ESLint (strict type-checked config)                                        |
| `npm run format` | Prettier                                                                   |

CI (GitHub Actions) runs lint, format check, unit tests, build and the e2e suite on
every push. Merges to `main` also deploy the built app to GitHub Pages at
<https://jmargenberg.github.io/runsheet-solver/> (`.github/workflows/deploy.yml`).

## Architecture

- `src/domain/` — pure, React-free logic: CSV parsing, name-similarity matching,
  performer canonicalisation, balance arithmetic, adjacency/heat, scoring, the solver,
  constraints, analytics, history, export serialisation. This is where the tests are.
- `src/store/` — Zustand + Immer app state; every document edit is a pure
  `state -> state` transition recorded on an append-only timeline.
- `src/persistence/` — the only code that touches `localStorage`.
- `src/io/` — the only code that touches files, papaparse, WebCrypto and pdfmake.
- `src/ui/` — React components (view glue only).

Key invariant: the proximity heatmap and the solver's score read the same numbers from
`src/domain/adjacency.ts` — what the organiser sees as red is exactly what Shuffle
tries to reduce.

## The encrypted real example

`src/assets/real-example.enc.json` is the real (non-anonymised) August 2026 roster,
AES-256-GCM encrypted — safe to commit; the plaintext CSV is gitignored. Load it from
Import CSV → "Load real example…" with the password, which is **never committed**
(see AGENTS.md): tests read it from the `REAL_EXAMPLE_PASSWORD` env var / CI secret
and skip the decrypt test when unset. To re-encrypt with a new password:

```bash
node scripts/encrypt-example.mjs '<new password>'
```

## Decisions

Every non-obvious assumption or decision made during the build is logged with an ID in
[`DECISIONS.md`](./DECISIONS.md).
