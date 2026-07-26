# Agent guide — RunSheet Solver

Conventions for AI coding agents (and humans) working in this repository.

## 🔐 Secrets & private data — the hard rules

This is a **public repository**. Its history was rewritten once (July 2026) to purge
committed passwords. Do not make that necessary again.

1. **Never commit a secret — anywhere, in any form.** Not in source, not in tests,
   not in fixtures, not in comments, not in commit messages. Git history is forever
   on a public repo; "I'll rotate it later" does not undo exposure, because old
   ciphertext + old password remain readable in history together.
2. **The real-example unlock password lives only in the environment.**
   - Locally: `REAL_EXAMPLE_PASSWORD=… npm run e2e`
   - CI: the `REAL_EXAMPLE_PASSWORD` repository secret (already wired into
     `ci.yml`/`deploy.yml`). Tests that need it must `test.skip` when it is absent
     — see `e2e/first-run.spec.ts` for the pattern.
3. **Real student names never enter git.** The raw roster CSV/PDF are gitignored;
   only the anonymised example (`src/assets/example-runsheet.csv`,
   `docs/reference/*.anon.csv`) and the AES-256-GCM ciphertext
   (`src/assets/real-example.enc.json`) may be committed. If the password ever
   leaks, rotate it **and** re-encrypt (`node scripts/encrypt-example.mjs '<pw>'`) —
   and treat the leaked-generation ciphertext as burned if both touched the repo.
4. **Pre-commit check:** before committing, run
   `git diff --cached | grep -iE 'password|secret|token|api[_-]?key'` and account
   for every hit. If you wrote a literal that unlocks anything, stop.

## Working in this repo

- Read `DECISIONS.md` first — every non-obvious choice has an ID there; add an
  entry (with ID) whenever you make a new assumption or decision.
- Domain logic is pure and lives in `src/domain/` — no React, no I/O. Side effects
  live only in `src/persistence/` and `src/io/`. Keep it that way.
- UI features are presented as high-level organiser concepts (e.g. the single
  "Lock shows" switch), even when low-level machinery could be reused. Don't leak
  implementation primitives into the UI.
- Every change lands with tests: `npm run lint && npm run typecheck && npm test &&
  npm run e2e` must be green before pushing. CI enforces the same; merges to
  `main` auto-deploy to GitHub Pages.
- `qa/` is an untracked adversarial-QA workspace (`qa/findings.md` holds open
  findings with runnable probes). Lift its probes into real tests when fixing a
  finding.
