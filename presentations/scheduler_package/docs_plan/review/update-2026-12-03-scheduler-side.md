# Review of the 2026-12-03 update: tabs 01, 04, 05, 11 (scheduler side)

Reviewer pass over the update from `main` at `0c91dfda0` to `86310aafb`. Code read from the export
(`scratchpad/volley-main/src/`, `MAIN_SHA` = `86310aafb`) and `git -C ~/volley` (diff, log, commit bodies).
The writers' hand-off notes were read only after this pass.

## Errors found and fixed

### 05 Task planning (6 text fixes, 1 figure fix)

1. **"Who decides and who writes": "The one exception is `StoreRetrievalHeadings`".** `ApplyTrayMove`
   (`blocking_trays.hpp`) takes `DiscreteGarageState&` and changes it; it is public and used by
   `root_path.cpp` and `agv_eviction.cpp`. Now two exceptions, named.
2. **`ChooseEmptyTray` failure message.** The text gave "Failed to find empty tray to move to …" for both a
   destination outside the graph and no empty tray. `empty_tray.cpp`: the first returns "Tray pose does not
   exist in garage graph". Now each case has its message.
3. **Deep dive of the blocking-tray loop: "A move that came from a recursion in `FindTrayParkingPlan` has no
   occupied poses".** In `FindBlockingTrayResolution` (`blocking_trays.cpp`) it is the *blocker* move whose
   way was cleared by the recursion that gets `occupied_poses = {}`; the recursion's own moves keep theirs.
   Reworded.
4. **Inside `FindTrayParkingPlan`, step 3: blocker search "(tiers 1 and 2)".** For a blocker, tier 2 is always
   tried (waypoints allowed even when the request forbids stashing) and both tiers keep the request's
   heading rule; the root tray's tier 2 drops the heading rule and runs only if stashing is allowed
   (`FindBlockingTrayResolution` vs `FindDestinationForRootTray`, `blocking_trays.cpp`). Stated.
5. **Figure 27 caption: "amber boxes write the event DAG".** The `CommitRootMove` box is green
   (`fig_code3.py`, `fin` box). Caption now names it.
6. **Held trays: "(ready to insert, or a car was driven onto its tray)".** With the exact bay states of
   PR #1081, `CollectTraysHeldInBays` (`masks.cpp`) also holds trays in bays mid-insert, mid-retrieve,
   transitioning, booting or in error (anything but `STATE_READY_TO_RETRIEVE`). Parenthesis widened.
7. **Figure 56 note "Steps 3 to 8 only read".** Step 8 writes the destination into the event
   (`move->SetDestination`, `tray_assignment.cpp`). Note now says steps 3 to 7 read, step 8 writes the
   destination. (`fig_trayassign.py`, rebuilt.)

### 04 Plan call and data (1 text fix, 1 figure fix)

1. **Figure 21 caption: "`services_` refers to the four members above it".** Five members precede it
   (`layout_`, `motion_graph_`, `collision_table_`, `logger_`, `cost_model_`, `scheduler.hpp`); it refers to
   four of them, not the logger. Fixed.
2. **Figure 71 code panel title "ChainTrayEvent (tray_assignment.cpp:28)".** A line number (against PLAN
   rule 3), and wrong on `main` (the function is now further down). Now cites the file only
   (`fig_context.py`, rebuilt).

### 01 Overview (1 figure fix)

1. **Figure 26 steps and band say "T17's critical path".** The code has no "critical path" (none in
   `src/planner/scheduler` on either commit); tab 05 and figures 27/28 say "root path", and the glossary's
   "critical path" is the action DAG's. Changed to "root path" (`fig_code2.py`, rebuilt).

### 11 Refactor (5 text fixes)

1. **"The planned seven commits are six".** The approved plan (`tickets/.../SW2-1203_tray_assignment/plan.md`,
   section 3) lists six commits; the merge has six because plan commits 5 and 6 became `1ef0d72a7` and the fix
   `1a904c450` was added. Rewritten.
2. **"the plan called it `FindChargersCallback`".** The approved plan calls it `ChargerCandidates`;
   `FindChargersCallback` is from a later API-cleanup draft. Fixed.
3. **"a loaded tray rotating at one stall sweeps a tray two stalls away".** Commit `1a904c450` and
   `tray_root_path_tests.cpp` (`BlockersIncludeRotationSweep`, state `xl_car_at_w2048_midsize_car_at_w2055`):
   the trays are on waypoints `W2048` and `W2055`, not stalls. Fixed, test named.
4. **"Failure texts change too", placed under "The one behaviour change".** The failure-text changes came
   in the behaviour-neutral commits `6207b65d2` and `830372210`/`1ef0d72a7`, not in the fix commit. Reworded
   so it does not attribute them to the sixth commit.
5. **Figure 34 caption: "One row per function in `tray_assignment.cpp`".** The snapshot parser does not see
   the member functions defined inside the file-local `TrayDagWriter` (`EmitMoveChain`, `CommitRootMove`,
   `OrderAfterPriorOccupants`), which are the DAG writers. Caption now says so. Also added that
   `GarageServices` holds const references where the plan had const pointers (plan section 1 vs
   `garage_services.hpp`).

## Problems found and not fixed (most serious first)

1. **Figure 34 omits `TrayDagWriter`'s members.** Caption fixed; the figure itself
   (`fig_code4.py`, `_stage_rows` reads `snapshot.functions()`) still has no rows for the three functions
   that write the DAG. Fixing needs the snapshot parser to report in-struct member definitions; not done here.
2. **Root-path clearing does not enforce the retrieval heading for loaded blockers.** `PlanRootPathClearing`
   builds its `ParkingRequest` without `is_retrieval_heading_enforced`, so a loaded blocker may park at any
   heading, while `AssignDestinationAndUnblockingMoves` enforces it. This is code behaviour, not a doc error;
   tab 05 does not mention it. Worth a sentence in tab 05 or a risk in tab 11 if the author confirms intent.
3. **The blocker's own search treats the root tray as mobile.** `FindBlockingTrayResolution` builds its mask
   from `root_request.immobile_trays`, which does not include the root tray (only the recursion adds it). Not
   stated in tab 05; may surprise a reader of step 3 of "Inside `FindTrayParkingPlan`". Not changed (not a
   misstatement).
4. **Step 4 of the blocking-tray loop says the blocker's move "claims the whole root path".** After an
   advance it is the root path minus the poses R has left (`root_path_illegal_poses.erase`, `root_path.cpp`).
   The deep dive says so; the step text is slightly loose. Left.
5. Not my tabs: none found that the diff makes untrue in passing; tab 09's `#dv-module-tests` target exists.

## Could not verify

- Rendering of the rebuilt figures 26, 27, 28, 55, 56, 71: no SVG renderer was available and the browser pane
  did not load a local file in a new tab; checked through the figure functions and the SVG text only.
- Figure 28's edge e0 → e4: confirmed from `EmitMoveChain` (queries each occupied pose with the blocker's
  collision id; e0 is recorded at B21 with `TRAY`), not from a run.
- Follow-up ticket numbers in tab 11 (SW2-1323, 1354 to 1359) checked against `jira_followups.md` only, not Jira.
- Merge date 2026-11-30 and "six commits" checked against `git log`; PR number from the merge commit subject.

## Coverage

**Line by line, against the code:** tab 05 sections "Tray assignment" (4, all subsections, the six-step loop,
both stopping rules, the deep dive, the free-function table, the occupancy table including the
no-occupancy row, the `GarageServices` and `blocking_trays.hpp` code blocks) against
`tray_assignment.cpp`, all six module `.cpp`/`.hpp`, `garage_services.hpp`, `garage_nodes.*`, `CMakeLists.txt`;
tab 05's other changed lines (search table, job types' bay states and heading paragraph, put-away check,
bay classification table, What to remember, test table); tab 04's changed passages (constructor code block
against `scheduler.cpp`, `GarageServices` section, masks paragraph, `BayTransition` row, edges row,
`first_event_by_tray` code block); tab 01's changed passages; tab 11's SW2-1203 section, landed table,
differences list and deep-dive declarations against the headers, the commit bodies and `plan.md`; figure
functions 27, 28, 55, 56 (every step caption), 21, and the SVG text of 60 and 34.

**Sampled:** the rest of tab 05 (job type sections, AGV assignment, checks before motion planning) by grep for
old names and bay states only; tab 04 and 01 unchanged passages by grep for old names; tab 11 outside SW2-1203
(proposals, invariants, risks) read once, not checked against code; figures 22, 01, 15, 61, 62, 67, 117, 12 by
SVG text grep for old names; job figures 41 to 50 not checked.
