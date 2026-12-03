# Follow-up to SW2-1337: reserve the VRC carriage in the motion planner (draft v8, 2026-11-20)

Created in Jira on 2026-11-20 (Jon's instruction): Story SW2-1338 under SW2-482, sub-tasks SW2-1339
(characterise), SW2-1340 (reserve and compile), SW2-1341 (seed and BLifts). Links read back on SW2-1338: is
blocked by SW2-1171; relates to SW2-1337, SW2-488, SW2-271, SW2-1318, SW2-1284, SW2-1287, SW2-1288, SW2-315.
Label `Scheduler_and_Dispatcher`, priority Medium, unassigned. The Story's description carries the design
outline (3.2), out of scope, alternatives and risks, since this file is not shared. Jira is the source of
truth from here. Part 6 (batch recovery) is still not created.

Part 1 is the parent ticket, part 2 the three sub-tasks, part 3 the design outline,
part 4 what was checked and by whom, part 5 the history of this draft and the open point, part 6 a separate
ticket for deferring the job that cannot plan.

This work starts after SW2-1171 (motion planner restructure) and SW2-1337 are merged, and is blocked by
SW2-1171. Code references name the code on `jmg/SW2-1171/motion-failure-reasons` (`0b38f4f25`) unless they
say otherwise.

## 1. Parent ticket

**Type:** Story with three sub-tasks. **Label:** `Scheduler_and_Dispatcher`. **Priority:** Medium.
**Assignee:** unassigned. **Parent:** SW2-482 (Scheduler Core Refactor).
**Is blocked by:** SW2-1171 (Report why motion planning failed, and clean up the motion planner).
**Relates to:** SW2-1337 (the bug whose cause this removes), SW2-488 (Represent VRC in collision table for
deconfliction; geometric coverage stays there), SW2-271 (Add realistic costs for VRC movement in motion
planner; assignment-cost estimates stay there), SW2-1318 (route search cannot tell it already reached a place
more cheaply; the Arkona search-budget failures belong there), SW2-1284, SW2-1287 and SW2-1288 (held BLift),
SW2-315 (VRC unit tests).

### Summary

Reserve the VRC carriage in the motion planner and build VRC commands from the reservations

### Description

#### Problem

The motion planner does not plan the carriage. An AGV's ride is the AGV's own motion along a cross-floor
edge, the VRC's entry in the timeline is a rest that never changes, and nothing reserves the carriage for a
visit. After planning, `InsertVrcActionsIntoDag` (`scheduler/src/action_graph.cpp`) walks the finished action
graph, tracks an assumed carriage floor, and inserts VRC commands and their ordering.

Consequences:

- Motion planning and route evaluation leave out the carriage's empty repositioning. Measured on SW2-1171
  (`0b38f4f25`), 550_w21st, one AGV move, carriage starting at the pickup floor and then one floor away: both
  runs give identical AGV intervals and a 54.37 s motion audit; starting one floor away adds a 19.47 s empty
  command and the emitted graph's critical path grows to 73.84 s. The dispatched graph has the duration; the
  plan that chose the route and the timing does not.
- VRC ordering is derived a second time, outside the planner. SW2-1337 was a bug in that derivation; its fix
  keeps the derivation and relies on action vertices being added in motion start order.
- Carriage use by committed actions is invisible to a new plan. With a received VRC command in the base
  schedule and the carriage already moving to its target, the response omits the committed node and emits a
  fresh command to the same floor (probe on SW2-1171). `ExcludeCommittedResources` (`scheduler.cpp`) has no
  case for VRC commands, and the post-pass starts from `current_floor` only.

#### Proposal

Treat each carriage as an exclusive resource in the motion planner. A VRC visit is reserved as a whole before
the AGV path is committed, and VRC commands and their ordering come from those reservations, as every other
action already comes from a planned motion. (Wording changed in SW2-1338 and SW2-1340 on 2026-11-20: the
action graph is already built from planned motions; only the VRC part is not.)

#### Definition of Done (parent)

- The three sub-tasks are done.
- **Gate:** `InsertVrcActionsIntoDag` and `GetTopologicalOrderingByMotionStart` are removed only after both
  implementation sub-tasks pass, so the planner's carriage schedule is feasible and dispatch enforces it.
- Both triple pick variants and both BLift system tests pass (`system_single_triple_pick_retrieve`, the same
  with `scenario:=single_triple_pick_monoagv_retrieve.yaml`, `system_blift_single_insert`,
  `system_blift_single_retrieve`).
- Affected recordings are re-recorded, with each change in route, timing or required ordering explained.
- Integration qualification, on a named fix stack: the Arkona 115-retrieve drain at ratio 1.0 completes
  without the lift chaining probe.

Follow-up, own ticket if it ships later: route choice that sees the real carriage wait (two-VRC fixture where
the wait changes the route).

## 2. Sub-tasks

### 2.1 Characterise VRC commands and timing

- Capture, for every recording that uses a VRC: command targets, durations and dependency reachability
  (reachability, not direct parents, since transitive reduction changes parent lists).
- Add the two-floor timing fixture behind the 54.37 s / 73.84 s measurement.
- Identify the captured Arkona plan requests that failed waiting for a VRC, as replay inputs for 2.2.

### 2.2 Reserve visits and compile actions

- Per-VRC reservation input to the path search, whole-visit timing, one shared ride action.
- Acceptance:
  1. Changing only the carriage's initial floor changes the planned boarding time when repositioning is on the
     critical path.
  2. A multi-floor ride produces one command and counts once in elapsed time.
  3. Two AGVs competing for one VRC, including a same-floor handoff, cannot board early or move the carriage
     before the previous exit completes.
  4. A visit split across events (board in one, exit in another) releases correctly; tested in both
     directions of the handoff.
  5. Boarding is gated on the carriage: in a fixture where the carriage becomes ready halfway through the
     earliest drive-on interval, the AGV waits at an off-carriage pose and starts to board only once the
     carriage is there.
  6. The captured Arkona VRC-wait failures from 2.1 replay without lift chaining.

### 2.3 Seed committed work and handle BLifts

- Acceptance:
  1. A request received while a VRC is moving: the response keeps every immutable node of the base schedule,
     emits no duplicate command, and anchors new use of that VRC to the completion of the committed release.
     Dispatch accepts the response.
  2. A job that temporarily cannot use a VRC: the response keeps the committed schedule, emits no new
     command for that VRC, and reports why the job could not plan. Returning an empty plan and erroring the
     job out does not meet this.
  3. If the cutover adds a temporary refusal for a patron insert, the insert stays pending and becomes
     eligible again. Today dispatch drops an insert on its first planning failure unless a charging AGV may
     be in the way; only a retrieve can be kept through the scheduler's `retain_job`. This is a single-job
     requirement; recovering the rest of the batch is part 6.
     - The scheduler gives dispatch a machine-readable temporary VRC refusal with the VRC id, not only a
       message string.
     - Integration test: dispatch keeps the same insert pending, the committed schedule is preserved, and the
       insert is retried when that VRC becomes available.
  4. A held BLift (a tray holds the carriage with no AGV aboard, SW2-1284/SW2-1288): the owning bay
     transition and its authorised rider can release it; other users wait for that release.

## 3. Design outline (main parts only)

### 3.1 Starting point (after SW2-1171 and SW2-1337)

| Piece | Where | State |
|---|---|---|
| Planner entry: `PlanEventTrajectories`, with `PlanEvent` dispatching to `PlanAgvMove`, `PlanTrayMove`, `PlanBayTransition`, `PlanEvChargerTransition` | `event_trajectory_planner.cpp` | the only planning path |
| A VRC transition event | `PlanEvent` | fails the plan; the scheduler creates none |
| `BuildEventReservations`: the motions an AGV's search must avoid, passed to `AgvPlanner::PlanTrajectory` | `event_trajectory_planner.cpp` | geometric only |
| `AgvPlanner::AvoidMotion`: turns each reservation into blocked poses and edges through the collision table | `safe_interval_agv_planner.cpp` | needs a location and a collision id; the carriage has neither |
| `AddTraversalNeighbors`: skips an edge whose earliest traversal starts later than now | `safe_interval_path_planning.cpp` | a delayed traversal is not a neighbour |
| `AddWaitForTraversalNeighbors`: one wait per later safe interval of the edge in the `SafeIntervalTable` | `safe_interval_path_planning.cpp` | waits exist only for delays the table knows |
| Commit: appends a motion and calls `ReserveMotionForOtherAgvs` | `event_trajectory_planner.cpp` | AGV and carriage intervals must be validated and committed here together |
| `Motion` with a typed `StateChange` variant and named constructors | `trajectory.hpp` | no VRC member, no carriage constructor |
| `Trajectory::Append`: only at or after the end of the last motion | `trajectory.hpp` | a trajectory cannot be filled in backwards |
| `GarageTimeline::GetEndState`: applies every non-idle motion's state change | `garage_timeline.cpp` | a carriage transit must replay |
| `DiscreteGarageState::ApplyEvent(VrcStateChanged)`: rejects a change whose next state equals the current state | `common_ros/src/discrete_garage_state.cpp` | an idle-to-idle change with a new floor is rejected |
| `ToActionNode`: one branch per state change type via `FindStateChange` | `action_graph.cpp` | needs a VRC branch |
| Event entry and completion actions: `ActionSpanByEvent` | `BuildActionDagFromMotions` | inferred from the first and last motion seen |
| VRC commands and ordering: `InsertVrcActionsIntoDag`, `GetTopologicalOrderingByMotionStart` | `action_graph.cpp` | the post-pass this work removes |
| `ComputeVrcFloorTransitSeconds` | `action_graph.cpp` | reuse for reservations |
| `ExcludeCommittedResources` | `scheduler.cpp` | no VRC case |
| Motion planning failure | `scheduler.cpp` | fails the whole admitted batch |
| Recovery from a failed batch: `NextSimplerPlanRequestStrategy`, `kMaxPlanRetries`, `kMaxRequeueRetries` | `central/src/dispatch.cpp` | dispatch shrinks and rotates the batch without knowing which job failed (part 6) |
| Plan acceptance: the response must carry the base schedule's nodes unchanged | `central/src/dispatch.cpp` | the append contract |
| BLift interlocks: `HoldVrcForBliftBay`, `HoldBliftBayForVrc` | `central/src/execution_state.cpp` | in dispatch, at run time |

### 3.2 Target

1. **Reservation.** One per VRC visit, keyed by VRC id, with an owner. It covers: empty repositioning if
   needed, boarding once the carriage is ready at the pickup floor, the occupied ride, and release when the
   owner has finished clearing the carriage.
   - A same-floor visit reserves the carriage too, without producing a command.
   - Completed visits are append-only: a later-planned event cannot use the carriage in a gap before one.
2. **Open visits: owner and continuation.** A path that ends aboard leaves the visit open across the event
   boundary. Only the owner can continue or release it. If A boards in one event and A's exit is in another
   ready event, the planner lets A continue before deciding whether B can use the VRC. A held BLift follows
   the same rule: the owning bay transition and its authorised rider release it.
3. **Carriage input to the search.** `BuildEventReservations` assembles two inputs: the geometric motions it
   returns today, and a per-VRC input giving the carriage's floor, owner and earliest release.
   - The search must be able to propose repositioning, and that proposal must produce an explicit,
     collision-checked wait at an off-carriage pose.
   - Constraint from 3.1: a delay applied only to the traversal's timing leaves the search with no wait to
     take, because waits are generated from the safe interval table.
   - The start of boarding is gated, not only the arrival. The search checks a traversal's target vertex at
     arrival, so blocking only the stop lets a drive-on start while the carriage is still away; and since
     waits come from edge intervals, a stop-only block also gives the search no wait to take.
   - Candidate to evaluate first (not prototyped): compile the per-VRC input into the event's safe interval
     table before the search, on the boarding edges as well as the stops. Each drive-on edge and stop of the
     VRC is blocked for other AGVs until the earliest time the carriage can be there (last release plus
     transit from its floor); the owner of an open visit is exempt. The existing wait generation then
     produces the off-carriage wait. If that does not hold up, generate the wait explicitly. Known gap: a
     second visit to the same VRC inside one event depends on the first, so it needs the explicit input or a
     conservative failure.
4. **Validate and commit together.** The AGV's additions and the carriage's additions are checked as one unit
   before either is appended.
5. **Carriage motions and end state.** The carriage's trajectory holds its floor over time. This needs a
   `VrcStateChanged` member in `Motion::StateChange`, a named constructor for a carriage move, a
   `ToActionNode` branch, and defined replay semantics: either the transit is two state changes
   (idle to moving, moving to idle at the new floor) or `ApplyEvent` accepts a floor change between equal
   states.
6. **Compilation to the action graph.** The reservation becomes explicit completion dependencies:
   `previous release → empty move if needed → board → ride → exit`.
   - One VRC command represents the ride and is the dependency node in both the AGV chain and the VRC chain.
   - If the carriage is already at the floor, boarding still depends on the previous release.
   - The reservation states which actions are an event's entry and completion, so an overlapping empty move
     cannot become the entry of an AGV event through `ActionSpanByEvent`.
   - The event DAG keeps its shape; event ids are kept for ownership.
7. **Seeding from a running schedule.** Each carriage starts from observed state plus the immutable schedule:
   its in-flight target and any committed release. Committed VRC nodes are kept in the response. New use is
   anchored to the completion of the committed release. A VRC held by a tray in its bay (SW2-1287) is seeded
   as an open visit owned by that bay.
8. **BLift VRCs.** The reservation respects when the bay allows the carriage to move, using the rule from
   SW2-1288's design, and dispatch's interlocks stay as they are.

Out of scope: geometric collision coverage of the carriage (SW2-488), assignment-cost estimates (SW2-271),
the route search budget (SW2-1318), standalone pre-positioning of an empty carriage, planning
`VrcTransition` events, and deferring the jobs of a batch that cannot plan (part 6).

### 3.3 Alternatives

- **Dependencies between existing events.** `test/arkona-lift-chain` (`9858e7a41`, not for merge) adds a
  dependency from each trip or carry whose validation route changes floors to the previous event that used
  the same VRC. It serialises whole events from a route chosen before motion planning, and carries no timing.
- **Carriage motions emitted from committed paths, ordered by occupancy conflicts** (v1 of this draft).
  Dropped: the carriage has no geometry to conflict on, and nobody checks the resulting schedule.
- **Keep the post-pass, harden it.** The state after SW2-1337.

### 3.4 Risks

- **The search input (3.2 item 3)** is the least settled part and decides the size of sub-task 2.2.
- **The ride action.** Today the AGV's cross-floor action is replaced by the VRC command. Dispatch depends on
  that shape.
- **Arkona evidence.** The passing drain with lift chaining ran on a stack with other fixes, and the drain
  before it had a legal timed route that exhausted the search budget. So the drain qualifies the integration;
  it does not isolate this feature. The replayed VRC-wait failures do.
- **Recordings.** Timing changes wherever repositioning is on the critical path.

## 4. What was checked (2026-11-20)

- **Jira, project SW2 (Claude):** no ticket describes this change. Nearest: SW2-488, SW2-271, SW2-315, all
  To Do, unassigned, empty descriptions. SW2-1318 and SW2-1171 exist with the summaries quoted in part 1.
- **Code on SW2-1171 at `0b38f4f25` (Claude, read):** `FindEarliestTraversal`, `AddTraversalNeighbors`,
  `AddWaitForTraversalNeighbors`, `AgvPlanner::AvoidMotion`; that `ToActionNode` and `GarageTimeline` use
  `FindStateChange`; that `GetEndState` applies non-idle motions. Other planner rows of table 3.1 by grep and
  commit message.
- **Code on `6c1d363f0` (Claude, read):** `ApplyEvent(VrcStateChanged)` returns "already in target state"
  when the states are equal; `ExcludeCommittedResources`; the two BLift hold functions; `ActionSpanByEvent`;
  the start of dispatch's base-schedule check (nodes with a known guid must be unchanged; the part that
  requires every base node to be present was not read).
- **Measured by Codex on `0b38f4f25`, not rerun by Claude:** the 54.37 s / 19.47 s / 73.84 s comparison; the
  replan probe (committed VRC node missing from the response, fresh command to the same floor, also for an
  independent same-floor job). Codex states these were scheduler probes on SW2-1171 alone: the combined
  post-merge baseline, the system tests and the full Arkona drain are unverified.
- **Arkona notes (Claude, read):** `SW2-1288_vrc_reachability/arkona_test_plan.md` records the ratio-1.0
  drain passing 115/115 on `test/arkona-lift-chain` = `test/arkona-fixes` plus the chain probe.
- **Local branches (Claude):** 19 ahead of `main` scanned. Only SW2-1171 changes this design. Other people's
  remote branches were not scanned. The shared checkout's reflog shows no branch switch since 12:37, so
  Codex's builds did not go through it.

## 5. History of this draft and the open points

- **v1:** carriage trajectory in the timeline, ordered by occupancy conflicts.
- **v2, after Codex's first review:** exclusive resource with whole-visit reservations; explicit completion
  dependencies; post-pass removed only at the end; seeding and the BLift regression added.
- **v3:** scan of local branches; SW2-1171 deletes the VRC planner code v2 meant to reuse.
- **v4:** rewritten on SW2-1171 as the base; blocked by SW2-1171.
- **v5, after Codex's second review:** split into a parent and three sub-tasks. Accepted: a per-VRC input to
  the search with an explicit collision-checked wait; owner and continuation rule for open visits; end-state
  replay semantics for a carriage transit; replanning as an append-contract test; Arkona replays as the
  feature regression and the drain as qualification; SW2-1318 linked; lift chaining described as dependencies
  between existing events; the timing numbers re-measured on SW2-1171. Added by Claude: the table-compilation
  candidate in 3.2 item 3.

- **v6:** Jon decided (2026-11-20) that job deferral for mixed batches is a separate ticket. Sub-task 2.3
  keeps the narrower acceptance; part 6 drafts the separate ticket.

- **v7, after Codex's third review:** carriage reservations drafted as a Story under SW2-482 with three
  sub-tasks. Sub-task 2.3 states the single-job lifecycle (keep the committed schedule, no new command, a
  reason, a refused patron insert stays pending). Boarding is gated on the edge and has its own fixture; the
  v5 candidate blocked stops only, which lets a drive-on start early and leaves the search without a wait.
  Part 6 rewritten: scheduler reports, dispatch resubmits; no "dependents"; retry summary corrected; filed
  only when failed-batch traces show a meaningful cost.

- **v8, after Codex's fourth review:** sub-task 2.3 gains the machine-readable temporary VRC refusal with
  the VRC id and its integration test, so the story ships without part 6.

Open, for Jon: nothing on the story. Part 6 waits for evidence before filing.

## 6. Separate ticket, to file later: selective recovery of a failed batch

Not created in Jira. File it when failed-batch traces show a meaningful cost; the existing fallback keeps the
garage moving. No duplicate found (search at the end of this part).

**Type:** Task. **Label:** `Scheduler_and_Dispatcher`. **Priority:** Low. **Assignee:** unassigned.
**Parent:** SW2-1067 ([NRI] Scheduler/Dispatcher Improvements).
**Relates to:** SW2-1171 (identifies the failing event and the reason), the carriage reservation story above,
SW2-1273 (a failed rebalance is dropped) and SW2-1314 (a failed insert is dropped), which should share the
retry bookkeeping; SW2-1315, SW2-1216.

### Summary

Scheduler reports the job that failed to plan; dispatch leaves it out of the next request

### Description

#### Problem

When one event fails motion planning, the scheduler gives every admitted job the same failure
(`fail_all_jobs` in `scheduler.cpp`; `PlanResponse` carries one message string). Dispatch recovers without
knowing which job was at fault (`PlanClientCallback` in `central/src/dispatch.cpp`):

- Batch branch, when every job in a multi-job response failed: the next request is made smaller step by step
  (`NextSimplerPlanRequestStrategy`), and once the first pending job's count exceeds `kMaxPlanRetries` (4)
  that job is moved to the back of the queue.
- Per-job branch: a retrieve the scheduler marked `retain_job` is kept waiting for a bay. Otherwise a
  retrieve, or an insert while a charging AGV may be in the way, is requeued up to `kMaxRequeueRetries` (10),
  with separate handling when it is waiting for an AGV to finish charging. Any other failed job is completed
  in error. `test/arkona-fixes` (`f2f858686`, not merged) adds rebalances to the requeue branch.

So independent jobs do get planned, after several failed plan calls and with a reduced batch size.

#### Proposal

Scheduler reports, dispatch resubmits.

- The plan response gains a structured failure: the GUID of the job that owns the failing event, and a
  classified reason.
- The owner is a retry hint, not a verdict. A later job's event can fail because an earlier job took the only
  usable resource, or because the search ran out of budget.
- Dispatch uses selective deferral for classified, actionable reasons (for example a VRC that is held), and
  keeps today's batch reduction for ambiguous ones.
- A deferred job is left out of the next eligible request. The configured batch limit stays, and the
  scheduler rebuilds assignments and dependencies from the latest state. Jobs that shared an AGV with the
  deferred one are not deferred with it: those dependencies describe one assignment, and a fresh request can
  assign differently.
- A deferred job becomes eligible again on a stated condition (its reason changed, or a state change that
  could clear it), so an unchanged VRC hold cannot use up the retry budget in a tight loop.

#### Definition of Done

- A batch with one job that fails for a classified reason and one independent job: the independent job is
  planned on the next plan call at the configured batch limit, and the log names the deferred job and reason.
- An ambiguous failure takes today's batch-reduction path unchanged.
- A deferred job is not retried while its reason is unchanged, and is planned once the reason is gone.
- Retry counting is shared with SW2-1273 and SW2-1314; a job that never plans still errors out at the limit.
- Dispatch unit tests cover these cases; recorded scenario plans are unchanged.

#### Duplicate search (Claude, 2026-11-20)

Project SW2, text search for defer, requeue, retry, partial plan, whole batch, failed plan combined with
scheduler, dispatch or plan: the first 60 results by update time were read by summary (more pages exist), plus
a summary search over open tickets for defer, requeue, retry, batch, fails to plan, partial, rotate, pending
jobs, plan request (12 results, all read). Nearest: SW2-1314, SW2-1273, SW2-1315, SW2-1216. None asks for the
failing job to be identified and deferred on its own.

#### Checked for this part

Claude read `PlanClientCallback`'s batch and per-job branches on `6c1d363f0`, `PlanResponse.msg`, and
`fail_all_jobs` on SW2-1171. Codex reports four existing dispatch tests passing, including one showing an
insert with no charging AGV dropped on its first planning failure; not rerun by Claude.
