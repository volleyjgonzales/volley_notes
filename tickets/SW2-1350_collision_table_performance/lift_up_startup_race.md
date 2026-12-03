# `system_start_with_lift_up` timeout in CI: lost service request at start-up (2026-11-23)

Investigation only: no tracked file changed, nothing committed, nothing posted.

## Conclusion

The test sent its `set_dispatch_mode` request to `/sim/enqueue_garage_event` before the simulator node
(`/sim/sim_world`), which serves it, existed. A ROS 2 service request sent with no server is dropped; the
helper ignores the failed call and then waits for a mode change that can never come. The dispatcher, the
scheduler and the collision table did nothing wrong.

This is a bug in the test helper (`TrialNode`) and in this test's first wait. PR #1098 does not cause it but
makes it likely: the dispatcher used to spend about 0.9 s parsing the JSON table in its constructor, which
guaranteed the simulator was up before the first dispatch report. With the binary table the two finish within
a few tens of milliseconds of each other, in either order.

## Mechanism (code)

1. `system_start_with_lift_up.py:25-30,37`: `all_lifts_up()` is `all(...)` over `node.snapshot.agvs`. With an
   empty snapshot it is vacuously true, so the "wait" returns on its first poll. Failing log line 3326 prints
   "All AGVs started with lifts up!" at 22:17:04.93, before any AGV sim or the dispatcher was created.
2. `trial_node.py:559-568` `enter_dispatch_mode`: waits only for a dispatch report with a non-zero stamp, calls
   `self.set_dispatch_mode(mode)` and discards its return value (line 567), then waits for
   `dispatch_report.mode == mode`.
3. `trial_node.py:449-455` `add_event`: `self.sim_event_cli.call_async(event)` with no `wait_for_service`.
   `wait_for_response` gives up after 10 s of sim time (1 s wall at factor 10) and `add_event` returns False.
4. The service is created in the `Simulator` constructor (`src/sim/src/simulator.cpp:50`). Queued events are
   only executed once `running_` is set (`simulator.cpp:95-98,105-109`), and `set_dispatch_mode` then calls
   `/central/set_mode` and blocks (`sim_clients.cpp:127-132`), so an event that reaches the queue is not lost.
5. The dispatcher publishes its report from `main_timer_` (`dispatch_ros.cpp:259-265`, period 1.8 s sim =
   0.18 s wall), independent of the simulator.
6. The test then sits in `wait_until` until the watchdog (`trial_node.py:427-433`, `TIMEOUT_DISPATCH_STOP =
   600`) raises "Dispatcher has been stopped for too long".

## Evidence (CI logs)

Failing job 138051933747 (run 45275523480), wall times:

| time | event | log line |
| --- | --- | --- |
| 22:17:04.93 | "All AGVs started with lifts up!" (vacuous) | 3326 |
| 22:17:05.03 | DispatchComponent instantiated; table loaded in 20 ms | 3343-3349 |
| 22:17:05.18 | `/central/dispatcher` loaded; first report within about 0.2 s | 3354 |
| 22:17:05.48 | SimulatorComponent instantiated (service created after this) | 3429 |
| 22:17:05.62 | "Simulator initialized with 1 trays, 0 payloads, 0 scenario events." | 3453 |
| 22:17:06.26 | "Simulator running; scenario clock started." and no "Set dispatcher mode" after it | |

In every passing case "Set dispatcher mode to AUTO" follows "Simulator running" within 10 ms (the queued event
is executed on the first running tick). Here it never appears, so the event never reached the queue.

Time from DispatchComponent construction, per test in the "AGV simple tests" job (8 tests each):

| run | dispatcher loaded | simulator initialized | order |
| --- | --- | --- | --- |
| 45269037760 (baseline, JSON) | +0.40 to +1.09 s | -0.02 to +0.30 s | simulator first by 0.4 to 1.0 s, all 8 |
| 45275523480 (PR, failed) | +0.14 to +0.38 s | -0.03 to +0.39 s | dispatcher first in 3 of 8; lift_up: +0.15 vs +0.59 |
| 45283541528 (PR, passed) | +0.14 to +0.25 s | -0.04 to +0.44 s | dispatcher first in 4 of 8; lift_up: +0.18 vs +0.24 |

The failing case has the largest gap (0.44 s) between the dispatcher being loaded and the simulator being
initialized. The other "dispatcher first" cases passed because the gap was smaller than the dispatcher's first
report delay plus the test's poll, or because the test waits on something else first.

Command used for the logs: `gh api repos/VolleyAutomation/volley/actions/jobs/<job id>/logs`, job ids
138027663806 (baseline), 138051933747 (failed), 138079087501 (passed).

## Reproduction

- Mechanism reproduced in the devcontainer with a 25-line rclpy script (two nodes, `std_srvs/Trigger`, Fast DDS
  as in CI): a request sent 0.3 s before the server is created is never answered and the server callback is
  never called (`service ready before call: False`, `early request answered: False, server calls: 0`); the same
  request sent after the server exists is answered.
- The system test itself was not run repeatedly: that needs a full workspace build in a checkout another
  session is committing to. Frequency is therefore not measured locally. From CI: 1 failure in 2 runs of the PR
  branch, 0 on the baseline. On a faster or idle machine the order of the two containers will differ.

## What is proven and what is inferred

- Proven: the request is not checked or retried (code); a request sent before the server exists is lost
  (script); in the failing run the event never reached the simulator queue and the simulator was created 0.3 s
  after the dispatcher was loaded (log).
- Inferred: the exact instant the test sent the request (not logged; it is between the first dispatch report,
  about 22:17:05.2, and 05.3). No other explanation fits "no Set dispatcher mode after Simulator running".
- Inferred: PR #1098 is what narrows the margin. The three logs agree, but it is 16 PR samples against 8.

## Other tests exposed

Any test whose first `add_event` can run before the test node has discovered `/sim/enqueue_garage_event`.
Most exposed are those that call `enter_dispatch_mode` first, with no earlier wait on data that only exists
once the simulator has seeded the garage:

- `system_insert_car_onto_last_tray`, `system_multisize_height_inserts`, `system_payload_starts_in_bay`,
  `system_remove_agv_after_start`, `system_repark_tray`, `system_single_triple_pick_retrieve`,
  `system_varheight_parking_inserts` (MODE_AUTO), `system_manual_planner_calls` (MODE_MANUAL), and
  `system_start_with_lift_up` (its wait is vacuous).
- Less exposed: tests that first wait on `detected_agv` / `detected_bay` (reports from the AGV and bay sims,
  which do not imply `sim_world` is up) and then call `enter_dispatch_mode`, for example
  `system_agv_cannot_move_to_disabled_bay`, `system_agv_cannot_move_to_disabled_node`,
  `system_deviate_from_plan_with_agv`.
- Safe by construction: tests that first wait for trays or AGVs in the snapshot or discrete garage state
  (the garage tracker gets them from the simulator), provided discovery of the service has also completed.

`start_dispatch_with_retry` (`trial_node.py:586-599`) already exists for the same class of problem one step
later (a start bounced by a stale consistency report); `enter_dispatch_mode` has no equivalent.

## Proposed fix

In the test helper, not in the dispatcher and not in the collision table code:

1. `TrialNode.add_event` (`trial_node.py:449`): wait for the service before calling, with the existing
   `wait_for_service_availability(self.sim_event_cli)`, and return False if it never appears. This covers every
   event helper and every test above.
2. `enter_dispatch_mode` (`trial_node.py:567`): return False when `set_dispatch_mode` fails, so a lost or
   rejected request fails in about a second with a clear assertion at the call site, not after 60 s in the
   watchdog.
3. `system_start_with_lift_up.py:25`: make `all_lifts_up` require both AGVs
   (`len(node.snapshot.agvs) == 2 and all(...)`), so the test checks what its docstring says.

Where: a small `test(system_tests)` change. Because PR #1098 is what makes the race frequent and its goal is
reliable CI, it should land before or with #1098 (own commit, or a separate PR merged first); merging #1098
alone would leave about nine system tests intermittently failing.

Not needed: any change to dispatcher start-up order or an artificial delay.
