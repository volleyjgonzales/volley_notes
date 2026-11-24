# Stage 2 hand-off: 11 Refactor

Done on 2026-11-24 against `main` at `0c91dfda0` (export in the session scratchpad) and, for work in progress,
branch `origin/jmg/SW2-1203/tray-assignment-module` at `d5cbb4eb7` (read with `git show`, nothing checked out).
`npm run verify -- refactor`: no problems in `11-refactor.html` or the shared data files.

## Summary of changes

Rewritten from a proposal into status and decisions. **30,557 → 9,212 words** (content text, comments excluded;
target 8k, within the 20% allowance).

- **Cut:** the old intro and snippet-names table; "the pipeline the refactor works on", "where the two
  algorithms sit today", "what the two algorithms touch" (prose), "current versus target responsibilities"
  (the stage tabs describe `main`); the module-layout options (decided); the target architecture and the
  proposed solver classes (`Input` with the event DAG, `TrayFill`/`DagEdit` edit log, `Pass`,
  `ApplyTrayAssignment`: superseded by the design review of 2026-10-22 and by SW2-1203); the 10k-word proposed
  tray and AGV module layout with source trees, CMake excerpts and signatures; "Naming and the ROS boundary"
  (translation header, internal types; now the second half of SW2-1172, summarised in one subsection);
  "Next actions"; the motion-solver "where the pieces live" and "solvers that support less" subsections; the
  naming catalogue's done rows (about 60 of 157), its per-message detail and the struct-refactor proposals
  (kept only as rows).
- **New:** what the epic is for (one page, with the complexity table re-labelled by status); the plan as a
  ticket table with status; "what has landed" (table of the nine epic PRs plus one paragraph per ticket on how
  it differs from the proposal) and a list of the behaviour fixes merged alongside; "in progress: SW2-1203"
  (design as the plan and the branch hold it, with a deep dive of the real declarations from the branch);
  "proposed next" with status per item (SW2-484, SW2-1353, SW2-1204, SW2-1205, SW2-1172 second half,
  SW2-487, ordered plan and problem formulation, swappable motion planners, instrumentation); invariants
  rewritten for `main`; open decisions; risks still live; remaining renames as one catalogue in four
  package tables.
- **Status chips:** every item is labelled landed / in progress / proposed / dropped with
  `<span class="tier tier-b|c|a|k">` (the cost-tier chip style; see Site requests).
- **Judgement calls:**
  - Epic membership. In the epic: SW2-1126 (#1007), SW2-1135 (#1018), SW2-1170 (#1056), SW2-1172 first half
    (#1074), SW2-1249 to SW2-1252 and SW2-1171 (#1071, #1076, #1083, #1085, #1097; the SW2-125x tickets have
    parent SW2-482 in the notes). Listed as "fixes merged alongside", not epic: SW2-905 #1036, SW2-1220 #1066,
    SW2-1215 #1061, SW2-1199 #1065, SW2-1121 #1075, SW2-1274 #1077, SW2-1337 #1095, SW2-1284 #1084.
    SW2-1211 #1079 (check before mutating) is mentioned as a follow-up of SW2-1170 filed outside the epic, as
    the notes say. SW2-1191 #1043 (viewer step review) is mentioned under the baseline.
  - "Remaining renames as one table": kept as one catalogue in **four package tables** under h3 headings,
    because four catalogue ids (`nm-schedulecontext`, `nm-garagegraph`, `nm-jobs-plans-and-schedules`,
    `nm-how-to-read-this-list`) and `nm-rule-maps` are targets of `class="ref"` links from tabs 02, 03, 04 and
    07, and a ref must point at a numbered heading. The naming rules stay as ten one- or two-line `h4`s for the
    same reason.
  - Stage J (stage packages) marked dropped "for now"; the notes record the author keeping the three-section
    folder layout and no package plan.
  - Merge dates are the merge commits' committer dates (`git log --format=%cd`); #1071 shows 2026-11-16 there,
    the notes say 2026-11-17.

## Facts corrected

| Old claim | What is true | Where |
|---|---|---|
| Part of the proposal done: only stage A and stage 2; "today" means after #1018 | Nine epic PRs merged through #1097 (2026-11-23) | whole tab |
| Tray solver input = read-only `Input{initial_state, event_dag}`, returns an edit log replayed by `ApplyTrayAssignment` | Design review of 2026-10-22 replaced it with plain-data steps and an adapter; SW2-484's ticket text says so | `pr-why-return-a-result-and-how-it-is-applied` |
| Module namespace `volley::task_planning::tray_assignment`, shared `core/` folder and `volley::scheduler_core`; `GarageServices` with const pointers passed per call | Branch: `volley::scheduler::task_planning::tray_assignment`; `GarageServices` in `volley::scheduler`, const references, owned by `Scheduler` as `services_` (copy and move deleted); no `core/` folder | `pr-the-new-pieces-and-how-they-fit-together` |
| `planner_core` renames later (stage I) with `[[deprecated]]` aliases; `ApplyTo` still returns `BoolStringPair` | Done in #1056 without aliases; `OnEvent` removed; no `BoolStringPair` in planner packages (still in `central`, `common_ros/collision_geometry.hpp`, garage safety checker) | `pr-errors-…`, glossary |
| Motion planner out of scope; CBS solver on `SippAgv` as stage M3 | Five motion-planner PRs landed; CBS deleted in #1071; `PlanEventTrajectories` already returns `stdx::Expected<GarageTimeline>` | `pr-what-has-landed`, `pr-swappable-motion-planners`, figure 99 |
| Keep-out map `keep_out_filter_by_footprint`, `FindKeepOutFilter`, `BuildKeepOutFilters` | `PlanContext::keep_out_masks`, `FindKeepOutMask`, `BuildKeepOutMasks` | `pr-base-schedule-reservation` |
| Naming rows "planned" for `Motion::action_id`, `kMagicPredecessorCost`, `GetEdgeDurations`, `AgvMove::discrete_change_`, `ScheduleEventDag`, `SetDest` | Done on `main` (`MotionTags::event_id`, `kStepCost`, `ComputeEdgeDurations`, `state_change_`/`GetStateChange`, `EventDag`, `SetDestination`); rows deleted | remaining renames |
| `TrayMove::dest_` renamed with its accessors | Accessors renamed; the member is still `dest_` (row kept) | `nm-planner-core` |
| Budget: Dispatch calls the planner every 850 ms (kept, now with its source) | `kPlannerPeriod = 850ms` in `central/include/central/central_timing.hpp` | `pr-future-performance` |

## Not verified

- SW2-1203 statements come from `plan.md`, `pr_description.md`, `skills_review.md` and the branch headers; the
  branch was not built or tested here. The 2026-11-24 review items ("not started") may have moved since.
- Jira statuses (SW2-484, 1204, 1205, 1353, 487 "To Do"/"blocked") are as the notes record them; Jira was not read.
- PR #1018's bug-fix list and #1056's "about 500 call sites" are from the PR texts, not re-checked in code.
- The SW2-1203 sweep example (`275_sunrise_b`, a tray rotating at one stall sweeps a tray two stalls away) is
  paraphrased from the PR text.

## Removed or replaced ids

No removed id is linked from another tab or a data file (checked with grep over `site/src/content` and
`site/src/data`). Kept ids that other tabs link to, on new or retitled headings: `pr-ticket-and-scope`,
`pr-is-task-planning-too-complex`, `pr-staged-plan`, `pr-where-the-code-will-live`,
`pr-errors-stdxexpected-instead-of-boolstringpair`, `pr-the-new-pieces-and-how-they-fit-together` (now the
SW2-1203 design), `pr-why-return-a-result-and-how-it-is-applied` (now an h4 under SW2-484),
`pr-key-invariants-to-maintain`, `pr-decisions-to-resolve-in-review`, `pr-base-schedule-reservation`,
`pr-risks-that-must-not-be-silently-fixed` (risks 2 and 3 keep their numbers), `pr-swappable-motion-planners`,
`pr-the-motion-solver-interface` and `pr-motion-decisions` (h4s inside a deep dive), `pr-future-performance`,
`nm-proposed-future-work-naming`, `nm-how-to-read-this-list`, `nm-naming-rules`, `nm-rule-*`,
`nm-schedulecontext` (now "The scheduler"), `nm-planner-core`, `nm-garagegraph` (now "common_ros: the garage
model"), `nm-jobs-plans-and-schedules` (now "ROS interfaces").

Removed (no inbound links): `pr-the-pipeline-the-refactor-works-on`, `pr-where-the-two-algorithms-sit-today`,
`pr-what-the-two-algorithms-touch`, `pr-why-the-default-solver-needs-graph-and-collision-services`,
`pr-current-versus-target-responsibilities`, `pr-module-layout-folders-or-packages`, `pr-stage-names`,
`pr-option-1-…`, `pr-option-2-…`, `pr-comparison`, `pr-recommendation-folders-now-packages-when-proven`,
`pr-target-architecture`, `pr-classes-and-call-sequence`, `pr-proposed-layout-and-api*`, `pr-source-tree`,
`pr-before-and-after-the-tray-call-tree`, `pr-free-function-signatures-and-the-plan-call-site`, `pr-tray-names`,
`pr-agv-*` (8), `pr-naming-and-the-ros-boundary`, `pr-what-is-renamed-and-what-is-translated`,
`pr-the-translation-header`, `pr-internal-types-instead-of-messages`, `pr-renames-in-scheduler`,
`pr-renames-in-planner-core`, `pr-what-waits-for-common-ros-and-the-interfaces`, `pr-next-actions`,
`pr-why-motion-planning-is-harder-to-swap`, `pr-where-the-motion-pieces-live`, `pr-solvers-that-support-less`,
`pr-motion-staged-plan`, `pr-perf-layers`, `pr-perf-evaluation`, and `nm-*` sections other than those kept
(scheduler-package, scheduler-members, pipeline-stage-names, motion-planner-names, common-ros,
posegraph-and-layout, collisiontable, discretegaragestate-and-asset-ids, ros-interfaces, ids-and-integer-widths,
garage-model-messages, state-and-event-messages, command-messages, struct-refactors and its six h4s,
keep-as-is, decisions-for-review, rollout, the-headline-renames). Figure ids removed: see Figures.

## Requests for other tabs

- **04 Plan call** (`#pr-why-return-a-result-and-how-it-is-applied`, `#pr-the-new-pieces-and-how-they-fit-together`,
  `#pr-errors-…`, `#pr-base-schedule-reservation`, `#nm-schedulecontext`, `#nm-rule-maps`): the targets exist,
  but the sentences around them describe the old proposal (an edit log, `ApplyTrayAssignment`, "refactor
  proposal sections 6.1 and 6.5", `ApplyTo` returning `BoolStringPair`, `FindKeepOutFilter`). Rephrase to: the
  SW2-1203 module returns plain data and `EmitMoveChain`/`CommitRootMove` write the DAG; SW2-484 will apply a
  solver's result through an adapter.
- **05 Task planning** (`#pr-the-new-pieces…`, `#pr-why-return-a-result…`, risks 2 and 3): same as above; the risk
  numbers are unchanged.
- **09 Build, test and debug** (`#pr-key-invariants-to-maintain`, `#pr-why-return-a-result…`): "invariant 9 …
  `Solve` changes nothing, the stage's apply step is the only writer" no longer matches. Invariant numbers now:
  8 = creation order is behaviour, 9 = never remove from the DAG, 11 = a module does not reach back. The
  benchmark and parity material it moves out can come here as a short subsection under `#pr-benchmarks`.
- **06 Motion planning** (`#pr-swappable-motion-planners`, `#pr-the-motion-solver-interface`,
  `#pr-motion-decisions`): targets kept; the "Trajectory as a std::set" decision was dropped from this tab.
- **12 Theory** (`#pr-is-task-planning-too-complex` as `ref bare` "section 2.2 there": it is now section 1.1);
  `#pr-swappable-motion-planners` is section 5.8, no longer 15.
- **01 Overview** (`#pr-where-the-code-will-live`): kept, now about the `task_planning/` layout, not line counts.
  Figure `96_code_by_stage` (owned by 01) is no longer used here.
- **08 Dispatch** (`#pr-base-schedule-reservation`): kept; the time-bounded reservation idea is there.
- **03 Layout file** (`#nm-how-to-read-this-list`): kept, now titled "Tiers".

## Figures

- **Changed:** `60_tray_tree_after` (`fig_proposal.py`) redrawn as the SW2-1203 module on the branch (six headers,
  `GarageServices`, `scheduler_utils`, `EmitMoveChain`/`CommitRootMove`), badge "IN PROGRESS · ON A BRANCH, NOT
  ON MAIN". `99_motion_solver_interface`: CHUGG / `SolveSequential` / `SippAgv` / `CbsSolver` labels replaced by
  the event trajectory planner and a "CBS was deleted in PR #1071" note; `doc` field set to `11-refactor.html`.
  Both rebuilt (dark and light).
- **Kept as is:** `34_coupling_matrix` (computed from the `main` snapshot), `03_garage_xy` (schematic).
- **No longer used by any tab** (functions and SVGs left in place for stage 3 to delete or keep):
  `02_target_architecture`, `08_uml_solver`, `09_sequence_tray` (`fig_flow.py`, `fig_uml.py`),
  `58_tray_dataflow`, `59_tray_tree_before`, `83_naming_boundary`, `95_module_layout` (`fig_proposal.py`),
  `82_naming_today` (`fig_naming.py`). All showed the superseded proposal or names that no longer exist.
- `fig_proposal.py` adds the badge key `in-progress` to `components.BADGES` with `setdefault` at import, because
  `components.py` is shared; stage 3 may move it into `BADGES` proper.

## Shared data files

- `definitions.yaml`: removed the ten proposed-code entries whose code blocks are gone (`Input`, `TrayFill`,
  `DagEdit`, `Result`, `Solver`, `DefaultSolver`, `AssetId`, `ScheduledJob`, `Pose`, `BayStateChange`); retitled
  `GarageServices` to the branch version; replaced the "detail search types" entry with the branch types
  (`TrayChoice`, `PlannedTrayMove`, `TrayParkingPlan`, `ParkingRequest`, `RootTrayPath`), all `only_prefix: "pr-"`.
  Note `PlannedTrayMove` also exists on `main` (in `scheduler.hpp`, different fields); the `pr-` prefix keeps the
  branch card inside this tab.
- `glossary.yaml`: `BoolStringPair` and `stdx::Expected` definitions updated; "Proposed tray solver" split into
  "tray_assignment module" (→ `pr-the-new-pieces-and-how-they-fit-together`) and "Proposed tray solver"
  (→ `pr-tray-solver-interface`).

## Site requests

- A status chip style (`.status-landed`, `.status-in-progress`, `.status-proposed`, `.status-dropped`) instead of
  reusing the cost-tier chips (`.tier-b/c/a/k`) for status. If added, replace the classes in this file; the
  header comment lists the mapping.
- Optional: a legend line for the status chips in the scope box style, if other tabs start labelling proposals.
