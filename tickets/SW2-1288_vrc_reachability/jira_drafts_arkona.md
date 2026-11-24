# Jira drafts: Arkona fill and drain (2026-11-19)

Created in Jira on 2026-11-19 (keys below); the drafts stay here as the source text.

| Draft | Key | Draft | Key |
|---|---|---|---|
| 1 | SW2-1309 | 6b | SW2-1318 |
| 2 | SW2-1310 | 7 | SW2-1314 |
| 3 | SW2-1311 | 8 | SW2-1315 |
| 4 | SW2-1312 | 9 | SW2-1316 |
| 5 | SW2-1313 | 10 | SW2-1319 |
| 6a | SW2-1317 | 11 | SW2-1320 |
|  |  | 12 | SW2-1321 |
 Each draft follows the team's ticket format (as in SW2-1288, SW2-1290 and
SW2-1273): a summary of the form "Component: what goes wrong", then Issue, Proposed fix, Scope, Tests and Notes.

Fields: Jira's own Type and Priority only. Labels: the existing component label (`Scheduler_and_Dispatcher`, or
none for scenario-only work) plus one new label, `Arkona_Sim`, on every ticket below. Relationships use Jira's link
types (Blocks, Relates); "D1" to "D12" refer to the drafts below until they have keys. Each ticket's Notes say whether
the passing Arkona simulation needed the fix.

Background for all tickets. Arkona (layout `203_arkona_court`) is a draft five-floor garage whose only links between
floors are two BLifts: customer bays built into a VRC (vertical lift), BL1 on VRC 1 and BL2 on VRC 2. A car is
inserted onto a tray in a bay, and an AGV (the robot that drives under trays and lifts them) carries the tray up a lift
to a parking stall. The layout is not in the repository, so the plan requests cited below are replayed locally; the
run logs and replays are kept in volley_notes (`tickets/SW2-1288_vrc_reachability/arkona_test_plan.md`). The fill
and drain simulations run at bay readiness ratios 0, 0.5 and 1.0: the share of bays the scheduler keeps ready for the
next car.

Tickets that already exist and need no new draft: SW2-1284 (#1084), SW2-1288, SW2-1290 (see the merge gate at the end),
SW2-1273 (a failed rebalance is dropped) and SW2-1287 (planning while both bay lifts hold a tray; superseded for
Arkona by draft 5).

---

## 1. Motion planner: long routes across floors are never found, because each step costs more than the last

**Type:** Bug. **Priority:** High. **Labels:** Scheduler_and_Dispatcher, Arkona_Sim.
**Links:** Relates to SW2-1171 (same search code). **Branch:** `jmg/SW2-1309/sipp-flat-step-cost` (089f5f8e3).

### Issue
The motion planner finds each AGV's route with a time-aware search (SIPP), which explores possible positions and times
until it reaches the goal, and gives up after 5,000,000 steps of exploration. To prefer short routes, it adds a small
penalty to every move. Today that penalty is 3 seconds multiplied by the number of moves already made, so the penalty
on a route grows with the square of its length.

On a garage where reaching a stall means riding a lift and crossing two floors, a route of about 20 moves carries
roughly 600 seconds of penalty on top of a few minutes of driving. The search then explores millions of variations of
shorter routes first, reaches its 5,000,000-step limit, and reports no route, although a valid one exists.

Found in the Arkona fill at ratio 0.5: the run stalled at 66 of 123 cars because one move (AGV a4 from floor 4 to stall
212 on floor 2) failed the same way on every retry. The drains at ratios 0 and 0.5 failed repeatedly in the same way
and ran out of memory, since each failed search uses several gigabytes.

### Proposed fix
Charge a flat 3 seconds per move and per wait instead. Shorter routes are still preferred, but a long route is no
longer pushed behind millions of short ones.

### Scope
Motion planner (`src/planner/motion_planner/src/safe_interval_path_planning.cpp`): the step and wait costs.

### Tests
- Replays: the stalled move above, and all 7 failing drain requests tried, plan with the change. No simulation since
  has reached the search limit.
- Scheduler tests pass. Because the search now prefers different routes, five recorded scenario outputs change
  (`SCHEDULER_CHECK_RECORDINGS=1`): two plans become shorter (BayJob.ReadyForInsert from 11.9 to 3.9 seconds,
  RetrieveJob.QueuedRetrievesWithAgvUnderEmptyTrayInBay from 11.3 to 6.8 seconds), two change a pose heading and one
  changes the order of two jobs. These need review before they are re-recorded.
- No test of its own yet. A small scenario with a long cross-floor route that fails on main would cover it.

### Notes
- For the Arkona simulation: Required: the fills and drains hit the route search limit without it.
SW2-1171 rewrites the same search and still multiplies the step cost by the number of previous moves (under the name
`kStepCost`). Whichever change merges second must apply the flat cost by hand.

---

## 2. Scheduler: a tray is reported to have no space when its first-choice space is blocked, although other spaces fit

**Type:** Bug. **Priority:** High. **Labels:** Scheduler_and_Dispatcher, Arkona_Sim.
**Links:** Relates to SW2-1290. **Branch:** `jmg/SW2-1310/open-space-destination-fallback` (37e54d470).

### Issue
When the scheduler has to park a tray and no destination is given (for example a car's tray after an insert), it
searches for an open space. It picks the nearest suitable space and, if other trays stand in the way, plans moves for
those trays first. If none of those trays can be moved out of the way, the search gives up and reports "Failed to
find open space", even when other free spaces would fit the tray.

Found in the Arkona fill at ratio 0.5, which stopped at 89 of 123 cars. The car on tray t311 was reported to have no
space while 7 free stalls fitted it. The nearest one was blocked by a tray whose own way out was blocked as well.

### Proposed fix
When the trays blocking the chosen space cannot be moved, exclude that space and search again, starting from the
original state. To keep the time bounded, all retries within one search share a budget of 100 searches. After a space
has been given up, the tray is not parked on an aisle waypoint instead: a car left in an aisle blocks other routes,
which is how the 0.5 fill got stuck.

### Scope
Scheduler (`src/planner/scheduler/src/tray_assignment.cpp`): the open-space search for blocked trays.

### Tests
- Replay: the t311 request plans. In the passing ratio-1.0 fill the fallback was used 35 times and found another space
  12 times.
- Scheduler tests pass and no recorded output changes.
- No test of its own. No checked-in layout reproduced the case (three layouts were tried), so the evidence is the
  replay; Jon chose this. If a test is wanted later, a small synthetic layout could cover: the first space fails and
  the second succeeds; every space fails; the state is restored after a failed attempt.

### Notes
- For the Arkona simulation: Required: the ratio-0.5 fill jammed at 89 without it.
The failure message does not say whether the search used up its budget or found no space at all.

---

## 3. Scheduler: an AGV is told to wait for the tray it is parked under, so the plan contradicts itself

**Type:** Bug. **Priority:** Medium. **Labels:** Scheduler_and_Dispatcher, Arkona_Sim.
**Links:** Relates to D4 (same error message, different cause). **Branch:** `jmg/SW2-1311/agv-trip-start-node` (98f2fffad).

### Issue
A plan is a set of events (AGV moves, tray moves, lift moves) with "must happen before" links between them. If the
links form a loop, the plan has no valid order and is rejected with "Failed to get the topological ordering while
ordering AGV moves".

When an AGV is sent to pick up a tray, the scheduler makes the trip wait until every tray standing on its route has
been moved. Some routes leave the AGV's starting point and come back through it (drive out, turn around, drive back
under the same tray). The tray the AGV started under then counts as standing on its route. If another AGV is assigned
to move that tray, it can only do so after the first AGV has left, while the first AGV is told to wait for that move:
a loop.

Found in the Arkona fill at ratio 0.5 (request 197): AGV a4 starts under tray t123 at stall 127, drives to waypoint
165, turns, and passes back through 127 on its way to its pickup.

### Proposed fix
Do not make an AGV's trip wait for the tray at its own starting point, wherever the route passes that point. This
removes only the waiting link; the motion planner still keeps the AGVs from colliding.

### Scope
Scheduler (`src/planner/scheduler/src/agv_assignment.cpp`): the rule that orders a pickup trip after trays on its
route.

### Tests
- Replay: request 197 plans (102 commands). A narrower version, which ignored the starting point only before the AGV
  first leaves it, still fails on this request.
- Scheduler tests pass and no recorded output changes.
- To add: a test of the AGV assignment stage in which an AGV parked under a tray is given a pickup whose route
  returns through its own spot while another AGV moves that tray. Expected: no loop, and a valid plan.

### Notes
- For the Arkona simulation: Recommended: the ratio-0.5 fill passed without it, retrying the failed plans.
Before the pull request, shorten the code comment to one line; the current one overstates the change.

---

## 4. Scheduler: an AGV can be given a tray move that the plan already requires to happen before its earlier work

**Type:** Bug. **Priority:** Medium. **Labels:** Scheduler_and_Dispatcher, Arkona_Sim.
**Links:** Relates to D3; relates to SW2-1273. **Branch:** `jmg/SW2-1312/agv-assignment-skip-looping-pairs` (796671386).

### Issue
AGV assignment gives tray moves to AGVs one round at a time and chains each AGV's moves in the order it gives them. If
the plan already requires a tray move to happen before something that AGV does earlier in its chain, giving the AGV
that move creates a loop, and the plan is rejected ("Failed to get the topological ordering ...").

Found in Arkona plans at ratio 0.5. For example, AGV a1 was given tray t223 and then tray t221, while its trip to t223
already had to wait for t221 to be moved.

### Proposed fix
When costing which AGV should take which move, leave out any pairing that would create such a loop. The assignment then
picks another AGV. If no AGV is left for a move in that round, assignment fails at once with "no AGV has a cost for any
tray move"; it does not wait for a later round.

### Scope
Scheduler (`src/planner/scheduler/src/agv_assignment.cpp`): the cost table built for AGV assignment.

### Tests
- Replays of every recorded request from the ratio-0.5 fill (241) and drain (159): no loop errors and no new
  failures. Without this change, the passing 0.5 fill hit the loop 6 times; each was retried, and one survived only
  because the failed rebalance was retried (see SW2-1273).
- Scheduler tests pass and no recorded output changes.
- To add: a test of the AGV assignment stage in which a looping pairing is skipped, another AGV is chosen, and the
  failure is clear when there is none.

### Notes
For the Arkona simulation: Recommended: as for D3; without it one failed rebalance survived only through the retry of SW2-1273.

---

## 5. Scheduler: AGV assignment plans routes through AGVs that have not moved yet

**Type:** Bug. **Priority:** High. **Labels:** Scheduler_and_Dispatcher, Arkona_Sim.
**Links:** Relates to SW2-1288; relates to SW2-1287; blocks D9. **Branch:** `jmg/SW2-1313/agv-cost-routes-around-standing-agvs` (bb90f1137).

### Issue
To choose which AGV takes each move, AGV assignment estimates each AGV's travel time. In that estimate, any AGV that is
free to move is treated as if it had already left, even when it has not moved yet. A later check (pre-motion
validation) looks at where the AGVs actually stand, and rejects plans whose routes are blocked.

At ratio 1.0 both bays are almost always occupied, and each holds an AGV standing on its lift's platform stop. When a
bay is about to be used, its AGV counts as free to move, so the estimate routes other AGVs through that lift while the
AGV is still on it. Validation then rejects the plan with "Cannot find path".

Found in the Arkona fill at ratio 1.0, which stopped at 23 of 123 cars (24 with SW2-1287's approach). The move of AGV
a1 from floor 5 to floor 3 was rejected. On that garage state the route exists only if the AGV standing on the lift
stop (a5) is ignored, not if the car's tray is ignored.

### Proposed fix
Estimate each AGV's route with the other AGVs where they actually stand, as validation does. Only if no such route
exists, use today's estimate plus a 600-second penalty. This makes routes through standing AGVs unattractive without
removing any option. It is a preference, not a guarantee: a blocked route plus 600 seconds can still beat a clear but
much longer one. An alternative is a strict rule that always prefers any clear route.

### Scope
Scheduler (`src/planner/scheduler/src/agv_assignment.cpp`): the cost table built for AGV assignment.

### Tests
- The Arkona fill at ratio 1.0 completes: 123 of 123 cars, no dropped jobs.
- Replays: the ratio-0.5 fill and drain show no new failures (a few plans change shape). Of 370 failing requests from
  the ratio-1.0 drain, 305 now plan.
- Scheduler tests pass and no recorded output changes.
- To add: a test of the AGV assignment stage in which an AGV stands on a lift stop. Expected: the move goes to an AGV
  with a clear route, and the penalised option is still used when there is no clear route.

### Notes
- For the Arkona simulation: Required for ratio 1.0: the fill stopped at 23 without it.
- Hardware question to answer before merging. Some of the passing plans move a bay's lift while the car being inserted
  is still on its platform, before an AGV lifts it. A first count found this in 29 of 123 insert plans. That count used
  the order in which plan steps are listed, which is not their execution order, so confirm it from the plan's
  dependencies or from the run's timestamps before asking. Then: may a BLift's platform leave the insert floor with a
  car on it?
- Before the pull request: build the "where the AGVs stand" map once per AGV per round, not once per move, and reword
  the code comment ("last resort" overstates the penalty).

---

## 6a. Motion planner: a failed route search does not say why it stopped

**Type:** Task. **Priority:** Medium. **Labels:** Scheduler_and_Dispatcher, Arkona_Sim.
**Links:** Relates to SW2-1252.

### Issue
When the route search fails, the logs show only how many positions it explored. They do not say whether it hit its
5,000,000-step limit, ran out of positions to try, or never got near the goal. A move that is impossible and a move
that is merely expensive to find therefore look the same, which made the Arkona failures slow to diagnose.

### Proposed fix
Return the reason the search stopped (limit reached, nothing left to try, goal unreachable) and include it, with the
counts, in the failure message.

### Scope
Motion planner (`src/planner/motion_planner`): the search result and its failure logging.

### Tests
Unit tests: a search that hits the limit, one that runs out of positions, and one that succeeds report the right reason.

### Notes
For the Arkona simulation: Not needed by the simulation; it would have shortened the diagnosis.

## 6b. Motion planner: the route search cannot tell that it has already reached a place more cheaply

**Type:** Task. **Priority:** Low. **Labels:** Scheduler_and_Dispatcher, Arkona_Sim.
**Links:** Relates to SW2-1171; relates to D1.

### Issue
The search treats "the same place, reached at a slightly different time or by a longer route" as a new state to
explore. It never concludes that it has already been somewhere more cheaply, so the number of states grows without
bound. For one Arkona move it explored 12.7 million states over a map of 338 positions. An impossible move is only
detected by hitting the limit, which costs seconds and gigabytes.

### Proposed fix
Treat states that reach the same place within the same time window as comparable, and keep only the better one. The
comparison must keep what affects later costs (progress towards the goal, and the direction the AGV arrived from,
which affects turning and acceleration). "Earlier arrival is better" also needs care, because waiting is not costed
the same as time.

### Scope
Motion planner (`src/planner/motion_planner`): the search state and its comparison. Best combined with SW2-1171.

### Tests
The Arkona move above finishes quickly (planned or rejected) instead of at the limit; recorded scenarios unchanged or
reviewed.

### Notes
For the Arkona simulation: Not needed by the simulation.

---

## 7. Dispatch: a car whose insert fails to plan is left in the bay, and the bay stays blocked

**Type:** Bug. **Priority:** High. **Labels:** Scheduler_and_Dispatcher, Arkona_Sim.
**Links:** Relates to SW2-1273.

### Issue
When an insert job fails to plan, dispatch marks it as failed and drops it ("Job was not retained"), unless a charging
AGV may be in the way. The car's tray stays in the bay, and the bay's lift with it. No later insert can use that bay,
and at ratio 1.0 two such failures stop the garage. The failure is only a log warning.

Found in three Arkona fills: at ratio 0.5 (stopped at 89) and at ratio 1.0 (stopped at 23 and 24), each ended with a
car left in each bay.

### Proposed fix
Keep a failed insert and try it again, with clear rules:
- tell temporary failures (the garage was busy) from permanent ones (the car cannot be placed);
- retry a limited number of times, or when the garage state has changed, never in an endless loop;
- allow the job to be cancelled, and never create a second job for the same car;
- once the retries run out, raise it to an operator.

### Scope
Central dispatch (`src/central/src/dispatch.cpp`) and its tests.

### Tests
Dispatch unit tests: a temporary failure plans on a retry; a permanent failure ends in an operator-visible error after
the limit; no duplicate job for one car.

### Notes
For the Arkona simulation: Not needed by the passing runs, but it was how three failed runs ended.

---

## 8. Scheduler: a rebalance reports success even when it could not prepare a bay

**Type:** Bug. **Priority:** Medium. **Labels:** Scheduler_and_Dispatcher, Arkona_Sim.
**Links:** Relates to SW2-1273.

### Issue
A rebalance prepares bays for the next car (an empty tray placed in the bay) or for the next pickup (the bay emptied).
When preparing a bay fails, the rebalance logs a warning and still reports success, both for bays being made ready to
insert and for bays being made ready to retrieve. Nothing retries, and the bay silently stays not ready.

### Proposed fix
First decide what a partly successful rebalance means: by the time one bay fails, the rebalance may already have added
steps for another bay to the plan. Then either report the failure (so the rebalance is retried) after removing the
failed bay's steps, or keep the bays that worked and schedule the failed one again explicitly. Log the bay and the
reason.

### Scope
Scheduler (`src/planner/scheduler/src/job_expansion.cpp`): the rebalance job.

### Tests
One bay prepared and one refused: the refused bay is retried, its partial steps are removed, and the prepared bay's
plan stands.

### Notes
For the Arkona simulation: Not needed by the simulation.

---

## 9. Scheduler: a move given to an AGV whose route is blocked by another AGV can still fail validation

**Type:** Bug. **Priority:** High. **Labels:** Scheduler_and_Dispatcher, Arkona_Sim.
**Links:** Is blocked by D5; relates to D4.

### Issue
With draft 5, AGV assignment still allows, at a penalty, a move whose route is blocked by an AGV that has not left yet.
When that option is chosen, nothing makes the move wait until the other AGV has left, so validation can still reject the
plan.

Seen in the passing ratio-1.0 fill: one plan failed twice (an insert at BL1 and a rebalance; AGV a5 from floor 1 to
floor 2: "Cannot find path") before the next attempt planned. The ratio-1.0 drain replays still have 22 such validation
failures.

### Proposed fix
When the penalised option is used, make the move wait for the blocking AGV to leave its spot; if that AGV has no
departure in the plan, do not offer the option. Check that the added wait does not create a loop (see draft 4).

### Scope
Scheduler (`src/planner/scheduler/src/agv_assignment.cpp`).

### Tests
Tests of the AGV assignment stage: the wait is added when the blocking AGV leaves in the plan; the option is not offered
when it does not; a wait that would create a loop is refused. Then re-measure on the ratio-1.0 drain replays.

### Notes
For the Arkona simulation: Recommended: completes D5; the passing ratio-1.0 fill retried one such failure.

---

## 10. Garage operation: at bay readiness ratio 0, an arriving customer is never let in

**Type:** Story. **Priority:** High. **Labels:** Scheduler_and_Dispatcher, Arkona_Sim.
**Links:** Blocks D12 for ratio 0.

### Issue
At ratio 0 the scheduler keeps every bay ready for pickups and none ready for a new car. The simulated customer waits
for a bay that is ready for a car, and nothing tells the garage's central system that a customer is waiting. In
automatic mode only the scheduler's rebalance can prepare a bay for a car, and its target is no bays. The manual
request to prepare a bay is refused unless the dispatcher is in manual mode. So at ratio 0 a customer waits forever.

### Proposed fix
Decide first: should an arriving customer get a bay prepared on demand, or is ratio 0 meant for pickups only? If on
demand, specify:
- how the arrival reaches central, and from where;
- who prepares the bay (dispatch or the scheduler's rebalance);
- how a waiting customer and a pending pickup compete for the same bay.

### Scope
Product decision first; then central dispatch, the scheduler's rebalance, and the customer interface.

### Tests
The Arkona fill at ratio 0 completes under the agreed behaviour.

### Notes
For the Arkona simulation: Required for ratio 0, after the decision.

Decision owners: Jon, with Jon Lessner.

---

## 11. Scheduler: at ratio 1.0, AGVs that finish on full upper floors stay there unused

**Type:** Task. **Priority:** Low. **Labels:** Scheduler_and_Dispatcher, Arkona_Sim.
**Links:** Relates to D5.

### Issue
At ratio 1.0 both bay lifts are occupied almost all the time, so an AGV that finishes its work on an upper floor cannot
come back down. In the passing ratio-1.0 fill, two of the five AGVs sat on the full top floor for the last half hour.
All remaining work went through the two bays' own AGVs and one other, and the fill slowed from 1.9 to 1.3 cars per
minute.

### Proposed fix
While a lift is free, move idle AGVs towards the floors where free stalls or trays to move remain. Moving them also uses
the lifts, so measure the effect on completed jobs and customer waiting time, not on how many AGVs are idle.

### Scope
Scheduler (AGV assignment or rebalance).

### Tests
Ratio-1.0 fill: completed jobs per hour and customer waiting time, before and after.

### Notes
For the Arkona simulation: Not needed by the simulation; it limits throughput at ratio 1.0.

---

## 12. Scenarios: add Arkona runs where cars arrive and leave at the same time

**Type:** Task. **Priority:** Medium. **Labels:** Arkona_Sim.
**Links:** Is blocked by D10 (for ratio 0); relates to D11.

### Issue
In every Arkona fill so far, each car arrives only after the previous one has been fully handled (each arrival waits
for its job to finish). The runs therefore show that each insert can be planned, not that the garage copes with several
at once: two cars needing two stalls, two free AGVs and both bays working.

### Proposed fix
Add fill and drain event files with timed arrivals that do not wait for each other.

### Scope
Scenario events (`src/scenario`).

### Tests
A run passes when every job completes, the final count of parked cars is right, it finishes within a set time, and no
job ends in a permanent failure.

### Notes
For the Arkona simulation: Not needed by the current runs; proposed as a release check for the combined fixes.

---

## Merge gate on SW2-1290 (existing ticket)

SW2-1290 orders later moves after a tray leaves for an open space. It checks those orderings with the footprint of an
empty tray, while the space the tray goes to is checked with the footprint of the tray with its car. Before its pull
request, either explain why the empty-tray footprint is enough, or add a test with a loaded tray.
