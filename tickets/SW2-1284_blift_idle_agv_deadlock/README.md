# SW2-1284: BLift insert/retrieve deadlocks when an idle AGV is already in the BLift

Status 2026-11-18: code read on `origin/main` `63a162f1b`. Repro package shared by Jon Lessner on 2026-11-18 as
Drive folder `SW2-1284_repro` (id `1n_B7AGwAgcPA59XyAsBI6LoU8czebvyw`; found via Gmail share notice and Drive
search `'1n_B7AGwAgcPA59XyAsBI6LoU8czebvyw' in ancestors`). Contents listed: README, `install_files/` (layout,
BLift floor spec, params, scenarios, events), `drain_115_loaded/` (`sim_drain_115.log` 8.9 MB, CSV, metadata.yaml,
inputs), `fill_full_123_trays/` (`203_arkona_court_AS_RUN.yaml`, metadata.yaml, inputs). **Not in the listing:**
`sim_fill_full.log` and the bag data files (1.7 and 7.1 GiB), which his README says are there. The Drive connector
returns base64 into context, so the logs need a local download (no rclone/gdown on the host).

Package README timeline: fill 22:21:27 a3 rides VRC 1 into b1 with t408; 22:21:45 a2 rides VRC 2 into b2 with t133;
22:21:48 first "tray-move destination arrival infeasible: a3 cannot arrive at node 2"; drain 23:02:05 first
transient (one BLift occupied), 23:27:30 a4 into b1 with t510 while a3 idle in b2, then 87 ERROR rows.

## Ticket facts
`acli jira workitem view SW2-1284 --fields summary,status,description,issuelinks,comment,attachment --json`
- Fill: a2 idle in BLift b2 (node 2) under t133, a3 idle in b1 (node 1) under t408, both bays VEHICLE_INSERTED.
  Error: "Failed to assign AGVs: tray-move destination arrival infeasible: a3 cannot arrive at node 2: a2 is idle
  there with no scheduled departure" (and a2 -> node 1 / a3).
- Drain: a3 idle in b2, a4 rides into b1 with t510, then "a1 cannot arrive at node 2: a3 is idle there" (prefix
  not quoted in the ticket, so pickup vs destination is unknown).
- No attachments, no comments, no links.

## What the code says (origin/main 63a162f1b, `src/planner/scheduler/src/agv_assignment.cpp`)
`git show origin/main:src/planner/scheduler/src/agv_assignment.cpp`
- The fill message's prefix comes only from `AssignAgvToTrayMove` line 444-448: the **destination** of a3's tray
  move is node 2. A pickup failure would read "Failed to assign AGVs: aX cannot arrive..." (line 677-680). So the
  reporter's reading ("a different AGV is sent to the job's tray") does not fit the fill message as quoted: a3 is
  carrying *some* tray *into* b2. A tray move ending at a bay node is a bay fill (`ExpandReadyForInsertJob`,
  job_expansion.cpp ~512, dest `MakeBayInboundPose`) or a retrieve; reparks go only to Parking/EV nodes
  (motion_planner `blocking_tray_search.cpp:119`).
- `OrderArrivalAfterPriorOccupant` (555-570) fails when the occupant has no event in `last_event_by_agv` **yet**.
  Within one matching round, AGVs are processed in `BuildAgvOrderDag` order (274-297), which orders only by
  pickup blocking (`FindAssignedAgvsBlockingPickup`), not by destination occupancy. So if the occupant is
  assigned in the same round but processed later, the arrival fails although the occupant would leave. Crossed
  arrivals (a3 -> node 2, a2 -> node 1) are exactly what such a round produces, in either processing order.
  **Hypothesis H1, unverified.**
- `ComputeAgvAssignmentEdgeCosts` 371-374: an AGV standing on a bay node gets **no cost for any tray move**
  unless that bay is READY_TO_RETRIEVE in the working state. Insert adds a transition to retrieve first
  (job_expansion.cpp 461), applied by `ApplyNonTrayRootEvents` before costs, so the resident is eligible for an
  insert; for a bay in another state it is invisible to `AssignAgvsOnTrayNodes` (`is_reachable` false), so the
  SW2-1199 preference cannot apply. **H2, unverified.**
- `ComputeAgvPickupDuration` (825-838) plans a path from the AGV pose to the tray at `ChoosePickupHeading`;
  `ComputeTravelDuration` returns zero only when the poses are equal. If the resident's heading is 90 degrees
  off the tray's and a BLift on a floor with no AGV edges has no rotation either, there is no path, no cost,
  and again no SW2-1199 preference. **H3, unverified; needs the layout.**
- Commit `348130d4c` (SW2-1199, `AssignAgvsOnTrayNodes` 131-157) is in main and in the repro's base.

## Conflicts with the stack (step 4, from `git diff -U0 origin/main...<branch> -- <file>`)
- `jmg/SW2-1252/best-first-search` and `jmg/SW2-1171/motion-failure-reasons` change the same hunks of
  agv_assignment.cpp (122 lines): 71-72 (`AgvAssignmentState`), 172 and 189-190 (`MatchAgvsToTrayMoves`), 224
  (`AssignAgvs` loop), 360-378 (`ComputeAgvAssignmentEdgeCosts`, incl. the bay-state skip), 459, 572-574
  (`OrderArrivalAfterPriorOccupant`), 604, 688, 703, 724-737, 825-830. Any of H1-H3's fixes lands in one of
  these hunks; small textual conflicts expected, to be resolved on the stack after the fix merges.
- `jmg/SW2-1190/...`: tray_assignment.cpp only (+56/-10); overlaps only if the fix is in tray assignment.

## Next
1. Get the package (Jon). Then: first failing fill request and one failing drain request from the scheduler log
   -> scenario initial state (SW2-1199 tooling: `../SW2-1199_idle_agv_blocks_arrival/repro/state_to_yaml.py`).
2. Decide H1/H2/H3 from the trace; fix; scenario test on a checked-in layout with a BLift.
3. Full-garage OOM assessment needs the planner log of the drain run.

## Parent-session review of H1-H3 (2026-11-18, review only, not Jon's approval)
- Agrees the prefix pins a3's failing event to a tray move with destination node 2 (only :448 says it).
- Ranks **H2 first** (enabling condition), H1 second, H3 last. Precondition of the error: a2 has no entry in
  `last_event_by_agv` when a3's move is processed (`last_agv_by_node` is seeded at :226 from start nodes), i.e. a2
  was given nothing in this plan so far. :371-374 makes a resident of a bay not READY_TO_RETRIEVE invisible to the
  matching, which produces exactly that, and fits "one BLift recovers, two do not".
- H3 unlikely: a resident under its own tray needs no pickup move (:424-427).
- Open question to answer first from the log: **which tray does a3 carry to node 2?** A loaded/under-tray a3 only
  gets its own tray's move, so either t408's destination is node 2 (a bay fill taking the tray out of the other
  BLift: the SW2-1121 pattern; #1075 `e1411c5e4` is in the repro base, so check why its "trays in another bay are
  immobile" rule did not apply), or a3 already delivered t408 earlier in the plan.
- Base facts (parent ran `git merge-base --is-ancestor <c> 48b1856b`): 348130d4c (SW2-1199) and e1411c5e4 (#1075)
  are ancestors of 48b1856b; 45bf988ec (SW2-1274) is not.
- Suggested fix direction if H2: keep the :371 exclusion, add a narrow exception letting the resident take the
  move of the tray it stands under once the job's bay transition lets the tray leave.

### Log checks that decide it (when the package is local)
1. The failing plan request: jobs, BayReport state of nodes 1 and 2, tray and AGV poses (a2, a3, t133, t408).
2. Tray moves after AssignTrays: source and destination of the move a3 got (t408 -> 2?).
3. Whether a2 had any edge cost in the failing round (H2) or was assigned in the same round and processed after a3 (H1).

## Package on disk (2026-11-18)
`~/Downloads/SW2-1284_repro/` (outside the repo): extracted from Drive's four zip parts
(`SW2-1284_repro-20261118T160738Z-1-00{2..5}.zip`) plus the drain bag downloaded separately. 25 files, sizes match
the Drive listing. Logs: `fill_full_123_trays/sim_fill_full.log` (2.4 MB), `drain_115_loaded/sim_drain_115.log`
(8.9 MB). Bags: fill 1.86 GB, drain 7.66 GB. The fill used `203_arkona_court_AS_RUN.yaml`.

## CORRECTION from the logs (2026-11-18): the failure is the PICKUP arrival, not the destination
`grep -o 'with message: [^[]*idle there[^[]*' <log> | sed 's/a[0-9] cannot arrive at node [0-9]*: a[0-9]/aX.../' | sort | uniq -c`
and `grep -c 'tray-move destination arrival' <log>`:
- fill: 6x "Failed to assign AGVs: aX cannot arrive at node N: aY is idle there with no scheduled departure", 0x
  "tray-move destination arrival". Drain: 935x the same plain prefix, 0x destination.
- At the repro base `48b1856b` the wording is identical to main (`git show 48b1856b:.../agv_assignment.cpp | grep -n
  'arrival infeasible\|Failed to assign AGVs: {}'`: :448 destination, :680 plain). So every logged failure comes
  from `ScheduleAgvMoveToPickup` :677-680: a3 is sent to **pick up a tray at node 2**, where a2 stands. The
  ticket's quoted prefix is not in either log. The reporter's reading (another AGV sent to the resident's tray)
  fits; my earlier "a3 carries a tray INTO b2" reading and H1 as stated are withdrawn. H2 (resident excluded by
  :371-374, so SW2-1199's `AssignAgvsOnTrayNodes` cannot pick it) is now the lead.
- First fill failure, log line 18764: jobs `INSERT b1` and `REBALANCE_GARAGE` in the same request.

## Analysis plan, revised with the parent session's review (2026-11-18; review only, not Jon's go-ahead)
Ticket quote correction to carry into the summary for Jon: the logs say "Failed to assign AGVs: a3 cannot arrive at
node 2: ..." (pickup), not "tray-move destination arrival infeasible: ..." as the ticket says.
1. OOM first (grep only): SIPP / memory / SIGKILL in the drain log; which search, is there a bound; ticket text.
2. Fill timeline 22:21:00-22:22:00: jobs per failing request, b1/b2 states **read from the request**, poses of
   a2, a3, t133, t408, which tray a3 was sent for. If b2 is READY_TO_RETRIEVE in the request, H2 is out.
3. Question A: why is that tray in the plan (INSERT b1 + REBALANCE)? Find the tray move (job, source, destination,
   which expansion made it). Two fix families: tray stage should not move a tray out of a BLift awaiting an insert
   (check bay_rebalancing.cpp, bay-clearing calls in job_expansion.cpp; #1075 covers only the empty-tray search),
   and/or AGV assignment must let the resident take the move. Present them to Jon as separate options.
4. Drain: first occurrence of each distinct message (not a sample); the one-BLift transient 23:02:05 and the
   deadlock 23:27:35.
5. Test decision before any prototype: can the 23:02:05 one-BLift state be rebuilt on `5675_pecos_all` (BL148,
   idle AGV under its tray, bay not READY_TO_RETRIEVE, one more AGV)? If so that is the committed test; write it
   first and see it fail on main with the log's message. AS_RUN two-BLift scenario stays a local check only, never
   staged; layout/state files live in scratchpad or this folder.
6. Garage state from the bag only if the log lacks it.
7. Temporary logging only after Jon's go-ahead, on own branch, as a showable `git diff`, restored with
   `git restore`, `git status` clean after. Try `cost_audit` and the plan viewer first.
8. Prototype fix; test: (a) resident takes its own tray's move once the bay lets the tray leave, (b) a resident in
   a bay that must not be disturbed is still not assigned other work (why :371 exists), (c) one-BLift case plans
   on the first attempt without the retry.
9. Note why an AGV idles inside a BLift at all (floor 0 has no AGV edges, by design), for the PR text.
Builds share the build dir; sw2-1211-dgs has the checkout on its branch: ask Jon which goes first before building.

## Lead from the logs (2026-11-18, read-only; no build yet)
Setup for every command: `cd ~/Downloads/SW2-1284_repro`; `S='s/\x1b\[[0-9;]*m//g'` (strip colours);
`T='s/\[sim-central-8\] \[[A-Z]+\] \[([0-9]+)\.[0-9]+\] \[[^]]*\]: /\1 /'` (epoch + message).

### OOM: not in this package
`grep -n -i -E 'out of memory|bad_alloc|SIGKILL|killed|process has died|SIPP|memory' */sim_*.log` -> only `rest_api`
exit code 1 at start-up in both runs. The 100 %-full drain that ran out of memory is a different run; its log is
needed for step 1 of the plan.

### Fill (first failure 22:21:48, log line 18764)
`sed "$S" fill_full_123_trays/sim_fill_full.log | grep -n -E '\-> node (1|2)@|Bay [12] has changed state|Planning [0-9]+:: Task ID: [0-9]+ TRAY_MOVE|Failed job' | sed -E "$T"`
- 17793 a3 rides into node 1 with t408; 18684 b1 6->9 (VEHICLE_INSERTED). 18709 a2 rides into node 2 with t133;
  **18759 b2 2->3 (READY_TO_INSERT) at 22:21:48.40**, 0.24 s before the failing request.
- 18764/18765: `INSERT b1` + `REBALANCE_GARAGE` fail "a3 cannot arrive at node 2: a2 is idle there".
  **18785: the retry with `INSERT b1` alone fails the same way**, then "Failed to plan INSERT job" (18786).
  18831: `INSERT b2` alone fails the mirror way, "a2 cannot arrive at node 1: a3 is idle there".
- So an insert into one BLift plans a move of the tray standing in the *other* BLift, and that BLift's resident
  is not given it. Its bay is READY_TO_INSERT and no event of the plan transitions it, so `agv_assignment.cpp:371-374`
  gives the resident no edge cost: the SW2-1199 rule cannot pick it, another AGV is sent, and its pickup arrival
  fails at :677-680. **H2 confirmed as the reason the occupant has no event.**
- Earlier inserts that succeeded show the resident taking its own tray when its bay is in the plan: 16267
  "TRAY_MOVE Tray ID: 409 Dest: 130 Agv ID: 2" (a2 resident of b1), 17837 "Tray ID: 235 Dest: 408 Agv ID: 1"
  (a1 resident of b2).
- Unrelated transients earlier: 4 requests "no AGV has a cost for any tray move" with "AMIGA cost for a tray move
  whose tray isn't on a valid node" (t129, t134, t131, t409), each cleared on the next plan.

### Drain (first failure 23:27:35, log line 79077)
`sed "$S" drain_115_loaded/sim_drain_115.log | grep 'Failed job' | sed -E 's/.*Type: ([A-Z_]+).*with message: (.*)/\1|\2/' | sort | uniq -c`
- 935x "a1 cannot arrive at node 2: a3 is idle there" (the only "idle" message); 11+11 unrelated "Cannot find path".
- `grep 'Bay [12] has changed\|a[34] pose changed'` up to line 79077: 23:02:05 a3 rides into node 2 with t323 and b2
  goes 2->5->3 (a retrieve completes, empty tray left, READY_TO_INSERT); 23:27:30 a4 into node 1 with t510, b1
  2->5->3. Both BLifts READY_TO_INSERT with a resident under an empty tray; every later retrieve fails.
- Correction to Jon L's package README: 23:02:05 is a3 arriving in b2, not a failure; the first "idle there" in the
  log is 23:27:35 (`grep -n -m1 'idle there'`).

### Still open (needs a scheduler replay, i.e. a build)
Which expansion moves the other BLift's tray in an `INSERT b1`-only plan (and in the drain retrieve)? Not the
rebalance (fails without it). Candidates: blocking-tray resolution if the collision table says the two BLifts
conflict (they are 3.99 m apart in y; parking spacing shows heading 90 runs along x, so 2.21 m wide trays alone
should not overlap), or another expansion step. A replay with temporary logging of the tray moves after AssignTrays
answers it, and decides between "do not move the other BLift's tray" and "let its resident take the move".

## Parent review of the lead (2026-11-18, review only) and what it changes
- `ExpandInsertJob` adds only b1's transition to retrieve and a destination-less repark of the bay's tray; the
  READY_TO_INSERT reset is a separate job. The only step that can add a move of another tray is `AssignTrays` ->
  `AssignDestinationAndUnblockingMoves` (blocker scan: `collision_table_.Query(other, root_tray, other_tray.pose,
  root_path_pose)`). So the extra move is **blocking-tray resolution**. The unblocking move is the first tray root;
  b1's resident (lowered, so not "carrying") is matched to it and fails at :677-680; b2's resident is excluded at :371.
- **Fix direction changes.** The planner is trying to pull a tray out of a READY_TO_INSERT bay (open to a patron).
  Today only the :371 exclusion stops that, by accident. Lead fix candidate: in blocking-tray resolution, trays in
  bays that are not READY_TO_RETRIEVE are immobile (same `BuildImmobileTrayFilter` mechanism #1075 used for the
  empty-tray search), so the request finds another path or fails early with a clear "blocked by tN in bM" reason.
  "Let the resident take its own tray" is withdrawn as the lead fix.
- Separate question for Jon L: is the conflict real geometry? Find which root-path pose of t408 queries true against
  t133 and with which collision ids (needs the as-run collision table).
- Regression test idea: `5675_pecos_all`, BL148 holding a tray in READY_TO_INSERT, a neighbouring root move whose path
  conflicts with it; expect no move of BL148's tray.

### Data point against "the two BLifts always conflict" (fill log)
`sed "$S" fill_full_123_trays/sim_fill_full.log | sed -n '16100,16300p' | grep -E 'a1 pose|Bay 2 has|TRAY_MOVE'`
- 22:20:39-40: a1 rides into b2 with t235, b2 2->3 (READY_TO_INSERT) at 1794954040.13; the INSERT b1 plan at 16193-16267
  (same second) moves t132->134, t134->132 (unblocking) and t409->130 (a2, b1's resident), and does **not** move t235.
  So an insert from b1 with a tray in b2 does not always conflict; it depends on the root tray's path or collision
  ids (t409 -> 130 vs t408 -> ?), or a1 was still mid-lower ("lifted=in-between" at 16100-16200) when that plan ran.
- Lift state of a3 at 22:21:48 is not in the tracker lines; to confirm from the replay state (agv.tray_id).

## New Drive files 16:19 (2026-11-18)
`scheduler_dispatcher_from_first_failure.log` in each run folder (fill 8.5 KB, drain 730 KB). The fill one is a
filtered extract of `sim_fill_full.log` (sample timestamps 1794954108.649151509, .763534830, 1794954306.304733912,
1794954368.624019042 each `grep -c` = 1 in the full log). It shows the dispatcher's retry ladder for the first failure:
retry 0 `PLAN_JOBS_UNLIMITED` (INSERT b1 + REBALANCE), retry 1 `PLAN_JOBS_MAX_RESOURCES_EXIST` (same two jobs),
retry 2 `PLAN_JOBS_MAX_RESOURCES_NON_BUSY` (INSERT b1 alone) -> "Job was not retained". Nothing new for the cause.
Drain extract not downloaded; presumably the same kind of subset of `sim_drain_115.log`.
Still missing for the analysis: the 100 %-full drain run's log (OOM). Not in the folder (Drive search after 16:06).

## OOM: what to expect (reasoning from code, unverified; no log of that run yet)
- The A* used by SIPP (`motion_planner/path_search.hpp`) has a bound: `kMaxExpansions = 5000000u` (line 17), checked
  per expansion (line ~198). Expansions, not memory: every expansion can push several neighbours into the open set
  (boost fibonacci heap) and two `unordered_map`s (`predecessors`, `state_to_open`). A SIPP state is (source vertex,
  target vertex, safe interval, goal index): tens of bytes, a few hundred with map/heap overhead. Several discovered
  states per expansion x 5 M expansions = several GB for one search, before the bound is reached.
- `SippEnvironment::OnExpansion` (safe_interval_path_planning.cpp:140) stops only on reaching the last goal. If the
  goal cannot be reached (full garage: the blocking tray has nowhere to go, or a corridor is closed by an obstacle
  whose safe interval never ends), A* explores every reachable (vertex, interval) state: the worst case.
- "SIPP ran out of memory" is not a message in the code (`git grep -i 'out of memory' origin/main -- src` = none):
  it is the reporter's reading. A kernel OOM kill (SIGKILL) cannot be caught, so the planner prints nothing.
- Expected in the log of that run: the last scheduler lines are a "Planning N:: Task ID ..." or "Chugg Planning"
  for one event, then silence (no "Successfully planned", no "Failed job") for seconds to minutes, then ros2 launch's
  `[ERROR] [sim-central-8]: process has died [pid ..., exit code -9, ...]` (whole central process, so the dispatcher
  dies too). The kernel log (`journalctl -k`) would show "Out of memory: Killed process ... anon-rss:...".
  If instead the 5 M bound were hit, the search would return no solution and the scheduler would log a failure.
- Still to check with the log: which event and search; whether the request was a retrieve with no empty spot;
  whether other searches (blocking-tray search, open-space search) have bounds; peak RSS.

## Data inventory (2026-11-18)
Commands: `cat`/`head` of each input; `cut -d, -f7 drain_115_loaded/drain_115_rtf15.csv | sort | uniq -c`;
topic counts via `awk` over `*/metadata.yaml` (`name:` -> `type:` -> `message_count:`).
- Bags record the exact planner input: `/central/plan_request` (`interfaces/msg/PlanRequest`; fill 32, drain 1013),
  `/scheduler/plan/_service_event` (`interfaces/srv/Plan_Event`; fill 64, drain 2026 = request + response pairs),
  `/central/discrete_garage_state` (fill 11373, drain 31554), `/central/discrete_events` (fill 611, drain 2608),
  `/central/plan_response`, `/central/schedule`. 219 topics in the fill bag. Durations: fill 11388 s (3.2 sim-h),
  drain 31563 s (8.8 sim-h). So the failing request can be extracted from the bag directly (no state reconstruction).
- Drain CSV: 115 rows, 28 SUCCESS, 87 ERROR (columns event_type, payload_id, request/start/end time in sim s,
  destination_node_id, result).
- Fill events: 123 `patron_arrival`, `wait_for_job_completion: true`, smallest car 4.4186 x 2.2088 m. Drain events:
  115 `retrieve_request` in random order (seed 1). Scenarios: 5 AGVs, one per storage floor, starting under trays.
- `params_203_arkona_court.yaml`: only `bay.floor_spec: 203_arkona_court_blift`.
- AS_RUN vs current layout: small coordinate diffs (e.g. a node y 5.8217 vs 5.7302), as Jon L's README says.

## Foxglove staging (2026-11-18, REMOVE when Jon is done viewing)
- `ln ~/Downloads/SW2-1284_repro/fill_full_123_trays/{0_fill_full_rtf15_2026_11_17-22_14_57.mcap,metadata.yaml} ~/volley/artifacts/sw2_1284_fill/` (hard links, inode 60686339; gitignored)
- `cp .../fill_full_123_trays/203_arkona_court_AS_RUN.yaml ~/volley/install/site_config/share/site_config/layouts/203_arkona_court.yaml` (gitignored)
- Cleanup: `rm -r ~/volley/artifacts/sw2_1284_fill ~/volley/install/site_config/share/site_config/layouts/203_arkona_court.yaml`
- `ros2 bag info artifacts/sw2_1284_fill` in the container: duration 11387.8 s, start sim 1313.6 s. Failure at wall
  22:21:48 = 411 s after the bag's 22:14:57 start, x15 = ~6165 s into the bag (estimate).

## Proposal
See `proposal.md` (2026-11-18 draft, sent for review).

## Phase 1: plan requests from the fill bag (2026-11-18)
Staging (Jon chose A): scripts in `~/volley/artifacts/sw2_1284/` (`list_plans.py`, `dump_plans.py`, `probe.py`), bag
hard links `artifacts/sw2_1284_{fill,drain}/`. Run in the container with `python3 -P -W ignore` (`-I` drops ROS's
PYTHONPATH). Gotcha: this `rosbag2_py` ignores `set_filter`, so the scripts filter by topic name themselves.
- `list_plans.py artifacts/sw2_1284_fill`: 32 plan calls, all decode. None has a base schedule, active or planned
  jobs. Failures: #26 (seq 29, t=6058.8 s, INSERT b1 + REBALANCE), #27 (same), #28 (INSERT b1 alone), #30 (INSERT b2
  alone) with the "idle there" message; #4/5, #11/12, #15/16, #21/22 "no AGV has a cost for any tray move" (each
  followed by a successful INSERT-only retry). Controls: #25 (INSERT b2 + REBALANCE, t=5746 s, planned), #23.
- `dump_plans.py artifacts/sw2_1284_fill artifacts/sw2_1284/fill 23,25,26,28,30` -> `plan_00NN_{request,response}.yaml`.
- State in the requests (all AGVs `tray_id: 0`, i.e. lowered; VRCs 1 and 2 idle at floor 0):

| Plan | Job | Root tray in its BLift | Other BLift | Result |
|---|---|---|---|---|
| #25 | INSERT b2 | t235 loaded, node 2, a1 under it | t408 empty, b1 state 3, a3 under it | planned |
| #28 | INSERT b1 | t408 loaded, node 1, a3 under it | t133 empty, b2 state 3, a2 under it | a3 cannot arrive at node 2 |
| #30 | INSERT b2 | t133 loaded, node 2, a2 under it | t408 loaded, b1 state 9, a3 under it | a2 cannot arrive at node 1 |

- So the BLift-vs-BLift conflict is **not fixed geometry**: insert from b2 did not need b1's empty t408 moved (#25),
  but needed b1's loaded t408 moved (#30); insert from b1 needed b2's empty t133 moved (#28). It depends on direction
  and on payloads (car sizes) -> gate (a) leans to "artefact of a pose/footprint", to confirm in Phase 2.

## Phase 1: plan requests from the drain bag (2026-11-18)
- `list_plans.py artifacts/sw2_1284_drain > artifacts/sw2_1284/drain_plans.txt`: 1013 plan calls, 935 with "a1 cannot
  arrive at node 2: a3 is idle there"; first is **#78** (seq 80, t=26355.1 s, one RETRIEVE). Earlier and unrelated:
  #30-40 and #49.. "Pre-motion planning sanity check failed ... Cannot find path" (SW2-1248 family).
- `dump_plans.py artifacts/sw2_1284_drain artifacts/sw2_1284/drain 76,77,78`; summary with `yaml.CSafeLoader`
  (pure-Python `safe_load` is too slow on 75 KB states).

| Plan | Job | b1 (node 1) | b2 (node 2) | Result |
|---|---|---|---|---|
| #76 (t=24644.9 s) | RETRIEVE | state 3, empty t324, a2 under it | state 3, empty t323, a3 under it | planned |
| #78 (t=26355.1 s) | RETRIEVE | state 3, empty t510, a4 under it | state 3, empty t323, a3 under it | a1 cannot arrive at node 2 |

- Same shape, different outcome. From the sim log at 1794957941 (`sed "$S" .../sim_drain_115.log | grep -E
  'Planning [0-9]+:: Task ID: [0-9]+ TRAY_MOVE'`), #76 sent the car into **b1**: a2 (b1's resident) took t324 out
  (via reshuffles t324->327/326/325, t506, t505, t223, t321) and a4 brought t510 to 1@90; b2's t323 was not touched.
  #78 needs a move of t323 in b2. Which bay #78 picked, and why t323 must move (bay clearing of b2 with a3 excluded,
  or a blocker of a route into b1), needs the replay. 28 of 115 trays empty, so it is not a full garage.

## Phase 2: round trip on the repro commit 48b1856b — PASSED (2026-11-18)
- Checkout: `git switch --detach 48b1856b`; `rm -rf build/scenario build/launcher`; `volley-in-container build
  scheduler` (13 packages, 20 s, 0 warnings).
- Replay = the scheduler node alone + `/scheduler/plan` called with the dumped request (no scenario translation):
  `artifacts/sw2_1284/replay.py` (loads `plan_NNNN_request.yaml` with `set_message_fields`, compares success, message,
  job notes and the multiset of AGV/bay/VRC commands with the recorded response, ignoring GUIDs and durations) and
  `run_replay.sh <fill|drain> <out> <requests...>` (private `ROS_DOMAIN_ID=84`, localhost discovery, `ulimit -v
  32000000`, `timeout 900`, swaps the run's layout into install/ and restores AS_RUN afterwards).
- Params: launcher `params.yaml` + `params_sim.yaml` at 48b1856b + `layout: 203_arkona_court` + **`scheduler.
  bay_readiness_ratio: 1.0`**: both of Jon L's scenarios set it at sim t=0.5 s (`set_bay_readiness_ratio`), before the
  bag starts, so it is not in the bag. With 0.5 the control #25 planned without the rebalance (10 vs 28 commands).
- Layouts: fill on `203_arkona_court_AS_RUN.yaml`, drain on the current `install_files/203_arkona_court.yaml` (first
  attempt used AS_RUN for the drain: #76 failed "Failed to find open space for blocking tray t503").
- Result: **all five SAME**. #28 "a3 cannot arrive at node 2", #30 "a2 cannot arrive at node 1", #78 "a1 cannot arrive
  at node 2" (same text); controls #25 (28 commands) and #76 (128 commands) identical. The extraction is lossless for
  these requests and the bug reproduces in the scheduler alone in seconds.
- Gotchas: `set -u` breaks `source install/setup.bash` (script exits silently); a 16 GB `ulimit -v` made saving the
  collision table fail with `std::bad_alloc` (32 GB is enough). Caches to remove at the end (container):
  `~/.cache/volley/203_arkona_court_collision_table_d185a86fd5d1a337c29896133bad6f6e.json` (AS_RUN) and
  `..._6f22231b77c432142d*.json` (current layout).

## Phase 2: round trip on origin/main — PASSED (2026-11-18)
- `git switch --no-track -c jmg/SW2-1284/blift-idle-agv-deadlock origin/main` (38dfe352a, #1076 renames merged);
  `rm -rf build/scenario build/launcher`; `volley-in-container build scheduler` (13 packages, 20 s, 0 warnings).
- `scheduler_params_main.yaml` from main's params (unchanged vs 48b1856b: `git diff --stat 48b1856b origin/main --
  src/launcher/params/params{,_sim}.yaml` empty) + layout + ratio 1.0.
- `PARAMS=scheduler_params_main.yaml run_replay.sh {fill,drain} ...`: **all five SAME on main** too. The bug is
  present on main; fixes are written and tested on this branch.

## Scheduler memory on Arkona (measured 2026-11-18; first evidence for the OOM question)
`/proc/<scheduler pid>/status` read in the container (no `/usr/bin/time` there), scheduler alone, 32 GB address cap:
| Situation | VmHWM (peak resident) | VmRSS after | VmPeak |
|---|---|---|---|
| collision table **loaded from cache** (680 MB JSON), before any plan | 8.19 GB | 7.53 GB | - |
| same + planning the 3 fill requests / 2 drain requests | 8.19 / 7.86 GB | - | 9.07 / 8.74 GB |
| collision table **built and saved** (cache miss), before any plan | **15.04 GB** | **14.06 GB** | 16.28 GB |
- Planning these five requests adds almost nothing; the collision table is the base load: ~7.5 GB when loaded, ~14 GB
  kept after a build (memory not returned). A 16 GB address cap fails the cache save (`std::bad_alloc`).
- A cache miss happens whenever the layout changes (cache key = layout hash): Jon L's drain ran on an edited layout, so
  its first start rebuilt the table. Unknown: his RAM, what else ran, whether the crash came at start-up (table build /
  save) or mid-drain (a search). His OOM run's log answers it: crash right after "Building collision table ..." points
  to the table; crash after a "Planning ..." line with silence points to a search on top of the table's base load.

### Memory follow-ups (2026-11-18, after the parent's Phase 2 review)
- Ratio check: `PARAMS=scheduler_params_main_r05.yaml run_replay.sh ...` with `bay_readiness_ratio: 0.5`: #28, #30,
  #78 fail identically. **No workaround via the ratio.**
- Cache sizes in the container (`ls -laS ~/.cache/volley/*collision_table*.json`): Arkona 679 MB (AS_RUN) / 651 MB
  (current), 275_sunrise_b 294 MB, 576_eccles 162 MB, 5675_pecos_all 49 MB.
- Reference load (cache hit, scheduler alone, `layout: 275_sunrise_b`): VmHWM 3.46 GB, VmRSS 3.18 GB. Arkona 8.19 /
  7.53 GB: ~2.4x the largest live site, in proportion to the cache file.
- **Two tables per sim:** `central.dispatcher` (`dispatch.hpp:336 volley::CollisionTable collision_table_`) and the
  scheduler each load one, both in the `sim-central` process. Both Arkona runs loaded both from cache
  (`grep 'Loading collision table\|Could not load cached\|Successfully loaded'` in both sim logs), so `sim-central`
  held ~15 GB from start-up; on a cache miss each builds its own (~15 GB peak each, ~14 GB kept).
- So a local Arkona sim starts near 15 GB before planning, up to ~28-30 GB after a layout change. Both OOM
  explanations stay open (table baseline vs. a search on top) until the 100 %-full run's log arrives; also need Jon L's
  RAM. Note for the team: a cache-miss build needs ~15 GB in the shared container.

## Figure (2026-11-18, v1)
| File | What |
|---|---|
| `figures/01_blift_deadlock.svg`, `.png` | Row A fill (AS_RUN): #28 state, #28 failure (agv-3 sent to BL2, red X), #25 control (insert at BL2) and its floor-4 route 411 > W418 > W416 > W417 > P408. Row B drain (current layout): #78 state, #78 failure (agv-1 sent to BL2), #76 control (agv-2 takes its own tray-324 out of BL1, agv-4 brings tray-510 down VRC 1). Built by `python3 scripts/build_figure.py` (Jon's scheduler_package kit, recipe from the SW2-1121 session); control moves from `scripts/plan_paths.py`. Which step moves the other BLift's tray is marked as Phase 2b, to be added. |

## Phase 2b: ROOT CAUSE from the logging (2026-11-18)
Temporary logging on `jmg/SW2-1284/blift-idle-agv-deadlock` (unstaged `git diff`, 34 lines, 4 files, tag `SW2-1284`):
`motion_planner/src/tray_path_search.cpp` (each new blocker of a tray in node 1 or 2: root tray, its collision id,
the edge, the blocker), `scheduler/src/tray_assignment.cpp` (each open-space result with the path and the blockers per
pose; each unblock move with the blocker's bay state), `agv_assignment.cpp` (AGVs skipped at the bay check; costs and
matching per round), `job_expansion.cpp` (bay chosen by a retrieve). Built, replayed the five requests: all still SAME.
Logs: `artifacts/sw2_1284/replay_2b/{fill,drain}/scheduler_node.log` (`grep SW2-1284`).

**Mechanism (fill #28, log lines 209-256; drain #78, 998-1068), the same in both:**
1. The job's root tray leaves its BLift through its own VRC (fill: t408 from BL1 up VRC 1 to 235 on floor 2; drain:
   empty t510 out of BL1, b1 chosen by the retrieve, `retrieve of t209 chose b1 (state 3)`).
2. That route has an ordinary blocker on a storage floor (fill t131 at 231; drain t213 at 127). Blocking-tray
   resolution searches a destination for the blocker, and its routes **through VRC 2** are "blocked" by the tray in
   BL2: `blocker: root t408 (cid 5) edge 418@90 -> 411@90 hits t133 (cid 2) at 2@90` (and 163->136, 264->237,
   519->512, ...). VRC 2's stops on floors 1-5 have BL2's x, y: the collision table reports the tray on VRC 2's
   platform at floor 0 as in the way of every edge into VRC 2 on any floor. Physically right (VRC 2 cannot serve
   another floor while its platform holds a tray in a BLift), but it makes the BLift's tray a movable blocker.
3. The resolver then plans to move it: `unblock for t131: move t133 from 2@90 (bay state 3) to 131@90` (fill);
   `unblock for t213: move t323 from 2@90 (bay state 3) to 506@90` (drain). **A tray is pulled out of a BLift that is
   READY_TO_INSERT** (open to a patron), only to clear a path for a blocker of a blocker.
4. AGV assignment: `cost skip: a2 in b2 (state 3) for ... Tray ID: 133` -> matched to a3 (fill) / `a3 in b2` skipped,
   a1 matched to t323 (drain) -> "cannot arrive at node 2: aN is idle there". Confirmed directly, not inferred.
- Control #25: root t235's search also saw t408 (BL1) block every edge into VRC 1's stops, but its chosen path used
  only VRC 2 (its own), so no unblock move of t408 was planned.
- Gate (a) answer: **neither real BLift-to-BLift geometry nor a footprint artefact.** The clash is the VRC shaft: a tray
  in a BLift occupies its VRC on every floor. The defect is that blocking resolution treats that tray as movable.
  The drain is the **same mechanism** (not the own-bay clearing): one fix should cover both.
- Fix (change 1, as proposed): trays standing in a bay whose state in the planned working state is not
  READY_TO_RETRIEVE are immobile for blocking resolution (and so routes through that BLift's VRC are closed while it
  holds a tray). Expected: #28/#30/#78 plan by routes that avoid the other VRC (as #25 and #76 did), or fail early
  with a clear reason. Next: the 3-line prototype and replay.

## Related work (parent review 2026-11-18; its commands: `gh pr list --state open`, `gh pr diff <n> --name-only`,
`git diff --name-only origin/main...<branch> -- <files>`, `acli jira workitem search --jql 'key in (...)'`)
- #1065 / SW2-1199 and the :371-374 bay rule both work as intended here: #1065 fixed "wrong AGV picked although the
  right one is eligible"; SW2-1284 is "the right AGV is not eligible, and the move should not exist". The defect is one
  stage earlier (tray assignment). Loosening :371 is the wrong lever.
- Closest precedent: #1075 / SW2-1121 made trays in another bay immobile for the empty-tray search only. The SW2-1284
  fix extends the idea to blocking-tray resolution with a bay-state condition. SW2-1272 (To Do, Jon) wants #1075's rule
  narrowed to "trays this plan already placed": write the SW2-1284 rule on the bay's state so the two do not
  contradict, and mention SW2-1272 in the PR text.
- Not this: #1036 / SW2-905 (parked AGV at a root tray's destination), SW2-1248 (parked AGV on a route), SW2-1207,
  SW2-1192. SW2-1210 ("no AGV has a cost") is the same neighbourhood: link only if a request ends with that message.
  SW2-1273 (dispatch drops a failed rebalance) is why a failed plan stalls the garage: one line in the write-up.
- Overlaps (files only, nothing fixes this path): open PR #1080 (SW2-1219, AGV costs; `ComputeTravelDuration` in
  agv_assignment.cpp, may shift recorded plans: rerun the five requests if it lands first); jmg/SW2-1190 edits
  `AssignTrays` near the blocking loop (adjacent-hunk conflict; SW2-1284 should merge first); the 1251/1252/1171 stack
  rewrites both files (`BuildImmobileTrayFilter` -> `BuildImmobileTrayMask`): mechanical conflicts, rebase after.

## Prototype 1 result (2026-11-18): fixes the tray stage, exposes captive VRCs
Prototype (on top of the logging, unstaged): file-local `CollectTraysInClosedBays(state, root_tray_id)` in
tray_assignment.cpp (trays on a bay node whose bay state != READY_TO_RETRIEVE, root excluded), merged into
`ResolveBlockingTrays`' `immobile_trays` (covers `FindDestinationForRootTray` and `FindBlockingTrayResolution`) and used
for the explicit-destination path filter in `AssignTrays`. Build 0 warnings. Replay (`replay_proto/`):
- Controls #25, #76: SAME (unchanged).
- #28, #30, #78: no longer move a BLift tray. #28's tray plan is now t327 -> 235, t131 -> 258, t408 -> 231 (floor 2).
  But all three fail later: "Pre-motion planning sanity check failed: Invalid destination for ... AGV_MOVE a1 |Src:
  408@90 |Dst: 233@90: Cannot find path" (#28, #30); "... TRAY_MOVE Tray ID: 108 Dest: 506@90 Agv ID: 5: Cannot find
  path from 227@90 to 506@90" (#78).
- Why: in #28 no AGV is on floor 2 (a1 fl 4 at P408, a4 fl 3, a5 fl 5, a2/a3 in the BLifts) and both VRCs are at floor
  0 holding BLift trays (`vrcs [(1, 0), (2, 0)]`). **Captive VRCs: while both BLifts hold a tray, no AGV can change
  floors except by riding the job's own BLift with its tray.** AGV assignment still gives a1 a cost for the floor-2 move
  (`cost: a1 ... Tray ID: 131 ... = 33.9 s`; its AGV path filter lets an unloaded AGV through VRC stops); pre-motion
  validation correctly finds no path. The tray plan needs an AGV on floor 2 before t408 has left BL1, and the only AGV
  that can get there is a3 riding up with t408: a chicken-and-egg the planner does not solve.
- So SW2-1284 has two layers: (1) tray stage pulls trays out of closed BLifts (fixed by the prototype); (2) when both
  VRCs are captive, plans need AGVs on floors they cannot reach; assignment's cost check and validation disagree.
  Arkona has no VRC other than the two BLifts, so (2) is site-specific in effect but a general planner gap.

## Fix 1 implemented (2026-11-18, unstaged on jmg/SW2-1284/blift-idle-agv-deadlock from origin/main 38dfe352a)
- `scheduler/utils.{hpp,cpp}`: `CanLeaveBay(const DiscreteBayState&)` (state == READY_TO_RETRIEVE), the one rule for
  trays and AGVs; `agv_assignment.cpp:373` uses it (unused `bay_report.hpp` include dropped).
- `tray_assignment.cpp` anonymous namespace (line ~121, away from SW2-1190's helpers): `CollectTraysInClosedBays`,
  `CollectTraysInClosedBaysExcept(state, root)` (never the root tray), `ListTraysInBays` for failure reasons. Seeded:
  `ResolveBlockingTrays` merges them into `immobile_trays` (covers `FindDestinationForRootTray` and
  `FindBlockingTrayResolution`); `AssignTrays`' explicit-destination filter; `AssignEmptyTrayToMove` (union with #1075's
  set, its lines untouched). Failure reasons "Failed to find path for t..." and "Failed to find open space for t..."
  now end with "(trays held in closed bays: t148 in b148)". No signature changes, no scheduler.hpp edit.
- Tests (`test/src/stages/tray_assignment_tests.cpp`, new state `initial_states/5675_pecos_all/
  floor_1_full_vrc_1_closed_empty_tray_in_bl148.yaml`: floor 1 full, VRC 1's floor-1 stop 184 disabled, BL148 ready to
  insert with empty tray 148): `KeepsTrayInBayThatIsNotReadyToRetrieve`, `MovesTrayInBayReadyToRetrieve` (control),
  `MovesRootTrayOutOfBayThatIsNotReadyToRetrieve`, `FailsMoveThatNeedsTrayOutOfBayThatIsNotReadyToRetrieve`. No
  recordings. **Without the fix** (src diff saved, files restored, rebuilt): the first and fourth fail, the control and
  the root test pass; fix reapplied with `git apply`.
- Checks: `volley-in-container build scheduler` 0 warnings; `SCHEDULER_CHECK_RECORDINGS=1 volley-in-container test
  scheduler`: 151 tests, 0 failures (147 before the new tests): **no existing recorded plan changes**. clang-format
  applied. `volley-in-container tidy` lints committed changes only: run it after the commit.
- Arkona replays (`replay_fix1/`): #25, #76 SAME; #28, #30, #78 fail in pre-motion validation ("Cannot find path"),
  no tray pulled out of a BLift (ticket A covers making them plan).
- Overlaps (main line ranges): stack tray_assignment.cpp 187-188 (explicit filter), 479-487 (empty-tray filter), 208-210
  next to the no-path message; agv_assignment.cpp 374 between the stack's 362-364 and 379; utils.* untouched by the
  stack and SW2-1190; SW2-1190 has no overlapping hunk.

## Fix 1 after the parent's code review (2026-11-18)
Review: mechanism right and complete. Every blocker path goes through `ResolveBlockingTrays` (explicit-destination
lambda, `AssignDestinationAndUnblockingMoves`, `ResolveByEvictingAgvs`, the recursion); `FindDestinationForRootTray` is
called with `resolve_request` (tray_assignment.cpp:719, checked). The advance-root loop's direct scan is safe by
construction (root path comes from the masked search). Ordering holds: `AssignTrays` applies BAY_TRANSITION events to
its working state as it walks the DAG.
Applied: (B) the "(trays held in closed bays: ...)" suffix only when there are held trays (two whole-string returns
each); (C) `KeepsTray...` now asserts a destination on floor 1 (waypoint stash) and no move of tray 148; (D) test
constants `kCamelCase` per `.clang-tidy` GlobalConstant rule; (F) `MakeBayReadyToRetrieve` returns `stdx::Result`,
asserted at the call site; `FloorOf` test helper. Re-verified: without the fix `KeepsTray...` and `FailsMove...` fail,
the other 8 pass; with it all 10 pass; full suite with recordings 151/0. Open: (A) naming, Jon's call:
`CanLeaveBay` -> `IsBayReadyToRetrieve`, "closed bays" -> "held in bays not ready to retrieve" / `CollectTraysHeldInBays`,
state file name "vrc_1_closed".
PR text must say: behaviour change on every layout (a tray in a bay that is not READY_TO_RETRIEVE can no longer be moved
or driven through by another job's search), evidence 151 tests with recordings unchanged; FIRST paragraph: the three
Arkona requests still fail, now in pre-motion validation, ticket A makes them plan; empty-tray union is a no-op until
SW2-1272 narrows #1075's set. After commit: `volley-in-container tidy`, rerun the five replays on the committed tip.

## Naming and comments (Jon, 2026-11-18)
Jon: `CanLeaveBay` too vague ("can what leave the bay?"); strip comments, prefer well-named functions. Now:
`CanTrayOrAgvLeaveBay(bay)`, `CollectTraysThatCannotLeaveTheirBay(state)`, `CollectTraysThatCannotLeaveTheirBayExcept(
state, root_tray_id)`, `ListTraysInBays`; variable `trays_that_cannot_leave`; messages "(trays that cannot leave their
bay: t148 in b148)"; no added comments (the old, now inaccurate one-liner at the explicit-destination filter removed);
state file `5675_pecos_all/floor_1_full_node_184_disabled_empty_tray_in_bl148.yaml`, test constant
`kBlift148ReadyToInsertState`. Build 0 warnings; tray tests 10/10; suite with recordings 151/0.

## Committed (2026-11-18, Jon approved)
`ce0200ae4` on `jmg/SW2-1284/blift-idle-agv-deadlock` (parent origin/main 38dfe352a), via `volley-in-container git
commit -F` (hooks and commitlint passed), 6 files +187/-9, no trailer. Header: "fix(scheduler): never move a tray out of
a bay that is not ready to retrieve". `volley-in-container tidy`: 0 findings. Replays on the committed tip
(`replay_ce0200ae4/`): #25 and #76 SAME; #28, #30, #78 fail in pre-motion validation ("Cannot find path"), no BLift
tray moved. Not pushed, no PR.

## Naming discussion (Jon, 2026-11-18)
- PR title -> "Keep trays in bays that are waiting for a patron" (pr_body.md updated).
- Jon proposed `IsBayWaitingForPatron`. Caveat raised: the rule holds trays in every state but READY_TO_RETRIEVE
  (also booting, door validation, transitioning, processing, error), while "waiting for a patron" is READY_TO_INSERT
  and VEHICLE_INSERTED. Proposed: rule `IsBayHandedToGarage` (true only READY_TO_RETRIEVE), PR wording "waiting for a
  patron". Awaiting Jon's pick; code rename after the repo is handed back (commit ce0200ae4 currently has
  `CanTrayOrAgvLeaveBay`).

## Local bools, 3-file fix (Jon, 2026-11-18; not yet amended)
Jon: no shared predicate; `const bool is_bay_ready_to_retrieve`, then `!is_bay_ready_to_retrieve`. `utils.*` and
`agv_assignment.cpp` restored to origin/main (`git restore --source=origin/main`); helpers renamed
`CollectTraysInBaysNotReadyToRetrieve` / `...Except`, message "(trays in bays not ready to retrieve: ...)". Diff vs main:
3 files +185/-7. Build 0 warnings; tray tests 10/10; `SCHEDULER_CHECK_RECORDINGS=1` suite 151/0. Commit message
reviewed by the parent for readability: `commit_message.txt`. Awaiting Jon's OK to amend ce0200ae4.

## Amended (Jon approved, 2026-11-18)
`d18cf7cb7` replaces `ce0200ae4` on `jmg/SW2-1284/blift-idle-agv-deadlock`: 3 files +185/-7 (tray_assignment.cpp, test
file, new state), message `commit_message.txt` ("fix(scheduler): keep trays in bays that are waiting for a patron").
Hooks and commitlint passed; `volley-in-container tidy` 0 findings. `pr_body.md` rewritten to open with the commit's
paragraphs. Not pushed, no PR. Placeholders SW2-XXXX / SW2-YYYY for tickets A and B.

## Ticket drafts in Jon's template; conflict with SW2-1272 (2026-11-18)
- `new_tickets.md` rewritten in the template of `../SW2-1121_pecos_all_fill_stall/followup_ticket.md` (header block,
  Summary, Description: Issue / Proposed fix / Scope / Tests / Notes).
- **Conflict found:** SW2-1272 (To Do, Jon) proposes dropping #1075's "trays in another bay" rule so that an empty tray
  waiting in a BLift (ready to insert) can again be moved aside or taken for another bay's fill on layouts whose only
  lift is a BLift. Fix 1 (d18cf7cb7) makes exactly those trays immobile in every tray search, the empty-tray search
  included. The two disagree on one policy question: may a plan take the empty tray out of a BLift that is waiting for a
  patron, to serve another bay? Jon decides; then either SW2-1272 is updated (keep the bay-state rule) or fix 1 drops
  the empty-tray union and narrows its rule.

## Follow-up tickets created (Jon asked, 2026-11-18)
- **SW2-1287** (Bug) "Scheduler: plan an insert or retrieve when both BLifts hold a tray and no other VRC exists" =
  ticket A. **SW2-1288** (Bug) "Scheduler: AGV assignment and pre-motion validation disagree on whether a VRC can be
  used" = ticket B. Both: label Scheduler_and_Dispatcher, Time of Occurrence (`customfield_10039`, required for Bugs)
  2026-11-17 14:21 -0800 (the fill's first failure), unassigned, default priority, no parent (acli's JSON create and
  `edit` cannot set one; Jon sets SW2-1067 or another). Descriptions from `new_tickets.md` via
  `scratchpad/md_to_adf.py` -> `acli jira workitem create --from-json`.
- Links (read back): SW2-1287 Relates SW2-1284, SW2-1288; SW2-1288 Relates SW2-1284, SW2-488, SW2-1287.
- `pr_body.md` placeholders replaced with SW2-1287 / SW2-1288.
- Jon kept fix 1 over SW2-1272's direction: SW2-1272's text (allow moving an empty tray out of a waiting BLift) needs
  updating; not done (Jon's ticket).
- SW2-1288 description rewritten (Jon: "what is ticket A?", more context, professional tone, common vocabulary):
  standalone, names SW2-1287 and SW2-1284 by key, explains the two reachability checks, the BLift/VRC context and the
  request, quotes the validation message, proposes one VRC-availability rule in the traversability mask with an
  assignment failure reason naming the VRC. Source: `SW2-1288_description.md`. Checked unedited before overwriting
  (description equal to the posted one); edited with `acli jira workitem edit --description-file`, read back.
- SW2-1287 description rewritten the same way (standalone, context, professional tone); checked unedited before overwriting; source `SW2-1287_description.md`, read back.

## Figure 2 (2026-11-18)
| File | What |
|---|---|
| `figures/02_blift_mechanism.svg`, `.png` | Plan #28: (1) floor 0 state; (2) floor 2 on main: tray-131's escape route 231 > 261 > 262 > 264 > 237 runs into VRC 2's stop above BL2, so the plan moves tray-133 out of BL2; (3) floor 2 with the fix: tray-327 > P235, tray-131 > W258, tray-408 up VRC 1 > P231, needing an AGV on floor 2 that cannot come (SW2-1287). Routes parsed from the replay logs (`replay_2b`, `replay_proto`) by `scripts/build_figure.py` (`fig_mechanism`), asserted against the logged endpoints. |

## PR opened (Jon asked, 2026-11-18)
`volley-in-container git push -u origin jmg/SW2-1284/blift-idle-agv-deadlock` (d18cf7cb7); `gh pr create --draft --base
main` with `pr_body.md` minus its title line, title "[SW2-1284] Keep trays in bays that are waiting for a patron", no
reviewers: **PR #1084** (draft, read back: isDraft true, reviewRequests []), bound in the app. Figures: "car" replaced by
"payload" (Jon), figure 1's stale "Phase 2b" captions replaced by the found cause; both re-rendered without overlaps.

## Cleanup (Jon asked, 2026-11-18)
- `~/volley/artifacts/sw2_1284/` (scripts, extracted plan requests/responses, replay logs, params) copied first to
  **`repro/`** in this folder (`cp -a`, `diff -rq` clean), then removed. To rerun a replay, copy `repro/` back to
  `~/volley/artifacts/sw2_1284/` (the container sees only `~/volley`), hard-link the bags from
  `~/Downloads/SW2-1284_repro/` into `artifacts/sw2_1284_{fill,drain}/`, put the right layout into
  `install/site_config/share/site_config/layouts/203_arkona_court.yaml` (`run_replay.sh` swaps it), and run
  `PARAMS=scheduler_params_main.yaml run_replay.sh {fill,drain} <out> <requests>`.
- Removed: the bag hard links `artifacts/sw2_1284_{fill,drain}/` (originals stay in `~/Downloads/SW2-1284_repro/`, link
  count now 1), the staged layout `install/.../layouts/203_arkona_court.yaml`, and the container's Arkona collision-table
  caches (`~/.cache/volley/203_arkona_court_collision_table_{6f22231b...,d185a86f...}.json`, 651 + 679 MB). No
  scheduler, visualizer or Foxglove bridge process left running. `git status` clean on jmg/SW2-1284/blift-idle-agv-deadlock.
- `scripts/build_figure.py` now reads plans and logs from `repro/`; both figures re-render.
- PR #1084 body unwrapped (GitHub renders single newlines as line breaks): one line per paragraph and list item; patched with `gh api -X PATCH .../pulls/1084 -F body=@file` after checking the live body was unedited; `pr_body.md` now holds the unwrapped text.
- PR #1084 body rewritten in a professional tone (Jon): 'reserved for the patron', 'payload', a Scope section stating what the PR does, the remaining gap and SW2-1287/SW2-1288; Testing trimmed, no names; patched via gh api.
- PR #1084: 'Tray assignment could nevertheless...' replaced by 'However, when such a tray blocked the route of another job's tray, tray assignment could plan to move it out of the bay.'; the Jira integration's appended '[SW2-1287]: ...' link line kept. figures/ regenerated: only 01_blift_deadlock and 02_blift_mechanism (svg, png), no stale files. Image for the PR: figures/02_blift_mechanism.png (attach by drag-and-drop in GitHub's editor; gh cannot upload images).
- Figure 2 panel 1 caption rewritten (Jon): paragraphs for the moment of plan #28, BL1 (payload just inserted, agv-3 idle under it; what the insert would do), BL2, and 'a BLift is its VRC's floor-0 stop'. Re-rendered, no overlaps.

## Helper renamed (Jon, parent review, 2026-11-18)
`CollectTraysHeldInBays` / `CollectTraysHeldInBaysExcept`, variable `trays_held_in_bays`, `ListTraysHeldInBays`; the
loop skips with `if(is_bay_ready_to_retrieve) { continue; }` (no `!`); no comment line (Jon). The failure reason prints
the bay with common_ros's `std::to_string(DiscreteBayStateMsg)`: "(trays held in bays: t148 in b148
STATE_READY_TO_INSERT Enabled)"; direct `#include <common_ros/print_utils.hpp>`; test 4 asserts the state. Build 0
warnings; tray tests 10/10; suite with recordings 151/0. Amended (Jon approved): **c41833b9c** replaces d18cf7cb7,
message unchanged; tidy 0 findings. PR body's example message updated. Remote still at d18cf7cb7: **Jon force-pushes**.
PR has no reviews or line comments; one github-actions "Code Metrics Report" comment.
- Force-push confirmed: origin/jmg/SW2-1284/blift-idle-agv-deadlock = c41833b9c. Figure 2: new panel 0 (side view of both VRC shafts from the layout's floor heights and vrcs list: platform with tray, payload and AGV at floor 0, stops 135-511 / 136-512 empty above); panel 1 caption now says the insert first sends bay command TRANSITION_TO_RETRIEVE (ExpandInsertJob -> AddBayTransitionToRetrieve, floor = GetFirstSystemFloor, job_expansion.cpp:412-421), i.e. patron side closed, platform to floor 1 with tray, payload and agv-3. Rendered without overlaps.
- Figure facts checked against the YAML (`python3 -I scripts/check_figure_facts.py`): both layouts (floor 0 only BL1/BL2, no floor-0 edges, VRC 1/2 node lists and roots, shared x,y per VRC, floors 0-5, 3.99 m, insert/system floors), floor spec (floor 0 insert + patron door; 1-5 retrieve + system door), request #28 (INSERT b1; tray-408 with payload in BL1, empty tray-133 in BL2; agv-3/agv-2 lifts down; bays 9/3; VRCs at floor 0; AGV floors; P235/W258 free; floor-2 trays incl. tray-131 and tray-327 with payloads) and the three drawn routes (match the logs; every step a layout edge): 0 failures. Diagram review requested from the parent.
- Figure 2 rebuilt as a 2x2 grid after the parent's review (all points applied): larger type (font scale 1.7, kit sizes
  x1.6, ~1960 px wide); panels numbered 1-4; short captions; title "planned to move"; subtitle names plan request 28 of
  the fill run and the draft layout (not in the repository); panel 1 labels "BL1 = VRC 1 at floor 0", no tiny text;
  panel 2 says the insert closes BL1 to patrons (transition to retrieve) and VRC 1 then lifts tray-408 and agv-3 to a
  storage floor (corrected: the bay command does not move the platform; the VRC ride is a separate event, floor 2 here),
  bay states marked "state: ...", tray/AGV labels beside the bays; panel 3 draws tray-408's intended route, says the
  collision comes from stop 237 having BL2's position, no raw log quote; panel 4 draws move 1 dotted (route not
  logged), "pre-motion validation rejects the plan"; P235/W258 marked; legend trimmed, short footnote.
  `check_figure_facts.py`: 0 failures.
