# SW2-1284: proposal for analysis and patches (draft v2, 2026-11-18, after the parent's review)

Facts it builds on (README "Lead from the logs" and the parent reviews):
- **Fill (shown):** an insert at one BLift plans a blocking-tray move of the tray in the *other* BLift (only
  `AssignTrays` -> `AssignDestinationAndUnblockingMoves` can add it). That BLift is READY_TO_INSERT, so its resident gets
  no edge cost (`agv_assignment.cpp:371-374`), and another AGV is sent and fails at :677-680.
- **Drain (not yet shown to be the same):** both BLifts READY_TO_INSERT with residents under empty trays. A retrieve
  must empty a BLift to deliver its car: that is the retrieve's own bay clearing (`ExpandReparkTrayJob(ctx,
  tray_in_bay->id, job_index, true)`, job_expansion.cpp ~:234 and ~:573), a legitimate move. If that move becomes a tray
  root before the bay's transition is applied to the assignment's working state, :371-374 excludes the resident for a
  move it should take. There the fix is the opposite: the resident takes its own tray once its bay's transition is in
  the plan (works in the fill at log 16267, 17837). **SW2-1284 may need two changes**, one in tray assignment and one
  in AGV assignment.
- Host: 62 GiB RAM, 24 cores. Container: no memory limit (`ulimit -v` unlimited), has `rosbag2_py`, sees `~/volley`
  but not `~/Downloads`, the notes folder or the scratchpad.

## Principle: reproduce at the scheduler level, not the full sim
The scheduler plans from one request. Replaying the exact failing request in a scheduler test takes about a second and
is deterministic. A full Arkona sim (collision table ~70 s, ~13 min wall per fill at RTF 15) is a final check only.

## Phase 1: extract the failing requests from the bags (read-only, no build)
- Script (python, `rosbag2_py`) reads `/scheduler/plan/_service_event` and `/central/plan_request` and writes each
  request (garage state + jobs) as a scheduler scenario initial state + plan input (`test/scenarios/README.md`;
  SW2-1199's `repro/state_to_yaml.py` as the starting point).
- Picks: fill first failure (INSERT b1 + REBALANCE, and the INSERT-b1-only retry), mirror INSERT b2, **first drain
  failure (23:27:35)**, and the last successful fill insert with a tray in the other BLift (log 16193-16267) as a control.
- Staging, Jon chooses:
  - (A) gitignored `~/volley/artifacts/sw2_1284/` (script, outputs), next to the existing bag hard link; or
  - (B) script and outputs in the container's `/tmp` (written and read back through `volley-in-container sh`), results
    copied to the notes folder. The bags still need to be visible to the container: the fill bag is already hard-linked
    in `artifacts/sw2_1284_fill/`; the drain bag would be hard-linked the same way (no copy).
  Either way everything is removed at the end and `git status` checked clean.

## Phase 2: reproduce and pin the cause (needs Jon's go-ahead: branch switch, build)
- Branch `jmg/SW2-1284/<slug>` from `origin/main`; tell Jon before switching; `git status` clean; no other session
  building (#1076, #1079 sessions share the tree); `rm -rf build/scenario build/launcher` first.
- Local, never-staged scenario test replaying each request on main; expect the logged message.
- Layout for that test: point the test at the AS_RUN layout **by path** if the scenario loader allows it (to check).
  If it must go into `install/site_config/share/site_config/layouts/`, the file is `203_arkona_court.yaml` (already
  there for Foxglove); tell Jon first and remove it when done, since other sessions run tests from the same install/.
- Temporary logging (one showable `git diff`, restored with `git restore`): tray moves after AssignTrays (tray, source,
  destination, job, creating step); in the blocker scan, the root-path pose and collision ids that query true against
  the other BLift's tray; the AGVs' lift state; for the drain, the round in which the clearing move becomes a root and
  the bay state in `state.working_state` at that point. Try `cost_audit` / plan viewer first.
- **Gate (a), decides what "unblocks Arkona" means:**
  - **Real geometry** (the two BLift trays conflict on this draft layout): the deliverable to Jon L is a layout
    finding (the two BLifts cannot hold trays side by side as drawn); the scheduler change is a safety and clarity fix
    that turns the deadlock into an honest early failure ("t408's route is blocked by t133 in b2"). It does **not**
    unblock the site metrics by itself.
  - **Artefact of one root-path pose** (rotation, reciprocal heading, first VRC stop, footprint mask): the route or the
    mask needs fixing too, and that change is what unblocks the site.
- Gate (b): the drain mechanism, decided separately (blocking move vs. bay-clearing move with the resident excluded).

## Phase 3: fix and tests
- Change 1 (tray assignment, fill): blocking-tray resolution treats trays in a bay that is not READY_TO_RETRIEVE **in
  the planned working state** as immobile (the `BuildImmobileTrayFilter` set #1075 used for the empty-tray search), so
  the job's own bay, transitioned inside the plan, is not frozen.
- Change 2 (AGV assignment, drain, if gate (b) shows it): the resident of a bay whose transition to retrieve is in
  the plan gets an edge cost for the move of the tray it stands under (keep :371 for every other move).
- Plus, from gate (a): the route/mask fix, or a layout note for Jon L.
- Not the lead: letting a resident take a move out of a bay that stays open to a patron.
- Committed regression test on a checked-in layout: `5675_pecos_all` BL148 holding a tray in READY_TO_INSERT with a
  root move whose path conflicts with it; written first, failing on main. Fallback if BL148 cannot produce the
  conflict: a small two-BLift layout, preferably in the scheduler's test tree if the loader allows (vs.
  `src/common_ros/test`, possibly CMake/install changes): put both options with their size to Jon.
- Cases: (a) a tray in a READY_TO_INSERT/VEHICLE_INSERTED bay is never moved as a blocker; (b) a tray in a
  READY_TO_RETRIEVE bay still can be; (c) the Arkona requests plan on the first attempt, **only if gate (a) found an
  artefact** (local check); (d) the job's own bay tray is still movable after its in-plan transition; (e) drain: the
  resident takes its own bay's clearing move (if change 2).
- Recordings: any existing recorded plan that today moves a tray out of a non-retrievable bay as a blocker will change;
  list each as a finding, not just re-record.
- Stack overlap: `tray_assignment.cpp` rewritten by `jmg/SW2-1252`/`SW2-1171` (+-198 lines) and touched by
  `jmg/SW2-1190`; `agv_assignment.cpp` hunks 360-378 by SW2-1252. Exact overlapping hunks reported once the patch exists.
- Checks: `volley-in-container build scheduler`, `SCHEDULER_CHECK_RECORDINGS=1 volley-in-container test scheduler
  scheduler_advanced_tests`, `volley-in-container tidy`.

## Phase 4: final sim check (optional, Jon decides)
One fill and one drain on Arkona with the fix at RTF 15 (layout, floor spec, params staged into install/, removed
after), memory-capped as below. Takes the container's CPU from the other sessions for about half an hour. Pass: fill
passes 16 inserts and drain passes 28 retrieves without the deadlock (only meaningful if gate (a) found an artefact).

## OOM: handle without risking the machine
- No uncapped rerun of the 100 %-full drain. First get that run's sim log (from shortly before the crash to the end),
  kernel log lines around the kill (`journalctl -k`) and scenario from Jon L.
- Replay only the request being planned when it died, capped **per test process** (not the container):
  `volley-in-container sh 'ulimit -v 16000000; timeout 300 /usr/bin/time -v <test binary> --gtest_filter=...'`
  (`ulimit -v` limits address space; 5 min wall). Bad_alloc or timeout instead of a kernel kill; peak RSS reported.
- Check whether the search that grew is one `kMaxExpansions` (path_search.hpp:17) bounds at all, and whether a cap on
  expansions bounds memory there (large nodes or a growing open list do not).
- A sim run, if ever needed, under `systemd-run --user --scope -p MemoryMax=16G`; `docker update --memory` on the
  shared container stays Jon's call.
- Deliverable: a separate ticket text. Not fixed in SW2-1284.

## Order and approvals
Jon: pick staging A or B -> Phase 1. Same message: ask Jon L for the OOM run's log (waits on him).
Phase 2 needs the go-ahead to switch and build. Phase 4 optional. Nothing committed, pushed or posted without Jon.

## Jon's decisions (2026-11-18)
- Phase 1 staging: (A) gitignored `~/volley/artifacts/sw2_1284/` (+ bag hard links), removed at the end.
- **The deliverable is a fix (code or config), not only clearer logs or error messages.** If gate (a) finds real
  geometry, the fix includes the layout/config change (proposed to Jon L for the draft layout) and whatever scheduler
  change makes Arkona fill and drain; an honest early failure alone is not enough.

## Phase 2 revised after the parent's Phase 1 review (2026-11-18)
- **Replay the raw request, not a translation.** No tool feeds a dumped PlanRequest to the scheduler today
  (`git grep -i 'replay\|PlanRequest.*yaml' origin/main -- src/planner/scheduler src/scenario`: none). Proposed: run the
  scheduler node alone (AS_RUN layout, the run's params) and call `/scheduler/plan` from a small Python client that
  loads `plan_NNNN_request.yaml` into the message (`rosidl_runtime_py.set_message_fields`) and diffs the response with
  `plan_NNNN_response.yaml`. Same entry point as the sim; no scenario conversion; no C++ test code. The scenario format
  is used only for the committed regression test.
- **Round trip first, on the repro's commit.** Pass = #28, #30, #78 return the same failure text and #25, #76 the same
  plan (tray moves, AGVs, destinations). If a control differs, something was lost or the build differs and no
  conclusion is drawn. Build `48b1856b` detached (one more build of the shared tree; or a separate worktree with its
  own build/install, isolated but a full workspace build: Jon chooses), then repeat on the `origin/main` branch.
- **First thing the logging prints:** for #25, #28, #30 side by side, the destination the open-space search chose and
  the full root path; for every blocker, the root-path pose (any floor, not only 0) and collision ids that query true.
  For drain #76 vs #78, the bay each retrieve chose, before anything else (b2 = its own clearing with the resident
  excluded; b1 + t323 as blocker = the fill's mechanism).
- Notes: PR #1073 (AGV/tray constants, collision geometry) is open; if it merges mid-work the collision table and maybe
  the result change. The AS_RUN collision table (~70 s) is cached per layout in the container: check the cache key
  cannot collide with a checked-in layout, remove it at the end. Temporary logging is one `git diff`, restored with
  `git restore`; everything under `artifacts/sw2_1284`, nothing staged.
- Checkout: `jmg/SW2-1211/check-before-mutating` at `9bcf7f662` (Jon rebased the five active branches); #1079 awaits
  re-review, so ask Jon for the order before switching. `origin/main` is now `38dfe352a` (#1076 renames merged).

## Parent review of Phase 2 (2026-11-18): additions
- Reproduces on origin/main 38dfe352a identically: SW2-1274 and the #1076 renames are ruled out as factors.
- `bay_readiness_ratio` 1.0 is part of the reproduction; check #28, #30, #78 with 0.5 (a workaround if one plans).
- Keep layouts apart: fill = AS_RUN, drain = current; gate (a) answered per layout; tests name their source layout.
- 2b logging additions: (5) failing round of AGV assignment: tray roots, AGVs with an edge cost per root, AGVs
  skipped at :371-374 with bay and state, matching result; (6) per blocker: bay state of its node in
  `state.working_state`, and the destination picked for its unblocking move; (7) root tray collision id loaded vs
  empty next to the pose that queries true.
- After 2b: 3-line prototype (trays in bays not READY_TO_RETRIEVE in the planned state are immobile for blocking
  resolution), rerun the five requests; show Jon before polishing.
- Memory: add `5675_pecos_all` load/build numbers as reference; count processes holding a collision table in a full
  sim; Jon L's RAM (Jon asks). Keep both OOM explanations in the ticket text. One scheduler_node (~8 GB) at a time.
- Diagram: per request, the two BLifts, residents, the root tray's route and the pose that queries true.

## Fix 1 design guidance (parent, 2026-11-18; checked on main 38dfe352a, stack tip 93dbe4f47, SW2-1190 dbc7c9cfb)
- Build around the immobile-tray SET: `BuildImmobileTrayFilter` keeps its signature (stack renames it
  `BuildImmobileTrayMask`, same shape); `ResolveRequest::immobile_trays` survives on the stack. No signature changes, no
  search parameters, no `IgnoredObstacles` (stack only), no scheduler.hpp edit (stack and SW2-1190 both change it).
- Helper: free function in tray_assignment.cpp's anonymous namespace, depending only on `DiscreteGarageState`
  (`CollectTraysInClosedBays`), placed away from SW2-1190's insertions (its lines 71-81: `CollectLastTrayEvents`,
  `CollectAgvsWithPendingMoves`).
- Seed the set where requests are born / one place; searches inherit via `request.immobile_trays`. The direct blocker
  scan in `AssignTrays` must not pick a closed-bay tray (skip or assert); a no-path failure names the tray and its bay.
- Keep "never the root tray" explicit and tested.
- `AssignEmptyTrayToMove`: union the helper's result with #1075's inline set, existing lines untouched (SW2-1272
  narrows #1075's rule later; then the closed-bay rule is what protects an open bay's empty tray). Do not merge the two
  rules into one function with a flag.
- One predicate "may a tray leave this bay" shared with agv_assignment.cpp:371-374, in a header both files already
  share if one fits without colliding with the stack; else leave :371 and note the follow-up.
- Note the constants measured with (#1073 open: changes footprints and every collision table).
- Tests: (a) closed-bay tray never moved by blocking resolution, (b) READY_TO_RETRIEVE bay tray still movable, (c) root
  tray in its own bay still moves, (d) empty-tray search still skips closed-bay trays.

## Scope after the root cause (parent review, 2026-11-18)
- Drain #78 chose b1: **same mechanism as the fill**. The AGV-assignment "change 2" (resident takes its own bay's
  clearing move) is **dropped**.
- Fix 1 is correct but does not unblock Arkona. Honest headline for the five requests: controls identical; #28, #30,
  #78 still fail, at a later stage (pre-motion validation "Cannot find path"), without planning to pull a tray out of
  an open bay. Jon decides whether SW2-1284 closes with fix 1 or stays open until ticket A.
- "Captive VRC" is not modelled anywhere (`git grep -i vrc` finds nothing in traversability_mask, agv_assignment,
  validation). The shared x,y of VRC stops stands in for it geometrically for trays; an unloaded AGV only collides with
  a tray's legs (traversability_mask.cpp:64), so assignment's cost passes "under" a tray on another floor while
  validation says no path. Related open tickets: SW2-488, SW2-271, SW2-315, SW2-1187.
- Recommended split: SW2-1284 = fix 1 + a failure reason that names the cause (at least in the PR text; in the message
  if cheap: no AGV can reach the blocker's floor). Ticket A (unblocks two-BLift sites) and ticket B / SW2-488 comment:
  drafts in `new_tickets.md`, not created.
- Site angle for Jon to pass on (hypotheses, unverified): ratio 0.5 so one VRC stays free, or a non-bay lift; offer the
  Phase 4 sim with ratio 0.5 to confirm. #1073 changes footprints, not the shared x,y of VRC stops.
