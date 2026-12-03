Summary: Dispatch: fail or flag a job whose next command the safety checker keeps refusing

**Issue**

Dispatch's retry limits only cover jobs that fail to plan. `kMaxPlanRetries` (4) and `kMaxRequeueRetries` (10) in `src/central/src/dispatch.cpp` are counted when the scheduler returns a job in `STATE_ERROR`. A job whose plan succeeds but whose next command `GarageSafetyChecker` refuses at execution time is never counted.

In `src/central/src/execution_state.cpp`, `SendReadyBayCommand`, `SendReadyVecsCommand` and `SendReadyVrcCommand` handle a refusal the same way: they print "Safety check failed trying to send action node ..." to stdout and return. The node stays unsent and is checked again on the next pass. Nothing counts the refusals, records when they started, or changes the job. The job stays `EXECUTING`, the nodes that depend on the refused one wait too, and nothing alerts an operator. The only automatic stop in dispatch (`dispatch.cpp` around line 839) reacts to diverged execution or stale reports, not to refusals.

Seen in:

* SW2-1361 (360 W Broadway): "VRC r1 command blocked: b300 is not in an idle state (state 3)" 292 times over ~4.5 min, until the run was stopped by hand. 4 of 400 sim-in-cloud drains hung on the same message until the 5 h timeout.
* SW2-809: an AGV sent to charge from a BLift in `READY_TO_INSERT` is "stuck in a cycle of rejection by `garage_safety_checker`".
* SW2-1324: the 5675_pecos_all fill with fewer AGVs than bays stalled at insert 30; PR #1108 fixes the planner side of it (its BLift VRC fix).

The refusals in these cases come from planner bugs, fixed or tracked in their own tickets (SW2-1324 / PR #1108, SW2-1361, SW2-809). This ticket is the dispatch-side safety net: whatever the cause (a planner bug, or a state that differs from the plan's prediction), a job that can no longer progress should fail or be flagged instead of hanging silently.

**Proposed fix**

* Per action node, record when it was first refused and the latest reason.
* When the same node is still refused after a configurable time, fail its job with the reason in the job note, so the existing requeue and retry limits apply. Alternatively, raise a fault that names the node, the reason and the job. Decide which.
* Log refusals through the ROS logger at WARN, rate-limited, instead of `std::cout`.

**Scope**

Central (`src/central/src/execution_state.cpp`, `src/central/src/dispatch.cpp`). No scheduler change.

**Tests**

* Dispatch tests: a node refused past the limit fails or flags its job; a node accepted before the limit does not; a node refused, then accepted, resets the timer.

**Notes**

* Not checked: whether AGV commands pass through the same refusal path; only bay, VECS and VRC sends were read.
* SW2-1187 (the bay rejects VEHICLE_DELIVERED and dispatch retries every ~180 ms) is a similar "retry forever" loop, but it comes from a device rejecting a command rather than the safety checker. Consider covering it with the same mechanism.
* Possible parent: SW2-1068 (Dispatcher Job Management).
