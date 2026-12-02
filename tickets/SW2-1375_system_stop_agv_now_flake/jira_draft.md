# SW2-1375: flaky system_stop_agv_now (filed 2026-11-30, https://volleyautomation.atlassian.net/browse/SW2-1375)

**Type:** Bug
**Summary:** Measure braking distance from brake application in system_stop_agv_now
**Component:** system_tests
**Related:** SW2-499 (sim rate 10 as the system-test default), SW2-828 (bay error failures, CPU contention
hypothesis), SW2-247 (flaky unit tests)

## Description

`system_stop_agv_now` (CI group "AGV simple tests", `agv-simple-move-or-stop`) fails now and then because the
measured stopping distance exceeds 2 m. On PR #1108 the same commit failed once and passed when the failed jobs
were rerun.

The test measures from `xy_when_commanded`, the cached `AgvReport` pose when its trigger condition is met, to
the pose at standstill. That distance includes any travel between the trigger and the moment the simulator
applies the brake, so it is not a braking distance.

| | Failing attempt | Passing attempt |
|---|---|---|
| Job | [142316726578](https://github.com/VolleyAutomation/volley/actions/runs/46551168316/job/142316726578) | [142344855441](https://github.com/VolleyAutomation/volley/actions/runs/46551168316/job/142344855441) |
| `xy_when_commanded` x | 32.0213 | 32.0213 |
| First sim state sample after the E-stop, x | 35.6823 (3.66 m past the reference) | 32.1935 (0.17 m) |
| Stopped at x | 36.5379 | 32.6492 |
| Measured distance (limit 2 m) | 4.5166 m | 0.6279 m |

The reference is the same in both attempts: it is the first report that is moving and more than 1 m past W1,
which is fixed in sim time. Most of the 3.9 m difference had already been travelled by the first sample after
the E-stop; from that sample to standstill the AGV covered 0.86 m and 0.46 m. Both attempts acted on the stop
(E-stop transition, then `ERROR` at standstill).

## Likely cause (to confirm)

The wall-clock time between the trigger report and the stop reaching the simulator varies between runs, and
the sim runs at 10x real time (default since `22a0797b5`, SW2-499), so each 0.1 s of delay is about 1 s of
driving. Candidate sources of that delay, none measured yet:

- `wait_until` polls every 0.5 s (`trial_node.py`).
- The `AgvStop` client is created after the trigger, with no `wait_for_service`.
- The service round trip and load on the shared CI runner.

The 0.25-2 m window predates the 10x default: 2 m dates from 2021, 0.25 m and the comment "the report is slow,
making `xy_when_commanded` inaccurate" from `fe931a240` (2026-06-12, before `22a0797b5` on 2026-06-22).

Code:

- `src/system_tests/tests/system_stop_agv_now.py`: trigger condition, stop client, `xy_when_commanded`,
  `assertGreater(dist_travelled, 0.25)` and `assertLess(dist_travelled, 2)`.
- `src/system_tests/system_tests/trial_node.py`: `use_sim_time=True`, `wait_until(call_period_s=0.5)`.
- `src/agvhito/src/agv_ros.cpp`: `kReportPeriod {100ms}`.

## How to see it

```bash
gh api repos/VolleyAutomation/volley/actions/jobs/142316726578/logs > fail.txt
```

```bash
gh api repos/VolleyAutomation/volley/actions/jobs/142344855441/logs > pass.txt
```

```bash
grep -nE "system test stop now|Distance travelled when stopping|Position (before stop called|when stopped)" fail.txt pass.txt
```

The first `"x":` after the `'stop' service requested` line in each log is the state sample in the table.

```bash
git log --format='%h %an %ad %s' --date=short -L '/assertGreater(dist_travelled/,+1:src/system_tests/tests/system_stop_agv_now.py'
```

In the devcontainer, run the test alone (repeat to see the spread):

```bash
launch_test src/system_tests/tests/system_stop_agv_now.py
```

## Proposed change

- Capture the simulator pose when it applies the brake and measure from there to standstill.
- Check the 0.25-2 m window at a reproducible starting speed (the speed at brake application), and adjust it
  if the kinematic stopping distance at that speed falls outside it.
- Keep separate checks that STOP_NOW returns success and that the AGV reaches `ERROR` at standstill.
- Optional: create the stop client and wait for the service before the trigger, so the test does not add
  avoidable delay.

## Acceptance criteria

- 20 consecutive passes at the default 10x sim rate, with the runner load used written in the ticket.
- A controlled reproduction that varies the delay before the stop (e.g. a sleep after the trigger) passes,
  showing the result no longer depends on that delay.
- The test still fails if the stop is ignored or the AGV exceeds the braking limit.
