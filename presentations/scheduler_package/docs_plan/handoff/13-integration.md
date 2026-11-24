# Stage 3 hand-off: integration

Done on 2026-11-24 against `main` at `0c91dfda0` (export in the session scratchpad, `MAIN_SHA` in it). At the end:
`npm run verify` OK (all tabs), `npm run verify -- --full` OK (12 panels, 5 group labels, 604 unique ids),
`npm run check` 0 errors / 0 warnings / 0 hints, `npm run build` and `npm run check-dist` OK,
`python3 scripts/diagrams/build.py` (full) exits 0 with no overlap warnings, `docs_plan/tools/check_definitions.py`
0 problems. Nothing committed; no git state changed; `deck/` untouched.

## What I changed, per tab

Integration edits only; no tab was rewritten.

**All tabs.**
- No `class="ref bare"` links were left from stage 1 (the stage-2 agents had replaced them). Instead I found 30 refs
  whose link text was not "section N" / "Figure N" ("Task planning", "Graphs and orders", "the references", ...).
  `render.ts` keeps the first word of a ref's text and appends the number, so these rendered as "Task 3 in Task
  planning", "Graphs 2", "Persistent 7 in Action graph". Fixed every one (04, 05, 07, 10, 12), and added a build check
  for it (see Site).
- Where a sentence already names the target tab ("in the Dispatch tab (section 4 in Dispatch)"), the ref is now
  `bare`, so the tab name is not said twice (01, 04, 07; new links below follow the same rule).
- Removed the seven empty anchor spans; nothing links to them any more: `bg-where-the-code-is` (01),
  `bg-graph-theory-in-one-paragraph`, `bg-why-apply-is-structured-this-way`, `bg-the-four-groups`,
  `bg-the-three-helper-methods` (04), `bg-does-a-dag-and-its-topological-order-force-one-command-at-a-time`,
  `bg-fig-54_partial_order_parallel` (12).
- Checked every "the … tab" phrase in the built page: all name a current tab and describe what that tab now holds.
  No "Background", "Verification", "Issue and proposal", "Part I–IV" or "doc NN" wording is left. Every tab has the
  `<p><em>` intro, one `blockquote.scope` and the "Checked against `main` at `0c91dfda0`" line; no placeholder or
  "stage 2" text remains.
- Old-name sweep (CHUGG, SIPP, `SippAgv`, `ContinuousState`, `ScheduleContext`, `ScheduleEventDag`, `SolveCbs`,
  `SolveSequential`, `DoTrayAssignments`, `DoAgvAssignments`, `SanityCheckEvents`, `OnEvent`, "study pack has eight
  tabs", "three documents"): every remaining mention is a "renamed from" note (01 glossary, 04, 06 `mp-renamed-from`,
  07), a history statement in 11 (landed-PR table, complexity table), theory or a citation in 12 (SIPP paper), or the
  `OnEvent` methods that still exist on `GarageSafetyChecker` / `ExecutionGarageState` (02).

**01 Overview.** Three refs made `bare` (reading guide). The `/central/transition_bay_to_insert` sentence now says
Dispatch accepts that request only in manual mode (`Dispatch::CanAcceptManualJob`, checked in `dispatch.cpp`) and
links `ds-the-scheduler-calls-back`. Empty anchor `bg-where-the-code-is` removed.

**02 Garage model.** "`SafeIntervalAgvPlanner` drives the AGV…" (a class that does not exist) → "The safe-interval
AGV planner (`safe_interval_path_planning::AgvPlanner`)". VRC ride cost: "code defaults … gates 3 s each" → the
values in `launcher/params/params.yaml` (0.254 m/s, 0.2 m/s², gates 5 s each), noting that the `MotionCostParams`
initialisers say 3 s but the parameters are required (see Disagreements).

**03 Layout file.** No change needed (no inbound sentence described an old state; its own links resolve).

**04 Plan call and data.**
- `Plan()` step list: "stage 2a / 2b / 3" → stage 2 (tray assignment), stage 3 (AGV assignment), and "end of stage 3"
  for the put-away check, the reduction and `ValidateEventSequence` (see Disagreements).
- New links: the hierarchy rationale → new `th-why-events-are-a-class-hierarchy` (12); parameter values →
  `bg-timing-parameters-and-the-cost-model`; motion failure reasons → `mp-failure-reasons`; the `ApplyEvent` handlers →
  `gm-how-events-change-the-state` (was the whole `DiscreteGarageState` section); after the fail-all prefix table, a
  sentence linking `tp-what-a-failure-looks-like` and `dv-read-the-failure`; in the response section,
  `ds-what-dispatch-does-with-the-response` and `ds-what-dispatch-assumes`; step 13 → `ad-how-the-action-dag-is-built`.
- Four refs in the "where edges come from" table and two in prose had tab names as link text; fixed. "Theory tab" →
  "Theory and design notes tab". Four empty anchors removed.

**05 Task planning.** Five refs with tab names as link text fixed. The paragraph on the two side effects of job
expansion now says Dispatch accepts the bay transition only in manual mode and links `ds-the-scheduler-calls-back`.

**06 Motion planning.** No change needed (the "Dispatch is outside the snapshots" sentence was already gone; strafe
0.4 m/s already right).

**07 Action graph.** Refs fixed (Type 1 / Type 2 now "sections 3.2 and 3.3", bare). Links added: Dispatch's
lift-state rejection → `ds-what-dispatch-does-with-the-response`; VRC gate checks → `ds-vrcs-in-dispatch`; batching →
`ds-from-node-to-command`. Added one sentence (12's request): an `ActionNode` lists parents without edge kinds, so
Dispatch treats every parent alike except for the AGV motion batches it sends together (checked against 08's text on
`Schedule` readiness and `CoalesceMotionBatches`).

**08 Dispatch.** No change needed.

**09 Build, test and debug.** Cost audit: "`scheduler.cost_audit`, default true" → code default true, `params.yaml`
sets false (`scheduler_ros.cpp`, `params.yaml`; tab 06 already said so). Links added: `mp-failure-reasons`;
`sm-run-the-system-tests` in the "compare before and after" section. New paragraph after "Checklist: the plan
failed" (08's request): a plan Dispatch rejects is logged by `RejectPlanResponse` and replanned, which looks like a
hang; `stop_auto_planner` / `start_auto_planner` / `trigger_plan_call` (only while held) / Dispatch's
`debug/printdags` (all checked in `dispatch_ros.cpp`); link to the response checks.

**10 Simulation.** Three refs with tab names as link text fixed. "the layout this pack draws" → "this site".

**11 Refactor.**
- Status chips switched from the cost-tier style (`tier tier-b|c|a|k`) to the new `status status-landed |
  -in-progress | -proposed | -dropped` (78 chips; header comment updated).
- New deep dive under `pr-benchmarks`, `pr-deep-dive-benchmark-proposal`, labelled proposed: the benchmark dataset
  requirement and provenance fields, the timing method (median, p95, `q_k`, CSV fields, semantic hash), parity of a
  second solver and property tests, the four test layers with the replay sketch (needs a `PlanRequest` → scenario
  converter) and the first plan's simulation staging, the acceptance checklist, the test gaps a refactor should close,
  and the CI test-time findings (SW2-1222). Sources: tab 09's and 10's hand-offs and `git show HEAD:…/08-verification.html`.
- New h3 `pr-vrc-planning-work` (proposed): SW2-1287 (prototype on a local branch), SW2-1288 (design and PR drafts in
  the notes), SW2-1338 to SW2-1341 (carriage reservation, would remove the stage-5 access-order step); links
  `ag-the-access-order`. Neither ticket is on `origin/main` (checked with `git log`).
- The invariants intro now points at `ds-what-dispatch-assumes` and lists Dispatch's assumptions in one sentence.

**12 Theory and design notes.**
- New h3 `th-why-events-are-a-class-hierarchy` in "Design notes" (04's request): the three dispatch steps (virtual
  `ApplyTo`, `std::visit` over `AgvMove::state_change_`, `ApplyEvent` overload resolution), the three benefits, and the
  cost; checked against `schedule_events.hpp/.cpp`. The section intro now says "three short notes".
- The reading-guide and notation tables use the new `ref title` variant ("2 Graphs and orders"), which tab 12 asked
  for; the cross-tab sentence about `BuildActionGraph` uses it too.
- Figure 98's caption now refs `mp-fig-97_prioritized_planning`. The ADG-parallelism paragraph says the base-schedule
  exclusion only matters once overlapping planning is on (07's request). Two empty anchors removed.

## Disagreements between tabs, and how I settled them

| Topic | Tabs | Settled as | Code |
|---|---|---|---|
| Stage numbering of task planning | 04 said tray assignment "stage 2a", AGV assignment "2b", validation "stage 3"; 01, 02, 05 and the glossary say 1 expansion, 2 tray assignment, 3 AGV assignment and checks | 01/05 numbering; 04 fixed | `scheduler.cpp` `Scheduler::Plan` (order: expand, `AssignTrays`, `AssignAgvs`, `CheckRetrievedTraysCanLeaveBays`, `RemoveRedundantEdges`, `ValidateEventSequence`, `PlanMotions`, `BuildActionGraph`) |
| VRC gate time | 02 "gates 3 s each" (code default); 06 5 s from `params.yaml` | 5 s from `params.yaml`; the parameters are required, so the struct initialiser never applies | `scheduler_ros.cpp` `LoadParameters` (`DeclareRequiredFloatParameter("vrc.door.open_time")`), `launcher/params/params.yaml` `vrc.door` |
| `scheduler.cost_audit` default | 09 "default true"; 06 true in code, false in `params.yaml` | both stated in 09 | `scheduler_ros.cpp` (`DeclareOptionalParameter<bool>(…, true)`), `params.yaml` `cost_audit: false` |
| `/central/transition_bay_to_insert` | 01 and 05 described the scheduler's call as if it took effect; 08 says it is refused in AUTO | refused unless Dispatch is in MANUAL mode; 01 and 05 now say so | `central/src/dispatch.cpp` `TransitionBayToInsertSrvCallback` → `CanAcceptManualJob` |
| `SafeIntervalAgvPlanner` class | 02 named it; PLAN.md 7 and 01's note: no such class | `safe_interval_path_planning::AgvPlanner` | `safe_interval_agv_planner.hpp` (namespace `volley::motion_planner::safe_interval_path_planning`) |

Checked and found consistent (no change): `PlanEventTrajectories`, `GarageTimeline`, `TraversabilityMask`,
`BestFirstSearch`, `EventDag` spelled and namespaced the same everywhere; thirteen job types (01; no other tab gives a
count; `SchedulerJob.msg`); `base_schedule` empty in practice because `ShouldCallPlanner` refuses while jobs are active
and `enable_overlapping_planning_` is false (01, 04, 07, 08, 12); failure = `success` stays true with jobs in
`STATE_ERROR`, only an invalid base state gives `false` (04, 05, 06, 07, 09, 11); motion planner rejects
`VrcTransition`, no stage creates one, VRC commands added in stage 5 (01, 02, 04, 05, 06, 07); Pecos bay order
`[7, 21]` (02, 03; no `[21, 7]` left in text, figures or scripts); build and test commands (`poe build-pkg`,
`colcon build/test --packages-select`, `colcon test-result`) agree between 08, 09 and 11.

## Glossary and hover cards

`site/src/data/glossary.yaml`:
- Deleted tab 01's placeholder entries `EventTrajectoryPlanner`, `GarageTimeline`, `TraversabilityMask` and
  `VRC gate` (all pointing at `bg-vocabulary`) and folded their spellings into the explaining entries:
  "Event trajectory planner" (was "CHUGG (event trajectory planner)") → `bg-chugg-the-motion-planner`, with
  `PlanEventTrajectories`, `EventTrajectoryPlanner` and the old `Chugg`, `SolveSequential`, CHUGG; "GarageTimeline,
  Trajectory and Motion" (was "ContinuousState, …") → `bg-continuousstate-the-timeline`; "TraversabilityMask" (was
  "Building traversability masks") → `mp-static-filters`, with `BuildTraversabilityMask(s)` and the old
  `GraphFilterProperties`, `BuildStaticObstacleFilter(s)`, `GetStaticFilter`; the VRC gate text moved into "VRC ride"
  (→ `gm-vrc-floors-gates-and-the-ride`), whose definition now says what the gates cost and when central allows a
  drive on or off.
- "motion_planner toolbox" → "Searches task planning calls" (text "single-agent search(es)"); its old code spellings
  became aliases of the current entries: `SingleSourceSearch` → `BestFirstSearch`; `FindPosePath`, `GetPosePath`,
  `ConvertPosePathToTrajectory` → "FindPosePath and ComputePathDuration"; `FindAgvUnderTrayAssignment`, `HideAgvs` →
  `FindAgvArrangementUnderTrays`.
- Removed duplicate spellings: `InsertVrcActionsIntoDag` (kept in "VRC command insertion", tab 07), "critical path"
  (kept in the theory entry; "Blocking trays" no longer claims it, its definition reworded), "VRC gate(s)". No
  spelling now belongs to two entries (checked with a script).
- `stdx::Expected` retargeted to `bg-c-concepts-and-idioms-in-context` (09, where the idiom is explained);
  `BoolStringPair` stays on 11's history section.
- Added "system test" (→ `sm-run-the-system-tests`) and "stand-in" (→ `sm-what-runs-during-a-simulation`), tab 10's
  candidates. Not added: "scenario file", because tab 09 uses the phrase for the scheduler's scenario-file tests.

`site/src/data/definitions.yaml`: removed seven entries whose names no tab and no glossary `decl` mentions:
`OpenSpaceSearchResult`, `BlockingTrayResolution`, `SchedulerSPtr`, `AgvAssignmentEdgeKey`, the `GarageGraph` property
maps, `VelocityLimits`, `EventDurations`. Checked that every remaining C++ entry's first extracted line contains one of
its names; the two that do not are multi-part entries that are right (`Dag<T>::Vertex` via the `Graph` typedef,
`BestFirstSearch` starting at `kMaxExpansions`).

## Figures

Full build: 117 figures registered (116 used by the tabs, plus 58 for the deck), dark and light, `theme-map.json`,
`figures-light.css` and `figures/viewer.html` rebuilt; no overlap warnings; `site/public/figures/` re-synced by
`npm run build`. No two agents used the same number (175–178 tab 08, 187 tab 07; the two `15_` names are old and
distinct). The remaining SVG text names CBS or SIPP only in theory figures 91, 98 and in 99 ("CBS was deleted";
a CBS solver as a possible new solver).

**Deleted** (registration, drawing function and SVGs; stale names or untrue for `main`): `02_target_architecture`,
`08_uml_solver`, `09_sequence_tray` (superseded solver proposal), `11_uml_existing_core` (`OnEvent`,
`ScheduleEventDag`), `14_vrc_floors` (shows `VrcTransition::ApplyTo` as how a ride is simulated; the scheduler never
creates one), `59_tray_tree_before`, `72_chugg_io`, `82_naming_today`, `83_naming_boundary`, `95_module_layout`,
`96_code_by_stage` (hand-counted lines at `a468657f`), `103_seq_plan_motions`, `104_trajectory_storage`,
`107_node_to_poses` (YAML line numbers off by one, file:line, "inferred" sign), `108_inbound_heading` (bay order
`[21, 7]`), `112_vrc_support_status`, `113_motion_planner_deployment`, `114_vrc_ride`, `140_search_toolbox`,
`141_single_source_search`, `145_uml_search_environments`, `146_uml_static_filters`, `147_state_and_cost`. The
modules `fig_vrc.py` and `fig_naming.py` were left with no figure and are deleted; `build.py` no longer imports them.

**Unregistered, function kept** (still true, no tab uses them; SVGs deleted; restore by uncommenting the
`@figure(...)` line above the function and rebuilding): `04_dependencies` (`fig_flow.py`), `15_facility_scenario`,
`15_agv_approach_and_pickup` (`fig_facility.py`), `54_partial_order_parallel` (`fig_concepts.py`),
`81_boost_pose_graph` (`fig_garagemodel.py`).

**Kept for the deck:** `58_tray_dataflow` (`fig_proposal.py`) is used by no tab but `deck/src/slides.html` reads it
(`data-fig="58_tray_dataflow"`), so it stays registered and built. The deck's other study figures (84, 97, 99) are
used by tabs. Its own figures live in `deck/figures/`.

**Other figure changes:** `in-progress` badge moved into `components.BADGES` (was a `setdefault` in
`fig_proposal.py`). Figure 123 (`fig_dispatch.py`): garage-tracker box moved left so the "state + events" label no
longer sits on the dispatcher box's edge, monitors box widened so the md5 line fits, `ContinousGarageInfo` →
`ContinuousGarageInfo` (the message is `ContinuousGarageInfo.msg`), "(this study pack)" → "(this site's subject)".

**Looked at as images** (headless Chrome screenshots of the SVGs): 175, 176, 177, 178, 187, 100, 101, 102, 60, 123,
plus 14 and 107 before deleting them. All read cleanly. Small cosmetic points left: in 100, 101 and 102 a few
multiplicity labels ("1 per movable AGV", "0..* per key", "1 per entity", "0..* in time order") touch the edge of the
box header they label; the build's overlap check does not flag text over lines.

## Site

- `render.ts`: new `ref title` variant (renders "N Title", tab 12's request); new check: a `ref` whose text starts with
  a word other than "section(s)" or "Figure(s)" is reported, since the renderer would print "Word N".
- `site.css`: status chip style `.status` with `.status-landed` (`--mark`), `.status-in-progress` (`--amber`),
  `.status-proposed` (`--accent`), `.status-dropped` (`--faint`, struck through); tokens only, so both themes follow.
  Not looked at in a browser: the preview server in the pane serves another folder and `file://` was refused, and a
  headless screenshot of `dist/index.html` came out blank (the page probably waits for something `file://` does not
  give). Stage 1's request to look at the two-row tab bar at 1280 px, 1440 px and phone width is therefore still open.
- `index.astro`: title "Scheduler Engineering Guide", brand "Scheduler · engineering guide", new description;
  header comments of `app.js` and `site.css` renamed to match.
- `docs.ts`: summaries of task planning (en dash, "VRC access order"), motion planning (cost model, searches, failure
  reasons), Dispatch ("keeps VRCs safe") and simulation (what the tab now holds) updated so the twelve cards read as a
  set.
- `README.md` rewritten for the twelve tabs and five groups, `main` at `0c91dfda0`, the snapshot table, how to refresh
  the snapshots with `docs_plan/tools/refresh_snapshots.sh`, the figure-module table as it is now, and the
  registration rule. `site/README.md` rewritten as a whole (twelve tabs, checks, `ref bare` / `ref title`, scope box,
  deep dive, status chips, hover cards, id prefixes). `design-system/scheduler-study/pages/study-site.md`: themes
  row (figures follow the theme), the two-row tab layout and a table of the scope box, deep dive, status chip and
  cost tier.

## `md/`

Left in place. Added `md/README.md`: a snapshot of the nine pre-rework tabs as of 2026-11-05 (`main` at `a468657f`),
not generated, not kept in sync, contradicting the site. Owner's decision: delete them, or regenerate Markdown from
the twelve tabs if a Markdown copy is wanted (nothing in the repo does that today; `scripts/legacy/` has old
generators that refer to the old documents).

## Still open

- Browser check of the site (stage 1's list, plus the new status chips) at 1280, 1440 and phone width, both themes.
- PLAN.md section 1 still has the parenthesis about `SafeIntervalAgvPlanner`; it is correct as written (it says there
  is no such class), left alone.
- The `doc` argument of `@figure(...)` still names old file names in several modules; nothing reads it.
- Figure 15_blocking_tray_move, 29, 30, 31, 33, 36, 42–48, 56 were not re-read step by step against `main` (tab 05);
  figures 44 and 48 still say "Fixed in PR #1018" in places.
- Figure 13 does not draw `unassignable_agvs` / `unevictable_agvs` (its caption says so).
- Upstream, not this site: the scheduler scenario README lacks `unassignable_agvs` / `unevictable_agvs` and three
  layouts (tab 09).
- Word counts are over target in 02 (~9.8k vs 8k), 04 (~11.8k vs 11k), 08 (~5.7k vs 5k), 12 (~13.6k vs 12k); stage 4
  may trim.

## Not verified (consolidated from the twelve notes, still open)

Items I settled are left out: figure 26's bay (01; on `[7, 21]` `FindBayForRetrieve` walks from the back, so B21, as
drawn), central's VRC gate check (01, 07; tab 08 traced `GarageSafetyChecker::IsVrcAccessSafe`), `HoldVrcForBliftBay`
(07; described in 08), and the AUTO-mode refusal of `transition_bay_to_insert` (08; checked in `dispatch.cpp`).

| Tab | Statement |
|---|---|
| 01 | What Dispatch does when `/central/rebalance_garage` or `/central/clean_garage` is called (worded as "calls") |
| 01, 04, 06 | What happens to an exception thrown from `Plan()`: whether `rclcppx::CreateService` catches it, or the process ends |
| 02 | Boost.Geometry `rotate_transformer` turns clockwise for positive angles (the rotation-sign statement) |
| 02 | The body-frame B axis definition (team convention) and the values of `kAgvLength` / `kAgvWidth` |
| 02 | "Dispatch stops" on a stale VRC report (read from `dispatch.cpp`, not run) |
| 02 | The vrc node's parameter names match the scheduler's `vrc.*` ones at deploy time |
| 03 | An absent list key (`parking_windows`, `nodes`, `edges`) is read as an empty list (yaml-cpp behaviour) |
| 03 | The yaml-cpp exception for a missing required scalar names neither key nor node |
| 03 | Python loader `headings` "wrapped, order kept" (`wrap_deg` range not checked) |
| 03 | The "Used by" column of the layouts table (from `git grep -w <name>`) |
| 04 | Whether anything besides this scheduler sends `AgvCommand`s that span several nodes (the reservation gap) |
| 04 | `retain_job` for a retrieve whose payload is on a VECS that cannot stop charging (failure path of `AddChargingStopBeforeTrayMove` not traced) |
| 05 | READY_FOR_INSERT with a loaded tray in the bay: the tray is moved as a blocking tray of the fill move (no test found) |
| 05 | `PropagateEarliestStartToChildren` summarised as "largest end time of its parents" (strictly: of the parents assigned so far) |
| 06 | The `RemoveRedundantEdges()` explanation (a dependency with no motion throws) is a reading of the code |
| 06 | "The search's edge-by-edge charge can be higher than the run's time, never lower" (from the PR #1080 review's fuzzing) |
| 06 | The worked example's geometry is the figure's simplification |
| 07 | `CollisionTable::Query(tray, AGV, pose)` marks an AGV blocked under a lowered tray ("conservative, not unsafe") |
| 07 | The collapsed ride motion's tags from the following motion: a following wait with `kNoEventId` would make `GetEvent` throw (not shown reachable, not tested) |
| 07 | The VECS empty-key chaining can fail Dispatch's per-VECS trailing-parent check with two chargers interleaved |
| 08 | Divergence of Dispatch's garage state while jobs are active completes them as SUCCESS (author's R3) |
| 08 | A disabledness change while RUNNING stops Dispatch |
| 08 | A lost plan response blocks planning until restart; what the 5 s `lifespan` QoS on the plan client does to a late response |
| 08 | The scheduler never sets `needs_bay_in_retrieve` (grep only) |
| 08 | `central_api` confirms inserts, calls `retrieve`, reads the report; that it is a job source (figure 123) |
| 09 | `devc start` / `devc attach`; `gdb` in the devcontainer |
| 09 | The service name `/scheduler/debug/printdags` (namespace could be pushed by a launch file) |
| 09 | `colcon test --ctest-args -R <binary>` and `--test-result-base build/scheduler` (standard usage, not run) |
| 09 | `--gtest_repeat` reusing the shared scheduler; `poe build-pkg scheduler_advanced_tests` building `scheduler` |
| 09 | The first-run collision-table cost for 275_sunrise_b ("more than a minute", from the CI investigation) |
| 09 | PR #1043 as the viewer's step-review PR (commit `0601488ef`; number from the brief) |
| 10 | No recipe was run; recipe 7.5's expected plan (T15 or T20 moved before T17) is inferred |
| 10 | `ros2 topic echo /bay/b21/report --field state_string` assumes one `report` topic in `/bay/b21` |
| 10 | REST confirm-insert in a plain sim launch (patron database) |
| 10 | Open questions kept in the tab: sensor box on layouts without installation parameters; bay readiness after a retrieve with ratio 0; how a branch's sim image reaches the registry |
| 11 | SW2-1203 statements (from the plan, PR description, review and branch headers; not built); review items may have moved |
| 11 | Jira statuses of SW2-484, 1204, 1205, 1353, 487 (from the notes, Jira not read) |
| 11 | PR #1018's bug-fix list and #1056's "about 500 call sites" (from the PR texts) |
| 11 | The SW2-1203 sweep example on 275_sunrise_b (paraphrased from the PR text) |
| 11 (stage 3) | SW2-1287 / SW2-1288 / SW2-1338–1341 statuses in `pr-vrc-planning-work` (from the ticket notes; Jira not read) |
| 12 | The ADG C++ example was not compiled or run (no Boost); the page's output equals `expected_output.txt` |
| 12 | Figure 86's numbers and review question 2's answer (not recomputed from the script) |
| 12 | Open-RMF `schedule::Writer` method list and the `CentralizedNegotiation` link (not re-fetched) |
| 12 | `PDDL 2.1` and "OR-Tools CP-SAT" named without citations; `DiscreteGarageState` being hashable |

## Possible code issues found while documenting

For the code's owner, not for the site. Each was read from `main` at `0c91dfda0` by a stage-2 agent or by me; none was
reproduced in a run unless it says so.

| Where | Symbol | Why it looks wrong |
|---|---|---|
| `scheduler/src/action_graph.cpp` | `BuildScheduledActionsArray` / the entity-chain key for VECS commands | Every VECS command is chained under one empty key, so with two chargers interleaved (A on v1, B on v2, C on v1) the reduction can remove A → C and Dispatch's per-VECS trailing-parent check could reject the plan; keying by `VecsId` would avoid it |
| `scheduler/src/action_graph.cpp` | `InsertVrcActionsIntoDag` | A VRC command's id is the literal `"VrcCommand"`, not a GUID string (harmless only because `Schedule::Append` overwrites command ids with the node guid) |
| `scheduler/src/action_graph.cpp` | `CollectAndCollapseTrajectoryMotions` | The merged ride takes entity, collision id and event id from the motion after the ride; a following wait with `kNoEventId` would make `GetEvent` throw; and nothing flushes a ride that ends a trajectory, so it is dropped |
| `scheduler/src/action_graph.cpp` | `BuildActionDagFromMotions` (`lifted = IsLiftedMotion`) | Every non-AGV footprint counts as lifted, so `GarageOccupancyChecker`'s `TRAY_LEGS` case never applies in stage 5 (conservative ordering, not unsafe) |
| `scheduler/src/scheduler.cpp` | `Scheduler::Plan` | Returns only new action nodes while `Dispatch::PlanClientCallback` rejects a response missing any base-schedule node, so overlapping planning would reject every plan if turned on |
| `scheduler/src/scheduler.cpp` | `Scheduler::Plan` (retrieve with no PROCESS_RETRIEVE) | A retrieve whose action graph has no process-retrieve bay command is logged at ERROR and still returned as executing (a `TODO`) |
| `scheduler/src/scheduler.cpp` | `RemoveRedundantEdges()` call in `Plan` | Runs twice (end of `AssignAgvs` and in `Plan`); the `TODO` says planning may fail without the second call and nobody knows why (risk 2/3 in tab 11) |
| `scheduler/src/job_expansion.cpp` / `central/src/dispatch.cpp` | `ExpandInsertJob` → `reset_bay_state_request_fn_`; `Dispatch::TransitionBayToInsertSrvCallback` / `CanAcceptManualJob` | The scheduler asks Dispatch to transition the bay back to insert, but Dispatch accepts that only in MANUAL mode, so in AUTO the request is refused (checked) |
| `scheduler/src/agv_assignment.cpp`, `validation.cpp` | `ComputeAgvAssignmentEdgeCosts` vs `ValidateMoveDestinationAndPath` | Costs ignore every AGV when building the mask; validation ignores only the mover, so a move costed as reachable (for example through a VRC stop with an idle AGV parked on it) fails "Cannot find path" (SW2-1288) |
| `scheduler/src/agv_assignment.cpp` | `AgvAssignmentState::busy_duration_by_agv` | Starts every AGV at zero instead of when it finishes its assigned events (`TODO`); matching costs depend on it |
| `scheduler/src/agv_assignment.cpp` | four `throw`s | AGV assignment throws instead of returning a failure in four places (fix planned in SW2-1205) |
| `scheduler/src/job_expansion.cpp` | `ExpandAgvChargeJob` ("trapped in a bay" check) | Tests only `TYPE_BAY`, so an AGV in a BLift is not freed that way |
| `scheduler/src/tray_assignment.cpp` | occupancy history | Occupants of one pose come out of an unordered set of shared pointers, so the order of ordering edges can depend on addresses; a tray move with no destination registers no occupancy |
| `planner_core/src/schedule_events.cpp` | `TrayMove::ApplyTo` | Not atomic: moves the destination's occupant to the placeholder pose before the AGV check, and does not undo it on failure; a blank destination silently removes the tray and its payload |
| `planner_core/include/planner_core/event_dag.hpp` | `Dag::AddDependency`, `WouldCreateCycle` | `AddDependency` returns false without an error for a missing endpoint or an existing edge; `WouldCreateCycle` returns false ("safe") for a missing endpoint |
| `motion_planner` (stage 4 and tray searches) | `is_agv_loaded = false` in `safe_interval_path_planning.cpp`, `tray_path_search.cpp` | Loaded moves are timed at unloaded speed; only `ComputeTravelDuration` in AGV assignment uses loaded speeds (SW2-1344) |
| `motion_planner/src/safe_interval_path_planning.cpp` | `FindEarliestTraversal` / `AddTraversalNeighbors` | A wheel turn shifts the move later without re-checking the window and is not reserved (SW2-1343); the wait step can miss windows that fit exactly or that need the VRC gate time (SW2-1346) |
| `motion_planner/src/event_trajectory_planner.cpp` | final `FindCollisions` | Covers planned motions only, not initial motions still running (SW2-1348); a search failure does not say whether it was blocked or hit the expansion cap (SW2-1317) |
| `central/src/dispatch.cpp` | `plan_call_data_` (cleared only in `PlanClientCallback`) | A lost plan response blocks planning until Dispatch restarts; no timeout |
| `central/src/dispatch.cpp` | `DiscreteGarageEventCallback`, `CompleteJobs` | When Dispatch's own garage state diverges while jobs are active, `exec_state_` is reset and the active jobs complete as SUCCESS |
| `central/src/execution_state.cpp` | `UpdateInternal` | A disabledness change while RUNNING (for example from `agv_monitor_node`) is an unexpected event type and stops Dispatch |
| `central/src/dispatch.cpp` | `PlanClientCallback` (all-failed path), `UpdateAgvsNotBusyCount` | The retry is counted against `jobs_pending_.front()`, which need not be in that request, without checking the queue is non-empty; the free-AGV strategy always sends one job |
| `central/src/dispatch.cpp` | `MainTimerCallback` | A stale VECS is computed but is not a stop condition; only the first node of an AGV batch is checked for occupancy |
| `scheduler` | `needs_bay_in_retrieve` | Never set by the scheduler (grep over `src/`) |
| `common_ros/src/layout.cpp` | `Layout::Layout` edge parsing | An edge to an unknown node id inserts it through `std::map::operator[]` and attaches to the first node; the C++ parser does not reject it (the Python load test catches it only for files in `layouts/`) |
| `common_ros/src/layout.cpp` | VRC loop `i < vrc.nodes.size() - 1` | `nodes: []` underflows to `SIZE_MAX` and reads out of range |
| `common_ros/src/layout.cpp` | `GetFloorZForFloorId` | Returns 0.0 for an unknown floor id, which feeds `ComputeVrcFloorTransitSeconds` |
| `common_ros/src/layout.cpp` | `GetGarageLayout` | Fills `Edge.src`/`dst` with Boost vertex indices while the Python loader fills node ids, so the message means different things by parser; the C++ parser also leaves `bay_prioritization` at 0 |
| `common_ros/src/layout.cpp`, `tape_layout.cpp` | `GetEdge` | Its cross-floor check runs only in the tape layout; the planners accept a cross-floor edge between non-lift nodes |
| `common_ros/src/garage_graph.cpp` | two inbound-pose helpers | Build unwrapped inbound poses (test-only callers today) |
| `scheduler/test/src/scenarios/recording.cpp`, `shared_scheduler.cpp` | `SCHEDULER_CHECK_RECORDINGS`, `RECORD_REFERENCE_OUTPUT` | Only presence is checked, so `=0` also turns them on |
| `scheduler/test/src/scenarios/plan.cpp` | `ExpectDeterministic` | Plans every file in the suite folder, so a scenario file that matches no test is planned but never recorded or checked |
| `scenario/scenarios/` | `vrc_map_*` (seven files), `exercise_415_east_grand_ave` | Name layouts that are not in `site_config/layouts/`; `exercise_415_east_grand_ave` also uses actions the Simulator does not know |
| `scenario/scenarios/` | `events_insert_retrieve`, `tiny_lot_events_fill` | Use action types the exerciser does not know (`wait_until_previous_completed`, …) |
| `scenario/…/patron_arrival_event.py`, `sim/src/scenario_runner.cpp` | patron mass | 1500 kg in the exerciser, 1800 kg in the Simulator |
| `scheduler` (`ExcludeCommittedResources`) | base-schedule VRC commands | A VRC command in the base schedule does not reserve its VRC |
| `bay/src/bay_state_machine.cpp` | `COMMAND_TYPE_MOVE_LIFT_TO_FLOOR` | Defined on `BayCommand` but nothing sends it and the bay state machine rejects it |
