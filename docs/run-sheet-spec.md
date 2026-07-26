# Run Sheet — Showcase Running Order Planner
## Requirements & Technical Specification

*Draft 1 — for handoff to Claude Code (implementation) and Claude Design (visual iteration).*

---

## 1. Purpose

A single-page web app that helps the organiser of an end-of-term burlesque school showcase decide the **order of classes (acts)** across two ticketed shows, so that students performing in multiple classes have enough time between appearances to change costume.

The organiser has no control over *who is in which class* — students self-enrol at the start of term. The only lever available is the **arrangement of acts**. The app therefore has exactly one job: make that arrangement problem tractable, both automatically (a solver) and manually (drag-and-drop with clear visual feedback).

### Non-goals
- No backend, no server, no accounts, no multi-user collaboration, no network calls of any kind.
- Not a ticketing, roster-management, or enrolment tool.
- The solver does **not** need to find an optimal solution. It needs to find a good one quickly, and then get out of the way so a human can make judgement calls.

---

## 2. Domain model & event structure

One showcase happens on a single day at a single venue and consists of:

| Container | Notes |
|---|---|
| **Early show** | e.g. 5:00pm doors, 5:30–6:45pm |
| — Set 1 | |
| — Intermission | ~15–20 min |
| — Set 2 | |
| **Gap between shows** | ~30 min |
| **Late show** | e.g. 7:30pm doors, 8:00–9:15pm |
| — Set 1 | |
| — Intermission | ~15–20 min |
| — Set 2 | |

There is a single call time for all students (~2pm) and one tech run covering both shows (~2:30–5pm), before the early show. **Times are display/print metadata only** — they never affect scheduling logic, and must be freely editable for the PDF export.

This yields exactly **four ordered buckets**: `EARLY/SET1`, `EARLY/SET2`, `LATE/SET1`, `LATE/SET2`. An arrangement is an assignment of every act to one bucket, plus an order within that bucket.

### Terminology (used consistently throughout)

Aligned with the school's own printed running order.

| Term | Meaning |
|---|---|
| **Show** | Early show or late show — separately ticketed. |
| **Set** | The two halves of a show, Set 1 and Set 2, divided by the intermission. |
| **Act** | A single class's performance — the unit that gets ordered and moved. (One class = one act.) |
| **Bucket** | One of the four `SHOW/SET` slots an act can live in. |
| **Slot / position** | An act's index within its set. |

"Act" is used for the performing unit rather than "class" from here on where the performance (not the enrolment group) is meant; "set" replaces the earlier, overloaded use of "act" for the halves of a show.

### Scale (design to these numbers)
- **22–28 classes** total across both shows.
- Up to ~14 students per class; most classes are full.
- ~230–320 unique performers; ~300–400 enrolment slots.
- Distribution of enrolments per performer: the large majority are in 1 class; many in 2; a substantial number in 3; occasionally an individual is in 5, 6, or 7.

The heavy multi-class performers are the entire difficulty of the problem. Everything in the solver and the UI should be oriented around them.

---

## 3. Constraint hierarchy

This ordering matters and should be reflected in both the solver's weighting and how the UI reports problems.

### Tier 1 — Balance (near-absolute; overrides everything else)

Act counts must be as even as possible.

- Let `N` = total number of acts. The two shows must contain `ceil(N/2)` and `floor(N/2)` acts.
- Within a show containing `S` acts, its two sets must contain `ceil(S/2)` and `floor(S/2)`.
- Either show may take the larger half; either set may take the larger half. The solver may choose, and the organiser may override manually.

Worked example, `N = 25`: shows split 13/12. The 13-act show splits its sets 7/6. The 12-act show splits 6/6. Valid bucket sizes: `{7,6,6,6}`.

**Rationale (non-negotiable):** both shows are sold at the same price, and most audience members attend to see one friend perform. A show padded with extra acts is both unfair on ticket buyers and a worse experience.

Implementation note: the solver should treat balance as a *structural invariant* — compute the legal bucket sizes up front and only ever explore arrangements that satisfy them, rather than penalising imbalance in the score. Manual drag-and-drop should warn loudly (and visibly mark the buckets) if the organiser breaks balance, but should not hard-block it.

### Tier 2 — No performer in two consecutive performances

A performer must have at least a one-act gap between appearances so they can change.

**Adjacency is defined only within a single set.** Two of a performer's acts are adjacent iff they are in the same show, the same set, and consecutive positions. An intermission or the gap between shows both count as a sufficient break — so the last act of Early Set 1 and the first act of Early Set 2 is *not* a conflict.

This is a hard constraint in intent, but **may be unsatisfiable** when enough students enrol in many classes. That is acceptable and expected. The app must degrade gracefully: report residual conflicts clearly rather than failing or refusing to produce an arrangement.

### Tier 3 — Class-level constraints (organiser-defined, with priority)

The organiser can attach constraints to any individual class. Each constraint carries a priority: **Critical / Medium / Low**.

| Constraint type | Parameters | Example use |
|---|---|---|
| Must be in show | Early \| Late | Teacher unavailable until evening |
| Must be in set | Set 1 \| Set 2 | |
| Prefer opening | — | This act works best as a show opener |
| Prefer closing | — | This act is the natural finale |
| Same show as | another class | Two thematically paired classes |
| Not same set as | another class | Two similar acts shouldn't sit in one set |
| Not adjacent to | another class | Avoid tonal whiplash / avoid back-to-back similarity |

*Critical* constraints are treated as hard by the solver (subject to Tier 1 remaining inviolable). *Medium* and *Low* are heavily and lightly weighted respectively.

### Tier 4 — Soft optimisation goals

1. **Keep each performer within a single show.** Weighted per performer (see §4.2). Rationale: they can invite friends to one show, friends buy one ticket, and the performer doesn't sit through two full shows.
2. **Spread a performer's appearances evenly** within a show, maximising changeover time beyond the bare minimum.
3. **Respect changeover difficulty** — a one-act gap is not enough for an elaborate costume (see §4.3).

---

## 4. Performers

### 4.1 Identity is a first-class record

Performers must be **canonical entities with stable IDs**, not strings repeated in class rosters. A performer holds a display name, a set of merged aliases, their enrolments, and their settings.

This is not optional polish. Real source data contains name variants that would silently hide conflicts from any automated checker. From the August 2026 running order alone:

- `Tahlia Crossley` / `Tahila Crossley`
- `Kaitlind Pita` / `Katlind Pita`
- `Alysia Partridge` / `Alysia Patridge`
- `Chloe Green` / `Choe Green`

If these are treated as eight people rather than four, the app will confidently report a clean schedule that in reality has four people making impossible changes. Use these as test fixtures.

### 4.2 Single-show preference (per performer)

Each performer has a setting controlling how hard the solver tries to keep all their appearances in one show: **High / Medium / None**.

The logic here inverts with class count — the more classes someone is in, the *less* you want to force them into one show, because they are precisely the person who needs the breathing room of both shows. Forcing a five-class performer into one show will distort the entire arrangement around them.

Defaults, applied automatically on import based on enrolment count, and configurable in Settings:

| Classes | Default preference |
|---|---|
| 1 | (moot — no effect) |
| 2 | **High** |
| 3 | **Medium** |
| 4+ | **None** |

Thresholds live in Settings and persist to localStorage. Per-performer overrides are always available and survive re-solving. Auto-defaults apply only as a starting value at import time and must not silently overwrite a manual override.

### 4.3 Changeover difficulty (optional, per enrolment)

Optionally, the organiser can mark a specific *(performer, class)* pairing as a **heavy change** — an elaborate costume that needs more than one act's worth of time.

- Default for every enrolment is *normal*. A blank CSV import must work with no marking required.
- A heavy change raises that performer's desired minimum gap from 1 act to 2, as a strongly-weighted soft constraint rather than a Tier 2 hard one.
- It also intensifies that performer's colour in the proximity heatmap.

This costs almost nothing in the data model (the per-enrolment record already exists) and makes both the solver and the visualisation meaningfully smarter.

---

## 5. The solver ("Shuffle")

### Approach

1. **Fix the structure.** Compute legal bucket sizes from Tier 1. Place all locked classes (§7.3) and honour Critical class constraints.
2. **Seed from the most-constrained performers first.** Sort performers by enrolment count descending, weighted by heavy-change flags. Place their classes first, spread across buckets to maximise their gaps. This mirrors how a human solves it, and avoids the failure mode where a naive shuffle satisfies balance and then strands one person with an unfixable back-to-back.
3. **Fill remaining classes** into the leftover positions.
4. **Improve** by local search — pairwise swaps and single-class moves that preserve bucket sizes — accepting improvements to the score. Time-box the search (default ~2–4 seconds, configurable) and keep the best arrangement found.

Determinism: accept an optional seed so a run can be reproduced. Multiple presses of Shuffle should explore different regions, not return the same answer.

### Score

A single weighted sum, lower is better. All weights live in Settings.

```
score =
    W_CONSECUTIVE   × (count of adjacent same-performer pairs)
  + W_HEAVY_TIGHT   × (heavy-change appearances with gap < 2)
  + W_SPACING       × Σ_performers spacingPenalty(performer)
  + W_TWO_SHOW      × Σ_performers (showSplitPenalty × performerWeight)
  + W_CRIT/MED/LOW  × (violated class constraints, by priority)
```

- `spacingPenalty` rewards even distribution of a performer's appearances across their show's timeline. Treat a set boundary as worth a configurable number of slots (default 2) for spacing purposes only — it is a sufficient break, but a short one.
- `performerWeight` derives from their High/Medium/None single-show setting.

**Key property:** this score and the proximity heatmap are the same number viewed two ways. What the organiser sees as red is exactly what the solver is trying to reduce, so manual and automatic edits speak the same language. Preserve this — don't let the visualisation and the objective function drift apart.

### Reporting

After every solve (and after every manual edit), show a live score breakdown: number of hard conflicts remaining, constraint violations by priority, and count of performers split across shows. The organiser needs to see the trade-offs they're making, because they will frequently choose to accept a conflict the solver was trying to avoid.

---

## 6. Views & interaction

### 6.1 Running order board (primary view)

Four columns or stacked sections for the four buckets, each an ordered list of act cards. An act card shows its class name, its performer count, its lock state, a constraint indicator, and its heat.

- **Drag and drop** to reorder within a bucket and move between buckets.
- Bucket headers show current count against the legal target, turning warning-coloured when balance breaks.
- Selecting an act opens a panel with its roster, its constraints, and its lock.
- Selecting a performer highlights every act they appear in, across all four buckets.

### 6.2 Highlight modes

Mutually exclusive display modes over the same board:

**a) Proximity heatmap** — the default and most important view. Colours performers (and aggregates up to a class-level heat) by how tight their tightest changeover is:
- Neutral: single-class performers, or performers with comfortable gaps.
- Escalating gradient: gap of 3 → 2 → 1.
- Maximum alarm: adjacent (zero gap), or a heavy change with a gap of 1.

**b) Multi-show performers** — highlights every performer appearing in both shows. Each such performer gets their **own distinct colour**, not a shared one, so the organiser can visually track a specific individual across the board while rearranging.

Accessibility: never rely on colour alone. Pair heat with a numeric badge or glyph.

### 6.3 Conflicts panel

A persistent list of every current problem, sorted by severity, each entry clickable to focus the relevant classes on the board. Includes hard conflicts, heavy-change tightness, violated class constraints, and split-show performers whose preference is High.

### 6.4 Analytics / distribution view

Alongside the per-performer heatmap, an aggregate view that summarises the *whole* arrangement at a glance, so the organiser can judge overall quality rather than hunting card by card. Updates live with every edit.

**Changeover-gap histogram (primary).** For every performer with two or more acts, take their *tightest* gap (smallest number of positions between any two of their appearances, counting a set boundary and a show boundary as sufficient breaks). Bin these and plot counts:

- gap 0 (adjacent — hard conflict)
- gap 1
- gap 2
- gap 3+

A healthy arrangement has an empty gap-0 bar and as few performers as possible in gap-1. This is the single most useful summary of Tier 2 health.

**Supporting charts (organiser-facing, use judgement on exact form):**
- **Single-show adherence** — of performers whose single-show preference is High (and separately Medium), what fraction actually sit within one show. Bar or donut.
- **Show/set load** — act counts and performer-headcounts per bucket, making Tier 1 balance and audience load visible.
- **Class-constraint satisfaction** — how many organiser-defined constraints are met vs violated, grouped by Critical / Medium / Low.
- **Heavy-change health** — count of heavy-change appearances currently sitting at a gap below 2.

Charts should be plain, elegant, and printable, matching the app aesthetic (§10) rather than looking like a dashboard. They double as a before/after when comparing a manual tweak against a fresh Shuffle.

---

## 7. Data & persistence

### 7.1 Storage

Everything in `localStorage`. No IndexedDB requirement unless size demands it — but budget for it: ~28 classes × ~14 performers, plus history, is small, though starred snapshots accumulate. Handle quota-exceeded errors gracefully with a clear message.

### 7.2 Documents

A simple flat file system. No enforced "showcase contains drafts" hierarchy — that's the over-complication to avoid.

- A **document** is one running order, with a name.
- Create, rename, **duplicate**, delete.
- Duplicating is how you branch: got a good early show and want to try a radically different late show? Duplicate and diverge.
- One document open and editable at a time. Comparing two is done by opening them in turn (or, optionally, a read-only side-by-side — nice-to-have, not required).

### 7.3 Locks

Any class can be **locked** into its current position. Locked classes are immovable by the solver, so the organiser can pin down what's working and keep pressing Shuffle to explore the rest.

- **Nothing is locked by default.** Locking is a deliberate act.
- Locking is visually obvious on the card.

### 7.4 History

Within a session, an **append-only** timeline of states. It only ever grows; it never rewinds.

- Undo/redo steps along the timeline.
- Restoring an earlier revision **pushes a new entry** meaning "state is now equal to that earlier one." It does not truncate the stack. Nothing gets clobbered — you can always walk forward again to the work you did after. An append-only timeline, not a branching tree.
- From any point, **star** the current state, with an optional label. Starred snapshots appear in a list and can be restored instantly.
- **Persistence:** the full working timeline is ephemeral and resets when the browser session ends. Only starred snapshots survive. The working timeline is scratch; the flags you deliberately planted are durable.

---

## 8. Import

CSV, drag-and-drop or file picker.

Support **both orientations**, auto-detected with a manual override toggle:
- **Column-oriented:** header row contains class names; each column below lists that class's students.
- **Row-oriented:** each row begins with a class name, followed by that class's students.

On import:
- Build canonical performers, merging exact-duplicate names automatically.
- **Run a similarity check** and surface a review step listing near-duplicate name pairs (edit distance plus phonetic matching; catch transpositions and dropped letters — `Tahlia`/`Tahila`, `Chloe`/`Choe`). For each pair the organiser chooses *merge* or *keep separate*. Decisions persist to the document so re-import doesn't re-ask.
- This review must also be reachable later from the UI, not only at import — the organiser may notice something after the fact, and a missed merge means a hidden conflict.
- Default arrangement = **the order the classes appear in the CSV**, distributed across buckets. Nothing locked.
- Apply the §4.2 default single-show preferences by enrolment count.

---

## 9. Export

### 9.1 PDF

Should closely reproduce the school's existing printed running order (see the reference document): per-show pages, header block with date, venue, call time, tech run times, doors and show times, then `SET 1` / `SET 2` with each class name followed by its full cast list, and `CURTAIN CALL – EVERYONE ON STAGE` at the end.

All surrounding text must be **editable** — header, footer, venue, date, times, standing notes like "TWO SHOWS – One set of call times for all students". Store these on the document.

Client-side generation only.

### 9.2 CSV

Round-trippable: same format as import, with classes emitted **in final running order** and bucket/act membership included. Exporting then re-importing should reconstruct the arrangement.

---

## 10. Technical architecture

### Platform
- **Single-page app, zero backend.** All logic runs in the browser; all state in `localStorage`. Deployable as static files (e.g. GitHub Pages) with no build-time secrets or server.
- **React + TypeScript.** Strict TypeScript (`strict: true`). No class components; hooks throughout.
- **Bundler:** Vite, for fast iteration and trivial static output. Base path configurable for project-pages hosting.

### Programming style
- **Functional style throughout, minimising imperative and mutable code.** Pure functions for all domain logic — import parsing, similarity matching, constraint evaluation, scoring, the solver, export serialisation. Domain logic must be free of React and of I/O so it is trivially unit-testable in isolation.
- **Immutable state.** Use an immutability library (Immer, or Immutable.js if a persistent-structure fit is clear) so that the append-only history model (§7.4) falls out naturally — each edit is a pure `state -> state` transition, and history is just the sequence of resulting states.
- Model the domain explicitly with discriminated unions and branded IDs (e.g. `PerformerId`, `ActId`) rather than bare strings, so the compiler enforces performer-identity-as-entity (§4.1).
- Side effects (localStorage reads/writes, file I/O, PDF generation) isolated at the edges behind thin adapters.

### Testing
- **Unit tests** on all pure domain logic, with the §13 fixtures as first-class cases: the name-variant merges, the three late-show adjacencies, and balance arithmetic across N = 22–28. Aim for high coverage on `domain/`, not on view glue.
- **Property-based tests** where they pay off — e.g. "the solver never returns an arrangement that violates Tier 1 bucket sizes" and "restoring a revision never shortens the history stack" — using fast-check.
- **End-to-end tests** (Playwright) driving real user flows autonomously: import a CSV, resolve a similarity prompt, drag an act between sets, press Shuffle, assert the gap-0 histogram bar and the reported conflict count, export CSV and re-import to confirm the arrangement round-trips. These let the coding agent verify its own work without a human in the loop.
- Everything runnable via a single `npm test` (unit + integration) and `npm run e2e`, headless, in CI on GitHub Actions so each change is checked automatically.

### Maintainability for autonomous iteration
The primary consumer of this code is a coding agent, not a human reader. Favour small pure modules, explicit types, and fast deterministic tests over cleverness, so the agent can change one thing, run the suite, and trust the result.

## 11. Naming & visual direction

Name: **Run Sheet** — the standard show-business term for the ordered list of everything that happens in a performance. Simple, generic, and immediately meaningful to anyone in the industry.

The app is generic in name but has one real user: a burlesque school. It should not look like it was made by developers. No Bootstrap, no Material, no default component-library fingerprints.

Direction:
- Elegant, light, flowing. Generous whitespace. Soft edges, subtle depth, no heavy borders or boxy chrome.
- Warm off-white / blush paper ground rather than clinical white or dark grey.
- A display serif for headings and class names, paired with a clean humanist sans for controls and dense lists.
- **Reserve red and its neighbours for the heatmap.** Keep the base palette in plum, ink, dusty gold, or deep teal so that alarm colours read unambiguously. This is the one hard rule the aesthetic has to bend to.
- The tension to solve: it must be genuinely pretty *and* legible under a dense grid of 28 classes and 300 names. Prioritise clarity where they conflict — density handled with restraint and hierarchy rather than by shrinking everything.

---

## 12. Suggested build order

1. Data model, localStorage layer, document CRUD.
2. CSV import with name-similarity review.
3. Running order board with drag-and-drop and balance enforcement.
4. Conflict detection and the proximity heatmap (these validate the whole premise).
5. Score function and conflicts panel.
6. Solver.
7. Class constraints and locks.
8. Settings.
9. PDF and CSV export.
10. History, starring, and multi-document polish.

History and the document system are lowest priority by intent — but if the state layer makes append-only history cheap to build early, do it early rather than retrofitting it.

---

## 13. Test fixtures from the reference document

The August 2026 running order (12 classes per show, two sets of six) is a useful regression case:

- **Early show:** no performer appears in back-to-back acts — a clean Tier 2 pass.
- **Late show:** three adjacencies the app must flag —
  - Sienna Curnow: *Dirty Jazz* → *Fan Dance Open*
  - Nicole Mesic: *Comic Strippers* → *Femme Fatale Flow*
  - Jaz Morice: *Boudoir Burlesque* → *Hot But Lazy*
- The four name variants in §4.1 must be caught by the similarity check.
- Several performers appear in both shows (e.g. Kayla Hartland, Olivia Fall, Aleksandra Ingham) — good exercise for the multi-show highlight mode.
