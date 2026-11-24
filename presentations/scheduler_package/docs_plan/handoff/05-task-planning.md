# Stage 2 hand-off: 05 Task planning

Checked against `main` at `0c91dfda0` (export in the session scratchpad), `git -C ~/volley log a468657f..origin/main
-- src/planner/scheduler`, and the ticket notes named in the brief. `npm run verify -- task-planning`: no problems.

## Summary of changes

Words (`wc -w` on the file, tags included): **21,005 → about 12,100** (about 11,950 words of text without tags).

- New intro, scope box and a short opening section `tp-what-task-planning-does` (stages, functions, what each adds,
  what a failure does). The journey of one job is linked to `#doc-overview`, not repeated.
- `bg-the-motion-planner-toolbox` cut to one table "which search task planning calls, for what" with the names on
  `main` (`BestFirstSearch`, `tray_path_search::{FindPath,FindPathToOpenSpace,FindNearestEmptyTray}`,
  `FindPosePath`/`ComputePathDuration`, `FindAgvArrangementUnderTrays`, `TraversabilityMask`), linking to
  `mp-single-agent-searches`. Id kept.
- Job expansion (was about 11k words, now about 5k): the loop, `job_index`, the method skeleton, `working_state`,
  the three edge helpers and the building blocks kept at L2; per-job API tables and long walk-throughs removed;
  every job type now uses one template (purpose; events in order; figure; what can fail; tests), 150 to 250 words.
  Design discussion moved into two `deep-dive` blocks. Gotchas reduced to behaviours that are still true; the
  "fixed in PR #1018" entries removed. Self-check answers moved into a deep dive.
- Tray assignment re-derived from `tray_assignment.cpp`: new subsection on the walk over events and the held-tray
  rule; blocking-tray loop rewritten (destination heading kept as commanded, 30 s per crossed tray, the two
  fallbacks, prior destinations per blocker, occupancy of destination and path); empty-tray search (trays in other
  bays immobile); `ResolveBlockingTrays` (tiers, recursion, `seen_arrangements` bound, parked AGVs illegal);
  new subsection on AGV evictions to chargers.
- AGV assignment expanded from about 1.2k to about 2.6k words: rounds, cost formula and when a pair has no cost,
  matching (AGV on the tray's node first, then `BottleneckAssignment`, determinism by `TrayMoveIndex`), the AGV
  order DAG, what one assignment adds (four kinds of approach edge, the idle-AGV failure), path repair, lifts and
  bay transitions, a failure-message table.
- Checks before motion planning: new subsections for the retrieve put-away check (`CheckRetrievedTraysCanLeaveBays`),
  redundant-edge removal, validation (table), and "what a failure looks like to the caller" (table of
  `response.message` prefixes and per-job outcome; `success` stays true).
- Bays, VECS, VRCs: rebalancing kept and checked; VECS checked; VRCs rewritten; new L2 subsection on VRC access
  order (in `action_graph.cpp`, linked to `bg-vrcs-lifts-between-floors` in tab 07). Judgement call: the brief asked
  for it here at L2 although it is implemented in stage 5; I kept it as one paragraph under VRCs and said where it
  runs.
- New "What to remember" and "Where the tests are" sections.

## Facts corrected

| Old claim | What `main` says | Where |
|---|---|---|
| Clean garage is `ExpandCleanGarageJob`, "hides" AGVs through `FindAgvUnderTrayAssignment` | `ExpandClearWaypointsJob`; AGV step in `MoveAgvsUnderTrays` via `FindAgvArrangementUnderTrays`, unassignable AGVs excluded; failure "Failed to find a pose under a tray for every AGV" | `job_expansion.cpp` |
| `Plan()` calls `clean_garage_request_fn_` after a failed INSERT | `clear_waypoints_request_fn_` (still `/central/clean_garage`) | `scheduler.cpp`, `scheduler.hpp` |
| ExpandReparkTrayJob applies the retrieval heading to every loaded tray's destination (third step) | Only when `is_reciprocal_heading_allowed` and the destination is plain parking; otherwise the commanded heading is kept (45bf988ec, SW2-1274) | `job_expansion.cpp`; figure 41 fixed |
| `BuildImmobileTrayFilter(TRAY, state, {})` ignores every tray | `BuildImmobileTrayMask` keeps trays held in bays (bay not READY_TO_RETRIEVE) immobile (c6c31b6a8) | `tray_assignment.cpp` |
| Empty-tray search ignores every tray | Trays in other bays are also immobile (e1411c5e4) | `AssignEmptyTrayToMove` |
| AGV moves are passed over by `AssignTrays` | They are applied to `working_state`; pending moves make AGVs unevictable (429ec6615) | `AssignTrays` |
| `ResolveBlockingTrays` loops until done | Stops with an empty plan when a tray arrangement repeats (52e62e4cd) | `tray_assignment.cpp` |
| Tray destinations may be any free stall | Parked AGVs' poses are illegal; AGVs can be evicted to chargers when only a waypoint stash is left (429ec6615) | `ResolveBlockingTrays`, `ResolveByEvictingAgvs` |
| Matching is `BottleneckAssignment` alone | An AGV on a ready tray's node takes that move first; matching keyed on move position (348130d4c) | `MatchAgvsToTrayMoves` |
| AGV approach time from `ConvertPosePathToTrajectory` | `ComputePathDuration` | `ComputeTravelDuration` |
| `ApplyBayOrChargerTransition` | `RecordTransitionOccupancy` + `ApplyTo` | `AssignTrays`; figures 27, 28 fixed |
| Nothing after AGV assignment but reduce and sanity check | `CheckRetrievedTraysCanLeaveBays` runs first (b183861b4) | `scheduler.cpp` |
| `ctx->keep_out_filter_by_footprint`, `FindKeepOutFilter` | `ctx->keep_out_masks`, `FindKeepOutMask` | `plan_context.hpp`; figures 38, 40, 42 fixed |
| VRCs: access ordered only when the floor changes | Every access ordered after the previous one in motion order; cycle fails the plan (6c1d363f0) | `action_graph.cpp` |
| Code cited by `file:line` | Cited by symbol only | throughout |

## Not verified

- READY_FOR_INSERT with a loaded tray in the bay: the tray is moved by tray assignment as a blocking tray of the fill
  move. Read from the code (and figure 44 says so), not covered by a test I found. Marked in the text.
- `PropagateEarliestStartToChildren` is summarised as "the largest end time of its parents"; strictly it is the
  largest over the parents assigned so far.
- Figures 15_blocking_tray_move, 29, 30, 31, 33, 36, 42 to 48, 56 were not re-read step by step against `main`;
  only stale names were searched for. Figure 44 and 48 notes still say "Fixed in PR #1018" in places (history in
  a figure).

## Removed or replaced ids

None that another tab or data file links to. Removed (no inbound links found in `site/src/content/` or
`site/src/data/`): `bg-what-the-code-does-in-order`, `bg-how-job_index-works`, `bg-why-it-is-built-this-way`,
`bg-what-a-job-method-reads-changes-and-returns`, `bg-is-this-a-good-design`,
`bg-does-the-code-really-call-them-rule-a-rule-b-and-rule-c`, `bg-fig-15_facility_scenario`,
`bg-fig-15_agv_approach_and_pickup`. `bg-how-to-read-the-job-figures` kept (title now "How to read the job type
sections"). `bg-type_clean_garage--plancleangaragejob` kept (title now `ExpandClearWaypointsJob`).
`bg-repairing-paths-after-assignment` kept (title "Ordering AGV moves after blocking AGVs").
`bg-reduce-and-sanitycheckevents` kept (title "Checks before motion planning"). All formerly unnumbered h3 in the
tray and AGV sections are now numbered.

New ids: `tp-what-task-planning-does`, `tp-deep-dive-loop-design`, `tp-deep-dive-job-method-dataflow`,
`tp-self-check-answers`, `tp-the-walk-over-events`, `tp-deep-dive-blocking-loop`, `tp-parked-agvs-and-evictions`,
`tp-agv-assignment-overview`, `tp-assignment-costs`, `tp-matching`, `tp-the-agv-order-dag`,
`tp-what-one-assignment-adds`, `tp-deep-dive-assignment-loop`, `tp-lifts-and-bay-transitions`,
`tp-agv-assignment-failures`, `tp-retrieve-put-away-check`, `tp-redundant-edge-removal`,
`tp-validate-event-sequence`, `tp-what-a-failure-looks-like`, `tp-vrc-access-order`, `tp-what-to-remember`,
`tp-where-the-tests-are`.

## Requests for other tabs

- 04 Plan call: "how a failure travels back" can link to `tp-what-a-failure-looks-like` for the task-planning
  prefixes. Glossary entries `ChainAfterLastEntityEvent` and `OrderAfterJobLeafEvents` point at
  `bg-the-three-helper-methods`, which verify reports as not a heading in 04 (theirs to fix; could retarget to
  `bg-where-the-edges-come-from`).
- 06 Motion planning: this tab links to `mp-single-agent-searches`; please keep that id (or leave an anchor). The
  idle-AGV disagreement between AGV costs (ignore available AGVs) and validation (ignore only the mover) is
  described here; SW2-1288 notes say the same unreachable move can reach the safe-interval search.
- 07 Action graph: VRC access order is summarised in `tp-vrc-access-order` and links to `bg-vrcs-lifts-between-floors`;
  07 owns the full account.
- 09 Build, test and debug: "Where the tests are" here lists test files per stage; the scenario format is linked to
  09.
- 11 Refactor: the TODO about `RemoveRedundantEdges` placement is linked to the Refactor tab as a risk (by tab link,
  not id).

## Figures

- Edited and rebuilt (dark; light not built): 24 (CLEAN_GARAGE row), 27 (search names, `RecordTransitionOccupancy`),
  28 (`RecordTransitionOccupancy`), 36, 37 (`MoveAgvsUnderTrays` added as a helper row and call column; labels),
  38 (`FindKeepOutMask`, `keep_out_masks`), 40, 41 (heading policy: retrieval heading only with
  `allow_reciprocal`; stale step removed; notes), 42, 43, 44, 45, 46 (`ExpandClearWaypointsJob`,
  `FindAgvArrangementUnderTrays`), 47, 48, 49 (`BuildTraversabilityMask`), 50 (`FindPathToOpenSpace`), 55 (steps
  rewritten for `BuildImmobileTrayMask` with held and other-bay trays, `FindNearestEmptyTray`). Scripts:
  `fig_jobs.py`, `fig_code.py`, `fig_code3.py`, `fig_trayassign.py`.
- No longer used by any tab: `15_facility_scenario`, `15_agv_approach_and_pickup` (`fig_facility.py`); registry
  entries left in place for stage 3 to delete or keep.
- Still possibly stale (not checked in depth): 29 (does not show the on-node pre-assignment; its example has none),
  30, 31, 56 (no AGV eviction shown).

## Site requests

None.
