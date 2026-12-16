# Scheduler study site: restructure and update plan (2026-11-24)

> **2026-12-03:** the site was updated to `main` at `86310aafb`; that delta update followed
> `docs_plan/UPDATE-2026-12-03.md`, which replaces the commit and export path named below.
>
> **2026-12-08:** the site, the deck and the event DAG exercise were updated to `main` at `8fa0cf517`,
> following `docs_plan/UPDATE-2026-12-08.md`.
>
> **2026-12-14:** the site, the deck and the exercise were updated to `main` at `b9654263d`, following
> `docs_plan/UPDATE-2026-12-14.md`.
>
> **2026-12-16:** the site, the deck and the exercise were updated to `main` at `067f83ae5`, following
> `docs_plan/UPDATE-2026-12-16.md`.

This is the shared brief for every agent working on the site in `presentations/scheduler_package/`.
Read all of it before you touch a file. Your own task message says which part is yours.

## 1. Why the site is being reworked

The site was drafted while its author was first learning the software. Three things are wrong with it now.

1. **It is stale.** The content was checked against volley `main` at `a468657f` (2026-11-05). `main` is now
   `0c91dfda0` (2026-11-24), 184 commits later. The largest changes:
   - `motion_planner` was renamed and restructured end to end. CHUGG is now `EventTrajectoryPlanner`
     (`event_trajectory_planner.*`), SIPP is `safe_interval_path_planning::AgvPlanner` (file
     `safe_interval_agv_planner.*`; there is no class named `SafeIntervalAgvPlanner`), `ContinuousState` is `GarageTimeline`,
     the three path searches are one `BestFirstSearch` plus tray path functions, the static filters are
     `TraversabilityMask` built by one builder, conflict-based search was deleted, and motion planning now
     reports why it failed (PRs #1071, #1076, #1083, #1085, #1097).
   - `planner_core` spells out its event and DAG names and returns `stdx::Result` from event application
     (PR #1056). `DiscreteGarageState::OnEvent` is gone; its handlers check before they mutate (PR #1079).
   - `scheduler` runs as an rclcppx component, requires the layout and motion-cost parameters, and gained
     behaviour: tray destinations kept clear of parked AGVs, the blocking-tray search is bounded, a ready
     tray move goes to the AGV under that tray, a retrieve is rejected if its tray could not leave the bay,
     tray moves are ordered by occupancy, every VRC access is ordered after the previous one, trays stay in
     bays that wait for a patron, "clean garage" on the planner side is "clear waypoints".
   - `cost_functions`: per-edge speed limits, restricted-edge multiplier, wheel-turn cost per transition,
     VRC gate open/close time in ride costs (PR #1080 and neighbours).
   - `central`: VRC state tracking, stale-VRC stop, gate safety, plans rejected when an AGV command does
     not start where the AGV will be, AGVs and trays carried with the VRC in the future state.
   - Layouts and scenarios were removed (sandbox combined layout, `move_each_node`).
2. **Content types are mixed.** One tab ("Background", 34k words) holds orientation, a glossary, class
   reference, a C++ primer, graph theory and call traces. The proposal tab (34k words) presents merged work
   as proposed. A reader cannot tell what to read and what to look up.
3. **Detail is uneven.** Too much: the Boost `adjacency_list` template walk-through, `PlanContext` field by
   field in prose, a per-job-type section for all eleven job types at full length, a 230-line ADG algorithm,
   a 7k-word naming catalogue, a 10k-word proposed tray module with CMake excerpts, call traces with
   file:line. Too little: Dispatch (1.7k words, ends in "To expand"), AGV assignment (1.2k words next to
   7k for tray assignment), validation, failure reporting, VRCs as one story, and how to run the scenario
   tests and the plan viewer.

## 2. Reader and purpose

**Reader:** a software engineer who knows C++ and ROS 2, is new to the scheduler, and will change its code.
**After reading the pipeline tabs they can:** say what each stage takes and produces, find the function that
implements a behaviour, predict the effect of a change, and run the tests that would catch a mistake.
**Not the reader:** someone who needs C++, Boost or graph theory taught from zero. Link out instead.

## 3. Principles (from Diátaxis and Google's technical-writing guidance)

- **One job per page.** Each tab is one of: *explanation* (read to understand), *reference* (look things
  up), *how-to* (get a task done). If a passage does a second job, move it to the tab that owns that job
  and link to it.
- **Explanation is bounded by a question.** Every `<h2>` in an explanation tab answers one "how" or "why"
  question a new engineer would ask. Say the answer in the first paragraph, then support it.
- **Reference describes; it does not teach.** Same pattern for every entry, tables over prose, neutral
  wording, mirrors the structure of the code or file it documents.
- **How-to assumes competence.** Numbered steps, real commands, expected result. No background beyond a link.
- **State scope on page one.** Each tab opens with the box described in section 6.
- **Delete what does not serve the scope.** Do not keep a passage because it was hard to write.

## 4. Target structure

Twelve tabs in five groups. `prefix` is for ids of *new* headings only; moved sections keep the ids they have.

| # | Tab | File | New-id prefix | Type | Target words |
|---|---|---|---|---|---|
| **Start here** | | | | | |
| 01 | Overview | `01-overview.html` | `ov` | explanation | 5k |
| **Concepts and data** | | | | | |
| 02 | Garage model | `02-garage-model.html` | `gm` | explanation | 8k |
| 03 | Layout file | `03-layout-file.html` | `ly` | reference | 6k |
| 04 | Plan call and data | `04-plan-call.html` | `pc` | explanation + reference tables | 11k |
| **The pipeline** | | | | | |
| 05 | Task planning | `05-task-planning.html` | `tp` | explanation | 13k |
| 06 | Motion planning | `06-motion-planning.html` | `mp` | explanation | 9k |
| 07 | Action graph | `07-action-graph.html` | `ag` | explanation | 5k |
| 08 | Dispatch | `08-dispatch.html` | `ds` | explanation | 5k |
| **Working on the code** | | | | | |
| 09 | Build, test and debug | `09-build-test-debug.html` | `dv` | how-to | 6k |
| 10 | Simulation | `10-simulation.html` | `sm` | how-to + explanation | 9k |
| **Change and background** | | | | | |
| 11 | Refactor | `11-refactor.html` | `pr` | status and decisions | 8k |
| 12 | Theory and design notes | `12-theory.html` | `th` | explanation (optional reading) | 12k |

Total target is about 97k words, down from 145k. Targets are guides, not limits: a tab may run 20% over
if every section earns its place.

### 4.1 Where each existing section goes (stage 1 moves them verbatim; stage 2 rewrites)

Ids are the `<h2>` ids in `site/src/content/`.

**01 Overview** ← from old 01: `bg-how-to-use-this-guide`, `bg-what-problem-does-this-software-solve`,
`bg-where-the-scheduler-runs-the-node-and-its-interfaces`, `bg-vocabulary`,
`bg-package-anatomy-files-and-classes`; from old 03: `bg-the-whole-journey-of-one-job`; from old 05:
`bg-known-limitations-and-reading-checkpoint`.

**02 Garage model** ← from old 01: `bg-the-physical-garage-and-its-coordinate-system`,
`bg-the-garage-model-in-code`, `bg-discretegaragestate-the-bridge-between-the-garage-and-the-planner`;
from old 02: `ly-agv-coordinate-system`, `ly-vertices-and-edges`, `ly-vrc-support-status`.

**03 Layout file** ← old 02 minus the three sections above.

**04 Plan call and data** ← from old 01: `bg-ros-messages-and-services`,
`bg-objects-ownership-and-lifetimes`, `bg-one-plan-call-step-by-step`,
`bg-the-base-schedule-reserved-assets-and-keep-out-filters`, `bg-event-types-and-polymorphism`,
`bg-directed-acyclic-graphs-then-scheduleeventdag`, `bg-schedulecontext-the-per-call-workspace`.

**05 Task planning** ← old 03 minus `bg-the-whole-journey-of-one-job`.

**06 Motion planning** ← old 04 minus `mp-solver-inputs-and-outputs`.

**07 Action graph** ← from old 05: `ad-why-a-timed-plan-is-not-enough`, `ad-the-adg-in-our-software`.

**08 Dispatch** ← old 06, all.

**09 Build, test and debug** ← from old 01: `bg-packages-build-system-and-dependencies`,
`bg-debugging-and-testing`, `bg-c-concepts-and-idioms-in-context`,
`bg-reading-the-c-code-a-call-trace-and-a-route-through-the-source`; old 08, all.

**10 Simulation** ← old 09, all.

**11 Refactor** ← old 07 minus `pr-evaluating-the-event-graph-strategy`.

**12 Theory and design notes** ← from old 05: `ad-graphs-and-orders`, `ad-from-a-timed-plan-to-an-adg`,
`ad-executing-an-adg`, `ad-beyond-the-basic-adg`, `ad-check-your-understanding`, `ad-references`,
`bg-faq-design-questions`; from old 04: `mp-solver-inputs-and-outputs`; from old 07:
`pr-evaluating-the-event-graph-strategy`.

### 4.2 What stage 2 does to each tab

**01 Overview.** The one tab everyone reads. Keep: what problem the scheduler solves, the pipeline in one
picture, the four representations of a plan, one job followed end to end (short: one paragraph and one
figure per stage, linking to the stage tab), the package map (which package owns what, by pipeline stage),
the node and its interfaces, the glossary. Replace "How to use this study pack" with a short reading guide
by goal ("I need to change tray assignment", "I need to debug a failed plan", "I need to add a job type").
Cut: how to read code snippets (fold what is still needed into one short convention note), acronym lists
that only repeat the glossary, the evidence paragraph (one line: checked against which commit).

**02 Garage model.** Explain the garage once: physical garage and frames, node / heading / pose / vertex,
asset types, then the four classes (`Layout`, `PoseGraph`, `GarageGraph`, `CollisionTable`) and
`DiscreteGarageState`. Merge the duplicate coordinate-frame and layout-to-graph material that arrived from
the layout tab; keep one account. Cut the Boost `adjacency_list` template walk-through to one paragraph
that says what the graph stores per vertex and edge, with an external link; keep "which structure answers
which question". Replace "VRC support across the pipeline" (stale) with a current section, "VRCs end to
end": floors, gates, the ride, and one row per stage saying what that stage does about VRCs on `main`,
linking to the stage tabs. `DiscreteGarageState` needs more than it has: what it holds, how events are
applied (check, then mutate; `stdx::Result`), who owns copies of it.

**03 Layout file.** Pure reference: one table per YAML block (key, type, meaning, read by, checked by the
parser?), then validation, then known issues. Concepts link to tab 02. Re-check every "issue found" against
`main` and drop the fixed ones (or mark them fixed with the PR number in one line). Move "Improvements"
that are proposals into a short list at the end; delete those that have landed. Check which layouts still
exist in `src/config/site_config/layouts/`.

**04 Plan call and data.** The data of one `Plan()` call. Order: the `Plan` service and its messages (what
goes in, what comes back; field tables as reference, not prose); the objects and who owns them;
`Plan()` step by step on `main` (this is the spine: one numbered list, each step naming its function and
linking to the stage tab); the base schedule and reservations; events (`ApplyTo`, check-then-mutate,
`stdx::Result`); the event DAG (`EventDag` and its current names: check `event_dag.hpp`); `PlanContext`.
Cut: graph theory (one sentence and a link to tab 12), the long polymorphism rationale, per-field prose
for `PlanContext` (make it a table with one line per field, grouped; keep the three maps that are easy to
misuse as short subsections with their figure). Add: how a failure travels back (job failure, motion
failure reasons, what the response carries).

**05 Task planning.** Stages 1 to 3. Job expansion is 11k words: keep the common shape of a job method and
the edge helpers in full, then give every job type the same compact template (purpose; events it emits, in
order; figure; what can fail; test file) of about 150 to 250 words each. Anything longer that is still
true and useful goes into a `<details class="deep-dive">` block. Tray assignment: update to `main` (bounded
search, arrangements that repeat, destinations clear of parked AGVs, occupancy ordering, retrieve putaway
check); keep the blocking-tray loop explanation, trim the line-by-line walk-throughs. AGV assignment: this
is under-explained; bring it to the level of tray assignment (cost matrix, matching, the idle AGV under a
tray, ordering AGV moves after blocking AGVs, path repair). Validation and redundant-edge removal: say what
is checked and what a failure looks like. Bays and rebalancing, VECS, VRC access order: current behaviour.
Describe `main` only; the SW2-1203 tray module is not on `main` and belongs to tab 11.

**06 Motion planning.** Rewrite against the renamed package. Order: where stage 4 sits; the interface
(`PlanMotions`, `planning_inputs.hpp`, what goes in and comes out); `EventTrajectoryPlanner` one event at a
time; `safe_interval_path_planning::AgvPlanner` and the safe-interval table; `GarageTimeline` and `Trajectory`; the cost
model (trapezoid timing, per-edge speed limits, restricted edges, wheel-turn cost, lift and VRC gate
times) with a parameter table checked against the code and launcher defaults; the static searches
(`BestFirstSearch`, tray path search, AGV arrangement under trays, `TraversabilityMask`); failure reasons.
Use the current names everywhere; give each old name once in a "renamed from" table. Conflict-based search
no longer exists in the code: remove it here (tab 12 keeps the theory). Cut "why a Trajectory is a std::set"
to a short note unless the code still makes that choice.

**07 Action graph.** Stage 5 as built: why a timed plan is not enough (short), two DAGs with two jobs, how
`BuildActionGraph` builds the action DAG on `main`, VRC commands and access order, what goes over the wire,
persistent planning (`base_schedule` and the split). Theory is in tab 12; link to it, do not repeat it.

**08 Dispatch.** Expand from outline to a real tab, from the scheduler's point of view: the components of
`central`; the job life cycle; the plan loop (when Dispatch plans, what it puts in a `PlanRequest`, the
future state); what Dispatch checks in the response and when it rejects a plan (including the new check
that AGV commands start where the AGV will be); executing the schedule and reporting completion; VRC
tracking, stale reports and gate safety; what all of this means for someone changing the scheduler. Remove
"To expand". Add figures where a sequence or state machine is easier to see than to read.

**09 Build, test and debug.** Task-oriented. Sections: build the planner packages; run the scheduler tests
(all, one binary, one test); the scenario-file tests (format, where they are, how to add one, how to
re-record one) and the plan viewer; what the tests cover, as a table by stage (no hand-counted totals);
debugging a failed or surprising plan (DAG printing, logs, failure reasons); a reading route through the
source by symbol (no file:line). Cut the C++ idioms section to the five or so idioms that are specific to
this codebase (`stdx::Expected`, `stdx::Result`, shared event pointers, and so on); drop generic C++.
The benchmark and parity material is proposal: keep a short "comparing behaviour before and after a
change" how-to and move the rest to a `<details>` or to tab 11 via the hand-off note.

**10 Simulation.** Already well shaped. Update to `main` (layouts and scenarios that were removed, launcher
parameter changes, bay state machine), keep the recipes, tighten the explanation sections, rename
"Checking the refactor with the simulator" to checking any scheduler change. Drop "Open questions" that
are answered; keep real ones.

**11 Refactor.** Rewrite as status and decisions, not as a proposal for work that has merged. Order: the
problem the epic addresses; what has landed (table: stage, ticket, PR, what changed, date); what is in
progress (SW2-1203 tray assignment module: read `tickets/SW2-482_scheduler_core_refactor/SW2-1203_tray_assignment/`);
what is proposed next and why; the invariants a refactor must keep; open decisions and risks that are still
open; future work (swappable motion planners, instrumentation). Sources: the folder
`tickets/SW2-482_scheduler_core_refactor/` in this notes repo (`README.md`, `PROMPT.md`, the status section
of `SW2-482_notes.md`, the sub-ticket folders) and `git -C ~/volley log`. The naming catalogue: check each
row against `main`; delete rows that are done, keep the rest as one table of remaining renames. The 10k-word
proposed tray and AGV module design: replace with a summary of the design that SW2-1203 actually follows,
and put anything still useful in `<details>`.

**12 Theory and design notes.** Optional reading, so each section says who should read it. Order: graphs,
partial orders and topological order; action dependency graphs from first principles (keep, but put the
230-line algorithm listing in `<details>`, pointing at `examples/adg/`); executing an ADG; MAPF, CBS and
prioritized planning versus what this scheduler solves (rewrite for the current names; say plainly that the
code has no CBS); evaluating the event-graph strategy; comparison with Open-RMF; references; review
questions. Remove duplicated introductions that arrived from three different tabs.

## 5. Level-of-detail rules

Three levels. Know which one a passage is.

- **L1, concept:** what it is and why it exists. Always kept. Usually has a figure.
- **L2, mechanism:** how it works, by named function and data structure, in steps. This is the body of the
  pipeline tabs.
- **L3, code detail:** line-by-line walk-throughs, every branch, every field. Keep L3 in the open only where
  the behaviour is surprising, is a known source of bugs, or is an invariant a change must keep. Otherwise
  put it in `<details class="deep-dive"><summary>Deep dive: …</summary> … </details>` if it is still
  correct and someone would look for it, or delete it.

Rules:

1. **Describe `main`, name the commit.** Each tab's opening box says "Checked against `main` at
   `0c91dfda0` (2026-11-24)". Pipeline tabs describe what is on `main` and nothing proposed; proposals go to
   tab 11.
2. **Verify, do not trust.** Every statement about code must be checked against the snapshot in section 7.
   The old text is a draft by a learner: where it disagrees with the code, the code wins. If you cannot
   verify a statement, cut it or mark it "not checked" and list it in your hand-off note.
3. **Cite by file and symbol, never by line number.** `tray_assignment.cpp`, `Scheduler::AssignTrays`.
4. **No hand-counted totals** (tests, files, lines) unless a figure script computes them.
5. **Use the code's current names.** Give an old name once, in a "renamed from" note, so that search finds it.
6. **Same template for like things** (job types, stages, YAML blocks, messages).
7. **Tables for field lists, prose for reasoning.** A code block shows a real declaration or a real call,
   trimmed; say which file it is from. Do not paraphrase code into pseudo-code that then drifts.
8. **No generic tutorials** on C++, Boost or graph theory in tabs 01 to 11. One sentence and a link.
9. **Under-explained topics get the L2 treatment**: purpose, inputs and outputs, algorithm in steps, what
   can fail, where the tests are.
10. **Keep a figure only if the text uses it.** A stale figure is fixed or removed (section 8).

## 6. Page pattern and writing style

Every tab starts with:

```html
<h1>NN — Title</h1>
<p><em>One or two sentences: what this tab explains and for whom.</em></p>
<blockquote class="scope">
  <p><strong>You will learn:</strong> …three or four outcomes…</p>
  <p><strong>Read first:</strong> …tabs or "nothing"…  <strong>Not covered here:</strong> …with links…</p>
  <p><strong>Checked against:</strong> <code>main</code> at <code>0c91dfda0</code> (2026-11-24).</p>
</blockquote>
```

Then the sections. Each `<h2>` opens with a one-paragraph answer. End each pipeline tab with a short
"What to remember" list and "Where the tests are".

Style: keep the voice of the existing text. Plain words, short sentences, active voice, the actor named.
Say the conclusion first. Define a term where it first appears (the glossary links it automatically).
British spelling, as now. No marketing words, no "simply" or "just", no rhetorical questions, no em-dash
asides where a full stop works. Do not write about the document's own history ("this section was moved",
"previously this said").

## 7. Sources of truth

- **Code on `main`:** exported to
  `/tmp/claude-1000/-home-jon-gonzales--claude-spares-spare-5sFYdN/92377189-494e-47a1-93f2-2696ac12f68b/scratchpad/volley-main/src/`
  (`planner/{scheduler,planner_core,motion_planner,cost_functions,task_planner,scheduler_advanced_tests}`,
  `common_ros`, `interfaces`, `central`, `sim`, `scenario`, `launcher`, `vis`, `vrc`, `common`,
  `config/site_config`). `MAIN_SHA` in that folder holds the commit. Read and grep this tree.
- **History:** `git -C ~/volley log a468657f..origin/main -- <path>` and `git -C ~/volley show <sha>` to
  learn what changed and why. **Read-only: never check out, commit, or change anything in `~/volley`.** Its
  working tree is on a feature branch, so do not read code from the working tree; use the export above or
  `git -C ~/volley show origin/main:<path>`.
- **Snapshots in `sources/repomix-*.xml`:** refreshed to `main` in stage 1. The site's hover cards
  (`site/src/data/definitions.yaml`) and some figures read them.
- **The author's notes** in `/home/jon-gonzales/repos/volley_notes/`: `tickets/` (one folder per ticket,
  including the refactor epic and the VRC, tray-assignment and AGV tickets), `subsystems/` (per-package
  notes, including `17-vrc.md`, `18-common_ros.md`, `20-cost_functions.md`, `21-planner_core.md`,
  `24-central.md`, `motion_planning/`, `sim/`), `research/`, `reviews/`. Good for intent and history. They can
  be stale too; the code wins. Read-only.

## 8. Mechanics every agent must follow

**Scope of changes.** Change files only under `presentations/scheduler_package/`. Do not commit, stash,
branch or otherwise change git state. Do not touch `deck/` or `md/`.

**File ownership in stage 2.** You own exactly one content file. Do not edit another tab's file. Shared
files and how to change them:

- `site/src/data/glossary.yaml`, `site/src/data/definitions.yaml`: you may change entries whose target is in
  your tab, with small `Edit` calls (never rewrite the file). Add entries for new terms; retarget entries
  whose section you renamed or removed; add old names as aliases of the new term.
- `scripts/diagrams/*.py`: you may edit the figure functions for figures your tab uses, and add figures in
  the module that already draws your tab's figures. If a figure is used by two tabs, the lower-numbered tab
  owns it. Register new figures in `registry.py` with a small `Edit`. Read `README.md` ("Figures") and
  `scripts/diagrams/build.py` first; build only your figures (`python3 scripts/diagrams/build.py <name
  prefixes>`). Every figure keeps a status badge.
- `site/src/data/docs.ts`: only your own entry's `summary` and `parts`.
- Everything else under `site/src/` (render pipeline, styles, scripts): do not edit; put requests in your
  hand-off note.

**Ids are permanent.** They are deep links and cross-reference targets. Keep the id of every section that
survives, even if its title changes or it moved. New headings get an id with your tab's prefix. Before you
delete or merge a section, search all of `site/src/content/` and `site/src/data/` for its id. If another
tab links to it, do not break the build: record the old id and the id that should replace it in your
hand-off note and leave an empty anchor (`<span id="old-id"></span>`) at the replacement location.

**Cross-references.** Use `<a class="ref" href="#id">` for numbered sections and figures (the build writes
the number and the tab name). Link to a tab with `href="#doc-<key>"`. Read `site/README.md` for the
conventions.

**Build check.** Stage 1 provides a check that is safe to run while other agents edit; its command is in
section 10. Run it before you finish. Fix every error that names your file. An error that names another
tab's file is not yours: ignore it and mention it in your hand-off note.

**Hand-off note.** Write `docs_plan/handoff/<NN>-<key>.md` when you finish, with these headings:
*Summary of changes* (what was cut, moved, added, in a few lines, with before and after word counts);
*Facts corrected* (old claim, what the code says, where); *Not verified* (statements you kept without
being able to check them); *Removed or replaced ids*; *Requests for other tabs* (content that belongs
elsewhere, links another tab should add); *Figures* (changed, added, removed, stale ones you could not
fix); *Site requests* (styles or features you needed).

## 9. Stages

1. **Foundation (one agent).** Refresh the snapshots, move sections into the twelve files without rewriting
   them, extend the site shell to twelve grouped tabs, add the scope-box and deep-dive styles, provide the
   concurrent-safe build check, leave the build green.
2. **Content (twelve agents in parallel, one per tab).** Rewrite the tab to section 4.2 and the rules in
   sections 5 and 6.
3. **Integration (one agent).** Resolve the hand-off notes, cross-tab links, glossary and definitions; full
   figure build with light theme; update `README.md`, `site/README.md` and the design-system page; decide
   with evidence what to do about `md/`; leave the full build and `npm run check` green.
4. **Review (three agents, four tabs each).** Independent fact check against the code and an editorial check
   against this plan; fix small errors, report large ones.

## 10. Tooling notes (filled in by stage 1)

### 10.1 The build check

Run it from `site/`, with your tab's key (or number, or file name):

```bash
cd presentations/scheduler_package/site
npm run verify -- task-planning      # same as: node scripts/verify.mjs 05
npm run verify                       # every tab; exit 1 on any problem
```

It renders all twelve tabs with the real pipeline (`src/lib/render.ts`) in one Node process, in about 5 s. It
reads the sources and `figures/` only: it writes nothing in the repository, does not touch `dist/`, and does not
run the figure sync, so any number of agents can run it at once. With a key, every tab is still rendered (links
into other tabs are checked against their current ids), but only your tab's problems decide the exit code.
Output:

```
verify: rendered 12 tabs in 4.2 s

== 05-task-planning.html [task-planning]: 2 problems
05-task-planning.html (2 problems)
  - link to missing id #bg-old-heading ("section 3.4")
  - math: KaTeX parse error: ...

== shared data files: 1 problem(s). Fix those that concern your tab (an id you removed or renamed).
src/data/glossary.yaml (1 problem)
  - "working_state" points at missing heading bg-every-job-sees-the-garage-through-working_state

== other tabs (not yours, ignore): 08-dispatch.html 1

verify: FAIL (task-planning: 2 problems)
```

- Fix every problem under your file. "other tabs" are another agent's half-finished work: ignore them, and
  mention them in your hand-off note only if they persist at the end.
- A duplicate id is reported in both files that hold it.
- "shared data files" are `glossary.yaml` and `definitions.yaml`. If an entry there points at an id you removed
  or renamed, fix that entry (small `Edit`, section 8) or leave the empty anchor section 8 describes.
- Problems checked: duplicate ids, headings or figures without an id, `<a class="ref">` to a missing id or an
  unnumbered heading, `#doc-<key>` links to an unknown tab, links to missing ids, missing figure files, figure
  `<img>` missing, KaTeX errors, "doc 03" in text, `parts` in `docs.ts` that start at a missing heading,
  glossary targets and `decl`s, and every `definitions.yaml` extract (snapshot file present, line prefix found).
- `npm run verify -- --full <key>` also runs the Astro build into a fresh directory under `/tmp` and checks the
  built page (`scripts/check-dist.mjs`: twelve panels, five group labels, unique ids, no dangling `#` links), then
  deletes it. It shares Astro's cache folder `site/.astro/` with other builds, so prefer the plain check while
  others are working. Do not run `npm run build` in stage 2: it rewrites `site/dist/` and `site/public/figures/`.
- `npm run build` fails with the same grouped list when anything is wrong; `npm run check` type-checks.
- Exit codes: 0 clean, 1 problems, 2 the check itself crashed (paste the stack trace into your hand-off note).

Figures: build only your own figures, `python3 scripts/diagrams/build.py <name prefixes>` (from
`presentations/scheduler_package/`). The full build without arguments currently fails at figure 39 (see 10.5).

### 10.2 New tab layout and file facts

- Content files: `site/src/content/01-overview.html` … `12-theory.html`. Each starts with a header comment
  (conventions and your tab's new-id prefix), the `<h1>`, a placeholder `<p><em>` intro and a placeholder scope
  box. Replace both placeholders with the real ones (section 6). Sections were moved verbatim by
  `docs_plan/tools/move_sections.py` (a record of the move; it cannot be re-run, the old files are gone).
- Material that sat before the first `<h2>` of an old file now sits right after the scope box of the new file
  that received most of that old file's sections: old 01 Background's intro and evidence boxes are in **04 Plan
  call**, old 02's in 03, old 03's in 05, old 04's in 06, old 05 Action graph's intro in **12 Theory**, old 06's
  in 08, old 07's (including the snippet-names table) in 11, old 08 Verification's in **09**, old 09's in 10.
  Cut or move it as your tab needs; it was written for the old tab.
- `site/src/data/docs.ts`: keys `overview`, `garage-model`, `layout-file`, `plan-call`, `task-planning`,
  `motion-planning`, `action-graph`, `dispatch`, `build-test-debug`, `simulation`, `refactor`, `theory`; each
  has `group`, `prefix`, `summary`. No tab has `parts` now (the old ones pointed at sections that moved). You
  may add `parts` to your own entry; the build reports a `first` id that does not exist.
- Tab links: `<a href="#doc-<key>">Tab name</a>`. The old keys `background`, `proposal` and `verification` were
  rewritten in the content (to `overview` / `garage-model` / `plan-call` by context, `refactor`, and
  `build-test-debug`); the link text now names the new tab, but the sentence around it may still describe the
  old tab. Do not use old keys in new text: `render.ts` rejects them. Readers' old bookmarks still work: the page
  redirects `#doc-background` to `#doc-overview`, `#doc-proposal` to `#doc-refactor` and `#doc-verification` to
  `#doc-build-test-debug` (`DOC_ALIASES` in `docs.ts`, applied in `app.js` with `history.replaceState`).
- Section numbers are computed per tab, so a moved section has a new number; `<a class="ref">` text is
  recomputed. But `class="ref bare"` refs leave out the tab name, and the sentence around them often names an
  old tab ("sections 6 and 11–13 there", meaning the Background tab): check every `ref bare` in your tab.
- Keyboard: `1`–`9` open tabs 01–09, `0` opens tab 10, `[` / `]` previous / next tab; `Ctrl K`, `⌘K`, `/` search.
- The tab bar is a second row of the top bar: five group labels, each over its tabs. It scrolls sideways below
  about 1240 px wide (numbers only below 960 px). Each tab ends with "Previous" and "Next" tab cards.

### 10.3 New CSS classes

**Scope box** (`blockquote.scope`): a quiet box with a "This tab" label, accent rule on the left, smaller text.
Use exactly the markup of section 6; one per tab, right after the `<p><em>` intro.

```html
<blockquote class="scope">
  <p><strong>You will learn:</strong> how tray assignment picks a tray and a parking spot; …</p>
  <p><strong>Read first:</strong> <a href="#doc-plan-call">Plan call and data</a>. <strong>Not covered here:</strong> motion timing (<a href="#doc-motion-planning">Motion planning</a>).</p>
  <p><strong>Checked against:</strong> <code>main</code> at <code>0c91dfda0</code> (2026-11-24).</p>
</blockquote>
```

**Deep dive** (`details.deep-dive`): collapsed by default, a chevron and a "Show / Hide" hint on the summary line.
It works inside `.prose` with any block content (paragraphs, lists, `<pre>`, tables, figures, `<h3>`/`<h4>`).

```html
<details class="deep-dive" id="tp-deep-dive-blocking-loop">
  <summary>Deep dive: the blocking-tray loop, branch by branch</summary>
  <p>…</p>
  <figure id="tp-fig-56_assign_destination"> … </figure>
</details>
```

- Summary text starts with "Deep dive:" (PLAN.md section 5). Keep the summary plain text plus inline `<code>`;
  it is not keyword-linked.
- Anything inside keeps working: headings inside are numbered and listed in the contents sidebar, refs to a
  heading or figure inside resolve. When a reader follows a link, a search result or a URL hash to an element
  inside a closed deep dive, the page opens every enclosing `<details>` first, then scrolls. The scroll spy
  ignores headings inside a closed deep dive.
- An id on the `<details>` itself is optional (use your prefix). Prefer not to put an `<h2>` inside one.
- Plain `<details>` without the class keeps the old generic style; use `deep-dive` for new material.

### 10.4 Snapshots and hover cards

- `sources/repomix-*.xml` are `main` at `0c91dfda0`; `sources/5675_pecos_combined.yaml` is the layout on `main`
  (one change: bay 7 now has `prioritization_value: 1`, so the bay order is `[7, 21]`, not `[21, 7]`).
  Regenerate with `docs_plan/tools/refresh_snapshots.sh <export>`; per-file policy in
  `docs_plan/SNAPSHOT_POLICY.md`.
- The motion-planner snapshot now holds `event_trajectory_planner`, `garage_timeline`,
  `safe_interval_agv_planner`, `safe_interval_path_planning`, `best_first_search`, `tray_path_search`,
  `agv_arrangement_under_trays`, `static_path_planning`, `traversability_mask`, `planning_inputs`,
  `collision_ids`, `interval`, `safe_interval_table`, `trajectory`.
- `definitions.yaml`: renamed symbols were retargeted, and each retargeted entry keeps the old spelling in
  `names` (`Chugg`, `ContinuousState`, `SippAgv`, `ScheduleEventDag`, …) so old text still gets a hover card
  showing the new declaration, titled "… (was …)". When your text uses the new names, the cards follow. List
  in the foundation hand-off note. `docs_plan/tools/check_definitions.py` checks every entry against the
  snapshots in a second.
- The proposed-code entries (`from: content`) now read `11-refactor.html`.

### 10.5 Figures that are stale because of renames

Grepped from the text of `figures/*.svg` for names that no longer exist on `main` (CHUGG/Chugg, SIPP/Sipp*,
ContinuousState, CBS/SolveCbs, SolveSequential, ScheduleContext, ScheduleEventDag, OnEvent, the static-filter,
search-environment and pathing names, `ExpandCleanGarageJob`, `sandbox_combined`, `move_each_node`, the old
commit `a468657f`). Listed under the first tab that uses the figure (that tab owns it). "CBS" in a theory
figure may be correct there.

- **01-overview.html**: `01_pipeline` (CHUGG, ContinuousState, SIPP); `11_uml_existing_core` (OnEvent, ScheduleEventDag); `96_code_by_stage` (CBS, CHUGG, SIPP, a468657f; also in 11-refactor.html)
- **02-garage-model.html**: `112_vrc_support_status` (Chugg, ContinuousState, SIPP, chugg, continuous_state); `52_collision_table` (BuildKeepOutFilters, BuildStaticObstacleFilter, GraphFilterProperties)
- **03-layout-file.html**: `105_layout_consumers` (BuildStaticObstacleFilter, CHUGG, SIPP, static_graph_filtering); `109_resource_windows` (BuildStaticObstacleFilter, CHUGG, OpenSpaceSearchEnvironment, SIPP); `114_vrc_ride` (Chugg, ContinuousState, SIPP, chugg)
- **04-plan-call.html**: `116_base_schedule_reservation` (BuildKeepOutFilters, CHUGG, GraphFilterProperties); `117_apply_call_chain` (OnEvent, ScheduleEventDag); `122_closing_a_node` (BuildStaticObstacleFilter, CHUGG, GraphFilterProperties, static_graph_filtering); `21_runtime_objects` (ScheduleEventDag); `22_plan_control_flow` (BuildKeepOutFilters, CHUGG); `53_topological_ordering` (ScheduleEventDag); `61_schedule_context_anatomy` (BuildKeepOutFilters, GraphFilterProperties, ScheduleEventDag); `63_event_dag_classes` (CHUGG, ScheduleEventDag); `64_event_dag_storage` (CHUGG, ScheduleEventDag); `65_event_dag_operations` (ScheduleEventDag); `68_topological_priority` (ScheduleEventDag); `69_scheduled_jobs` (CHUGG, ScheduleEventDag)
- **05-task-planning.html**: `24_job_recipes` (ExpandCleanGarageJob); `27_tray_assignment_flow` (SingleSourceSearch); `46_job_clean_garage` (ExpandCleanGarageJob, FindAgvUnderTrayAssignment); `49_job_bay_transition` (BuildStaticObstacleFilter); `50_job_charge_payload` (OpenSpaceSearchEnvironment); `55_assign_tray_id_empty` (BuildStaticObstacleFilter, EmptyTraySearchEnvironment, SingleSourceSearch)
- **06-motion-planning.html**: `100_uml_chugg_classes` (CBS, CHUGG, Chugg, ComputeAllPairsShortestPathCosts, ContinuousState, GraphFilterProperties, SIPP, ScheduleEventDag, SippAgv, SippEnvironment, SolveCbs, SolveSequential, chugg, continuous_state, static_graph_filtering); `101_uml_sipp_classes` (CBS, CHUGG, GraphFilterProperties, IntervalSet, SIPP, SingleSourceSearch, SippAgv, SippEnvironment, SippState, garage_graph_pathing, path_search); `102_uml_timeline_data` (CHUGG, ContinuousState, continuous_state); `103_seq_plan_motions` (BuildStaticObstacleFilter, CHUGG, Chugg, ComputeAllPairsShortestPathCosts, ContinuousState, IntervalSet, SIPP, SingleSourceSearch, SippAgv, SippEnvironment, SippState, SolveSequential, chugg, garage_graph_pathing); `104_trajectory_storage` (CHUGG, CoalesceTrajectory, SippAgv, chugg); `113_motion_planner_deployment` (BlockingTraySearchEnvironment, BuildKeepOutFilters, BuildStaticObstacleFilter, CHUGG, Chugg, ComputeAllPairsShortestPathCosts, ContinuousState, FindAgvUnderTrayAssignment, ScheduleEventDag, SingleSourceSearch, SippAgv, SippEnvironment, SolveSequential, agv_hiding_search, blocking_tray_search, garage_graph_pathing, path_search, static_graph_filtering); `140_search_toolbox` (BlockingTraySearchEnvironment, BuildStaticObstacleFilter, CHUGG, ConvertPosePathToTrajectory, EmptyTraySearchEnvironment, ExpandCleanGarageJob, FindAgvUnderTrayAssignment, GraphFilterProperties, OpenSpaceSearchEnvironment, SingleSourceSearch, path_search); `141_single_source_search` (SingleSourceSearch, path_search); `142_static_filter` (BuildStaticObstacleFilter, GraphFilterProperties, static_graph_filtering); `143_blocking_tray_search` (BlockingTraySearchEnvironment, EmptyTraySearchEnvironment, OpenSpaceSearchEnvironment, blocking_tray_search); `144_hide_agvs` (BuildStaticObstacleFilter, ExpandCleanGarageJob, FindAgvUnderTrayAssignment, OnEvent, SingleSourceSearch, agv_hiding_search); `145_uml_search_environments` (BlockingTraySearchEnvironment, EmptyTraySearchEnvironment, FindAgvUnderTrayAssignment, GraphFilterProperties, OpenSpaceSearchEnvironment, SIPP, SingleSourceSearch, SippAgv, SippEnvironment, SippState, agv_hiding_search, blocking_tray_search, garage_graph_pathing, path_search, static_graph_filtering); `146_uml_static_filters` (BuildKeepOutFilters, BuildStaticObstacleFilter, CHUGG, Chugg, GraphFilterProperties, SippEnvironment, static_graph_filtering); `147_state_and_cost` (BlockingTraySearchEnvironment, CHUGG, FindAgvUnderTrayAssignment, SingleSourceSearch, SippAgv, SippEnvironment, SippState); `72_chugg_io` (CHUGG, Chugg, ComputeAllPairsShortestPathCosts, ContinuousState, SIPP, SolveSequential, chugg); `91_planning_pipeline` (CBS, CHUGG, Chugg, ContinuousState, SIPP, ScheduleEventDag, SolveSequential, chugg); `92_continuous_state` (ContinuousState); `93_chugg_sequential` (ContinuousState, SIPP, SippAgv, SolveSequential, chugg); `94_trapezoid_runs` (ConvertPosePathToTrajectory, SIPP, TimeAtDistance); `97_prioritized_planning` (CHUGG, ContinuousState, SIPP, SolveSequential)
- **07-action-graph.html**: `126_action_dag_construction` (CHUGG); `32_motions_to_actions` (CHUGG, Chugg, ContinuousState, SolveSequential); `87_adg_in_scheduler` (CHUGG)
- **08-dispatch.html**: `124_plan_call_sequence` (CHUGG)
- **09-build-test-debug.html**: `39_call_trace_assignment` (BlockingTraySearchEnvironment, ScheduleEventDag, SingleSourceSearch, path_search); `39_call_trace_plan` (BuildKeepOutFilters, CHUGG, Chugg, ComputeAllPairsShortestPathCosts, ContinuousState, SolveSequential, a468657f, chugg, garage_graph_pathing, static_graph_filtering)
- **10-simulation.html**: `132_sim_sites` (sandbox_combined); `133_sim_pecos_setups` (sandbox_combined); `137_sim_scenario_families` (move_each_node, sandbox_combined)
- **11-refactor.html**: `02_target_architecture` (ScheduleEventDag); `09_sequence_tray` (ScheduleEventDag); `59_tray_tree_before` (ScheduleEventDag, a468657f); `60_tray_tree_after` (ScheduleEventDag); `82_naming_today` (BlockingTraySearchEnvironment, Chugg, ContinuousState, SippAgv, a468657f); `95_module_layout` (CHUGG, ContinuousState, SIPP); `99_motion_solver_interface` (CHUGG, Chugg, SIPP, SippAgv, SolveSequential)
- **12-theory.html**: `125_event_dag_edge_kinds` (CHUGG); `98_cbs_example` (CBS, CHUGG, SIPP, SolveCbs, SolveSequential)

Also stale or broken, not found by the grep:

- `39_call_trace_plan` and `39_call_trace_assignment` (`fig_trace.py`, tab 09) **no longer build**: they look up
  functions by their old names in the snapshot (`ScheduleEventDag::GetEventsInTopologicalOrder`, …). So
  `python3 scripts/diagrams/build.py` with no arguments stops there (building named prefixes works). Tab 09
  decides: rewrite them by symbol without file:line (section 4.2) or delete the figures and their registry
  entries.
- Figures computed from the snapshot were rebuilt from `main`: 34 (coupling matrix; columns now
  `tray_path_search`, `BuildTraversabilityMask(s)` and `FindKeepOutMask`), 35 (test map), 37 and 38 (job
  methods; `ExpandClearWaypointsJob` replaces `ExpandCleanGarageJob`), 133 (Pecos setups; the third panel is
  now `5675_pecos_combined`, its subtitle text still says sandbox_combined).
- `fig_layout.py` describes the Pecos bays as having no `prioritization_value` (order `[21, 7]`); see 10.4.
- The `doc` argument of `@figure(...)` in the figure modules names old file names (`01-software-background.html`,
  …). Nothing reads it; leave it or fix it for your own figures.
- `figures/viewer.html` was not rebuilt (it is rebuilt only by a full figure build); `viewer.py` now reads the
  twelve new files.

### 10.6 Other things a content agent must know

- Renames on `main` you will meet everywhere: CHUGG → `PlanEventTrajectories` / `EventTrajectoryPlanner`
  (`event_trajectory_planner.*`), SIPP's `SippAgv` → `safe_interval_path_planning::AgvPlanner`
  (`safe_interval_agv_planner.*`), `ContinuousState` → `GarageTimeline`, `SingleSourceSearch` →
  `BestFirstSearch`, the blocking/open-space/empty-tray search environments → `tray_path_search::FindPath`,
  `FindPathToOpenSpace`, `FindNearestEmptyTray`, `FindAgvUnderTrayAssignment` → `FindAgvArrangementUnderTrays`,
  `GraphFilterProperties` and the static filter builders → `TraversabilityMask`, `BuildTraversabilityMask(s)`,
  `BuildKeepOutMasks`, `ScheduleEventDag` → `EventDag`, `ExpandCleanGarageJob` → `ExpandClearWaypointsJob`
  (the job type on the message is still `TYPE_CLEAN_GARAGE`), `5675_pecos_sandbox_combined` →
  `5675_pecos_combined`. Removed: conflict-based search, `CoalesceTrajectory`, `IntervalSet` (now
  `SubtractInterval` on a sorted vector), `MotionHasher`, `TimeAtDistance`, `ComputeEdgeMarginalDurations`,
  `DiscreteGarageState::OnEvent`. Check each against the export; this list is not a substitute.
- Glossary entries were not changed in stage 1. Their targets all still exist (the ids did not change), but
  terms like CHUGG and `ContinuousState` need new names and aliases: the tab that owns the target changes them.
- The hover-card lookup in `render.ts` limits some definitions to sections by id prefix (`only_prefix: "pr-"`
  for proposed code, `"ad-"` for the ADG example). Moved sections kept their ids, so this still works.
- Do not edit `render.ts`, `app.js`, `site.css`, `index.astro`, `docs.ts` (except your summary and parts) or the
  tools in `docs_plan/tools/`; put requests in your hand-off note.
