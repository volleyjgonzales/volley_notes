# Can the DAG-writing `Scheduler` members become free functions? (survey, 2026-11-23)

Read-only survey on `origin/main` `e63b9195b`, with the local SW2-1203 commits (`3c89b4d04`,
`aa8c3a251`, `067ccd289`) noted where they already change the picture. Nothing in the repo was
edited or built. Line numbers are `origin/main`'s. The working tree differs from main, so symbols were
looked up with `git grep` / `git show origin/main:` rather than clangd.

## 1. Conclusion

- **Feasible: yes, for job expansion.** The 12 `Expand*Job` members and their 10 helpers read only
  the garage services (`layout_`, `motion_graph_`, `collision_table_`, `logger_`), the plan context,
  and three settings or side effects: `target_insert_ready_bay_fraction_`, the ROS callback
  `reset_bay_state_request_fn_`, and four small helpers shared with other stages. They have no hidden
  state, no virtuals or mocks, no friend access, and no test calls them directly. Every DAG write
  already goes through `PlanContext` (`AddChainedEvent`, `OrderAfterJobLeafEvents`,
  `ChainAfterLastEntityEvent`, plus two `event_dag.AddDependency`). So the expansions use `this`
  only for read-only lookups, never for the writes.
- **A good idea: yes.** Jon's view holds for job expansion. Writing the DAG is not a reason to stay
  a member: the `PlanContext` being written is already a parameter. Once SW2-1203, SW2-484, SW2-1204
  and SW2-1205 are done, the expansions would be the largest group left on `Scheduler` (about 26 of
  about 40 remaining members). SW2-1204's drafted scope gives job expansion "a folder and library
  target", which a member function cannot really have: its library would include `scheduler.hpp` and
  see everything, so the boundary check would not cover it. The 2026-10-30 estimate (item 208)
  deferred the work because about ten tray-side helpers had to become free first. SW2-1203 commits
  1-3 do that. What is left is four read-only helpers.
- **The other DAG writers need no new ticket.** Tray assignment's writers go to SW2-484 (solver and
  adapter). AGV assignment's go to SW2-1205 (`SolveInPlace(input, event_dag)`), which is already a
  free function that writes the DAG: the same pattern, already planned. Validation and motion
  planning do not write the event DAG. The action graph writes only `scheduled_jobs`. Those three
  are SW2-1204's.
- **Recommended design: (a)**, free functions in `task_planning/job_expansion/` over
  `(const GarageServices&, PlanContext&, ...)`, the same as SW2-1203. No new builder type (section
  5). Make it **its own ticket**, blocked by SW2-1203, run in parallel with SW2-484, and finished
  before SW2-1204. The draft ticket is in section 8. Rough size: 3-4 commits, about +550 / −250 lines
  (about 350 of them new tests). The recordings should not change.

## 2. Inventory of `Scheduler` members (`scheduler.hpp` on main, 82 members)

Legend. *Writes*: **DAG** = adds events or edges to `ctx->event_dag` (or `last_event_by_entity`);
**ctx** = writes other plan-context fields; **—** = reads only. *Reads* = `Scheduler` data members.
Every member except the constructor, `StorePreferredPayloadHeadingsForRetrieval` and
`SetBayReadinessRatioCallback` is `const`. *Tests* = direct calls from `test/src`.

### 2.1 Job expansion (`job_expansion.cpp`, plus the dispatcher and three helpers in `scheduler.cpp`)

| Member (line) | Writes | Reads | Calls (members) | Called by | Tests |
|---|---|---|---|---|---|
| `ExpandJob` (scheduler.cpp 256) | via callees | — | the 11 below | `Plan` | no |
| `ExpandAgvMoveJob` (117) | DAG | layout, graph | `ResolveCarriedTrayDestination` | `ExpandJob`, `ExpandAgvChargeJob` | no |
| `ResolveCarriedTrayDestination` (173) | — | (graph) | `FindPreferredTrayHeadingForRetrieval` → free since 1203 c1 | `ExpandAgvMoveJob` | no |
| `ExpandRetrieveJob` (183) | DAG | layout, graph | `ExpandReparkTrayJob` ×2, `FindBayForRetrieve`, `MakeBayInboundPose` | `ExpandJob` | no |
| `ExpandReparkTrayJob` (318) | DAG | — | `CheckReparkDestination`, retrieval heading and `IsParkingWithoutBayOrCharger` → `WithParkingHeading` (1203 c1) | `ExpandJob` and 6 expansions | no |
| `CheckReparkDestination` (383) | — | layout, graph | — | `ExpandReparkTrayJob` | no |
| `AddBayTransitionToRetrieve` (413) | DAG | — | `GetFirstSystemFloor` | Insert, ReadyForRetrieve | no |
| `ExpandInsertJob` (429) | via callees; **fires `reset_bay_state_request_fn_`** | callback | `AddBayTransitionToRetrieve`, `ExpandReparkTrayJob` | `ExpandJob` | no |
| `ExpandReadyForInsertJob` (479) | DAG | — | ChargePayload, Repark, `AssignTraysToBayFillMoves`, `MakeBayInboundPose` | `ExpandJob`, Rebalance | no |
| `ExpandReadyForRetrieveJob` (533) | via callees | — | `AddBayTransitionToRetrieve`, ChargePayload, Repark | `ExpandJob`, Rebalance | no |
| `ExpandClearWaypointsJob` (584) | via callees | logger | `MoveAgvsUnderTrays`, `ReparkWaypointStashedTrays` | `ExpandJob` | no |
| `MoveAgvsUnderTrays` (606) | DAG | collision table | — | ClearWaypoints | no |
| `ReparkWaypointStashedTrays` (632) | via Repark | layout, logger | Repark | ClearWaypoints | no |
| `ExpandRebalanceGarageJob` (655) | via callees | layout, logger, **`target_insert_ready_bay_fraction_`** (atomic, set by a ROS service) | ReadyForInsert, ReadyForRetrieve | `ExpandJob` | no |
| `ExpandAgvChargeJob` (684) | DAG | layout | `ExpandAgvMoveJob`, `ExpandBayTransitionJob`, `FindUnoccupiedChargerWithShortestTravelTime` | `ExpandJob` | no |
| `ExpandBayTransitionJob` (748) | DAG | — | `GetFirstSystemFloor`, `IsBayOdpAreaClear` | `ExpandJob` ×2, AgvCharge | no |
| `ExpandChargePayloadJob` (807) | DAG | layout | Repark, `ResolveBlockingTrays` → free since 1203 c3 | `ExpandJob`, ReadyForInsert, ReadyForRetrieve | no |
| `AssignTraysToBayFillMoves` (859) | DAG, and sets tray and destination on **this job's** `TrayMove`s | logger | `AssignEmptyTrayToMove` → `ChooseEmptyTray` (1203 c2) | ReadyForInsert | no |
| `IsPayloadWithinBaySizeLimits` (889) | — | layout | — | `FindBayForRetrieve` | no |
| `FindBayForRetrieve` (909) | — | layout | `IsPayloadWithinBaySizeLimits` | Retrieve | no |
| `FindUnoccupiedChargerWithShortestTravelTime` (931) | — | — | `FindUnoccupiedChargersByTravelTime` | AgvCharge | no |
| `FindUnoccupiedChargersByTravelTime` (941) | — | layout, graph, table, logger | `ComputeTravelDuration` (AGV stage) | above; tray eviction `PlanAgvEvictionsToChargers` | no |
| `MakeBayInboundPose` (scheduler.cpp 351) | — | layout | — | Retrieve, ReadyForInsert, tray `RecordTransitionOccupancy`, `IsBayOdpAreaClear` | no |
| `IsBayOdpAreaClear` (355) | — | graph, table | `MakeBayInboundPose` | BayTransition, validation | no |
| `GetFirstSystemFloor` (370) | — | layout | — | AddBayTransitionToRetrieve, BayTransition | no |
| `IsParkingWithoutBayOrCharger` (361) | — | layout | — | free since 1203 c1 | — |

Already free: the file-local helpers (`ComputeStateAfterPlannedEvents`, `OrderAfterBayAndChargerEvents`,
`AddChargingStopBeforeTrayMove`, `MakeTransitionToRetrieve`, ...), and `CheckRetrievedTraysCanLeaveBays`
(a put-away check that takes `const Scheduler&` only for `GetLayout()` and, since 1203 c3,
`Services()`). Job expansion is reached only through `Plan()`: by the scenario tests and
`plan_viewer` (which shows the names as strings, `tools/plan_viewer/records.py` `JOB_METHODS`).

### 2.2 Tray assignment (`tray_assignment.cpp`, 16 members): planned by SW2-1203 and SW2-484

DAG writers: `AssignTrays` (public, 4 direct test calls), `AssignDestinationAndUnblockingMoves`,
`OrderAfterPriorOccupants`, `RecordTransitionOccupancy` (writes the working occupancy). These stay on
`Scheduler` through SW2-1203 (plan section 2). SW2-484 then replaces them with `DefaultSolver` plus an
adapter, which are free functions. The decision members leave in SW2-1203 commits 1-5. Commits 1-3 have
already removed `BuildImmobileTrayMask`, `ComputeTrayCollisionId`,
`FindPreferredTrayHeadingForRetrieval`, `AssignEmptyTrayToMove`, `ResolveBlockingTrays` (public, 3 test
calls) and the two searches. Reads: services only.

### 2.3 AGV assignment (`agv_assignment.cpp`, 23 members): planned by SW2-1205

- DAG writers: `AssignAgvs` (public, 12 test calls; `RemoveRedundantEdges`), `ApplyNonTrayRootEvents`,
  `AssignAgvToTrayMove`, `ScheduleAgvMoveToPickup`, `ScheduleAgvLiftChange`,
  `OrderArrivalAfterPriorOccupant`, `OrderAfterTraysOnPath` (reads `first_event_by_tray`),
  `OrderAgvMovesAfterBlockingAgvs`, `AddNextMissingAgvMoveOrder`,
  `OrderAgvMoveAfterBlockerDeparture`, `OrderAllTransitionsAroundAgvLifts`,
  `OrderTransitionAroundAgvLifts`.
- Other writers: `BuildAgvOrderDag` builds its own `Dag<uint16_t>`;
  `PropagateEarliestStartToChildren` writes `AgvAssignmentState`.
- Pure costs: `ComputeTravelDuration` (public, 4 test calls), `ComputeAgvPickupDuration` (public, 3),
  `ComputeAgvAssignmentCost` (public, 4), `ComputeAgvMoveDuration`, `ComputeAgvLiftDuration`,
  `ComputeAgvAssignmentEdgeCosts`, `FindAssignedAgvsBlockingPickup`, `FindAgvDepartureFromNode`.
- Reads: services only.

SW2-1205's `SolveInPlace(input, event_dag)` is a free function that writes the DAG: the same answer
this survey gives for job expansion.

### 2.4 Validation, motion planning, action graph: SW2-1204

| Member | Writes | Reads | Tests |
|---|---|---|---|
| `ValidateEventSequence` (validation.cpp 19, public) | — | layout; calls `IsBayOdpAreaClear`, `ValidateMoveDestinationAndPath` | 3 |
| `ValidateMoveDestinationAndPath` (72) | — | graph, table, cost model | no |
| `PlanMotions` (scheduler.cpp 292, public) | — | services, `is_cost_audit_enabled_` | 3 |
| `BuildActionGraph` (action_graph.cpp 536, public) | ctx (`scheduled_jobs` via `WriteJobActionIndices`); its own action DAG | services; `PrintDagIfEnabled` → `is_dag_printing_enabled_` | 2 |

### 2.5 Entry points and ROS-facing members (these stay)

Constructor, `StorePreferredPayloadHeadingsForRetrieval` (non-const; writes retrieval headings into
`motion_graph_` once, at construction), `Plan`, `MakeFailedJob` (logger only), `GetVersionInfo`,
`GetSchedulerReport`, `SetBayReadinessRatioCallback` (non-const, the atomic), `GetLayout`,
`GetMotionGraph`, `GetCollisionTable`, `ToggleDagPrinting`, `PrintDagIfEnabled`, `Services()`
(1203 c3), and the three `std::function` callbacks, which `SchedulerRos` (a friend) sets.

## 3. What free expansions need

| Input | Today | Free function |
|---|---|---|
| layout, motion graph, collision table, cost model, logger | data members | `const GarageServices&` (SW2-1203; const references, copy and move assignment deleted) |
| plan context | `PlanContextSPtr ctx` (only dereferenced) | `PlanContext&` |
| retrieval heading, parking heading, empty tray, blocking trays | `Scheduler` members on main | `tray_assignment::` free functions (1203 c1-c3; job_expansion.cpp already calls them on the branch) |
| `MakeBayInboundPose`, `GetFirstSystemFloor` | members, layout only | free over `const Layout&` in `scheduler_utils` (also used by tray assignment) |
| `IsBayOdpAreaClear` | member, graph and table | free over `const GarageServices&` in `scheduler_utils` (also used by validation) |
| `ComputeTravelDuration` | public AGV member, graph and cost model | free over `const GarageServices&` in a shared scheduler utility; the member forwards to it until SW2-1205 (4 test calls) |
| charger search (`FindUnoccupiedChargersByTravelTime`) | member | free in the **shared utility** (not job_expansion), over services, the AGV keep-out mask (not `PlanContext`) and the state; tray eviction keeps its `ChargerCandidates` injection, and the lambda at `tray_assignment.cpp:463` calls the shared function, so SW2-484 needs no dependency on job_expansion |
| `ComputeBayRebalancingActions` (`bay_rebalancing.cpp`) | free, but compiled into the `scheduler` library | moves into `scheduler_job_expansion`, its only production user, so the module test links without `scheduler`; `utils/bay_rebalancing_tests` links the new library |
| `target_insert_ready_bay_fraction_` | atomic member, read when the rebalance is expanded | **read at the same moment as today**: `ExpandJob` takes `const std::atomic<float>&` and the rebalance loads it where it does now. A per-plan snapshot is a separate behaviour decision, not part of this refactor (review, 2026-11-23) |
| `reset_bay_state_request_fn_` | called inside `ExpandInsertJob`, so it fires on a successful expansion even when a later stage fails | called by `Plan()` in the per-job success branch for `TYPE_INSERT`, before `AddScheduledJob` and before the assignment stages: the same moment, the same "later stage may still fail" behaviour |
| `JobFailure`, `Fail`, `MakeBayCommand`, `MakeTrayMove`, ... | free already | unchanged |

## 4. Obstacles: real and apparent

- **Hidden state:** none. Every expansion recomputes its working state from `ctx` and keeps nothing
  between calls. The rollback in `Plan()` (copy `*ctx` before each job, restore it on failure) works
  unchanged with free functions.
- **Side effect (real, small):** `ExpandInsertJob` sends an async ROS request (`TransitionBayToInsert`)
  in the middle of planning. Moving that call into `Plan()`'s per-job success branch, before
  `AddScheduledJob`, keeps the same point in time: `ExpandInsertJob` returns `{}` right after the
  callback today. It still fires when a later stage fails, as today. Planning then has no ROS effect
  left, and the knowledge sits next to the clean-garage request in `Plan()`. **No recording sees
  either request:** `scenarios::Plan` (`test/src/scenarios/plan.cpp:58`) runs `Plan()` with no
  callbacks set (private, set only by the friend `SchedulerRos`). So the commit needs a focused test:
  bay-to-insert sent on a successful insert expansion, clean-garage sent on a failed one, and neither
  for other job types. A test can only set the callbacks if they become reachable (Q3).
- **Mutable setting (real, small):** the readiness ratio is an atomic that a service callback writes.
  Keep reading it inside the rebalance expansion, through a `const std::atomic<float>&` parameter. A
  snapshot at the start of `Plan()` would change which value a rebalance sees if a direct caller writes
  the atomic during a plan. The exposure is small today, since both ROS services use the default
  callback group, but it is still a behaviour change and does not belong in a behaviour-neutral
  refactor.
- **Mutual calls (apparent):** six expansions call `ExpandReparkTrayJob`; `ExpandChargePayloadJob`,
  `ExpandAgvMoveJob`, `ExpandBayTransitionJob` and the two ReadyFor* are called from other expansions.
  All of these calls stay inside the module and form no cycle. Free functions call each other the
  same way.
- **Cross-stage calls (were real, now mostly gone):** item 208 listed about ten tray- and AGV-side
  members. SW2-1203 c1-c3 replaced the tray-side ones; what is left is the four helpers in section 3.
  The charger search is the one edge back into another stage. Tray eviction needs it, and SW2-1205's
  notes plan to move it to agv_assignment. Owner after review: a shared scheduler utility, so neither
  stage depends on the other for it (Q5).
- **Expansion reads its own writes (real; it rules out a "pure fragment" design):** sub-expansions
  recompute the working state from `ctx->event_dag`; `OrderAfterJobLeafEvents` reads the current leaves;
  `AssignTraysToBayFillMoves` sorts the DAG and fills tray ids into this job's moves. The order of
  `AddEvent` / `AddDependency` calls is part of the behaviour (PROMPT §4). So expansions must keep
  writing the context as they go. Returning a list of events and edges for an adapter to apply would
  need an overlay DAG and would risk edge order. That belongs to the solver work in the problem
  formulation, not to this refactor.
- **Invariant to keep:** `Plan()`'s rollback assumes "expansion never changes an existing event".
  `AssignTraysToBayFillMoves` changes only events of the current job, which are not in the snapshot.
  The move keeps this as it is.
- **Virtuals, mocks, friends, direct tests:** none for expansion. `SchedulerRos` is a friend only for
  the callbacks.
- **ROS types:** `interfaces::msg` values (`SchedulerJob`, `GaragePose`, `Guid`) appear in the
  signatures, as they do in the tray module; `rclcpp` only through `GarageServices::logger`.

## 5. Designs compared

**(a) Free functions in a `job_expansion` module** (recommended). Paths
`include/scheduler/task_planning/job_expansion/job_expansion.hpp` and
`src/task_planning/job_expansion/job_expansion.cpp` (`git mv`, so history follows), static library
`scheduler_job_expansion`, namespace `volley::scheduler::task_planning::job_expansion`.

```cpp
// job_expansion.hpp
/// May leave events and edges in ctx on failure: Plan() owns the rollback and registers the job.
[[nodiscard]] stdx::Expected<void, JobFailure> ExpandJob(const GarageServices& services, PlanContext& ctx,
    const interfaces::msg::SchedulerJob& job, const std::atomic<float>& target_insert_ready_bay_fraction);
[[nodiscard]] stdx::Result CheckRetrievedTraysCanLeaveBays(
    const GarageServices& services, const PlanContext& ctx, const DiscreteGarageState& unreserved_state);
// file-local: ExpandAgvMoveJob(services, ctx, agv_id, dest, job_index) and the other 21, bodies verbatim
// except ctx-> to ctx., layout_-> to services.layout., motion_graph_ to services.motion_graph, logger_ to services.logger

// shared scheduler utility (scheduler_utils or a small sibling library; never includes plan_context.hpp)
[[nodiscard]] std::optional<motion_planner::Interval::Duration> ComputeTravelDuration(const GarageServices&,
    const interfaces::msg::GaragePose& start, const interfaces::msg::GaragePose& end, bool is_agv_loaded = false,
    const motion_planner::TraversabilityMask* traversability_mask = nullptr);
[[nodiscard]] std::vector<interfaces::msg::GaragePose> FindUnoccupiedChargersByTravelTime(const GarageServices&,
    const motion_planner::TraversabilityMask& agv_keep_out_mask, const DiscreteGarageState& state,
    const interfaces::msg::DiscreteAgvState& agv, const std::unordered_set<uint32_t>& excluded_charge_nodes = {});
```

The dependencies point one way: job_expansion → tray_assignment module → shared utility, and
`scheduler` → all of them. The ordering rule (the order of `AddEvent` / `AddDependency` calls is
behaviour) is kept by moving the bodies unchanged.

**(b) A writer type with free expansions on top.** For example
`JobEventWriter { PlanContext* ctx; size_t job_index; }` with `AddChained`, `AddAfterJobLeaves`,
`OrderAfterBayAndCharger` and `StateAfterPlannedEvents`. The real gain is small: `job_index` would leave
12 signatures, and the "events of this job" scope becomes explicit. But the vocabulary already lives on
`PlanContext` (only two direct `AddDependency` calls bypass it), and the expansions still read the
context (`initial_state`, `keep_out_masks`, `scheduled_jobs`, `unassignable_agvs`, topological order).
So the writer would not hide `ctx`. It is a new type that touches every write site for no behaviour
gain. If wanted later, it is one more commit on top of (a).

**(c) Leave them as members.**

| | (a) free functions | (b) writer + free functions | (c) members |
|---|---|---|---|
| `Scheduler` loses | 22 expansion members, `ExpandJob`, 3 bay helpers; about 55 header lines; 2 settings or callbacks no longer read during expansion | same, plus a new type | nothing; expansion is the largest group left after SW2-1205 |
| Testability | per-job tests through `ExpandJob` on a `PlanContext` and the `Garage` test helper (1203), with no `Scheduler`, no tray or AGV stage, no motion planning; checks events and edges directly. `Garage` skips the retrieval headings the constructor stores, so tests whose result depends on them seed those headings explicitly. The recording comparison stays alongside | same | only through `Plan()` and the scenario recordings |
| SW2-1204 boundary | job_expansion is a real library; allowed includes: `garage_services.hpp`, `plan_context.hpp`, `scheduler_utils`, `move_events`, `bay_rebalancing`, `job_failure`, the tray_assignment module; never `scheduler.hpp` | same | a folder at most; the boundary check cannot cover members of `Scheduler` |
| Recordings risk | low: bodies verbatim, events created in the same places and order (unlike SW2-1203 c3, no allocation-order change) | low, but every write site is edited | none |
| Size | 3-4 commits, about +550 / −250 (about 350 new tests) | (a) plus 1 commit, about +100 / −60, every write site edited | 0 |

## 6. Recommendation and fit with the tickets

- **Own ticket**, not part of SW2-1204. SW2-1204 already holds four stage folders and the CI check; the
  expansion conversion plus its tests is a PR of its own size, and review rule 7 prefers small,
  single-purpose PRs. Change SW2-1204's scope line to: "job expansion: library created by SW2-NEW; this
  ticket adds it to the boundary check".
- **Order:** SW2-1203 → **new ticket**, in parallel with SW2-484 → SW2-1204 → SW2-1205. It needs SW2-1203
  merged (`services_` and the tray helpers). It runs alongside SW2-484 only once both agree on the
  charger-search interface (section 5: shared utility, `ChargerCandidates` injection kept). Its first
  commit can land that interface, so SW2-484 builds on it. It does not touch what SW2-484 changes (`tray_assignment.cpp`,
  the tray section of `scheduler.hpp`), apart from small `CMakeLists.txt` / header conflicts. Done before
  SW2-1204, it shrinks SW2-1204 to the remaining stages and the check. It changes one line of SW2-1205's
  scope (`ComputeTravelDuration` and the charger search are free already, in the shared utility).
- **Conflicts with open work** (checked: diff of each branch against its merge base):
  - none of `jmg/SW2-1190`, `SW2-1284` (PR #1084), `1288`, `1290`, `1310`, `1311`, `1312`, `1313` touches
    `job_expansion.cpp`. 1190, 1310 and 1312 change a few lines of `scheduler.hpp` in the tray and AGV
    sections: trivial rebase conflicts at most.
  - SW2-1192 (not started) will change `ExpandChargePayloadJob` and reuse the eviction search. If it lands
    first, its edit moves with the file (`git mv` keeps the rename visible). If it lands after, it calls
    `tray_assignment::ResolveByEvictingAgvs` from the free function, which is cleaner. Neither blocks the
    other; after is preferred.
  - SW2-1203 is in flight in this checkout: start only after it merges.

## 7. Open questions (recommendation first)

1. **Own ticket or SW2-1204?** Own ticket, after SW2-1203 and in parallel with SW2-484.
2. **Readiness ratio (settled by the review):** read at today's moment through a
   `const std::atomic<float>&` parameter. A per-plan snapshot, if wanted, is its own behaviour change
   with a ticket.
3. **Reset-bay request (settled by the review):** `Plan()` sends it in the per-job success branch for
   `TYPE_INSERT`, before `AddScheduledJob`. Tests reach the callbacks through one public setter taking
   a small struct of the three callbacks, which `SchedulerRos` uses in place of the friend declaration
   (Jon, 2026-11-23).
4. **Public API:** `ExpandJob` and the put-away check only, with the partial-write contract written on
   `ExpandJob`; the 22 per-type functions stay file-local and tests go through `ExpandJob` with a
   `SchedulerJob`. Alternative: split the 992 lines into two or three files with an internal header.
5. **Charger search owner (settled by the review):** a shared scheduler utility next to
   `ComputeTravelDuration`, not job_expansion or agv_assignment; SW2-1205's scope changes accordingly.
6. **Writer type (design b):** no. Revisit only if a solver needs to record expansion output.
7. **`plan_viewer` strings:** keep the function names; change the comment "the Scheduler method" in
   `records.py` to "the function".

## 8. Jira ticket: created as SW2-1353 on 2026-11-23 (blocked by SW2-1203, blocks SW2-1204)

**Summary:** Move job expansion into a job_expansion module

Task under epic SW2-482, label `Scheduler_and_Dispatcher`, priority Medium, assignee Jon M Gonzales.
Links: is blocked by SW2-1203; blocks SW2-1204.

### Description

#### Objective

Job expansion is 22 `Scheduler` member functions in `job_expansion.cpp` that turn each job into events
in the plan's event DAG. They use the class only to read the garage services and two settings. Make
them free functions in a module with its own library and tests, like tray assignment, so each job
type can be tested without a `Scheduler` and `Scheduler` keeps only the pipeline. No behaviour change.

#### Scope

- Bay inbound pose, first system floor, the bay ODP check, the AGV travel duration and the
  unoccupied-charger search as free functions in a shared scheduler library, over the layout or
  `GarageServices`. Tray assignment's AGV eviction keeps receiving charger candidates as a callable
  and calls the shared search. The `ComputeTravelDuration` member forwards to the free function until
  SW2-1205.
- `Plan()` sends the bay-to-insert request when an insert job's expansion succeeds, at the same point
  as today. The three ROS request callbacks are set through one public setter taking a struct, in
  place of the friend declaration, so a test checks the bay-to-insert request and the clean-garage
  request after a failed insert. The bay readiness ratio is still read when a rebalance job is
  expanded.
- A `scheduler_job_expansion` library under `task_planning/job_expansion/`, holding bay rebalancing,
  with `ExpandJob` and the retrieved-tray put-away check as free functions over `GarageServices` and
  the plan context. The `Expand*Job` members and their helpers leave `Scheduler`. Bodies move
  unchanged apart from the services they read, so events and edges are added in the same order.
  `ExpandJob` may leave partial writes on failure; `Plan()` keeps the rollback.
- Tests per job type through `ExpandJob` on recorded initial states, without a `Scheduler`: the events
  and ordering edges each job adds, and each failure text. Retrieval headings are seeded where a result
  depends on them.

#### Definition of Done

- The recorded scenarios are identical (`SCHEDULER_CHECK_RECORDINGS=1`), checked on every commit.
- The module test links the job expansion library without the scheduler library.
- `scheduler`, `scheduler_advanced_tests` and `planner_core` tests pass. Tidy is clean on added and
  moved code.

#### Out of scope

- Changing what any job expands to, or expanding into goals for a solver (problem formulation).
- The include-boundary check (SW2-1204) and AGV assignment (SW2-1205).

## 9. Review (Codex, relayed by Jon, 2026-11-23): design (a) approved with revisions, folded in above

1. Library boundary: the charger search and `ComputeTravelDuration` go to a shared utility; the
   `ChargerCandidates` injection stays; `bay_rebalancing.cpp` moves into the expansion target, so the
   module test links without `scheduler` (checked: its only production user is `job_expansion.cpp`).
2. The readiness ratio keeps today's read timing; a snapshot would be a separate behaviour decision
   (section 4, Q2).
3. The insert callback fires in `Plan()`'s per-job success branch, before `AddScheduledJob`, with a
   focused test for both requests, since the recording harness sets no callbacks (checked:
   `test/src/scenarios/plan.cpp:58`). Tests reach the callbacks through a public setter struct (Jon, Q3).
4. `ExpandJob` documents partial writes on failure; `Plan()` owns rollback and job registration.
5. Direct tests seed retrieval headings where they matter (checked: `garage.hpp:17` omits them); the
   recording comparison stays.
6. Order unchanged: after SW2-1203, before SW2-1204, alongside SW2-484 once the charger-search interface
   is agreed. Reviewed against main `e63b9195b` and SW2-1203 through `0d4f51b97`.
