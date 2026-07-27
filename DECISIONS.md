# Decisions & Assumptions Log

Running log of assumptions and design decisions made during the autonomous build.
Each entry has a stable ID so feedback can reference it ("change D-FONTS to X").
User-confirmed decisions are marked ✅; my own calls are marked 🤖.

---

## D-STATE ✅ — Zustand + Immer

State management is Zustand with Immer for immutable `state -> state` transitions, plus a
thin custom localStorage adapter (selective persistence: documents, starred snapshots and
settings persist; the working history timeline is ephemeral per spec §7.4).

## D-DND ✅ — dnd-kit

Drag-and-drop via @dnd-kit (core/sortable): accessible, keyboard-capable, reliable to
drive from Playwright.

## D-PDF ✅ — pdfmake

Client-side PDF generation with pdfmake producing a real downloadable file that
reproduces the school's printed running order.

## D-BASE ✅ — Vite base './'

`base: './'` so the built SPA works from any static host or subpath with no
reconfiguration.

## D-FONTS 🤖 — Self-hosted fonts via @fontsource

The design prototype loads Cormorant Garamond + Mulish from Google Fonts. The spec (§1)
says "no network calls of any kind", so fonts are bundled locally via
`@fontsource/cormorant-garamond` and `@fontsource/mulish` (woff2, imported in main.tsx).
Same faces as design 3a, zero runtime network dependency.

## D-REACT18 🤖 — React 18.3 (not 19)

Chose React 18.3 for maximum ecosystem compatibility (dnd-kit, testing-library) since
nothing in the spec needs React 19 features. Trivial to upgrade later.

## D-CSV 🤖 — papaparse only as tokeniser

papaparse handles RFC-4180 edge cases (quoting, embedded commas/newlines) at the I/O
edge. Orientation auto-detection, class extraction and performer canonicalisation are
pure functions in `src/domain/csv.ts` with no papaparse dependency, so they stay
trivially unit-testable.

## D-SIMILARITY 🤖 — Hand-rolled Damerau–Levenshtein + phonetic key

Near-duplicate detection is dependency-free: Damerau–Levenshtein distance (catches
transpositions like Tahlia/Tahila) plus a Soundex-style phonetic key (catches dropped
letters like Chloe/Choe), tuned against the four §4.1 fixture pairs.

## D-LAYOUT 🤖 — Stacked show sections (per design 3a)

Spec §6.1 permits four columns or stacked sections. Design 3a stacks EARLY above LATE
with SET 1/SET 2 inside each and a 300px right rail (cue sheet / act panel). Following 3a.

## D-RNG 🤖 — Seeded mulberry32 PRNG

The solver uses a small pure seeded PRNG (mulberry32). Passing a seed reproduces a run
exactly; omitting it seeds from Date.now() so repeated Shuffle presses explore different
regions (spec §5 determinism requirement).

## D-CHARTS 🤖 — Hand-rolled SVG/CSS charts

No chart library. The gap histogram and supporting analytics are small hand-rolled
SVG/CSS components matching the 3a aesthetic ("plain, elegant, printable, not a
dashboard" — spec §6.4/§10).

## D-NAME ✅ — UI brand is "RunSheet Solver"

The visible product name is **RunSheet Solver** (top bar, page title, welcome copy).
Code/package identifiers keep the original `run-sheet` naming — no refactor.

## D-SEED ✅ — First run seeds the anonymised example

A brand-new user (empty localStorage) gets a ready-made document, "Example Showcase
(anonymised)", built from the bundled anonymised August 2026 roster with the four
planted name-variant pairs pre-merged. A `runsheet.seeded` flag prevents re-seeding
after the user deletes their documents. The canonical asset lives at
`src/assets/example-runsheet.csv`; a unit test asserts it stays byte-identical to the
tracked fixture in `docs/reference/`.

## D-EXAMPLE-DOWNLOAD ✅ — Import dialog offers the example CSV

The import dialog has a "Download example CSV" action that saves the anonymised
example, so users can copy the expected format for their own rosters.

## D-ENCRYPT ✅ — Encrypted real example in the bundle

The real (non-anonymised) August 2026 roster ships inside the static bundle as an
AES-256-GCM ciphertext (PBKDF2-SHA-256, 310k iterations) at
`src/assets/real-example.enc.json` — safe to commit; the plaintext CSV stays
gitignored. The import dialog has "Load real example…" which asks for the password,
decrypts in-browser via WebCrypto, and feeds the roster through the normal import
flow (including the genuine four-name merge review). Wrong password = clean error
(GCM auth failure). Re-encrypt with a new password any time:
`node scripts/encrypt-example.mjs '<password>'`. The password itself is **never**
committed — not even in tests: e2e reads `REAL_EXAMPLE_PASSWORD` from the
environment (CI: repository secret) and skips the decrypt test when unset. See
AGENTS.md → "Secrets & private data". (History note: an early version committed
the password in an e2e spec; the repo history was rewritten in July 2026 to purge
it and the matching ciphertext generations.)

## D-TOUR ✅ — Guided tour for new users

A lightweight hand-rolled tour (no dependency): sequential steps highlighting real UI
elements with a tooltip card, shown once to new users (flag `runsheet.tourDone`),
skippable, and re-runnable from the UI. Built in the polish chunk once all of its
target elements exist.

## D-SOLVER-SYNC 🤖 — Synchronous solver with convergence early-stop

Shuffle runs synchronously on the main thread. With 24–28 acts a full solve
converges in well under a second, so no Web Worker is needed; a stall limit
(4000 non-improving iterations) ends the search early, and the Settings
time-box remains the hard cap. The button shows a "Shuffling…" state while it
runs. Revisit with a Worker only if class counts grow far beyond spec.

## D-PDF-FONTS 🤖 — PDF uses pdfmake's built-in Roboto

The exported PDF reproduces the _structure_ of the school's printed running
order (per-show pages, header block, SET 1/2, casts, curtain call) using
pdfmake's bundled Roboto. Embedding Cormorant/Mulish would add ~500KB of vfs
font data for a document whose printed original is plain; revisit if branded
print output is wanted.

## D-CSVTAG 🤖 — Round-trip bucket tags in CSV headers

Exported CSVs mark each class's bucket in its header — "Burlesque Boas
[Early Set 1]" — so export→import reconstructs the exact arrangement (§9.2).
The parser strips the tag from the class name; untagged CSVs fall back to the
default balanced distribution. Human-readable and Excel-safe.

## D-SHOWLOCK ✅ — "Lock shows" is a first-class document switch

Maison sells tickets against the announced act→show split before the running order is
final. "Lock shows" is one document-level switch (`RunDocument.showsLocked`): every
act stays in the show it is currently in; running order and set placement within each
show stay completely free. Deliberately NOT surfaced as per-act rules (James's
direction: high-level organiser concepts in the UI, even when machinery could be
reused). The solver restricts an act's candidate slots and swaps to its home show;
cross-show drags are **hard-blocked** (bounce back — unlike balance breaking, which
warns but allows; James chose blocking here).

## D-DRAGPREVIEW 🤖 — DragOverlay + transient preview arrangement

Dragging uses the dnd-kit multi-container pattern: a DragOverlay copy follows the
cursor for the whole drag, while a transient preview arrangement (pure `moveAct` on
`onDragOver`) lets cards part to make room in the target set live. The preview
commits as ONE history entry on drop; a drop on nothing or on a blocked target
discards the preview entirely (true bounce-back — never commit the drag path's
intermediate positions).

## D-NODE20 🤖 — Node 20 toolchain

Local Node is v20.19; CI pins Node 20. Vite 6 / Vitest 3 / ESLint 9 flat config /
typescript-eslint 8.

## D-SHOWMODE ✅ — Per-document single-show / two-show mode

Maison's feedback: some events run one show, not the early+late double. The mode is
stored per document (`RunDocument.showMode: 'both' | 'single'`, default `'both'`,
defaulted on load like `showsLocked` — and in `loadStars`, which raw snapshots
previously bypassed) so an in-progress two-show runsheet is never affected. Switching
to single warns, then merges the late show into the early one — per set, late acts
appended after early acts, order kept — clears `showsLocked` and strips per-act
`mustBeInShow` rules (meaningless with one show; `sameShowAs` stays, trivially
satisfied), all as ONE undoable history entry. Switching back needs no confirmation:
the late sections just reappear empty. Single mode drops every show label in the UI
and PDF (plain "Set 1"/"Set 2", plain door times — never "early"/"late"); the solver
sizes the late buckets to 0. CSV export keeps `[Early Set N]` tags (the machine
round-trip format); import into a single-mode doc re-merges any late-tagged classes.
Restoring a starred snapshot restores its mode too — mode travels with the snapshot.

Follow-up (same feature): **single is the default** for new documents, and the
first-run seeded example contains only the early show's half of the anonymised
sample (12 classes, 6/6 across the sets; the full 24-class CSV stays available via
the import dialog — D-SEED unchanged). Rationale from Maison: the act→show
allocation is always fixed weeks before the running order can usefully be worked
on (students pull out in the final weeks), so day-to-day planning is one show at a
time. e2e specs written against the 24-act two-show reference layout restore it
explicitly via `e2e/twoShows.ts` (`gotoTwoShowReference`).
