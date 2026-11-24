# SW2-1287 design: plan an insert or retrieve while both BLifts hold a tray (draft, 2026-11-18)

Stacked on SW2-1284 (PR #1084, `c41833b9c`). Branch `jmg/SW2-1287/plan-while-vrcs-are-held` (local, prototype only,
uncommitted). Reproduction material: `../SW2-1284_blift_idle_agv_deadlock/repro/` (staged into `~/volley/artifacts/
sw2_1284/` for replays; remove at the end).

## Problem (from SW2-1284's analysis)
With every BLift holding a tray in a bay that is not ready to retrieve, every VRC platform is at the insert floor and
no AGV can change floors except the one riding out of its own job's BLift. Tray assignment picks a destination for the
job's tray whose route needs other trays moved first (tier 1 allows blocking trays, at +30 s each), on a storage floor
no AGV can reach before the job's own ride. Pre-motion validation rejects the plan ("Cannot find path").

## Idea
When that is the case, give the job's tray a destination that needs **no** blocking moves: first a parking spot
reachable without moving a tray, otherwise a waypoint stash on a storage floor. The AGV under the tray lifts it, rides
its BLift's VRC up and sets it down. This frees the BLift and its VRC at once, and puts that AGV on a storage floor.
The stashed tray is reparked by a later plan (the existing clear-waypoints job), when an AGV and a free VRC exist.

Everything needed exists: `OpenSpaceSearchEnvironment` takes `max_blocking_trays` (0 = no blocking trays), and
`FindDestinationForRootTray` already has the waypoint-stash tier; it is only used today when tier 1 finds nothing.

## Gate
Only when both hold, in tray assignment's working state:
1. the job's tray stands on a BLift node, and
2. every other VRC's floor-0 stop holds a tray in a bay that is not ready to retrieve (SW2-1284's "held" set), i.e.
   no other VRC can move.
Plain lifts are never held, so layouts with a separate lift (Pecos: VRC 1) keep today's behaviour.

## Prototype evidence (2026-11-18)
`FindDestinationForRootTray`: when the gate holds, run the open-space search with `max_blocking_trays = 0`, then the
stash tier with 0, and use the result if any; else today's tiers.
- Ungated (any root in a BLift): Arkona #28, #30, #78 plan; but `RetrieveJob.QueuedRetrievesWithAgvUnderEmptyTrayInBay`
  (Pecos Showcase: BL148 plus the free plain lift VRC 1) changes its recorded plan. Hence the gate.
- Gated: `SCHEDULER_CHECK_RECORDINGS=1` suite 151/0, no recorded plan changes. Replays on the scheduler alone:
  - #28 (insert at BL1): plans, 5 commands: agv-3 lifts tray-408 in BL1, BL1 transition to retrieve, VRC 1 to floor 1,
    agv-3 drives 135 > W162 and lowers (stash).
  - #30 (insert at BL2): mirror, agv-2 takes tray-133 up VRC 2 to W163.
  - #78 (drain retrieve): plans, 124 commands.
  - controls #25, #76: identical to the recorded plans (their tray already had a destination with no blocking moves).

## Open questions (to settle before implementing)
1. **Stashed trays in a busy fill.** A stash is reparked only by a later clear-waypoints job. During a fill the garage is
   rarely idle; stashed trays may pile up on storage-floor waypoints and block routes. Needs one Arkona sim run (fill,
   then drain) with SW2-1284 + this change to see whether the run completes. Also check when dispatch queues the
   clear-waypoints job.
2. **Zero blockers is stricter than needed.** Blocking moves on a floor where an available AGV already stands are fine.
   Refinement: allow blocking trays only on floors that hold an available AGV. Start with zero; refine if the sim shows
   needless stashes.
3. **The AGV under the stashed tray.** After lowering, the AGV stands under the stashed tray on a waypoint; check it does
   not block the next plan (SW2-1248 territory: parked AGV on a route).
4. **SW2-1288.** Not required for this: the change avoids plans that need an unreachable floor. SW2-1288 still makes
   other such plans fail early with a clear reason.

## Implementation sketch (after the questions)
- `tray_assignment.cpp`: a file-local `IsEveryOtherVrcHeld(layout, state, root_node_id)` built on
  `CollectTraysHeldInBays`; in `FindDestinationForRootTray`, a first tier with `max_blocking_trays = 0` (spot, then
  stash) when the root is in a BLift and the gate holds. No signature changes.
- Tests on `5675_pecos_all`: BL148 holds a payload (vehicle inserted) with an AGV under it, VRC 1's stops disabled
  (131, 184), floor 1 full except a spot behind a tray, no AGV on floor 1: the insert plans a destination with no
  blocking move (a waypoint stash), and the plan passes motion planning. Control: VRC 1 enabled -> today's plan.
- Arkona replays as a local check; one sim run as acceptance.

## Stacking
Branch from `jmg/SW2-1284/blift-idle-agv-deadlock`; PR based on it until #1084 merges, then retargeted to main.

## Parent review (2026-11-18) and what it changes
- **Frequency, not an edge case.** The fill starts with an empty tray on every spot, so with zero blocking trays no
  spot is ever free and every gated insert ends on a waypoint (#28: W162). With ratio 1.0 the gate holds for most inserts.
  The normal outcome becomes "payload stashed, parked later": double handling of every payload, dependent on when
  dispatch queues the clear-waypoints job, on waypoints that are the travel lanes. Open question 1 decides whether the
  design works; run the sim before production code (count stashes, waypoints in use over time, failures for lack of a
  stash).
- **The stash lands on the VRC approach (checked).** On floor 1, VRC 1's stop 135 connects only to W162 and W164
  (layout edges); the prototype stashes tray-408 on W162 with agv-3 under it, blocking one of the two ways onto VRC 1.
- **Alternative without double handling: two legs in one plan.** Ride up, set the tray down with zero blocking trays,
  then resolve the real destination from that state with the riding AGV on the floor to move the blocker, then park.
  The explicit-destination path has an "advance the root one step and retry" tier (tray_assignment.cpp ~:298-345); the
  no-destination path that inserts use has none. Cost: AGV assignment must give the blocker move to the AGV actually on
  the floor; today it costs unreachable pickups (a1, 33.9 s), so this needs SW2-1288 first. Trade-off for Jon: stash now
  (simple, double handling), or SW2-1288 then two legs.
- **Gate.** The topology gate (`IsEveryOtherVrcHeld`) is safe for a first version; the real condition is "no AGV other
  than the rider can reach the destination's floor before the root leaves" (an AGV already on a storage floor can
  serve blockers there; a disabled or busy plain lift is the same trouble without matching the gate). Evaluated in tray
  assignment's working state, so a second job in the same plan sees a VRC the first freed: add a two-insert test.
- **Stash of a payload tray:** check a retrieve of a payload still on a waypoint plans (heading not enforced at a stash),
  what patron-facing status shows while the payload is on a waypoint (#1067, #1068), and that callers setting
  `is_waypoint_stash_allowed = false` (`ResolveByEvictingAgvs`) are unaffected.
- **Stack (checked):** SW2-1252's `tray_path_search::OpenSpaceOptions` has `illegal_poses`,
  `is_retrieval_heading_enforced`, `is_waypoint_stash_allowed`, but no blocking-tray limit
  (`git show origin/jmg/SW2-1252/best-first-search:src/planner/motion_planner/include/motion_planner/tray_path_search.hpp`).
  The change needs that option added on the stack.

## Step 0 (before more design): does Arkona need SW2-1287 now?
One Arkona fill (then drain) in the sim with SW2-1284's fix and `bay_readiness_ratio` 0.5, so one BLift usually has no
readiness tray and its VRC stays free. If it completes, Jon Lessner is unblocked by a parameter, and SW2-1287 can be
done properly (SW2-1288, then two legs). Uses the shared container for about half an hour (two collision tables, ~15 GB
each when built): needs Jon's go.

## 2026-11-18: stash PR started (branch jmg/SW2-1287/plan-while-vrcs-are-held, stacked on c41833b9c)

- `tray_assignment.cpp`: `IsBlift`, `IsEveryOtherVrcHeldByBay`, `CollectVrcApproachPoses` (VRC stops and their
  edge neighbors, as final-destination-only illegal poses with the root tray's collision id). In
  `FindDestinationForRootTray`, when the root tray is in a BLift and every other VRC root holds a tray in a bay
  that is not ready to retrieve: search a parking spot with 0 blocking trays, then a waypoint stash with 0
  blocking trays off VRC approaches; otherwise the existing search. No LOG_INFO.
- Test `TrayAssignment.StashesTrayLeavingTheOnlyFreeVrcOffVrcApproaches` on new fixture
  `360_w_broadway/parking_full_empty_tray_in_bl300` (Broadway: one VRC 116/221/300 rooted at BLift 300;
  approach waypoints 106, 210 — the W162 analogue). To check after build: fails without the exclusion.
- Open: on single-VRC BLift layouts (Broadway) the gate holds vacuously, so every move out of the BLift
  prefers a zero-blocker spot. Decide with Jon whether that is wanted or the gate should need >= 2 VRCs.
- Not built yet: the ratio-0.5 fill sim runs from install/ until ~16:15.

## 2026-11-18: step-0 sim, Arkona fill, #1084, ratio 0.5 (artifacts/sw2_1287_sim)

- First start failed: vrc and bay libs stale vs yasminx (only launcher, scenario built). Rebuilt
  `volley-in-container build launcher scenario sim bay vrc lift central central_api scheduler vecs vis agvhito
  map_server sim_metrics` (36 pkgs). rest_api dies on INSTALLATION_ID in local sim (same in Jon L's log).
- Ratio 0.5 => ceil(0.5 x 2) = 1 insert-ready BLift (b2 first in prioritization); b1 stays tray-free, VRC 1 free.
- At 15:40: 74 inserts (Jon L deadlocked at 16), no process died. Transients, all recovered on retry:
  "no AGV has a cost" (tray on a moving AGV), INSERT+REBALANCE "cannot arrive at node 2: aX is idle there"
  (next attempt ~50 ms later succeeds with the AGV in b2), 4 x pre-motion "Cannot find path" for unloaded
  cross-floor AGV moves (SW2-1288 mismatch).
- Memory: sim-central (scheduler + dispatcher) 14.6 GB RSS 14:53-15:13; 21.2 GB RSS / 23.4 GB HWM at 15:18;
  flat at 20 GB since (watchdog every 10 s). Only scheduler anomaly in that window:
  `SIPP failed: n_closed=5000000 n_discovered=12340490` for a2 325@90 -> 127@90 (floor 3 -> 1, unloaded) at
  15:14:11, repeated 15:14:50 with no further growth. Inference by elimination at 5-min resolution, not
  measured per search: no bag recorded. Lead for Jon L's drain OOM (ask for `SIPP failed: n_closed=5000000`).

## 2026-11-18 15:43-15:51: ratio-0.5 fill stalled at 77 (dropped rebalance)

- 15:43:55 `SIPP failed: n_closed=5000000 n_discovered=12564266`, a5 unloaded 405@90 -> 202@90 (floor 4 -> 2);
  watchdog (10 s) shows sim-central RSS 20 -> 21 -> 22 -> 23 -> 25 GB from 15:43:26 to 15:43:56, growth stops at
  the failure line: the search itself grows memory (~5 GB here; ~1.3 kB per closed state if all of it).
- Same second: `Failed to plan REBALANCE_GARAGE job ... CHUGG failed ... | Job was not retained.` Nothing
  re-requests a rebalance (dispatch.cpp adds one only at AUTO start and on /central/rebalance_garage), so b2 stayed
  ready to retrieve, no bay was insert-ready, patron 78 never arrived. Quiet from 15:48:05.
- Manual `ros2 service call /central/rebalance_garage std_srvs/srv/Trigger "{}"` (domain 85) at 15:51:14 -> insert
  78 at ~15:51:30. So ratio 0.5 is not a clean workaround: one SW2-1288 mismatch -> SIPP cap -> dropped rebalance
  -> fill stalls. Candidate follow-up: dispatcher retries a failed rebalance (or the scheduler requests one when a
  bay is short of its target), independent of SW2-1287/1288.

## 2026-11-18: review applied (parent review of stash_wip.diff)

- Gate: `is_root_tray_in_blift && is_another_vrc_in_layout && !is_any_other_vrc_available` (positive helpers `IsAnyOtherVrcAvailable`, `IsVrcAvailable`, per Jon); needs >= 1 other
  VRC, each held by its bay or with every non-root stop disabled (`IsVrcUnavailable`). Broadway (one VRC) no
  longer qualifies; Broadway fixture removed.
- `CollectVrcStopAndNeighborPoses` with `LargestPayloadCollisionId` (PAYLOAD + last resource window).
- Search order: without blockers first (parking, then stash off VRC stops), else the existing search; one tail.
- Tests on 5675_pecos_all (node 184 = VRC 1 floor-1 stop disabled): StashesTrayOffVrcStopsWhenNoOtherVrcIsAvailable
  (expects not in {131,132,184,180,185,148,158,190,197}, no required moves), ParksTrayInFreeSpotBeforeStashing...
  (p157 free), control StashesTrayNextToItsBliftWhenAnotherVrcIsAvailable (expects 158: prediction, verify on build).
- Not yet: full Plan() scenario, two-insert request, PR text listing layouts that can meet the gate.

## 2026-11-18 15:54-15:56: OOM reproduced in the ratio-0.5 fill (watchdog stop at 80 inserts)

Watchdog (artifacts/sw2_1287_sim/watchdog.log, 10 s) vs SIPP failures (sim.log), wall clock:

| time | sim-central RSS | host available | event |
|---|---|---|---|
| 15:53:08-15:54:28 | 26 GB | 13 GB | |
| 15:54:48-15:55:08 | 28 -> 31 GB | 12 -> 9 GB | 15:55:12 SIPP failed n_closed=5e6, a? 405@90 -> 202@90 (INSERT b2 + REBALANCE) |
| 15:55:28-15:56:09 | 30 GB | 10 GB | 15:55:51 same search again (retry), a3; no growth |
| 15:56:29-15:56:39 | 33 -> 35 GB | 8 -> 5 GB | 15:56:42 SIPP failed, a2 406@90 -> 202@90; watchdog STOP at 15:56:39 |

- Memory steps up with each capped SIPP search: 14.6 (baseline, both tables) -> 20 (15:14) -> 25 (15:43) -> 30
  (15:55) -> 35+ GB (15:56). Some retries reuse the memory (no growth), others add ~5 GB. All searches are unloaded
  AGVs sent across floors (405/406 floor 4 -> 202 floor 2) that motion planning cannot route: the SW2-1288
  mismatch. Retries repeat the same infeasible request every ~40 s.
- On a 32 GB machine this kills the sim within a few such searches; Jon L's drain OOM fits. Ask Jon L for
  `SIPP failed: n_closed=5000000` lines before the kill.
- Fix directions: (1) SW2-1288: reject the unreachable assignment before motion planning; (2) bound SIPP by
  memory/time, not only n_closed, and release memory after a failed search; (3) dispatcher stops retrying an
  identical failing request.

## 2026-11-18 16:07: rebased (parent session, at Jon's request)

- main 5511e291b (#1083 merged); SW2-1284 c41833b9c -> bb67b8c7d (pushed, PR #1084); SW2-1287 checkpoint
  2d4c59358 -> 5fa9d24d7 (not pushed). Uncommitted kNoBlockingTrays -> no_blocking_trays carried over.
- Rebuilt scheduler on 5fa9d24d7 + the rename: 0 warnings; SCHEDULER_CHECK_RECORDINGS=1: 154 tests, 0 failures.

## Conflict with SW2-1252 (2026-11-18, from the sw2-1252-pr session)

- SW2-1252 (jmg/SW2-1252/best-first-search) removes the open-space search's max_blocking_trays limit, which the
  stash (find_solution_moving_no_other_trays, no_blocking_trays = 0) uses. Whichever merges second adds it back as
  an OpenSpaceOptions field. Details: shared notes folder SW2-1252_pr_prep.md. That session works read-only on refs
  in the shared checkout (no branch switches, edits or builds).
