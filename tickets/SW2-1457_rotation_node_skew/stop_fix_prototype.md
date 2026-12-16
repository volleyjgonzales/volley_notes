# SW2-1457: rotation stop fix, offline prototype

hito17 stops about 0.9–1.0° past the tape after an in-place rotation. The goal is 0.5° or less. This note covers the offline work: a plant model of the stop, fitted to the telemetry logs and checked against held-out data; a closed-loop simulator built on the real rotation pure functions; five candidate fixes evaluated in it; and the two best candidates prototyped in firmware, switched off by default. A sixth candidate, (f), fixes the slow back-to-back rotation and is also in the firmware, off by default.

Nothing was deployed or run on a vehicle as part of this work. The candidate numbers come from the simulator. One vehicle run that someone else made during the work (`hito17_min_rate_3`, `turn_min_rate: 3`, used in no fit) checks the simulator: it predicted those stops with an error of −0.02° on average (RMS 0.07°).

## Summary

- **Recommendation:** the creep ramp (c) together with the tape search window (d): `turn_creep_ramp_distance: 40`, `turn_creep_floor_rate: 2`, `tape_search_window_angle: 10`.
  - Predicted final skew +0.04 to +0.06° (range 0.00 to +0.09°) for quarter and half turns in both directions. Today it is +0.92 to +0.94°.
  - Time cost: none. A quarter turn takes 11.2 s fresh and 15.9 s with the ramp latch carried, the same as today.
  - It would also have prevented the missed rotation 8 in `hito17_after_set1`, which ends on the tape at +0.03°.
- **Main risk:** how the drives behave between 2 and 3°/s, where the ramp ends. A pessimistic drive model (pure 75 ms lag, no deceleration limit) gives +0.28 to +0.42° for (c), still inside 0.5°. The vehicle run at 3°/s matched the fitted model, not the pessimistic one. A vehicle test of (c) is still needed.
- **Config-only option, no firmware change:** `turn_min_rate: 3`.
  - Predicted +0.22°. The vehicle run measured +0.23° (+0.14..+0.33, 10 rotations). It is inside 0.5° on a vehicle today.
  - It is slow. A turn that starts with the ramp latch carried from the previous turn runs the whole way at the minimum rate, so halving the rate doubles it: 31 s instead of 16 s, both predicted and measured. In these logs every second rotate action starts that way. `turn_stop_region: 8` only recovers the time of fresh turns.
  - It does not prevent the rotation 8 miss.
- **Back-to-back rotations, (f):** fixed unconditionally on `jmg/SW2-1457/rotation-stop-fix` (the prototype has it behind `turn_clear_ramp_latch_on_start`).
  - A rotate action that follows another rotate action with no drive between runs its whole angle at `turn_min_rate`. The deceleration-zone latch (`m_is_triger_turn_reduce`, the refactor's `TurnSpeed::is_ramp_to_min_latched`) is cleared only by the drive pre-process.
  - `processRotateAction` now clears the latch when the turn starts. A following rotation then gets the same profile as one after a drive: 7.1 s above the final speed, then the last 20° at `turn_min_rate`.
  - Back-to-back quarter turns take 11.2 s instead of 16.0 s at rate 6, and 14.1 s instead of 30.8 s at rate 3. Skew is unchanged.
  - It is what makes `turn_min_rate: 3` affordable: (a)+(f) gives +0.22° at 14 s per quarter turn.
- **Follow-up that needs a decision:** (e), setting the heading from the tape when the rotation settles. It keeps the heading estimate from drifting (the root of the rotation 8 miss). But it needs a rule for what the tape's true heading is; snapping to the nearest 90° is a site assumption. It was not implemented in firmware.

## Timing caveat: fitted on v2.3.0

Every prediction here was fitted on v2.3.0 timing: control tick 21.33 ms, drive setpoints every 53.3 ms. Main 43a3818 (`fix(plat): count real elapsed time in the timer tick`) makes the tick 20 ms and the setpoints go out every 50 ms. The fix branches are now based on it. The drive's own stop (dead time, braking, 13.45 mm coast after the zero send) does not depend on the tick, so the fitted model should still hold.

**Estimate, not measured.** I re-ran the same candidate grid with the simulator's tick set to 20 ms; the simulator itself is unchanged. Results are in `stop_fix_sim/tick_20ms_check.md`. Mean overshoot over the four turns:

| candidate | 21.33 ms | 20 ms |
|---|---|---|
| today | +0.93° | +0.97° |
| (a) rate 4 | +0.42° | +0.42° |
| (a) rate 3, with or without (f) | +0.22° | +0.21° |
| (b) 200 ms | +0.02° | −0.01° |
| (c) 40 mm / 2°/s, also with (d) and (f) | +0.05° | +0.04° |
| (a)+(c)+(d)+(f) at rate 3 | +0.04° | +0.04° |

- Ranges and pessimistic-model bounds change by 0.05° or less. Turn times change by 0.1 s or less.
- On its own, the shorter tick-to-send path lowers the overshoot slightly. A detection to send about 2 ms sooner at 92 mm/s is about −0.01°.
- The simulated baseline instead rises by +0.04°. This seems to come from where the 5 ms tape frames fall relative to a 20 ms tick: they now land at a fixed phase every tick rather than drifting. I read it as sampling noise, not a trend.
- **My estimate:** the baseline changes by ±0.05°, and each candidate by 0.03° or less. That is inside the model's 0.06° RMS error. The ranking and the recommendation do not change.
- The rate 3 vehicle check (0.23° measured) was also on v2.3.0 timing. A vehicle run on the rebased build is what settles this.

## Prototype

- Branches, all local, rebased on main 43a3818 and stacked refactor → fix → telemetry:
  - `jmg/SW2-1457/rotation-stop-fix` at `b406f49`, production code only, worktree `~/repos/hito/fw-rotation-stop-fix-stack`:
    - `f6f4544` feat(nav): (c) and (d)
    - `b406f49` fix(nav): (f), unconditional
  - `jmg/SW2-1457/rotation-stop-fix-telemetry-test` at `f2953e6`, worktree `~/repos/hito/fw-rotation-stop-fix-telemetry`: telemetry, replay and simulator on top of the fix.
  - `jmg/SW2-1457/rotation-stop-fix-prototype` at `937339f`, deleted 2026-12-16 with its worktree, saved in `~/repos/hito/sw2-1457-archive/deprecated-branches-2026-12-16.bundle`: the first prototype, kept as a record, with (f) behind `turn_clear_ramp_latch_on_start`. Rebased unchanged onto the rebased refactor-telemetry branch. Before the rebase its tip was `8300d36`, the vehicle test build below.
- On the fix branch, the three tuning values are optional keys under `INavMagDS` in `config/iconfig.yaml`.
  - A missing key reads as 0, which is today's behaviour.
  - A missing key does not fail `loadParam`. Unlike `loadDoubleFromYaml`, it is not written back to the file.

| key | unit | default | meaning |
|---|---|---|---|
| `turn_creep_ramp_distance` | mm | 0 (off) | (c) While creeping onto the tape, limit the yaw rate to `turn_min_rate × d / ramp`, where d is the mean tape reading still to go, over the modules that are on tape and not yet latched. |
| `turn_creep_floor_rate` | deg/s | 0 | (c) Lowest rate the ramp may command. Set it above 0 whenever the ramp is on, or the creep can stall short of the latch. |
| `tape_search_window_angle` | deg | 0 (off) | (d) Within this many degrees of the planned turn end, open the tape search as soon as both modules see the tape or a wheel is latched. Today the search opens only `pre_stop_angle` (2°) before the end. Values ≤ `pre_stop_angle` do nothing. |

- Pure functions in `iNavMagDSII/rotation.{h,cpp}`:
  - new: `IsInTapeSearchWindow`, `ComputeTapeApproachSpeed`
  - changed: `SelectPhase` takes the tape measurements
- (f) is shell only: `processRotateAction` in `inav_mag_ds.cpp`, at the step where the turn starts.
- Shell: `runToAimAngle` in `inav_mag_ds.cpp`. Within the window it reads the tape sensors one phase earlier than today; outside the window it reads them at the same point as before.
- (f) is not a key on the fix branch: a rotate action always clears the latch when it starts turning. Only the prototype has it behind `turn_clear_ramp_latch_on_start` (0/1, default 0).
- The new values are added to the telemetry config push, and `tools/rotation_replay.{py,cpp}` reads them.
- The replay counts rotate actions that start with the ramp latch set. It fails on any when the log comes from a build with the fix:
  - the prototype with `turn_clear_ramp_latch_on_start` at 1 (that value is in its config push)
  - any build from the fix branch (recognised by the pushed `turn_speed_profile_.creep_ramp_distance`)

  Older logs only report the count. The four existing logs have 6, 7, 3 and 5.
- With the defaults, `tools/rotation_replay.py` reports 0 mismatches (exit 0) on all four log folders:
  - `hito17_set1`: 6366 tick pairs
  - `hito17_after_set1`: 7340
  - `hito17_set2`: 5724 plus 23 pre-turn ticks
  - `hito17_min_rate_3`: 12488 plus 19 pre-turn ticks
- The docker build (`./dev make`, runbook section 2) succeeds.

## Vehicle test builds

Prepared for the user's own tests; nothing was deployed.

### Fix branch builds (2026-12-16, on main 43a3818)

| branch | version | binary | md5 |
|---|---|---|---|
| `rotation-stop-fix` | `v2.3.0+b406f49` | `~/repos/hito/fw-rotation-stop-fix-stack/build/bin/GalaxyBattleShip_Qr-v2.3.0+b406f49` | `a5db1428ac969261793a7889fe4b95dd` |
| `rotation-stop-fix-telemetry-test` | `v2.3.0+f2953e6` | `~/repos/hito/fw-rotation-stop-fix-telemetry/build/bin/GalaxyBattleShip_Qr-v2.3.0+f2953e6` | `d136a8ba7feec05a13dc0b610b33ec3f` |

These replace `v2.3.0+a80022b` and `v2.3.0+22cb375`. The only code change is that `ComputeTapeApproachSpeed` now ends in `std::clamp`. Over a 64-million-point grid of the inputs `ComputeCreepSpeed` can produce, it returns the same value bit for bit. The binaries were rebuilt only for the new commit ids.

(f) is always on in these builds; there is no key for it. Keys go under `INavMagDS:`:

| test | keys |
|---|---|
| (i) config fix + latch fix | `turn_min_rate: 3` |
| (ii) (i) + (c)+(d) | `turn_min_rate: 3`, `turn_creep_ramp_distance: 40`, `turn_creep_floor_rate: 2`, `tape_search_window_angle: 10` |

The predicted results are below. With the three tuning keys absent, these builds differ from the refactor in one way only: a rotate action now starts with the ramp latch cleared.

### Prototype build (first vehicle test)

| | |
|---|---|
| commit | `8300d36`, tip of `jmg/SW2-1457/rotation-stop-fix-prototype` before the 2026-12-16 rebase (now `937339f`) |
| version | `v2.3.0+8300d36` |
| binary | deleted with the worktree on 2026-12-16; it was never copied to the AGV |
| md5 | `531b91352dd3b07337237a2186a30ab0` |

The other prototype binaries (`+a2e1735`, built from uncommitted changes, and `+2067c4e`) were deleted with the same worktree.

Keys go under `INavMagDS:` in the AGV's `iconfig.yaml`. On this build, leaving them out keeps today's behaviour, including the latch carry-over.

| test | keys |
|---|---|
| (i) config fix + flag fix | `turn_min_rate: 3`, `turn_clear_ramp_latch_on_start: 1` |
| (ii) (i) + (c)+(d) | `turn_min_rate: 3`, `turn_clear_ramp_latch_on_start: 1`, `turn_creep_ramp_distance: 40`, `turn_creep_floor_rate: 2`, `tape_search_window_angle: 10` |

Predicted results:

- (i): +0.22° (range +0.09..+0.28°), about 14 s per quarter turn whether or not a drive came before it.
- (ii): +0.04 to +0.05° (−0.05..+0.09°), about 14.4 s per quarter turn, and rotation 8 ends on the tape.
- (ii) at `turn_min_rate: 6` instead: +0.05°, 11.2 s.

On the prototype build, with every new key absent, the build behaves like the refactor-telemetry base branch:

- the replay matches on all four folders
- each new branch is gated by a value that defaults to 0
- the keys are not written back into `iconfig.yaml`

The only differences are four extra entries in the telemetry config push.

A host check with the vendored arm64 yaml-cpp (under qemu) read `missing`, `0` and set values correctly.

## Reproduce

From the worktree:

```bash
uv run --offline tools/rotation_stop_sim.py ~/repos/volley_notes/tickets/SW2-1457_rotation_node_skew/logs/telemetry ~/repos/volley_notes/tickets/SW2-1457_rotation_node_skew/stop_fix_sim
```

What the command does (about 45 s):

- Extracts the rotations from the decoded telemetry and CAN logs (cached in `rotations.json`).
- Fits the drive model and checks the tape model.
- Builds `tools/rotation_stop_sim.cpp` against the real `rotation.cpp` with the host g++.
- Writes `model_fit.md`, `candidates.md`, `candidates_raw.txt` and `sequence.md`.

The outputs of the run behind this note are in `stop_fix_sim/`. `--fit-only` stops after the model fit.

## Plant model

### Measured timing

Taken from the CAN logs and telemetry:

- Control tick: 21.33 ms.
- Drive speed setpoints (0x303/0x305): sent every 2.5 ticks. The delay from tick to send is one of 0, 11, 21 or 32 ms (43 ms in one case). The simulator replays the send slot.
- Drive position frames: every ~20 ms.
- Tape frames: every 5 ms.
- The tape reading the firmware uses is the mean of the middle 3 of the last 5 raw frames. This was checked on all 631 creep ticks and matches exactly.
- After the zero-speed send, each wheel travels 13.45 mm (sd 0.31 mm), which is 0.88° of body turn. The coast is very repeatable; the spread in final skew comes from the send slot and tick timing.

### Drive model

The setpoint takes effect a dead time after its CAN send, then follows a deceleration limit and a first-order lag. The fit uses wheel travel after the final zero send, from the drive position frames: 30 wheel stops, minus the 3 that had a speed surge just before the stop.

| fitted on | dead time | decel | lag | tested on | final travel error mean / sd / max |
|---|---|---|---|---|---|
| set1 | 15 ms | 475 mm/s² | 37.5 ms | set2 | +0.12 / 0.25 / 0.66 mm |
| set2 | 10 ms | 425 mm/s² | 30 ms | set1 | −0.08 / 0.50 / 1.25 mm |
| both | 10 ms | 412 mm/s² | 27.5 ms | both | +0.04 / 0.39 / 1.18 mm |
| both, lag only (pessimistic) | 75 ms | none | 75 ms | both | +0.21 / 0.37 / 0.93 mm |

1 mm of wheel travel is 0.065° of body turn.

As an independent check, the model reproduces the 153 → 92 mm/s slowdowns during the turn to within 0.5–2.5 mm over 0.5 s.

### Tape model

- The front + back raw tape sum follows the encoder yaw (2454 mm × sin) 1:1 on the final approach. Scale 0.93–1.10, residual 0.9–2.2 mm RMS.
- While braking, the body turns about 1.2 mm of tape sum (0.03°) more than the wheels show. The simulator leaves this out.
- Raw tape lag: fitted at 5–10 ms (table in `model_fit.md`).

### Closed-loop fit

**This is the number to trust.** Each recorded rotation was restarted in the simulator about 1.1° before the tape, with its recorded send slot and frame phases, and run through the real pure functions. The drive model and the tape lag were fitted on the other set.

| | value |
|---|---|
| mean error | −0.030° |
| sd | 0.056° |
| RMS | 0.063° |
| worst | 0.163° (set1-5) |

The measured overshoots were 0.91–1.07°. The model predicts today's stop to well under a tenth of a degree. The one systematic gap is that set1 predicts about 0.05° low.

The candidate runs below use the drive model fitted on both sets and a tape lag of 10 ms.

### Vehicle check: `turn_min_rate` 3

`logs/telemetry/hito17_min_rate_3` is a vehicle run with only `turn_min_rate` changed from 6 to 3. It appeared in the ticket folder during this work and was used in no fit. Each of its 10 rotate-action stops was restarted in the simulator the same way, with the both-sets model.

| | value |
|---|---|
| measured overshoot | mean +0.233°, range +0.140..+0.327° |
| simulator's candidate (a) rate 3 prediction | +0.22° (+0.09..+0.28°) |
| per-stop prediction error | mean −0.021°, sd 0.069°, RMS 0.072°, worst 0.163° |
| pessimistic lag-only model | +0.28..+0.47°: too high |

Measured quarter turn times:

- rate 6 (set2): 13.0 s fresh, 16.0 s with the ramp latch carried
- rate 3: 16.0–16.9 s fresh, 30.8–31.3 s latched

The simulator gives 11.2 / 15.9 s and 14.2 / 30.8 s. It leaves out the ~1.8 s of steering before a fresh turn starts rotating.

This also lowers the main risk for (c). The fitted model holds down to a 3°/s stop; only the band from 2 to 3°/s, where the ramp ends, is still unseen.

## Candidates

Final skew is the angle of the tape (front + back) at rest, in degrees; positive means past the tape. Each cell gives the mean and, in brackets, the range over:

- 5 send slots × 4 tape-frame phases
- start offsets of −4, 0 and +4 mm

The four turns are:

- quarter ccw: 90 → 181
- quarter cw: 180 → 91
- half ccw: 180 → 0
- half cw: 90 → 271

They use hito17's config: `turn_min_rate` 6, `turn_stop_region` 20, `pre_stop_angle` 2.

The time column gives a quarter turn from start to settle, in two variants:

- **Fresh:** starts from rest.
- **Latch carried:** starts with `is_ramp_to_min_latched` already set from the previous turn. The firmware carries that latch over, and then runs the whole turn at the minimum rate.

The sensitivity columns give the range across all four turns:

- **Dead time ±20 ms:** drive dead time changed by ±20 ms.
- **Whole-mm reading:** the tape reading rounded to whole mm.
- **Speed surge:** the 55 mm/s surge seen in 3 recorded stops, placed just before the tape.
- **Lag-only model:** the pessimistic drive model.

| candidate | quarter ccw | quarter cw | half ccw | half cw | quarter time s, fresh / latch carried | dead time +20 ms | dead time −20 ms | whole-mm reading | speed surge | lag-only model | rotation 8 miss prevented? |
|---|---|---|---|---|---|---|---|---|---|---|---|
| today | +0.92 (+0.79..+1.05) | +0.94 (+0.79..+1.12) | +0.93 (+0.84..+1.03) | +0.94 (+0.84..+1.03) | 11.2 / 15.9 | +0.98..+1.26 | +0.79..+1.03 | +0.79..+1.12 | +0.84..+1.12 | +0.89..+1.12 | no (ends 29.7° past) |
| (a) `turn_min_rate` 4 | +0.40 (+0.37..+0.49) | +0.41 (+0.37..+0.49) | +0.43 (+0.33..+0.51) | +0.43 (+0.28..+0.51) | 12.7 / 23.3 | +0.37..+0.61 | +0.28..+0.51 | +0.33..+0.51 | +0.33..+0.56 | +0.47..+0.70 | no |
| (a) `turn_min_rate` 3 | +0.22 (+0.09..+0.28) | +0.22 (+0.14..+0.28) | +0.22 (+0.14..+0.28) | +0.20 (+0.14..+0.26) | 14.2 / 30.8 | +0.19..+0.37 | +0.09..+0.28 | +0.14..+0.33 | +0.14..+0.33 | +0.28..+0.47 | no |
| (a) `turn_min_rate` 3, `turn_stop_region` 8 | +0.22 (+0.09..+0.28) | +0.22 (+0.14..+0.28) | +0.21 (+0.14..+0.28) | +0.21 (+0.14..+0.33) | 11.5 / 30.8 | +0.19..+0.37 | +0.09..+0.28 | +0.14..+0.33 | +0.14..+0.33 | +0.33..+0.47 | no |
| (b) stop early by 180 ms of coast | +0.08 (−0.05..+0.21) | +0.07 (−0.05..+0.19) | +0.09 (−0.00..+0.19) | +0.10 (−0.00..+0.19) | 11.1 / 15.7 | +0.14..+0.42 | −0.05..+0.19 | −0.05..+0.19 | −0.00..+0.28 | +0.05..+0.28 | no |
| (b) stop early by 200 ms of coast | +0.05 (−0.12..+0.19) | +0.05 (−0.07..+0.19) | −0.02 (−0.16..+0.16) | +0.02 (−0.09..+0.16) | 11.1 / 15.7 | −0.05..+0.21 | −0.28..+0.05 | −0.14..+0.19 | −0.14..+0.19 | −0.19..+0.14 | no |
| (c) ramp 40 mm, floor 1.5°/s | −0.02 (−0.09..+0.00) | −0.02 (−0.05..−0.00) | −0.02 (−0.05..+0.00) | −0.02 (−0.05..−0.00) | 11.2 / 15.9 | −0.05..+0.07 | −0.09..+0.00 | −0.09..+0.02 | −0.09..+0.02 | +0.28..+0.37 | no |
| **(c) ramp 40 mm, floor 2°/s** | +0.05 (+0.00..+0.09) | +0.05 (+0.00..+0.09) | +0.04 (+0.02..+0.09) | +0.06 (+0.02..+0.09) | 11.2 / 15.9 | +0.00..+0.14 | −0.05..+0.07 | +0.00..+0.09 | −0.05..+0.09 | +0.28..+0.42 | no |
| (c) ramp 60 mm, floor 1°/s | −0.09 (−0.14..−0.07) | −0.10 (−0.14..−0.07) | −0.10 (−0.14..−0.07) | −0.10 (−0.14..−0.07) | 11.6 / 16.3 | −0.09..−0.05 | −0.14..−0.07 | −0.14..−0.07 | −0.14..−0.07 | +0.00..+0.09 | no |
| (d) window 10° | same as today | | | | 11.2 / 15.9 | same as today | | | | | **yes** (on tape, +0.95) |
| (e) heading from tape | same as today | | | | 11.2 / 15.9 | same as today | | | | | **yes** (on tape, +0.95; heading error stays ~0) |
| (f) clear ramp latch | same as today | | | | 11.2 / 11.2 | same as today | | | | | no |
| (a)+(f) `turn_min_rate` 3, clear latch | +0.22 (+0.09..+0.28) | +0.22 (+0.14..+0.28) | +0.22 (+0.14..+0.28) | +0.20 (+0.14..+0.26) | 14.2 / 14.2 | +0.19..+0.37 | +0.09..+0.28 | +0.14..+0.33 | +0.14..+0.33 | +0.28..+0.47 | no |
| **(c) + (d)** 40 mm, 2°/s, 10° | +0.05 (+0.00..+0.09) | +0.05 (+0.00..+0.09) | +0.04 (+0.02..+0.09) | +0.06 (+0.02..+0.09) | 11.2 / 15.9 | +0.00..+0.14 | −0.05..+0.07 | +0.00..+0.09 | −0.05..+0.09 | +0.28..+0.42 | **yes** (on tape, +0.03) |
| **(c)+(d)+(f)** | +0.05 (+0.00..+0.09) | +0.05 (+0.00..+0.09) | +0.04 (+0.02..+0.09) | +0.06 (+0.02..+0.09) | 11.2 / 11.2 | +0.00..+0.14 | −0.05..+0.07 | +0.00..+0.09 | −0.05..+0.09 | +0.28..+0.42 | **yes** (on tape, +0.07) |
| (a)+(c)+(d)+(f) at `turn_min_rate` 3 | +0.04 (−0.05..+0.09) | +0.05 (+0.00..+0.09) | +0.04 (−0.00..+0.09) | +0.05 (−0.00..+0.09) | 14.4 / 14.4 | +0.00..+0.14 | −0.05..+0.09 | +0.00..+0.09 | +0.00..+0.09 | +0.14..+0.23 | **yes** (on tape, +0.09) |

Notes on each candidate:

- **(a) Lower final speed** (config only). The overshoot falls roughly in proportion to speed, and the vehicle run confirms rate 3 at +0.23°. The cost is time:
  - fresh turns: +3.0 s at rate 3 (+0.3 s with `turn_stop_region: 8`)
  - latch-carried turns: +15 s at rate 3 and +7 s at rate 4, which `turn_stop_region` does not change

  This is the only option that needs no firmware change.
- **(b) Command the stop early by the predicted coast.** Simulated only; not in firmware. It is precise when the delay is right, but it moves about 0.25° per 20 ms of delay error, and the coast time has to be calibrated per vehicle and speed. Rejected in favour of (c), which gets the same accuracy from the tape reading itself.
- **(c) Ramp the creep speed down with the tape reading.** Most accurate and most robust to the timing details, at no time cost. The sensors are read every tick; the ramp only slows the last ~40 mm of tape reading. On the pessimistic drive model it gives +0.28..+0.42.
- **(d) Open the tape search when both sensors see the tape near the end.** It does nothing for the skew. It fixes the miss: in rotation 8 the AGV crossed the tape 4° before its drifted target heading and kept turning.
- **(f) Clear the ramp latch when a rotate action starts.** It changes only the time of a rotation that follows a rotation, which then matches one after a drive. The final skew is unchanged.
- **(e) Set the heading from the tape at settle.** Simulated only. It removes the heading drift (about +1.3° per turn plus a −1° nudge per turn from `project.cpp`), so the miss never builds up.

### Set 1 sequence and rotation 8

The simulator runs the eight rotations of `hito17_after_set1` back to back. Each rotation's end state is carried into the next. Like the real proxy, it snaps the heading estimate to 90° before rotation 6.

- Today's heading errors after rotations 1–7: +1.3, 0, +1.3, +2.5, +1.2, −1.5, −4.1°.
- Rotation 8 is planned at 96.10° (logged: 95.74°) and ends 29.7° past the tape (logged: about 29°).

So the simulator reproduces the miss. (a), (b) and (c) all still miss it: they change the stop, not the heading drift or the window. (d), (e) and (c)+(d) end on the tape. Full table in `stop_fix_sim/sequence.md`.

### Back-to-back quarter turns

Three quarter turns with no drive between (90 → 181 → 91 → 181), nominal timing. Each cell gives time / time above the final speed / overshoot.

| candidate | rotation 1 (as after a drive) | rotation 2 | rotation 3 |
|---|---|---|---|
| today | 11.2 s / 7.1 s / +0.91° | 16.0 / 0.0 / +1.09 | 16.0 / 0.0 / +0.91 |
| (a) `turn_min_rate` 3 | 14.0 / 7.3 / +0.23 | 30.8 / 0.0 / +0.18 | 30.8 / 0.0 / +0.23 |
| (f) | 11.2 / 7.1 / +0.91 | 11.3 / 7.1 / +0.95 | 11.2 / 7.2 / +1.02 |
| (a)+(f) | 14.0 / 7.3 / +0.23 | 14.1 / 7.3 / +0.26 | 14.0 / 7.3 / +0.12 |
| (c)+(d)+(f) | 11.2 / 7.1 / +0.08 | 11.2 / 7.1 / −0.01 | 11.2 / 7.1 / +0.09 |
| (a)+(c)+(d)+(f) at rate 3 | 14.1 / 7.3 / +0.01 | 14.4 / 7.2 / +0.04 | 14.1 / 7.3 / −0.01 |

The measured profile after a drive is about 7 s above the final speed for a quarter turn, then the last 20° at `turn_min_rate`. The simulated rotation 1 matches it, and with (f) so do rotations 2 and 3. Measured back-to-back quarter turns (rotation 2 in the table above) take 16.0 s at rate 6 and 30.8–31.3 s at rate 3, which the simulator also gives.

## Recommendation

1. **On a vehicle, try (c)+(d)+(f)** with ramp 40 mm, floor 2°/s and window 10°. (f) is built into the fix branch; on the prototype, also set `turn_clear_ramp_latch_on_start: 1`. At `turn_min_rate: 3` it predicts +0.04°, with more margin under the pessimistic drive model (+0.23° worst) than at rate 6 (+0.42°), for 3 s more per quarter turn.
   - Log with the telemetry build, and check that the creep rate follows the ramp and the drives respond at 2–6°/s.
   - If the drives respond worse than the fitted model at low speed, the floor of 2°/s leaves margin: the lag-only model gives at most +0.42°.
2. **Config fix with the latch fix:** `turn_min_rate: 3` on a fix-branch build (or with `turn_clear_ramp_latch_on_start: 1` on the prototype). It gave +0.23° on the vehicle; the simulator predicts about 14 s per quarter turn whether or not a drive came first.
   - Without (f), `turn_min_rate: 3` is shown on the vehicle to give +0.23° too, but:
     - It costs about +15 s on every turn that starts with the ramp latch carried.
     - Adding `turn_stop_region: 8` keeps fresh turns near today's time.
     - It leaves the miss risk as it is.
3. **Decide on (e)** as a follow-up. It needs a rule for the tape's true heading at a node: snap to the nearest 90°, take it from the map, or take it from the node's planned heading. That changes the heading estimate the vehicle uses everywhere, so it is a behaviour decision and was left out of the prototype.

## Still unverified

- **Drive behaviour below 3°/s.** The fitted stops start from 6°/s and the vehicle check from 3°/s (46 mm/s at the wheel); both match. The ramp ends at 2°/s (31 mm/s), which has no data. The lag-only model bounds (c) at +0.42°.
- **Side sensors.**
  - If `only_use_fb_mgs` is 0 and `MeasureTapeSearchSensors` falls back to the left/right modules (1494 mm apart instead of 2454 mm), the same mm reading is a larger angle. The ramp would then be slower than intended in degrees (safe, but slower).
  - All 33 logged rotate actions on hito17 used the front/back modules (`is_using_side_sensors` false).
- **The speed surge** seen before 3 stops: its cause is unknown. It was simulated as a 55 mm/s bump; (c) absorbs it.
- **(d) near other tape.** A second tape line within 10° of the target that both modules see at once (a branch through the node centre) could stop the turn early. Both modules only see a line within about 3.5° of it, so this needs a line through the node within 3.5–10° of the target. This was not checked against any map.
- **Settle-phase body motion** of +0.03° is not modelled.
- **Coverage.** One vehicle at one site: 15 rotations fitted (2 sets) plus 10 checked at rate 3. The rotation 8 replay plans 96.10° against 95.74° logged.
- **(c) and (d) only have offline evidence.** The firmware changes were checked by replay (defaults unchanged) and by the simulator, which calls the same pure functions. They have not run on a vehicle with the new values set.
