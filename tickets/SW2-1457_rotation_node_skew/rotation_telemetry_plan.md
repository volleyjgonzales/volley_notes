# SW2-1457: rotation telemetry plan

Plan for a test-only logger that records every step of a rotation, from the bytes on the CAN bus to the wheel
commands, so a garage test can show where the skew at the end of a rotation comes from.

Status on 2026-12-15, afternoon: the work is test-only and is not for merge. Nothing has run on a vehicle.

| Variant | Branch | State |
|---|---|---|
| `main` | `jmg/SW2-1457/rotation-telemetry-test`, one local commit `12a3352` on `main` 63f9c37, worktree `repos/hito/fw-telemetry-main`, not pushed | Written, builds, renamed to the naming rules. With the trace lines removed, the four control functions are identical to `main`. The refactor session ran `main`'s and the instrumented versions side by side on `12a3352` and found no output difference: 25 million ticks on x86-64 and 6.3 million with the build image's arm64 compiler, with a planted change caught. |
| Refactor | `jmg/SW2-1457/rotation-telemetry-refactor-test`, one local commit `fbe691c` on the refactor tip 179ac73, worktree `repos/hito/fw-telemetry-refactor`, not pushed | Ported, builds. The shared layer is byte-identical to `12a3352`, so the record format is the same. With the trace lines removed, four of the five instrumented functions are identical to the refactor tip; in `MeasureTapeSearchSensors` the returned value was given a name so it can be copied. The refactor session ran its branch and the port side by side and found no output difference. A second local commit, `de915b8`, adds the replay tool `tools/rotation_replay.py`: it feeds each logged rotation tick through `rotation.cpp` on the laptop and compares with the logged outputs. On 300 logs generated from the control code of both variants (89,493 rotate-action ticks) it reports no mismatch, and it reports a value nudged by 1e-6 mm. |

Names follow the user's rules in the memory note `firmware-cpp-naming-style.md`; the old-to-new list is in
`telemetry_rename_map.md` in this folder.

## Decisions

| Question | Decision | Why |
|---|---|---|
| Build on Dan's logger? | Yes: reuse his `DataLogger` class, file format and decoder pattern. Do not take his branch. | His logger commit sits on eight stop-lookahead commits that change how the AGV drives, including the timer fix. It does not cherry-pick onto `main`: it conflicts in `inav_mag_ds.cpp` and `api_dispatcher.cpp` and needs `stop_planner.h`, which `main` does not have. The class, the proto file and the `main.cpp` line are self-contained and can be copied. |
| `main`, the refactor branch, or both? | Both, `main` first. One shared layer plus a small per-branch layer. | `main` is what the AGVs run, so it is the baseline for the skew. The refactor is what a fix will be built on. With the same record format on both, a log from `main` can be replayed through the refactor's pure functions on the laptop, which tests the refactor against real vehicle data before it ever drives. |
| Commit? | Yes, locally, on a test branch per variant in its own git worktree. Never merge. Do not push unless asked. | As instructed: "we will commit, we will not merge". Commit messages are short and carry no co-author line. |
| Change control behaviour? | Never. Instrumentation only reads. | A logger that changes timing or control would measure a different vehicle. |

## What the data has to answer

Each row is a way the AGV could end a rotation skewed, and what must be in the log to confirm or rule it out.

| # | Possible cause | What the log must hold |
|---|---|---|
| 1 | The stop test is coarse: a wheel is stopped when its tape reading is within 5 mm | Tape reading of each search sensor on the tick its wheel latches, and after standstill |
| 2 | The wheels coast after the zero command (20 ms compute, 50 ms send, drive response) | Time and value of every command actually sent, and encoder counts until standstill |
| 3 | The encoder heading is wrong (slip, scale, a rejected increment, a frame read twice) | Raw counts, raw frames, the increment after the guard, the heading step, and an independent truth |
| 4 | The tape search never finds the tape and the turn ends in the overshoot branch | Phase per tick, and the reason the turn ended |
| 5 | Tape data is stale or lags (median of five frames, unknown frame period) | Arrival time of every sensor frame, and the filtered value the code used |
| 6 | The steering angle is off the tangent, so the AGV does not turn about its centre | Steering angle fed back by both drives on every tick, and the commanded angle |
| 7 | A relocation or the next edge rewrites the heading and hides the error | Pose before and after every relocation, and the events around the turn |
| 8 | Ticks are late or bunched | A tick counter and a microsecond time on every sample |

**Truth to compare against:** the two tape readings once the AGV is still give the real skew relative to the tape,
independent of the encoders. The garage test plan adds a manual measurement.

## The chain, and what is recorded at each step

Line references are to `main` (`63f9c37`), in `iNavMagDSII/inav_mag_ds.cpp` unless a file is named.

| Step | Where | Recorded | Record |
|---|---|---|---|
| Configuration | Start-up | The text of `config/iconfig.yaml` and the values the code holds after loading: wheel geometry, direction constants, turn limits and rates, wheel scaling, sensor gain and direction | `Config` |
| Drive frame arrives | `TongYiSteerWheelII::dealCanFrame`, `tongyi_steer_wheel.cpp:67` | Identifier, eight bytes, arrival time, for traction and steering nodes | `CanFrame` (rx) |
| Tape frame arrives | `HinsonMagTapeSensor::dealCanFrame` | Identifier, bytes, arrival time, for all four sensors | `CanFrame` (rx) |
| Tick starts | `onTimer`, `:2554` | Tick counter, microsecond time, work mode, work state, segment phase, pre-turn step, action step | `NavTick` |
| Wheel travel | `calc_driver_data`, `:1903` | Per wheel: count as read, frames received so far, age of the last frame, travel after the guard, whether the guard fired, speed and steering angle fed back | `NavTick` |
| Tape reading used | `runToAimAngle`, `:3097-3215`; `preprocess_preTurnCtrl` | The two filtered readings and on-tape flags exactly as the code read them, and which sensor pair was chosen | `NavTick` |
| Heading | `:3036-3054` | Heading step, heading after, angle turned so far, angle to turn, direction, target heading, remaining angle | `NavTick` |
| Phase and stop logic | `:3071-3140` | Phase, tape latch per wheel, still-tick count, finished flag | `NavTick` |
| Rate profile | `calc_turn_speed`, `:823-916` | Commanded yaw rate, the "slowing has started" flag, stop request and level | `NavTick` |
| Wheel commands | `:3144-3236`, `:2917-2918`, `:3290-3291` | Per wheel: speed and steering angle passed to `updateAimSpeedAngle` | `NavTick` |
| Command sent | `flushCtrlData`, `tongyi_steer_wheel.cpp:320` | Every frame written to the drives, with its time | `CanFrame` (tx) |
| Pose | End of tick | x, y, heading as shared | `NavTick` |
| Things that happen once | Various | Action start (node, target, start heading), action step change, phase change, latch, action end with reason, relocation with pose before and after, path start and end, rejected travel | `Event` |

**When a tick is sampled:** every tick in node-action mode, in the pre-turn and in the stop on the end tag; every
tick while any wheel is commanded or moving; and for 100 ticks (2 s) after everything is still, so the coast and
the settled tape readings are caught. Otherwise one sample a second.

**Raw frames** are behind a config switch, on by default for the test. They are the only fully raw layer: the
decoder can rebuild the counts from them and check the driver's decoding, including the frame-read-twice finding.

## Added after review by the refactor session

The session that rewrote the rotation code reviewed this plan on 2026-12-15. These points are now part of it.

- **No logger calls inside the four control functions.** `runToAimAngle`, `preprocess_preTurnCtrl`,
  `calc_turn_speed` and `calc_driver_data` get only plain assignments into a debug struct. Events are derived
  where the sample is pushed, by comparing with the previous tick. This lets the equivalence test compile the
  instrumented functions unchanged.
- **State before and after, every tick:** heading as read at the start of the tick and as written back, angle
  turned, still count, both latches, yaw rate and the slowing flag. Each tick can then be replayed on its own, and
  a heading that differs from the previous tick's end shows an outside write (cause 7).
- **Doubles, not floats,** so a replay can compare exactly.
- **State carried into an action,** in the action-start event: the slowing flag, the last yaw rate and the tape
  latch. On `main` a rotate action never clears the slowing flag, so a second rotation could run entirely at the
  minimum rate; the log will show whether that happens.
- **The moment the angle to turn is fixed:** the heading used, both measured steering angles against the
  commanded ones, and from `project.cpp` the node angle as received and the integer target after the bias and
  truncation. The truncation alone can cost up to a degree.
- **Driver settings in the config record:** whether a command is sent at once or on the 50 ms timer, the
  steering clamp and correction, and the direction constants.
- **Tape staleness:** each sensor's alive flag and the age of its newest frame at the tick.
- **The logger's own cost:** start and end time of every tick, and serialisation outside the lock.
- **Pre-turn:** the refactor covers it only partly. Its rate profile and wheel travel go through the rewritten
  functions; its phases, latch and wheel speeds are still `main`'s code. So the per-branch layer for the pre-turn
  is the same on both branches.
- **Branch hashes are not stable.** The refactor's commits are rewritten when small changes are folded in. Port
  by branch name, and check with that session before starting step 5.

## Changes to Dan's logger

- **Producers must not drop on contention.** His `pushRecord` gives up if the lock is busy. With three threads
  pushing (navigation, CAN receive, refresh) that would drop records often. Producers take the lock normally; the
  critical section is an append, and the writer never does disk IO while holding it.
- **Microsecond time** on every record, next to his millisecond field.
- **New record kinds** are added to his proto file with field numbers from 20 up, so his decoder still reads our
  files and the two can be merged by hand later.
- **File name** `rot_<time>.binpb`, in the same `logs/` directory.

## Two layers

- **Shared layer, identical on both branches:** the logger, the proto file, the config record, the raw frame taps
  in the two drivers, the command tap, and the per-tick sample taken at the end of `onTimerAction` and
  `onTimerPath` from class members.
- **Per-branch layer, small:** values that are locals on `main`.
  - On `main`: a debug struct filled by a handful of assignments inside `runToAimAngle`,
    `preprocess_preTurnCtrl`, `calc_driver_data` and `calc_turn_speed`. The tape latch on `main` is a function
    static and has to be copied out.
  - On the refactor branch: the same struct filled from `TurnProgress`, `StepResult` and `SpeedRegime` in the thin
    `runToAimAngle`.

## Work order

1. `main` worktree: logger, proto, config record. Build.
2. Raw frame taps and the command tap in the drivers. Build.
3. Per-tick sample and events in navigation. Build.
4. Decoder: CSV files, a per-rotation summary (target, angle turned, heading error at the end, tape skew at
   standstill, coast after the zero command, time per phase, tick period), and plots. Tested on a synthetic file.
5. Port to the refactor branch in a second worktree. Build.
6. Checks that need no vehicle:
   - Diff review: no control statement changed on either branch.
   - The refactor session's equivalence test, run against the instrumented `main` function, to show the
     instrumentation left the outputs unchanged.
   - Replay tool: feed logged inputs through the refactor's pure functions and compare with logged outputs.

## What stays with a person

- Deploying to an AGV. It stops the running firmware and needs the AGV owner's agreement.
- Copying the log off the AGV before the fourth restart. The firmware keeps `logs` for only four starts.
- Free disk space on the AGV is not known. With raw frames on, expect up to about 70 MB an hour.

## Not known yet

- The frame periods of the drives and the tape sensors. The first log answers this.
- Whether `./dev make` works from a git worktree, since it reads the version from git inside the container.
- Whether the refactor also covers `preprocess_preTurnCtrl`, the pre-turn before an edge.
