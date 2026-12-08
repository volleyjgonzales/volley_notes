# SW2-1353 plan: move job expansion into a job_expansion module

Status: **implemented 2026-12-04, seven local commits, not pushed** (see SW2-482_notes.md for hashes). Approved by Jon on 2026-12-04, with my picks on D1-D4 (section 8). Revision 2: Codex
review 1 folded in. Work runs on `jmg/SW2-1353/job-expansion-module`, one Opus 5.5 agent per commit. Surveyed on
`origin/main` `10951d605` (SW2-1203 merged as `c5ea6cbbc..1a904c450`). Design background:
`../job_expansion_free_functions/survey.md` (design (a)).

Branch after approval: `jmg/SW2-1353/job-expansion-module` from `origin/main`. PR title
`[SW2-1353] Move job expansion into a job_expansion module`.

## 1. What changed since the survey (2026-11-23)

| Survey assumed | Main today | Consequence |
|---|---|---|
| `GarageServices` carries a logger | No logger: four const references | `ExpandJob` and the charger search take the logger as a parameter |
| Shared library with `scheduler_utils.hpp` | `scheduler_utils` = `garage_nodes` (in `volley::scheduler`), `move_events`, `utils` (bare `volley`) | New shared headers in `volley::scheduler`, as `garage_nodes` and the review rules have it |
| `ChargerCandidates` callable | `FreeChargersCallback(const ChargerQuery&)` in `ParkingHooks` | Unchanged at the callback boundary |
| Charger search has two callers | Three: tray eviction (whole ranked list, with exclusions), AGV standby `agv_assignment.cpp:465` (first), charge-job expansion `job_expansion.cpp:786` (first) | Migration spelled out in section 4, commit 1 |
| `test::Garage` skips the retrieval headings | `Garage` calls `StoreRetrievalHeadings` | No seeding needed |
| `SchedulerRos` is a friend only for the callbacks | It also writes `scheduler_->is_dag_printing_enabled_` (`scheduler_ros.cpp:57`) | Commit 2 moves the initial value into `SchedulerParams` |
| `rebalance_garage_request_fn_` is a Scheduler callback | `Scheduler` never calls it | Two callbacks; `SchedulerRos` keeps the rebalance request |

Open work: no branch or open PR touches `job_expansion.cpp`. Local 1190, 1288, 1290, 1311, 1312, 1313
touch `agv_assignment.cpp` / `tray_assignment.cpp` / `scheduler.hpp`; this ticket changes under ten
lines there.

## 2. Target layout

```
src/planner/scheduler/
├── include/scheduler/
│   ├── bays.hpp                 # MakeBayInboundPose, GetBayRetrieveFloor, IsBayOdpAreaClear   (scheduler_utils)
│   ├── travel_duration.hpp      # ComputeTravelDuration                                          (scheduler_utils)
│   ├── agv_chargers.hpp         # AgvToChargerSearchInputs, FindUnoccupiedChargersByTravelTime    (scheduler_utils)
│   └── task_planning/job_expansion/
│       ├── job_expansion.hpp    # ExpandJob; CheckRetrievedTraysCanLeaveBays (post-assignment check)
│       └── bay_rebalancing.hpp  # moved from include/scheduler/
├── src/
│   ├── bays.cpp, travel_duration.cpp, agv_chargers.cpp
│   └── task_planning/job_expansion/{job_expansion.cpp, bay_rebalancing.cpp}   # git mv
└── test/
    ├── include/scheduler/test/task_planning/job_expansion.hpp   # plan context from an initial state
    └── src/
        ├── stages/garage_request_callbacks_tests.cpp            # links scheduler (owns its Scheduler)
        ├── utils/{bays_tests.cpp, travel_duration_tests.cpp, agv_chargers_tests.cpp}
        └── task_planning/job_expansion/*_tests.cpp              # never link scheduler or scheduler_test_support
```

Direct link dependencies:

| Target | Links |
|---|---|
| `scheduler_tray_assignment` | `scheduler_utils` |
| `scheduler_job_expansion` (static, PIC) | `scheduler_tray_assignment`, `scheduler_utils` |
| `scheduler` | `scheduler_job_expansion`, `scheduler_tray_assignment`, `scheduler_utils` |
| job expansion tests | `scheduler_job_expansion`, `scheduler_initial_states`, `GTest::gtest` |
| `bays_tests`, `travel_duration_tests`, `agv_chargers_tests` | `scheduler_utils`, `scheduler_initial_states`, and `scheduler_tray_assignment` for the `test::Garage` fixture (section 8, D1) |

## 3. Interface

```cpp
// scheduler/bays.hpp  (volley::scheduler)
[[nodiscard]] interfaces::msg::GaragePose MakeBayInboundPose(const Layout& layout, uint16_t bay_id);
[[nodiscard]] stdx::Expected<uint8_t> GetBayRetrieveFloor(const Layout& layout, uint16_t bay_id);   // D3
/// The ODP is the barrier at the bay entrance.
[[nodiscard]] bool IsBayOdpAreaClear(const GarageServices& services, uint16_t bay_id, const DiscreteGarageState& working_state);

// scheduler/travel_duration.hpp and scheduler/agv_chargers.hpp  (volley::scheduler)
[[nodiscard]] std::optional<motion_planner::Interval::Duration> ComputeTravelDuration(const GarageServices& services,
    const interfaces::msg::GaragePose& start_pose, const interfaces::msg::GaragePose& end_pose,
    bool is_agv_loaded = false);
// second overload: (..., bool is_agv_loaded, const motion_planner::TraversabilityMask& traversability_mask)
struct AgvToChargerSearchInputs {             // by-reference fields, assignment deleted, like ChargerQuery
  const motion_planner::TraversabilityMask& keep_out_mask;
  const DiscreteGarageState& working_state;
  const interfaces::msg::DiscreteAgvState& agv;
  const std::unordered_set<uint32_t>& excluded_charger_node_ids;
};
/// Chargers with no AGV on them that the AGV can reach, nearest by travel time first.
[[nodiscard]] std::vector<interfaces::msg::GaragePose> FindUnoccupiedChargersByTravelTime(
    const GarageServices& services, const AgvToChargerSearchInputs& inputs, const rclcpp::Logger& logger);

// scheduler/task_planning/job_expansion/job_expansion.hpp  (volley::scheduler::task_planning::job_expansion)
/// May leave events and edges in `ctx` when it fails: the caller restores the context.
[[nodiscard]] stdx::Expected<void, JobFailure> ExpandJob(const GarageServices& services, PlanContext& ctx,
    const interfaces::msg::SchedulerJob& job, const std::atomic<float>& target_insert_ready_bay_fraction,
    const rclcpp::Logger& logger);
/// (doc comment unchanged; runs after AGV assignment, shares helpers with expansion)
[[nodiscard]] stdx::Result CheckRetrievedTraysCanLeaveBays(
    const GarageServices& services, const PlanContext& ctx, const DiscreteGarageState& unreserved_state);

// scheduler.hpp
struct SchedulerParams { ...; bool is_dag_printing_enabled = false; };
struct GarageRequestCallbacks {
  std::function<void()> clear_waypoints_request_fn;
  std::function<void(uint16_t bay_id)> bay_to_insert_request_fn;      // D2: narrowed from (bay_id, state)
};
void Scheduler::SetGarageRequestCallbacks(GarageRequestCallbacks callbacks);   // replaces `friend class SchedulerRos`
```

Inside `job_expansion.cpp` the per-type functions and helpers are file-local over
`(const GarageServices&, PlanContext&, ...)`. The ratio goes only to the rebalance expansion, which
loads it where it reads it today (after computing the working state). The logger goes only to the
helpers that log: clear waypoints, the stashed-tray repark, rebalance, the bay-fill tray assignment
(so also ready-for-insert) and AGV charge (for the charger search). Bodies stay in place; a short
block of forward declarations covers the real forward calls (Retrieve → Repark, AgvCharge → BayTransition,
ReadyFor* → ChargePayload, and the like). The diff is signatures plus `ctx->` → `ctx.`,
`layout_->` → `services.layout.`, `motion_graph_` → `services.motion_graph`,
`collision_table_` → `services.collision_table`, `logger_` → `logger`.

What stays on `Scheduler`: `Plan()` (rollback, job registration, both outbound requests),
`MakeFailedJob`, and three forwarding members that keep their names until SW2-484 / SW2-1205:
`ComputeTravelDuration`, `FindUnoccupiedChargersByTravelTime(ctx, ...)`,
`FindUnoccupiedChargerWithShortestTravelTime(ctx, ...)`.

## 4. Commits

Gate on every commit, 1 to 6: build `scheduler` (the package, so `scheduler_component` too); tests
`scheduler` (includes `scheduler_ros_tests`), `scheduler_advanced_tests`, `planner_core`; then
`SCHEDULER_CHECK_RECORDINGS=1` on `scheduler` with `git status` clean under `test/scenarios/`. Tidy
on the committed tip after commits 4 and 6. Stop on any recording change.

1. `refactor(scheduler): make the bay and agv travel helpers free functions`
   - `bays.*`, `travel_duration.*`, `agv_chargers.*` into `scheduler_utils`. Members `MakeBayInboundPose`, `GetFirstSystemFloor`,
     `IsBayOdpAreaClear` deleted; callers `job_expansion.cpp`, `tray_assignment.cpp:323`, `validation.cpp:27`.
   - Charger migration. The search body moves to the shared function. The two members keep their names
     and signatures and become adapters: `FindUnoccupiedChargersByTravelTime(ctx, ...)` looks up the AGV
     keep-out mask, returns `{}` when it is missing (as today) and forwards;
     `...WithShortestTravelTime` returns its front. So in this commit none of the three callers changes:
     tray eviction's lambda (`tray_assignment.cpp:357`, whole list, exclusions), AGV standby
     (`agv_assignment.cpp:465`, first) and `ExpandAgvChargeJob` (`job_expansion.cpp:786`, first; still a
     member). In commit 4 the charge expansion becomes free and gets a file-local
     `FindNearestUnoccupiedCharger(services, ctx, state, agv, logger)` doing the same lookup, forward and
     front; the two members stay for tray and AGV assignment.
   - Preserved, each with a test: empty result without the keep-out mask (adapter level, in commit 6's
     charge test through `ExpandJob`); a charger whose destination the keep-out mask disables is skipped;
     a charger with an eligible destination but no route under the working-state traversability mask is
     skipped (two separate cases); occupied and excluded chargers skipped; ascending travel time;
     equal travel times keep layout order (`stable_sort`). If no recorded layout offers a tie, the agent
     reports it instead of inventing a layout.
   - Other tests: inbound pose, the two missing-floor texts, ODP blocked by a tray in front of the bay.
2. `refactor(scheduler): set the garage request callbacks through a public setter`
   - `GarageRequestCallbacks` + `SetGarageRequestCallbacks`; `is_dag_printing_enabled` moves from
     `SchedulerRos::Params` into `SchedulerParams` and initialises the member (`ToggleDagPrinting()` stays
     for the service); the friend declaration and the three callback members go. `SchedulerRos` gets a
     private `RequestRebalanceGarage()` called when the ratio changes. The bay callback narrows to
     `(bay_id)`; the unused retrieve branch and `bay_to_retrieve_cli_` go (D2). The call inside
     `ExpandInsertJob` stays in this commit.
   - Test `stages/garage_request_callbacks_tests`, against today's code, counting calls and checking the
     bay id and each job's state in the response (`PlanResponse.success` is true when jobs fail):
     - insert expansion succeeds and the plan succeeds: one bay-to-insert for that bay, zero clean-garage;
     - insert expansion succeeds and a later stage fails the job: one bay-to-insert, zero clean-garage, job `STATE_ERROR`;
     - insert expansion fails: zero bay-to-insert, one clean-garage, job `STATE_ERROR`;
     - a repark: neither.
3. `refactor(scheduler): send the bay-to-insert request from Plan`
   - The request is a side effect of a successful insert expansion, not of a successful plan. The call
     moves to `Plan()`'s per-job success branch for `TYPE_INSERT`, before `AddScheduledJob`.
     `ExpandInsertJob` has one caller. Commit 2's test is not edited.
4. `refactor(scheduler): expand jobs in free functions over the garage services`
   - In `src/job_expansion.cpp`, already in namespace `volley::scheduler::task_planning::job_expansion`:
     members become file-local functions; `ExpandJob` moves over from `scheduler.cpp`; `job_expansion.hpp`
     created at its final path; `scheduler.hpp` loses about 60 lines; `Plan()` calls
     `job_expansion::ExpandJob(services_, *ctx, job, target_insert_ready_bay_fraction_, logger_)` and
     `CheckRetrievedTraysCanLeaveBays(services_, ...)`. The file stops including `scheduler.hpp`.
   - No new tests; the full gate above applies.
5. `refactor(scheduler): move job expansion into its own library` (file moves and build wiring only)
   - `git mv` of `job_expansion.cpp`, `bay_rebalancing.cpp/.hpp`; include paths; static
     `scheduler_job_expansion`; `utils/bay_rebalancing_tests` moves to
     `task_planning/job_expansion/bay_rebalancing_tests` and links the new library;
     `plan_viewer/records.py` comment "the Scheduler method" → "the function".
6. `test(scheduler): test each job type's expansion without a scheduler`
   - Support header `scheduler/test/task_planning/job_expansion.hpp`: context construction only (state,
     keep-out masks; hand-built on purpose to isolate the stage). Job builders and event assertions start
     local to the pattern suite and are lifted into the header before the fan-out, once the second suite
     shows which ones are shared (D4).
   - Assertions: typed events (`dynamic_cast` to `TrayMove`, `AgvMove`, `BayTransition`, `VecsTransition`)
     and their fields, and `event_dag.HasDependency` for the edges that carry meaning. No sorted string lists.
   - Suites (one file, one binary each):

     | File | Covers |
     |---|---|
     | `job_expansion_tests` (pattern, written first) | unknown job type; a second job expanded with an earlier job registered (job index, chaining after the earlier job's entity events); a failure after a partial write: AGV charge from an insert-ready bay with no reachable charger leaves the bay transition in `ctx` |
     | `tray_move_expansion_tests` | `REPARK_TRAY`, `MOVE_TRAY`, `CHARGE_PAYLOAD` |
     | `retrieve_expansion_tests` | `RETRIEVE`; the put-away check: passes, strands, stranded only by a reservation (starting from the states of `RejectsRetrieveThatStrandsItsTray`, `PlansRetrieveWhoseTrayCanLeave`, `PlansRetrieveStrandedOnlyByAReservation`) |
     | `insert_expansion_tests` | `INSERT` |
     | `bay_readiness_expansion_tests` | `READY_FOR_INSERT`, `READY_FOR_RETRIEVE`, both bay transitions, `REBALANCE_GARAGE` at ratios 0, 0.5 and 1 through the atomic |
     | `agv_expansion_tests` | `MOVE_AGV`, `CHARGE_AGV` (incl. no keep-out mask), `CLEAN_GARAGE` |

   - Coverage list in the PR body: every job type, every failure a state and a job can reach, with the
     full message asserted once per diagnostic where branches share one; the internal-error texts
     ("Failed to apply the planned events", topological-order failures) listed as not covered.
   - Risk: a put-away case whose context needs tray or AGV assignment to have run cannot be built
     without a `Scheduler`; such a case stays covered by its existing `Plan()` test and is named in the PR.

Rough size: +1000 / −380, about 550 of it tests.

## 5. Running it with agents

One build tree (the container builds only this checkout), so code commits run in order.

- Commits 1 → 5: one Opus 5.5 agent per commit in `~/volley`; each stops with the work unstaged and
  reports the diff stat and its judgement calls. I check the diff against this plan, Jon reviews, then
  the gate, then commit on Jon's word.
- Commit 6: the pattern suite and the support header first, built and reviewed. Then five agents in
  parallel, one suite each from the table, no builds, disjoint files; I add the CMake entries and run
  one gate.
- Every brief carries its commit's section, `review_rules.md` section 7, the memory rules that bite
  (optional access, `is_`/`has_`, `_fn` names, whole-string `std::format`, minimal comments), "bodies
  verbatim", and "never commit, never record scenarios".

## 6. Decisions (Codex review 1; Jon to confirm)

1. Ratio: `const std::atomic<float>&` parameter, loaded at today's point; logger only where used.
2. Two scheduler callbacks; `SchedulerRos::RequestRebalanceGarage()` private.
3. Commits 4 and 5 separate: 4 sets the API and namespace, 5 moves files and wires the library.
4. One implementation file.
5. `volley::scheduler` for the shared helpers; tray assignment's namespace pattern for the module.
6. Review before build; commit on Jon's word.
7. All 92 `Plan()` tests and the recordings stay; full gate on every commit.

## 7. Jira scope edits (Jon pastes)

> `Plan()` sends the bay-to-insert request when an insert job's expansion succeeds, at the same point
> as today. The two request callbacks `Plan()` uses are set through one public setter taking a struct,
> in place of the friend declaration; `SchedulerRos` keeps the rebalance request to itself, and the
> initial DAG-printing switch moves into `SchedulerParams`. A test checks the bay-to-insert request
> (also when a later stage fails) and the clean-garage request after a failed insert expansion.

Drop from the tests line: "Retrieval headings are seeded where a result depends on them."

## 8. Codex review 1 (2026-12-04): assessment

Every factual claim checked on `10951d605` and correct: the friend write at `scheduler_ros.cpp:57`,
`garage_nodes.hpp` in `volley::scheduler`, the partial-write path at `job_expansion.cpp:766-793`,
`Garage` pulling in the tray library, the three charger callers.

Accepted: the DAG-printing fix; the charger migration spelled out with the mask, reachability and tie
cases; the insert request described and tested as a side effect of expansion, with counts and job
states; `GarageRequestCallbacks`; explicit ratio and logger parameters; `AgvToChargerSearchInputs`; the
namespace rationale; the put-away check described as post-assignment; final namespace in commit 4;
direct dependencies listed; typed-event and edge assertions; the multi-job and partial-write cases;
suites grouped by behaviour; all seven decisions.

Where I differ (Jon's call):

- **D1 Fixture for the utility tests.** Codex: a fixture below the tray layer. Mine: reuse `test::Garage`
  and link `scheduler_tray_assignment` into those two test binaries. A second 30-line fixture to avoid
  a test-only link is a copy of a definition; the library boundary that matters (`scheduler_utils`
  itself links nothing above it) is unaffected.
- **D2 Bay callback.** Agreed on narrowing to `(bay_id)`. Names: `clear_waypoints_request_fn` /
  `bay_to_insert_request_fn`, matching today's `*_request_fn_` and `bay_to_insert_cli_`, instead of
  `request_transition_bay_to_insert_fn`. Removing the unused retrieve branch also removes the
  `/central/transition_bay_to_retrieve` client from the node: no caller, but visible in the ROS graph,
  so the PR body lists it. Alternative: keep the client and branch, and file a ticket.
- **D3 Floor helper name.** `GetBayRetrieveFloor` (mirrors `Layout::GetBaySystemFloors`) instead of
  `GetFirstSystemFloorForBay`. Either beats keeping the old name now that it is a public free function.
- **D4 Test helpers.** Codex: keep builders and assertions local until several suites need them. With
  five suites written in parallel that guarantees five copies, so the shared ones are lifted into the
  header after the pattern suite and before the fan-out.

## 9. Name sweep of commit 1 (Jon, 2026-12-04)

Counted on main across scheduler, motion_planner and planner_core. Applied: `keep_out_mask` (10 uses; no
`agv_keep_out_mask` anywhere), `working_state` restored in `IsBayOdpAreaClear` and the search inputs (207 uses, and
the names the moved bodies had), `AgvToChargerSearchInputs` (Jon), and `ComputeTravelDuration` as two overloads, one
without a mask and one taking `const TraversabilityMask&`; the pointer survives only in a file-local function (it is
`motion_planner::FindPosePath`'s parameter) and in the `Scheduler` member that SW2-1205 removes. Kept:
`is_agv_loaded` (15 uses, also `ComputePathDuration`'s parameter; no `is_agv_carrying_tray` variable exists, only the
function `IsCarryingTray`), `excluded_charger_node_ids` (8, `ChargerQuery`), `start_pose` / `end_pose`, `inputs`
(`PlanningInputs inputs`). `keep_out_mask` and `traversability_mask` are two different masks in the search and both
names stay: the first is the plan's static mask checked on the destination, the second is built from the working
state for the route.

Update (Jon, same day): `is_agv_loaded` renamed to `is_agv_carrying_tray` in the scheduler package (the new free
functions, the `Scheduler::ComputeTravelDuration` member, one local in `agv_assignment.cpp`, two argument comments in
`assignment_cost_tests.cpp`): every scheduler caller passes `IsCarryingTray(agv)`. `cost_functions` and
`motion_planner` keep `is_agv_loaded` (about 30 sites, `MotionCostModel`'s API); renaming them is outside this ticket.

Update 2 (Jon, same day): `GetBayRetrieveFloor` (Layout's own name for the first system floor); `ComputeTravelDuration`
back to one function with `const TraversabilityMask* = nullptr`, as `FindPosePath` has it (a reference cannot default to
"no mask"); `agv_travel` split into `travel_duration.{hpp,cpp}` and `agv_chargers.{hpp,cpp}`, tests
`utils/travel_duration_tests` and `utils/agv_chargers_tests`. Sections 2-4 updated.

**Commit 1 gate passed (2026-12-04, unstaged):** build 0 warnings; scheduler 242 tests (12 new), scheduler_advanced_tests 7,
planner_core 24, all green; recording check green with nothing changed under `test/scenarios/`. Not committed, tidy not run.

## 10. Codex review 2 of the branch (2026-12-04, at `5f5a1a99b`): assessment, nothing applied yet

- **P1 insert fix drops the bay dependency: valid** (checked in source). With the transition skipped, the insert's
  tray move has no destination, so `ExpandReparkTrayJob` chains it only to the tray and its own job's leaves: no
  edge from the bay's last event, and the bay's last event is not updated. On main this path failed outright, so
  it is not a regression of working behaviour, but a plan that succeeds with a missing edge is worse than a
  failure. Fix: in `ExpandInsertJob`, chain the tray's departure with `ChainAfterLastEntityEvent(BayId, move)`
  (precedent: `MoveAgvsUnderTrays`), plus Codex's two `Plan()` regressions. Open: only when the transition is
  skipped (recordings untouched by construction) or for every insert (check the recordings).
- **P2 callbacks at construction: agree.** Pass `GarageRequestCallbacks` to the constructor, create the clients
  before the scheduler, capture them by value, register the plan service last. Replaces the approved setter.
- **Keep explicit `ExpandJob` arguments: accepted over my per-job expander.** An expander earns its place only if
  it owns an invariant (staged writes committed on success, which would remove the partial-write contract and
  `Plan()`'s copy-and-restore); that is a follow-up design, not this PR.
- **Rollback contract: agree, kept to two doc lines** (minimal-comments rule): partial writes restored by the
  caller; expansion never changes events of earlier jobs.
- **Retrieve floor single owner: agree on the body** (use `Layout::GetBayRetrieveFloor` on success); the name
  `RequireBayRetrieveFloor` has no precedent in the package: Jon's call.
- **`clean_garage_request_fn`: agree** (service `/central/clean_garage`, job `TYPE_CLEAN_GARAGE`).

## 11. Independent Opus review (2026-12-04, at `5f5a1a99b`) and the merged change list (proposed, not applied)

The review checked commit 4's bodies against main line by line and found no difference; no blockers. Findings
merged with Codex review 2, with the commit each would fold into:

| # | Change | Raised by | Fold into | My view |
|---|---|---|---|---|
| 1 | Insert from a ready-to-retrieve bay: chain the tray's departure into the bay; `Plan()` tests for transition→insert, insert→transition, insert→retrieve | both | 7 | do |
| 2 | `GarageRequestCallbacks` as a constructor argument; clients created first and captured by value; plan service registered last; field `clean_garage_request_fn` | both | 2 | do |
| 3 | Retrieve floor: delete the scheduler's `GetBayRetrieveFloor`, call `Layout::GetBayRetrieveFloor` at the two sites with one error text | both (Codex: a `Require...` wrapper) | 1 | delete; two unreachable error texts become one |
| 4 | `ExpandJob` takes `float`; `Plan()` passes `.load()` per job | Opus (Codex: keep the atomic) | 4, 6 | do: still read once per expanded job, `<atomic>` leaves the module API |
| 5 | Keep-out mask lookup for the charger search written once in `agv_chargers` (over the masks map, not `PlanContext`) | Opus | 1, 4 | do, modestly; `ChargerQuery` vs `AgvToChargerSearchInputs` left for SW2-1205 |
| 6 | `bay_rebalancing` into `volley::scheduler::task_planning::job_expansion` | Opus | 5 | Jon's call: now, or SW2-1204 |
| 7 | Unused includes (`scheduler.hpp` x4, `scheduler.cpp`, `job_expansion.cpp`) | Opus | 4 | do |
| 8 | Commit 5 body wording ("its only other user"); `records.py` comment belongs in commit 4 | Opus | 4, 5 | do |
| 9 | Two-line rollback contract on `ExpandJob` | Codex | 4 | do |
| 10 | Quiet the library logger in the module tests | Opus | 6 | do |

Not taken: per-job expander / ratio in the context (Codex: keep explicit arguments; revisit only with staged
writes); `starts_with` instead of full failure texts (the ticket asks for each failure text); `scenarios::kNow`
in the module test header (that header pulls in the scheduler library).

## 12. Codex's reply to the merged list (2026-12-04): final change list, awaiting Jon's go-ahead

Codex prototyped the ordering fix outside the checkout (recordings unchanged with it). I concede three points:

1. **Insert ordering: chain every insert's tray departure into its source bay**, not only when the transition is
   skipped. Codex reproduced insert → transition-back-to-insert failing at AGV assignment from
   `AWAITING_INSERT_JOB` too, so the missing outgoing edge is on main. Tests: transition→insert through `Plan()`
   asserting the action dependency; insert→transition through `Plan()` from both bay states on the
   charger-14-enabled / free-stall fixture (the original fixture stashes the car on W31, which blocks the ODP);
   insert→retrieve asserted at the expansion boundary (later stages add the edge, so a `Plan()` test passes unfixed).
2. **Callbacks: constructor argument**, by value, empty default, separate from `SchedulerParams`; clients first,
   plan service last; `clean_garage_request_fn`, `bay_to_insert_request_fn`. Jira scope line to update.
3. **Retrieve floor: keep an `Expected` wrapper, `GetBayRetrieveFloorOrError`**, calling
   `Layout::GetBayRetrieveFloor` on success and choosing between the two texts on failure (the parser accepts an
   explicit empty `system_floors`, so both texts are reachable). Conceded over deleting it.
4. **Ratio: keep `const std::atomic<float>&`**, read after the replay inside the rebalance. Conceded: a load in
   `Plan()` reads before the replay and for every job type.
5. **Charger lookup: leave** until tray and AGV assignment move. Conceded.
6. **`bay_rebalancing` into the module namespace**, in commit 5, said in its body.
7. Unused includes; commit 5 wording; `records.py` comment to commit 4.
8. Rollback contract: "Expansion may partially update `ctx` on failure. The caller restores it. Events from
   earlier jobs are preserved."
9. Module tests follow `SCHEDULER_TEST_LOG` (errors stay visible), set before the garage is built.

Follow-up idea, no ticket yet: transactional expansion (define what commits together; what a best-effort
sub-operation's failure does). Dependency modelling is a separate concern: staged writes can still omit an edge.

**2026-12-04, nine items applied at the tip (unstaged on `5f5a1a99b`, not built):** insert departure chained into the
bay for every insert (8 lines in `ExpandInsertJob`), three expansion-level edge tests and a new `Plan()` suite
`stages/insert_bay_ordering_tests` (hand-built requests, free-stall fixture, ancestor check over
`ActionNode::parents`); callbacks as a constructor argument, `clean_garage_request_fn`, clients first and plan
service last in `SchedulerRos`; `GetBayRetrieveFloorOrError` calling `Layout::GetBayRetrieveFloor` on success;
`bay_rebalancing` in the module namespace; four unused includes out of `scheduler.hpp` and one out of
`job_expansion.cpp` (the reviewer's `bay_command.hpp` in `scheduler.cpp` is still used and stays); the three-sentence
contract on `ExpandJob`; `QuietLogging` moved to `test/quiet_logging.hpp` and called by `Garage` as well as
`SharedScheduler`. Risk named by the agent: `insert_job/AfterStartupWithOneAgvAndRebalance` and
`AfterInsertWithPatronInOtherBayAndOneAgv` get different edges before reduction. Waiting for Jon's review, then
the gate, then the fold into commits 1-7.

**2026-12-04, folded and verified.** Gate at the tip before the fold: 0 warnings, scheduler 341 / advanced 7 /
planner_core 24, recordings identical; with the chaining line disabled the three `Plan()` ordering tests and five
expansion tests fail. Folded by fixups and two autosquash rebases (conflicts only at the floor-wrapper rename in
commits 1 and 4; final tree identical to the gated one). Each rewritten commit builds with 0 warnings and passes
the recording run. Tidy found one name (`k_is_quiet` → `kIsQuiet` in `garage.hpp`), folded into commit 6; tidy 0.
Branch: `7cd289a7e`, `61cb590fd` (callbacks to the constructor), `a119811ed`, `df4a318b3`, `b37abe08d`,
`93a3779a8`, `465b8a2d6`. Not done: the `records.py` comment stays in commit 5 (its body says so). Jira updated.
Backups `backup-5f5a1a99b`, `backup-b6141cb2a`, `backup-pre-reword`, `backup-pre-tidyfix` kept until Jon's word.
Not pushed, no PR; PR text still to draft.

## 13. Jon's review edits on PR #1130 (2026-12-04; unstaged on `465b8a2d6`, not built, PR still shows the old code)

- Namespace flattened: `ExpandJob`, the put-away check and bay rebalancing in `volley::scheduler::task_planning`
  (tray assignment stays `...::task_planning::tray_assignment`; mismatch flagged to Jon).
- Charger search input field `keep_out_mask` → `agv_keep_out_mask` (the concept name stays package-wide).
- Comments this branch added removed (ten); the `ExpandJob` contract cut to one line. Comments that only moved
  with their code stay.
- Test clean-up after a read-only overlap audit (103 new tests, not 107): deleted
  `AgvExpansion.MoveFailsOnOccupiedDestination` (same branch and text as the disabled-destination test), six
  tautological `GetJobIndex()` checks, one implied dependency check, one `floor == 0`, and the exact node id in
  `CleanMovesAgvUnderTray` (now "a tray stands on the destination"). Deleted seven existing `Plan()` tests whose
  single job fails in expansion and is now asserted at the expansion level, with their scenario files:
  `BayJob.CannotTransitionDisabledBay`, `ChargePayloadJob.WithoutCharger`, `.WrongPayload`,
  `ReparkTrayJob.FromUnavailableCharger`, `.ToUnavailableCharger`, `RetrieveJob.FromDisabledNode`,
  `RetrieveJob.FromUnavailableCharger`; and the initial state they orphaned,
  `38_gramercy/car_at_p16_charger_21_ready_no_charge_request`. Kept: `BayJob.Transitions`, the two
  `RetrieveJob.FailedJob*` tests, and the `earlier_events.size()` assert in the retrieve suite (it guards later use).
- Main has moved to `4ee2f5c`; rebase with the fold so Jon force-pushes once.

**2026-12-04, review edits folded, rebased and verified.** Gate before the fold: 0 warnings, scheduler 333 /
advanced 7 / planner_core 24, recordings identical. Folded by fixups (conflicts only at the
`agv_keep_out_mask` rename in commits 1 and 4 and the removed CMake comment in commits 1 and 5; final tree
identical to the gated one), then rebased onto main `4ee2f5cf1` (range-diff: seven patches unchanged). Every
commit builds with 0 warnings and passes the recording run; tip 333 / 7 / 24, tidy 0. Branch: `8c957284c`,
`11453f14f`, `4a8429ecb`, `806fec2de`, `7bc851d48`, `b9fb41416`, `a7a34051f`. Local is ahead 15 / behind 7 of
origin: Jon force-pushes with lease. PR #1130's body still has the first text; the updated text is in
`pr_description.md`. Backups `backup-465b8a2d6`, `backup-final-round2`, `backup-pre-main-rebase` kept until
Jon's word.

## 14. Full suite as on PR #1108 (2026-12-04, on `a7a34051f`, full stack rebuilt: 41 packages)

Jon asked for the same suite and table as #1108's Testing section. Method reused from the container:
`/tmp/sw2_1324_full/full.sh` copied to `/tmp/sw2_1353_full/full.sh` (nightly via `/tmp/sw2_1324_nightly/run.sh`,
1-AGV fill with a 12-hour copy of the test, seven sim fills via `/tmp/sw2_1324_sim/run_all_1353.sh`, results
prefixed `pr1353_`). Container `/tmp` is lost on a container restart.

- Static analysis: `prek run --from-ref origin/main --to-ref HEAD` all pass; clang-tidy hook 0 findings;
  Pylint 10/10 and mypy clean on the one changed Python file (`plan_viewer/records.py`).
- Unit and scenario tests (recording check on): motion_planner 89, scheduler 333, scheduler_advanced_tests 7,
  planner_core 24, scenario 11, task_planner 12, common_ros 274, central 253, sim 25, system_tests 4: 1032/1032.
- System run started 02:15 container time; about 5.5 h on #1108. Results: `/tmp/sw2_1353_full/summary.txt`.

## 15. Functional design of job expansion (Jon, 2026-12-04; proposal, nothing applied)

Jon dislikes `Expected<void, JobFailure>` functions that mutate an argument. Scan of `job_expansion.cpp`: 16
functions write `ctx` (12 `Expand*Job`, `ExpandJob`, and `AddChargingStopBeforeTrayMove`,
`AddBayTransitionToRetrieve`, `MoveAgvsUnderTrays`, `ReparkWaypointStashedTrays`, `AssignTraysToBayFillMoves`,
`OrderAfterBayAndChargerEvents`); only `CheckReparkDestination` takes `PlanContext&` without writing. Proposed:
(A) public `ExpandJob` takes the context by value and returns `Expected<PlanContext, JobFailure>`; `Plan()` drops
its copy-and-restore (same single copy per job as today); the partial-write contract and the tests that pin
partial writes go. (B) `const PlanContext&` on `CheckReparkDestination`. (C) the three small `Add*`/`Move*` helpers
return the events they would add and the caller writes them, so that only `Expand*Job` functions write. A full
decide-then-apply split per job type (the other session's `PlanTrayRepark`/`AppendTrayRepark`) is larger because
sub-expansions replay the context they just wrote; with (A) a failed repark's leftovers are no longer observable.
Caveat: the full suite is running on `a7a34051f`; any code change after it makes its system part stale.

**2026-12-04, Codex on section 15, and the design taken.** Jon stopped the full suite (partial results kept in
container `/tmp/sw2_1353_full_stopped_a7a34051f`: static and unit categories done, nightly 12/16 passed before the
stop). Codex is right that my "no extra cost" claim for returning `PlanContext` by value was wrong: Boost 1.90's
`adjacency_list` has copy operations only, so moving a `PlanContext` copies the graph (checked in the container
header). Design now: `ExpandJob(services, const PlanContext& current, job, ratio, logger)` returns
`Expected<std::unique_ptr<PlanContext>, JobFailure>`; one copy per call, pointer handoff in `Plan()`, no
copy-and-restore. Boundary is one top-level job: a rebalance that logs a failed bay and succeeds still returns that
bay's partial events. `CheckReparkDestination` const. Only the charging stop becomes value-returning
(`AddBayTransitionToRetrieve` would duplicate `MakeTransitionToRetrieve` with a different floor policy;
`MoveAgvsUnderTrays` chains each move as it simulates). An Opus agent is implementing it; then review, gate,
and the full suite once on the final head.

**2026-12-04, owned-draft change written (unstaged on `a7a34051f`, not built).** Six files, +122 / −44. Public
`ExpandJob` copies `current` into a `unique_ptr<PlanContext>` draft and runs the file-local `ExpandJobInto` on it;
`Plan()` adopts the draft by pointer and no longer copies or restores. `CheckReparkDestination` is the only reader
that needed `const`. `AddChargingStopBeforeTrayMove` became `MakeChargingStop` (returns the optional
`VecsTransition`); both callers add it at the same point. Tests: helper `Expand` copies the draft back into the
test's context; two "Leaves..." tests renamed "Drops..." and now assert nothing is left; new
`JobExpansion.FailureKeepsInputContext` and `DraftHoldsNewJobEvents` call `ExpandJob` directly. Recording risk
named by the agent: the context is now a copy after every successful job, where before it was only after a
failure; Boost copies vertices and edges in order, so identical output is expected, to be shown by the gate.
Open: own commit at the end, or fold into commits 4 and 6.

## 16. "Return DAG edits" redesign (Jon, 2026-12-04; assessed, not started)

Jon asked whether `ExpandAgvMoveJob(services, PlanContext& ctx, agv_id, GaragePose dest, job_index)` can be made
functional by returning proposed DAG edits (the survey's design (b)/pure-fragment idea). Facts from the file:
26 write calls (`AddChainedEvent`, `ChainAfterLastEntityEvent`, `OrderAfterJobLeafEvents`, direct `AddDependency`),
15 replays of the whole DAG (`ComputeStateAfterPlannedEvents`), and reads of `last_event_by_entity`, job leaves,
`GetEventsInTopologicalOrder` (bay-fill assignment, `FindBayDeparture`), `parallel_fill_job_indices`.
`ExpandAgvMoveJob` is 40 read-only lines plus two writes; `dest` is taken by value but never changed.

Shape: each expansion returns `Expected<PlanEdits, JobFailure>` (events and dependencies in the order to add);
one `Apply(ctx, edits)` writes; `Plan()` applies on success, so no context copy per job at all. Composite jobs
need a view of plan + pending edits answering: state after planned events, last event of an entity, this job's
leaves (all three cheap overlays), and whole-DAG topological order (bay-fill assignment and the rebalance: the
risky part for the recordings). All of a job's leaves are in its own edits, since no later job exists yet.
Recommendation given: its own ticket after #1130, spike on the single-event job types first (AGV move, bay
transition), keep #1130 at the owned-draft `ExpandJob`, whose contract (const input, result adopted on success)
the edits design keeps.

**2026-12-04, owned-draft change gated (unstaged on `a7a34051f`).** Charging stop split on Jon's word into
`CheckTrayCanLeaveCharger` (`Result`) and `MakeChargingStop` (returns the event); callers add it when the charger
is charging. Build 0 warnings; scheduler 335 with the recording check (333 + 2 new), advanced 7, planner_core 24;
no recording changed, so copying the context after every successful job does not alter any recorded plan. Not
committed; tidy not run. Open with Jon: own commit or fold; `dest` by const reference in `ExpandAgvMoveJob`;
ticket for the DAG-edits redesign (section 16).

**2026-12-04, Codex on the owned draft and the edits idea.** Taken: own commit for the owned draft; `Plan()`
keeps unique ownership through the expansion loop and converts to `PlanContextSPtr` once after it; `dest` by const
reference in `ExpandAgvMoveJob` (both applied, unbuilt). Not taken: a comment next to the draft copy (Jon wants no
comments; `FailureKeepsInputContext` holds the invariant). Codex's three gaps in the two-vector edits sketch are
right: indexes must agree with the graph (`last_event_by_entity`, bay-fill `SetTrayId`, `parallel_fill_job_indices`);
replay order versus emission order; failure inside a successful rebalance. Jon wants the redesign in #1130 only if
it is not a huge change: an independent Opus agent is sizing it read-only.

**2026-12-04, independent sizing of the edits redesign: large, own ticket.** Verified by the agent: 29 write
sites, 13 DAG replays, 9 of 11 job types read their own pending writes (nested up to three levels); Codex's
invariant holds (every added dependency's child is an event of the current job; no earlier event is changed), so
the topological order is the old order plus the current job's events; edits must be a primitive-level ordered log
and failures must return edits too, because a rebalance adopts a failed bay's partial writes. Estimate 400 to
1000 lines, 2-3 days to 1.5 weeks; a half-converted file reads worse than today's. The agent doubts the full
conversion is worth it beyond `const` signatures. Draft ticket: `followup_ticket_expansion_edits.md` (not
created in Jira). Owned draft with the two small edits re-gated: 0 warnings, scheduler 335 with the recording
check, advanced 7, planner_core 24, no recording changed. Not committed.

**2026-12-04, owned copy committed.** Jon: defer the edits redesign; "draft" is too unclear a name. Renamed:
`expansion_ctx` (the context `Plan()` holds while jobs are expanded), `expanded_ctx` (the copy inside
`ExpandJob`), `expanded_ctx_or` (the returned `Expected`); test `ReturnsExpandedCopy`. Gate: 0 warnings,
scheduler 335 with the recording check, advanced 7, planner_core 24, no recording changed. Committed on Jon's
word as commit 8, `75066e77a` "refactor(scheduler): return an expanded copy of the plan from ExpandJob", on
`a7a34051f`; tidy 0. Local is one commit ahead of origin (plain push, no force). Still to do: full #1108 suite
on this head, PR body and Jira scope line for commit 8, follow-up ticket on Jon's word.

## 17. Seven more members off `Scheduler` (Codex, Jon 2026-12-04; written while the suite runs, unbuilt)

Reverse-order full suite started 04:52 container time on commit 8 `75066e77a` (`/tmp/sw2_1353_rev`: seven sim
fills, 1-AGV 12 h fill, then the nightly list with Pecos first; unit tests and static analysis after). A waiter
wakes the session at the first failing sim or when all seven finish.

Two commits' worth of edits on top of `75066e77a`, snapshots in the scratchpad (`commit9/`, `commit10/`):
- Commit 9 (9 files, +109 / −100): `ComputeTravelDuration` member deleted (callers and four tests use the free
  function); the two charger members replaced by a plan-aware overload of `FindUnoccupiedChargersByTravelTime`
  in `agv_chargers` (mask lookup once; tray eviction takes the list, AGV standby and job expansion the first);
  `MakeFailedJob` file-local in `scheduler.cpp` with the logger last. Two new `AgvChargers` tests.
- Commit 10: `ValidateEventSequence(services, const PlanContext&)` in new `validation.hpp`
  (`ValidateMoveDestinationAndPath`, `CandidateMove` file-local); `PlanMotions(services, const PlanContext&,
  is_cost_audit_enabled, logger)` in new `motion_planning.hpp/.cpp` with `LogMotionCostAudit`; both stay in the
  `scheduler` target; six test call sites updated. `Scheduler` goes from 36 to 29 methods.
No build until the suite finishes (the system tests load the installed build). The suite's result is evidence
for commit 8; commits 9 and 10 get build, tidy, unit suites and the recording check.

**2026-12-04, refactor finished at eight commits (local, not pushed).** Jon stopped the reverse suite (first sim
at 31 of 34 inserts, 0 failed jobs; partial results in container `/tmp/sw2_1353_rev_stopped_75066e77a`) and asked
to finish with at most eight commits. Commits 9 and 10's edits gated together (0 warnings, scheduler 337 with the
recording check, advanced 7, planner_core 24) and committed as one; the two request-callback commits squashed by
amending the first to the second's tree and `git rebase --onto`; every rewritten commit's tree equals one already
gated. Tidy found `modernize-return-braced-init-list` in `agv_chargers_tests.cpp`, fixed and amended into the
tip; tidy 0. Branch: `8c957284c` helpers, `b26825868` callbacks + request from Plan, `69dc949bb` free functions,
`334df8ab8` library, `cb2919fde` tests, `75bc9961a` insert fix, `0950c2062` expanded copy, `abf5ac800`
validation / motion planning / helpers off Scheduler. Backup `backup-2106eb135`. Needs Jon's force-push; PR body
draft updated in `pr_description.md`; Jira scope and the full #1108 suite still to do on this head.

**2026-12-04, pushed and suite restarted.** On Jon's word: force-pushed with a lease (`a7a34051f` → `abf5ac800`,
from the host, so the pre-push tidy hook did not run; tidy was 0 on this tip); PR #1130 body updated for the eight
commits; Jira SW2-1353 description updated (ticket shows In Review); backup branch deleted. Reverse-order full
suite started 05:25 container time on `abf5ac800` in `/tmp/sw2_1353_rev` (sims, 1-AGV 12 h fill, nightly with
Pecos first); unit tests and static analysis to run after it. Follow-up ticket still only a draft.
