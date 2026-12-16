# SW2-1457: orders that end on a rotation node can finish at a skewed angle

Analysis from source code, then checked against two days of field logs, 2026-12-11. Nothing was changed in either
repository. The deployed config of one AGV and one rosbag were then read (section 12). They give one tape-sensor
measurement of a rotation's stop, which is enough for a working explanation and not enough to call it confirmed.
Section 10 ranks the explanations and section 11 lists the next steps. Section 13 adds what a closer reading of
the firmware's rotation, stopping and heading code found on 2026-12-14; it does not change the ranking.

Sections 1 to 3 describe the repository's `main` and its `config/iconfig.yaml`. hito16 runs `main` (as v2.3.0) with a
**different config**: its final rotation speed is 6 degrees per second, not 2 (section 12). Wherever those sections
use the 2 degrees per second crawl, the vehicle does not behave that way.

| Repository | Path | Version read |
|---|---|---|
| Hito firmware | `~/repos/hito/hito-galaxybattleship-firmware` | `main` at `63f9c37` (reports V2.2.6) |
| Volley | `~/volley` | `origin/main` at `15aba0c47` (`src/agvhito` identical on the checked-out branch) |

Firmware paths below are relative to the firmware repository, Volley paths to the Volley repository.

This supersedes two statements in `investigations/hito_firmware/` (written against v2.2.5): node theta is no longer
forced off, and `driving` no longer comes from the commanded linear speed. Both changed in firmware commit `f880353`
(2026-12-02).

## Ticket

> Now that AGVs can end an order on a rotation node (rotation in place or rotation following another move), the agv
> can stop before it is aligned with the target orientation. Only a few degrees off center, but agv needs to check
> alignment before marking the order complete

Goal stated afterwards: the AGV should stop with little angle error, ideally under 0.5 degrees.

## Summary

Revised three times: after an independent code review (section 8), after the log check and a second, partial review
(section 9), and after reading hito16's deployed config and one rosbag (section 12). The conclusions are this
analysis's own; the second review stopped before writing its.

1. **After a rotation the AGV is off in two ways at once.** On the one order in the data that ended on a rotation
   (a16, a half-turn), the tape sensors measured the body 0.80 degrees past the tape at rest, and the reported
   heading was 3.36 degrees past the target. After moves, the same check read 0.19 degrees or less on 18 stops.
2. **The body overshoots because the AGV is still turning at 6 degrees per second when it reaches the tape.** The
   deployed config has `turn_min_rate: 6`; the repository has 2. The firmware only commands a stop once a sensor is
   within 5 mm of the tape, so the body coasts past. The heading trace shows it crossing the target at full creep
   speed and travelling about 1.6 degrees more before rest.
3. **The rest of the heading error is the estimate.** The heading integrated from the wheel encoders over-reads
   rotation by about 1.4 percent, which is 2.5 degrees on a half-turn and 1.3 on a quarter-turn. A constant 0.85
   degrees plus 1.4 percent of the turn reproduces every heading in the logs. The estimate is put right when the
   next move starts.
4. **That is why it shows on orders that end on a rotation.** When a move follows, the firmware turns the body back
   onto the tape and resets the heading before driving off. When the order ends on the rotation, both errors stay.
5. **No rotation was interrupted.** The "Volley completes early, then cancels the rotation" path (section 2) is in
   the code but was not seen in 267 orders, and at 6 degrees per second the `driving` flag does not sit on its
   threshold. It becomes relevant again if the creep speed is lowered to 2.
6. **Volley cannot see either error today.** Its heading tolerance is 5 degrees and its node accuracy check has no
   working yaw limit, so the order above passed both.
7. **To reach 0.5 degrees:** first try a slower final rotation speed, which is a config change to test on one AGV.
   The robust fix is in the firmware: check the stop against the sensors and correct it. Separately, calibrate the
   rotation odometry and give Volley's node accuracy check a real yaw limit.

This rests on one sensor sample and a fit through two turn sizes. Section 11 has the test that would confirm it.

## 1. How a rotation-ending order runs today

**Volley builds the order.**

- A trailing rotation becomes its own order with one node that carries `theta`, no edges and no actions
  (`src/agvhito/src/order_assembler.cpp:290-296`, segmenting at `:357-383`). "Rotate in place" and "rotate after a
  move" therefore both reach the firmware as the same single-node order. Each order has a new `orderId`
  (`order_assembler.cpp:230`).
- `allowedDeviationTheta` and `allowedDeviationXY` are never sent (`src/agvhito/include/agvhito/topics/order.hpp:50-66`).
- `agv_ctl` does not segment, so there a move followed by a rotation is one order with `theta` on the last node.

**The firmware runs it.**

- `theta` arrives in radians and is stored in degrees in [0, 360) (`iPlat/src/api_dispatcher.cpp:729-737`).
  `allowedDeviationTheta` is not read anywhere outside the generated protobuf files.
- A single-node order is the "origin task" branch of `Project::OnTimerA_Run` (`GalaxyBattleShip/project.cpp:1483-1540`).
  It always starts a rotate action when the node has `theta`, with the target set to `theta + 1` degree when
  `theta > 0` (`:1496-1507`). The target is stored in an `int` (`iPlat/api/api_data.h:83`), so it is truncated to
  whole degrees and the `+ 1` can vanish with float rounding.
- For a multi-node order the rotate action is scheduled when the last segment starts, only if the pose angle differs
  from `theta` by more than 1.0 degree (`project.cpp:1329-1352`), and it runs after the segment completes (`:1461`).
- The rotate action is `INavMagDS::processRotateAction` (`iNavMagDSII/inav_mag_ds.cpp:2925-2983`): steer both wheels
  to the tangent (`preAdjSteer`, `:2984`), rotate (`runToAimAngle`, `:3009-3239`), then `adjSteerBack`, a stub that
  returns true (`:3241-3245`).

**`runToAimAngle` has three regions**, chosen by the angle turned so far, integrated from wheel encoders:

| Region | Condition | Behaviour |
|---|---|---|
| Rotate | turned < target − `pre_stop_angle` (2°) | Rate from `calc_turn_speed`: up to 10°/s, and 2°/s for the last 35° (`turn_stop_region`, `:823-841`) |
| Tape search | within 2° before the target, up to 25° past it | Creep at 2°/s. Stop the front wheel when the "front" sensor reads within ±5 mm of tape centre and the back wheel when the "back" sensor does (`:3150-3167`). When both have latched, wait for 11 cycles with wheel travel ≤ 1 mm per cycle, then finish (`:3119-3133`) |
| Overshoot | turned > target + `allow_turn_incream` (25°) | Stop and finish as success (`:3071-3089`) |

The sensor pair is front/back unless the last path was a strafe, in which case it is left/right (`:3097-3116`).
`only_use_fb_mgs: 1` forces front/back.

**The firmware reports state.**

- For a single-node order, `nodeStates` holds the node only while one of its node actions is unfinished
  (`iPlat/src/api_client.cpp:83-109`). With no actions, `nodeStates` and `edgeStates` are empty from the moment the
  order is accepted until long after the rotation ends.
- For a multi-node order the last node and edge stay in the state until `switch2NextPath`, which runs after the
  rotate action (`project.cpp:1461`, `:1550`, `iPlat/src/itask.cpp:236`). The firmware's own "rotation over" decides
  completion in that case.
- `driving` is true when either wheel's measured speed is ≥ 30 mm/s and false only when both are below
  (`project.cpp:813-838`). At 2°/s and a wheel radius of 876 mm (`auto_f_rho`) the wheel speed is
  876 × 2 × π/180 = 30.6 mm/s. `driving` is false while the wheels steer to the tangent, when both wheels dip below
  the threshold, and while they decelerate through it. One wheel stopped on the tape is not enough.
- State is published every 2 s (`state_interval_ms`) plus on events, and `commonMessage` every 1 s
  (`config/iconfig.yaml:458-460`). Volley's view of `driving` can therefore be up to 2 s old.
- The four magnetic sensor offsets in `commonMessage` are each the last *valid* reading, start at zero, and are
  published with no validity or age (`project.cpp:2075-2094`, `api_client.cpp:289-294`). A fresh message can carry
  readings from different moments, or a zero for a sensor that has never seen tape.
- `agvPosition.theta` is the live pose angle (`api_client.cpp:239-251`), which during a rotation is integrated from
  wheel encoders (`inav_mag_ds.cpp:3036-3054`).

**Volley decides completion.** `ActiveOrder::Process` (`src/agvhito/src/active_order.cpp:81-135`) needs all three:

- every command validated: `lastNodeId` matches, the lift matches, and the filtered heading is within
  `kHeadingToleranceRad`, 5 degrees (`active_order.cpp:26-49`). The command index only moves forward, so the heading
  is not checked again at completion;
- `IsTraversalComplete`: `nodeStates` and `edgeStates` empty and `driving` false
  (`src/agvhito/include/agvhito/topics/state.hpp:131-133`);
- the order's actions finished.

After that Volley waits for one `commonMessage` newer than the completing state and checks node accuracy from the
magnetic sensors (`src/agvhito/src/sm/executing_order_state.cpp:41-70`, `:228-274`). The check needs all four
sensors valid (within ±75 mm) and x and y within 2 cm. Its 5 degree yaw limit can never trigger: with all four
readings inside ±75 mm the computed yaw is below 4.1 degrees. A yaw skew under about 3.5 degrees therefore passes.

## 2. Gap A: Volley reports "complete" early, and can then stop the rotation

**Status after the log check: in the code, not seen in the field.** The proxy logged no `Canceled previously active
order` in 267 orders, and `driving` stayed true through both rotations the firmware logged (section 9). The
assumption below, a `driving: false` state in the middle of a rotation, came from the repository's 2 degrees per second
crawl, which the deployed AGVs do not show. Only one proxy order in the window ended on a rotation, so this is a
small sample, and the code path is unchanged.

Verified from code on both sides, with one assumption (both wheels' measured speed is below 30 mm/s in some state
message while the AGV is still rotating):

- reported heading within 5 degrees of the target, and
- a `state` message with `driving: false` (node and edge states are already empty)

is enough to complete the order. At 2°/s, 5 degrees is 2.5 s before the rotation ends; that figure is illustrative,
not a bound.

What happens next, all verified in code:

| Path | What Volley does | What the firmware does |
|---|---|---|
| Node accuracy passes, nothing queued | Enters Idle. `IdleState::OnEntry` reads the latest state and publishes `cancelOrder` if it is not traversal-complete, which includes `driving: true` (`src/agvhito/src/sm/idle_state.cpp:45-53`) | `cancelOrder` while `RS_AACTING` deletes the task, clears the navigation path and suspends (`api_dispatcher.cpp:419-427`, `project.cpp:2553-2561`). The rotation stops where it is |
| Node accuracy fails | Enters Error, whose entry publishes a soft e-stop (`src/agvhito/src/sm/error_state.cpp:44-53`) | Stops |
| Node accuracy passes, an order is queued | Publishes the next order and waits up to 35 s for the AGV to echo its id | Refuses a new `orderId` while `RS_AACTING` (`api_dispatcher.cpp:101-131`). The rotation runs to its own end |

The first row needs `driving` to read false in the completing state and true in a later one, which is what a flag
sitting on its threshold does. It leaves the AGV stopped short by at most Volley's 5 degree window, and it also
abandons the rotate action, which can leave the stale flag of section 3 item 4 for the next rotation.

## 3. Gap B: the firmware does not verify alignment

**Ideal case.** If both sensors read inside the ±5 mm window at the same instant, the yaw error is bounded by the
window over the sensor baseline:

| Pair | Baseline | Bound with simultaneous readings |
|---|---|---|
| Front/back | 2454 mm | 10 / 2454 rad = 0.23° |
| Left/right | 1494 mm | 10 / 1494 rad = 0.38° |

This is not a guarantee. The firmware latches each sensor at a different moment, so the two readings need never
hold together. One millimetre is about 0.02° of yaw on the front/back pair, so the sensors can resolve 0.5 degrees;
that says nothing about their calibration. With the sensors' sign conventions the yaw comes from the *sum* of a
pair's readings and the difference is sideways offset (`magnetic_guide_sensor.hpp:41-82`).

**Why it can be worse.**

1. **Latched, never revoked.** A sensor's "centred" flag is set once. The sensors are still read on later ticks, but
   a set flag is never cleared, and the other wheel keeps driving and can pivot or scrub the body.
2. **The "stopped" test cannot tell creeping from stopped.** It needs wheel travel under 1 mm per 20 ms cycle on both
   wheels for 11 cycles. The 30.6 mm/s creep is 0.61 mm per cycle and already passes. Both wheels are commanded to
   zero at that point, so this is a weak check, not a fixed 220 ms.
3. **Overshoot finishes as success.** If no tape is found within 25 degrees past the target, the action completes
   with no error. `DealNodeRotate` has no error branch at all (`project.cpp:1085-1117`).
4. **Stale flag.** `temp_ready_flag` is a function `static` reset only on the tape-found exit (`:3118`, `:3128`).
   A rotation that ends another way, or is abandoned (a cancel, section 2), can leave a bit set. On the next rotation
   that wheel stops as soon as the tape-search region is entered. How far off that leaves the AGV depends on the
   direction, the other sensor and the starting pose.
5. **Left/right pair gating front/back wheels (inference from geometry, not confirmed).** After a strafe the left
   sensor stops the front wheel and the right sensor stops the back wheel. The latched sensor is then far from the
   pivot and moves off the tape while the other wheel finishes. This could be degrees.
6. **No calibration.** All four sensors have `gain: 0` (`config/iconfig.yaml:237-268`). A 5 mm centre offset on one
   sensor is 5 / 2454 rad = 0.12° on front/back, 0.19° on left/right.
7. **Reported theta is not corrected.** After a rotate action the pose angle stays at the encoder-integrated value.
   A path start sets it from the path direction (`inav_mag_ds.cpp:1412`), a rotate action does not. Wheel slip or a
   wrong wheel radius therefore shows as heading error in `agvPosition.theta` even when the AGV is on the tape.

Not assessable from code: tape straightness at the node, and whether steering the wheels back from the tangent
(about 85°) after the rotation scrubs the body round.

## 4. What to change

Revised after the log check and the rosbag (section 12), which point to both of the first two groups: the heading
estimate over-reads, and the body overshoots the tape. The third group is hardening. Test any change on one AGV
with the measurement in section 11 before rolling it out.

**The reported heading is wrong: fix the heading estimate.**

| Layer | Change | Notes |
|---|---|---|
| Calibration | Measure the rotation scale: turn a known angle between two tape-aligned stops and compare with the encoder heading. Correct whichever parameter is wrong (wheel distance from centre, wheel diameter, gear ratio or encoder counts) | The data suggests about 1.4 percent (section 12). The 908 mm figure from the old sketch predicts 3.7 percent, which is too much, so do not copy it into config |
| Firmware pose | After a rotation whose stop has been checked against the tape sensors, set the pose angle from the node's tape direction plus the measured sensor yaw | Today only a path start corrects the heading (`inav_mag_ds.cpp:1412`). Needs the verified stop below first, or it would hide a bad stop |
| Volley | No change needed for an over-read this size. Track the margin: the completion check allows 5 degrees and a 180 degree turn reads up to 4 degrees off (`active_order.cpp:28-48`) | If the error passed 5 degrees the command would never validate. No timeout was found in the executing state, but that path was not traced to the end |

**The body overshoots: make the firmware's own stop accurate.**

| Layer | Change | Notes |
|---|---|---|
| Firmware, verified stop | Stop **both** wheels together when the pair is in tolerance, let the body settle, then measure again with fresh readings from both sensors and real wheel rest over a time, not a tick count. Reset the capture state for each action. Missing tape, too much travel or a timeout is an error, and `DealNodeRotate` needs an error branch | The smaller change. It may reach 0.5 degrees by itself if coast and calibration allow, and it shows which stops need more |
| Firmware, closed-loop trim | If settled measurements show it is needed: drive both wheels from the pair's signed yaw, with bounded travel, time and retries | 0.5 degrees is a pair sum of 21.4 mm front/back or 13.0 mm left/right. Risks: hunting from filter and drive delay, the wrong tape at a crossing, lost tape. Motion inhibit must work in every phase first (section 8) |
| Firmware target | Keep full precision, drop the `+ 1` bias, and decide a multi-node order's rotation at arrival, not at segment start | Removes direction-dependent capture and skipped rotations |
| Calibration | Measure steering zero and per-sensor centre offset before changing config | Sets the floor |
| Config, creep speed | Lower `turn_min_rate` from the deployed 6 towards 3, on one AGV, and measure the stop | The first thing to try (section 12). Stopping distance falls at least in proportion to speed, so 3 should roughly halve the 0.8 degree overshoot or better. Costs about 3 s per turn with the deployed 20 degree slow region. Do not go to 2 without the hardening below: at 2 the wheels run at 30.6 mm/s, on the `driving` threshold, which is the condition section 2 needs |
| Config, sensor pair | `only_use_fb_mgs: 1` where tape lies under the front/back sensors at the node | It is global, so it can pick a missing or wrong line at another node |

Do not set the pose angle to the commanded target on success, as this analysis first proposed. The target is biased
and truncated, and doing so would hide real error. Update the pose only from a validated measurement.

**Hardening: close the early completion path.** Not seen in the logs (section 2). The Volley rows are small changes
and the node accuracy row is what the ticket literally asks for, "check alignment before marking the order complete".

| Layer | Change | Notes |
|---|---|---|
| Firmware state | Keep the node of a single-node order in `nodeStates` until the rotation has finished, and report an interrupted or failed rotation explicitly | Changes VDA5050 state semantics, not `api.proto`. Preferred over forcing `driving` true, which would change what that flag measures |
| Volley completion | Check the final heading again at completion, over several distinct state messages, not once at 5 degrees | Tightening today's single-sample check alone could soft e-stop a turn that would have finished |
| Volley Idle | Do not cancel on `driving: true` alone straight after an order that Volley itself just marked complete | The cancel is what stops the rotation in section 2 |
| Volley node accuracy | Fix the unreachable yaw limit, and do not trust offsets that may be stale | Needs validity or age from the firmware |

## 5. Things considered and set aside

- **Sending `allowedDeviationTheta`.** The firmware ignores it today.
- **A new order pre-empting the rotation.** Refused by the firmware while `RS_AACTING`. An order *update* (same
  `orderId`) is not gated on run status and can replace or drop the rotation, but the fleet path uses a new `orderId`
  for every order.

The `theta + 1` target offset was first set aside here as harmless. The review showed it is not: it moves both
search boundaries and makes them depend on direction. With ideal odometry a turn from 0 to 90 starts searching for
tape at 89 degrees, and a turn from 180 to 90 starts at 93.

## 6. Confirming with data

Written before the log check. The log lines listed here have since been pulled (section 9): they answered the first
and third rows of the table (no interruption seen) and left the others open. Section 11 has the current plan.

A single `node_accuracy` sample per order cannot show whether the AGV was still converging, and its sensor offsets
may be stale (section 1). The data that would settle it is one timeline for a failing rotation, recorded past rest:

| On the timeline | Meaning |
|---|---|
| A `cancelOrder` or soft e-stop arrives before the firmware logs `Rotate action over` | Volley interrupted the rotation (section 2) |
| `Rotate action over` with the first-latched sensor already off centre | The firmware stop (section 3) |
| The AGV keeps turning after Volley logs `Order '...' has completed`, then finishes aligned | Early report only |
| Skew only after a strafe | Section 3 item 5 |
| AGV on the tape but `agvPosition.theta` off by degrees | Heading estimate, not a physical skew (section 8) |

Firmware log lines: `Rotate action over, target: X, now: Y` (`project.cpp:1101`), `base_State:AgvDriving:` toggles
(`:826`, `:834`), `API instantAction·OrderCancel: acting` (`api_dispatcher.cpp:425`) and
`New orders cannot be processed during operation` (`:128`). Volley log lines: `Order '...' has completed`,
`Canceled previously active order` (`idle_state.cpp:52`) and `Entered error state ... requesting Soft-EStop`
(`error_state.cpp:46`).

It also needs to be established whether the body is skewed to the map, to the local tape, or only in the reported
pose, by measuring against an independent reference good to well under 0.5 degrees.

## 7. How each claim was checked

| Claim | Checked by |
|---|---|
| Firmware behaviour in sections 1 and 3 | Read directly in the firmware source at the lines cited |
| Volley completion logic, tolerances, node accuracy limits | Read directly (`active_order.cpp`, `state.hpp`, `executing_order_state.cpp`, `magnetic_guide_sensor.hpp`) |
| Volley order assembly and segmenting, omitted deviation fields, pose reporting, sim behaviour | Reported by a sub-agent with file and line references, and confirmed independently by the review (section 8) |
| 30.6 mm/s creep speed, 35° slow region | Computed from the repository's `config/iconfig.yaml`; a deployed AGV's file may differ |
| Measured wheel speed dips below 30 mm/s; left/right pairing causes degrees of skew; stale flag occurs in practice | Not checked. Inference |
| Behaviour of the vdaAgent between the firmware and MQTT | Not examined; assumed to pass state through unchanged |

The Volley sim cannot reproduce this: its rotation snaps to the target and its sensor readings are fixed at zero.

## 8. Independent review

Codex (`gpt-6.2-astra`, reasoning `ultra`, session `01a26678-24f0-7963-8581-4e8445a29c8c`) reviewed this analysis
against both code bases on 2026-12-11. Its full report is `codex_review.md`. It agreed with the two gaps and that the
field cause is unconfirmed. Like this analysis, it read code only.

**Corrections it made, checked against the code and applied above:**

- `driving` stays true while either wheel is at or above 30 mm/s. The first draft said one stopped wheel clears it.
- "Finishes 220 ms after the second latch whatever the wheels are doing" was wrong. Both wheels are commanded to
  zero then; the test is weak, not absent.
- The 0.23 and 0.38 degree figures assume simultaneous readings, which the firmware does not require.
- The `theta + 1` offset matters (section 5), and the target is truncated to an integer.
- The stale flag does not have a "2 degrees short" signature.
- Setting the pose angle to the target on success would hide error.

**Findings it added, checked against the code:**

- Volley's Idle state sends `cancelOrder` when a later state shows `driving: true`, and its Error state sends a soft
  e-stop. Either stops a rotation that Volley completed early (section 2). This was the leading explanation until
  the log check (section 9).
- Volley's node accuracy yaw limit is unreachable, and the firmware's sensor offsets can be stale or zero.
- State is published every 2 s.
- `DealNodeRotate` has no error branch.

**Findings it added, not re-checked here:**

- A non-exiting fault (for example an offline magnetic sensor) can call `stop()` while the rotate action keeps
  running, and scanner obstacle zones are processed only while `RS_ARUNNING`, not during a rotation
  (`RS_AACTING`). Whether independent safety hardware covers this was outside the review. This should be confirmed
  before adding any automatic corrective motion.
- Pause and resume can re-enter a rotate action with its old progress and latch.
- Wheel setpoints are flushed on a 50 ms cycle, slower than the 20 ms navigation tick.

**Hypothesis it raised, marked as inference:** an older sketch (`investigations/hito_mag_sensors/README.md:145-177`)
puts the drive wheels about 908 mm from centre, against 876 mm in config. If that is the real rolling radius, the
encoder-integrated heading over-reads by about 3.6 percent, so a 90 degree turn would report about 93 degrees with
the AGV on the tape. It is a reason to measure the radius, not to change the config.

## 9. Log check and second review, 2026-12-11

Two days of garage proxy logs (2026-12-09 18:00Z to 2026-12-11 18:17Z) and the retained firmware logs on hito16 and
hito17 were checked. `log_check_guide.md` has the commands; the raw lines are in `logs/`.

A second Codex review (`gpt-6.2-astra`, reasoning `ultra`, session `01a2672d-9529-7313-aa56-37969dc17fc0`) then
audited that check against the raw lines. It ran out of credits twice and wrote no report. Its 21 saved findings are
in `codex_review2_progress.md`; the ones used below were spot-checked here against the raw lines and the arithmetic.
It did not get to ranking the explanations or revising the fixes, so sections 10 and 11 are this analysis's own.

**No rotation was interrupted.**

- The proxy completed 267 orders and logged no `Canceled previously active order`. One order ended on a rotation
  (a16, a half-turn); 13 others had a rotation merged into the start of a move.
- The firmware logged two rotations, both on hito16 and both from orders sent directly, not by the proxy. Each ran
  to `Rotate action over` by itself. `driving` was true for 10.9 s and 10.7 s of turning, then false for about
  0.15 s before the end, with no flicker.
- The `OrderCancel` lines in the hito16 log are seven route changes and one pause, plus some generic `cancel order`
  entries. None overlaps a rotation.

**The reported heading ends past the target, by an amount that grows with the turn.**

| Source | Turn | Target | Reported at rest | Indicated over commanded |
|---|---|---|---|---|
| Firmware, hito16, in place | 90°, decreasing from 180 | 90 | 87.897 | 92.10 / 90 = 1.023 |
| Firmware, hito16, after a move | About 90°, direction not in the excerpts | 180 | 181.827 | 1.020 if increasing, 0.980 if decreasing |
| Proxy, five merged half-turns | 180°, increasing | 90 | 93, 94, 93, 93, 94 | 1.017 to 1.022 |
| Proxy, three merged half-turns | 180°, increasing | −90 | −86, −87, −86 | 1.017 to 1.022 |

- Proxy headings are whole degrees in Volley's map frame, sampled at rest before the AGV drove off.
- Once the next move starts, the proxy shows exactly the requested heading. The firmware sets the pose angle from
  the path direction at a path start (`inav_mag_ds.cpp:1412` on `main`).
- An over-read of about 2 percent fits every row if the second firmware turn was increasing. A single exact scale is
  not established. Section 12 has a better fit: a constant overshoot plus a smaller over-read.
- The old sketch's wheel position (section 8) gives √(905² + 76.5²) / 876 = 1.037, which predicts 6.6 degrees on a
  half-turn. That is more than was seen, so that figure is not the answer even if a radius error is.
- These end-of-turn numbers cannot isolate a scale error. With scale k, a true starting error b and a true stopping
  error e, the reported error is k·e + (k − 1)·turn − k·b. Separating the three needs an independent measurement.

**Which firmware the logs came from.** Corrected in section 12 after reading hito16.

- hito16's running binary is v2.3.0, and the `v2.3.0` tag is `main` (`63f9c37`). Older hito16 logs and hito17 print
  `main`'s source line numbers for order acceptance and `driving` (123, 827, 835), which agrees.
- The two rotations the firmware logged ran on **development builds**, not on v2.3.0. Their line numbers (125, 828,
  836, and `setRotateAction` at 3546 then 3550) match no released version and are close to the
  `dpa/IL0713/stop-lookahead` branch. A binary named `v2.3.0+9eaad84` was on the AGV that morning. So those two
  rotations, and the tape-lost warning after the first, came from a build under test.
- Half-turns took about 20 s, at close to 10 degrees per second mid-turn. That did not fit the repository's config
  and does fit the deployed one (section 12).

**After the first firmware rotation.** The next order started 12.9 s later, and the firmware turned the body briefly
before moving off. On `main` a move that follows a rotate action always goes through path preparation
(`inav_mag_ds.cpp:930-935`), and preparation turns the body when the heading estimate is more than 2 degrees from the
path's heading (`:753-759`). The estimate was 2.1 degrees off, and `driving` pulsed for 0.43 s. That turn starts
looking for tape almost at once and ends on the tape sensors (`:1060-1125`), so on an aligned body it should end
immediately and on a skewed body it should pull the body back to the tape; its sensor tests were not traced in
detail. A tape-lost warning followed 25.4 s after the rotation ended, on the second edge. A link is possible and not
shown; the firmware logs neither the sensor readings nor the body's pose.

This preparation step may be why the ticket appeared only when orders began to **end** on a rotation (inference).
When a move follows, a path start resets the heading and the preparation turn finds the tape again. When the order
ends on the rotation, nothing follows, and both the wrong estimate and any real skew stay until the next order.

**Volley's node accuracy check and a real skew.** A body yaw of 3 degrees puts about 64 mm on each front/back sensor,
inside the 75 mm valid range, so it passes. About 4 degrees reads 86 mm and fails as an invalid reading, not as a yaw
error.

**Corrections to `log_check_guide.md` section 6.**

- Its "300 orders completed" is 267 order completions plus 33 map-request completions.
- Its heading parser missed one sample (a fifth reading for target 90, 94 degrees) because another AGV's log line
  interrupted the block.
- The tape-lost warning was 25 s after the first rotation ended; 39 s is from the rotation's start.
- The hito17 retention start of 15:47Z cannot be verified from the excerpts. The oldest hito16 log starts after the
  one proxy order that ended on a rotation, so the firmware's view of that order is gone.

## 10. Where it stands

Ranked by this analysis from the code, the logs, both reviews and the data in section 12.

| Rank | Explanation | For | Against, or not known |
|---|---|---|---|
| 1 | **The body coasts past the tape because the final rotation speed is 6 degrees per second.** About 0.8 degrees | Tape sensors read 0.80 degrees at rest after the one rotation-ending order, against 0.19 or less after 18 moves. The heading trace crosses the target at full creep speed. Deployed `turn_min_rate` is 6. The code stops on a threshold with no anticipation or check (section 3) | One sample. The sign convention of the sensor yaw was taken from the message definition, not verified on a vehicle |
| 2 | **The heading estimate over-reads rotation by about 1.4 percent.** 1.3 degrees per quarter-turn, 2.5 per half-turn | A constant 0.85 degrees plus 1.4 percent of the turn fits the firmware's 90 degree turn (2.10), the traced half-turn (3.36) and the proxy's rounded half-turns (3 to 4). The constant matches the sensor reading. The error vanishes when a path start resets the heading | A fit through two turn sizes, from different builds. Wheel geometry has not been measured |
| 3 | **Volley completes early and cancels the rotation.** | Every link is in the code (section 2) | Not seen in 267 orders. `driving` did not flicker, and at 6 degrees per second it would not. Becomes live if the creep speed is lowered to 2 |
| 4 | **Stale latch, left/right pairing after a strafe, pause and resume during a rotation.** | In the code (section 3 items 4 and 5, section 8) | Not tested by any data so far |

Explanations 1 and 2 add up. Someone looking at the reported heading sees 2 to 4 degrees; someone looking at the
floor sees under a degree. The ticket's "a few degrees off center" fits the first, and it is not known which its
reporter saw.

What this means for Volley:

- The AGV really is off the tape after an order that ends on a rotation, by more than the 0.5 degree goal and far
  less than Volley's checks can detect. The order in section 12 completed 0.1 s after the AGV stopped, with the
  heading 3.36 degrees out and the body 0.80 degrees out, and passed.
- The reported heading stays wrong until the next move. An estimate more than 2 degrees off also makes the firmware
  turn the body before that move (section 9).

## 11. Next steps

Steps 2 and 3 of the earlier list (deployed config, rosbag) are done for hito16; section 12 has the results.

1. **Ask the ticket's reporter what was observed.** A visibly skewed AGV, or the heading shown in a tool? Which AGV
   and node, how large a turn, and was it after a strafe?
2. **Confirm the overshoot with a controlled test on one AGV.** The full plan, with the commands, is in
   [garage_test_plan.md](garage_test_plan.md); it replaces the outline below. At a node with tape under all four
   sensors:
   - Drive in on a straight move so the heading has just been reset, and let the AGV rest.
   - Send rotation-only orders: 90 one way, back, 180 one way, back. Five rounds. Wait 3 s at rest after each.
   - Record `/agv/<id>/node_accuracy` and `/agv/<id>/report` in a rosbag. Each completed order gives the sensor yaw
     at the stop, and the report gives the heading at 10 Hz. `scripts/rosbag_read_topics.py` and
     `scripts/rosbag_yaw_trace.py` read them.
   - Measure the tape's position under the front and back of the chassis by hand at a few of the stops, to check the
     sensors. Half a degree is about 11 mm at each end of the 2454 mm baseline.

   | Result | Meaning |
   |---|---|
   | Sensor yaw about 0.8 degrees, same sign as the turn, both directions and both sizes | Overshoot from creep speed confirmed |
   | Reported heading error grows with the turn while the sensor yaw does not | Scale error confirmed; the slope is the calibration |
   | Sensor yaw near zero | The one sample was not representative. Only the estimate is wrong |
   | Larger or one-sided sensor yaw, or only after a strafe | Something else in section 3 (latch, sensor pair, bias) |

3. **Repeat the test with `turn_min_rate` lowered to 3 on that AGV.** If the sensor yaw drops under 0.5 degrees, that
   is a config-only mitigation. Change nothing else at the same time, and put the value back if the AGV is returned
   to service before a decision. Note the turn time.
4. **Read hito17's and the other AGVs' `iconfig.yaml`.** hito17 did not respond when this was written. The rotation
   settings may differ per vehicle.
5. **Raise the firmware items with Hito** (section 4): a stop that is checked against the sensors and corrected,
   the heading set from the tape after a checked stop, and the rotation odometry calibration.
6. **Harden Volley** (section 4, third group): give the node accuracy check a yaw limit that can trigger, at the
   level the ticket wants, and stop Idle cancelling on `driving: true` alone straight after a completion. The first
   is what the ticket literally asks for and would have flagged the order in section 12. It could be a separate
   ticket. Do it before lowering the creep speed to 2.

Before any firmware change that adds motion at the end of a rotation, the open safety question from section 8 needs
an answer: whether obstacle zones and stop requests act while the AGV is in a rotate action. Section 13 has the
answer as far as the software goes: the scanner zones do not act, and a stop request acts only in some cases. What
the safety circuit does by itself is still open.

## 12. Deployed config and rosbag, 2026-12-11

Read-only, from hito16 and the garage PC. Copies are in `deployed/hito16/` and `rosbag/`.

**hito16's firmware.** The running binary has the same checksum as the file named `GalaxyBattleShip_Qr-v2.3.0` on the
AGV. The repository's `v2.3.0` tag is `main` at `63f9c37`. Development builds had been swapped in and out earlier
that morning (section 9).

**hito16's config against the repository's `config/iconfig.yaml`.** Differences that matter here:

| Parameter | Repository | hito16 | Effect |
|---|---|---|---|
| `turn_min_rate` | 2 | 6 | Final rotation and tape-search speed, degrees per second. Wheel speed 91.7 mm/s, well above the 30 mm/s `driving` threshold |
| `turn_stop_region` | 35 | 20 (10 until 2026-12-09) | The slow region before the target, degrees |
| Magnetic sensor `tape_width` | 50 | 25 | |
| `visualization_interval_ms` | 1000 | 200 | Volley gets heading five times a second |

Wheel geometry (`auto_f_rho`, `auto_b_rho` 876), sensor baselines, `pre_stop_angle` 2, `allow_turn_incream` 25,
`only_use_fb_mgs` 0 and the sensor `gain: 0` are the same. `turn_min_rate` was already 6 in the AGV's backup config
from August. hito17's config was not read; its connection did not respond.

**The one order that ended on a rotation.** a16, order `e369c950…`, 2026-12-10 19:09Z, node 8, heading 90 to −90,
running v2.3.0. From `/agv/a16/report` (10 Hz) and `/agv/a16/node_accuracy` in
`/data/artifacts/ros/20261210T185450Z/central/1_central_2026_12_10-19_05_00.mcap`:

| Time (s after order accepted) | Reported heading | Note |
|---|---|---|
| 3.9 | 91.4 | Starts turning, about 10 degrees per second mid-turn |
| 22.8 | −90.65 | Crosses the target at 6 degrees per second |
| 23.2 | −88.23 | Still at 6 degrees per second |
| 23.5 | −87.23 | Slowing |
| 23.8 | −86.66 | `is_moving` false |
| 23.9 | −86.64 | Volley state `idle`. Node accuracy published: yaw **+0.80 degrees**, x 6.5 mm, y 12.5 mm, all valid |
| 79 | −86.64 | Unchanged for 55 s, until the next order |
| 79 to 82 | −86.6 to −89.3, then −90.0 | Next order, a move: the body turn before the move, then the heading reset |

- The reported heading ended 3.36 degrees past the target. The body, by the tape sensors, ended 0.80 degrees from
  the tape, in the turn's direction by the message's sign convention. A yaw of 0.80 degrees is 34 mm summed over the
  front and back sensors.
- For comparison, the other 18 node accuracy samples in the same ten minutes, all after moves on a16 and a17, have a
  yaw of 0.19 degrees or less, median 0.085.
- The AGV travelled about 1.6 degrees of reported heading after it stopped creeping. The firmware zeroes a wheel
  when its sensor is within 5 mm of centre, which is 0.23 degrees before the tape on the front/back pair, so an
  overshoot of the order of a degree is what a 6 degrees per second approach would give.
- Volley completed the order 0.1 s after the AGV stopped. Heading 3.36 degrees out is inside its 5 degree tolerance,
  and the node accuracy check passed.

**Splitting the heading error.** Two turns have a precise end heading: the firmware's 90 degree turn (2.10 past,
section 9) and this 180 degree turn (3.36 past). A line through them is 0.85 degrees plus 1.4 percent of the turn.
The constant is within 0.05 degrees of the sensor's 0.80. Read that way, the body overshoots by about 0.8 degrees
whatever the turn, and the estimate over-reads by about 1.4 percent. Limits: two points, one of them from a
development build; one sensor sample; the second firmware turn (1.83 past, direction unknown) is 0.3 degrees under
what the line predicts for a 90 degree turn.

**Limits.** One rotation-ending order exists in the window, so everything about the body rests on one sample. The
sensor offsets in `commonMessage` are held values (section 1); here they were inside the valid range and the AGV had
been at rest for under 0.1 s, so they were probably live, but that cannot be proved from the message.

## 13. Closer reading of the firmware, 2026-12-14

The firmware notes page was extended on 2026-12-14 with the rotation, stopping and heading code read end to end at
`63f9c37`: [08-navigation-control.html](../../investigations/hito_firmware/08-navigation-control.html), tabs "Motion
control" (sections "Rotation in place" and "Stopping") and "State estimation". This section lists only what is new
for this ticket or corrects an earlier section. Items marked *verified* are statements about the code whose lines I
re-read; items marked *inferred* are predictions about the vehicle that need a test. Nothing was run on a vehicle.

**Corrections to earlier sections.**

- **Section 1, the rotate target.** The target is the node's `theta` plus 1 degree, cut to a whole degree, whenever
  `theta` is above 0. The branch that subtracts 1 tests for a `theta` below 0, and `theta` is stored in [0, 360), so
  it never runs (`GalaxyBattleShip/project.cpp:1494-1506`). *Verified.* In Volley headings the firmware's targets are
  therefore 91 for heading 0, 181 for 90, 271 for 180, and exactly 0 for −90. The stop is decided by the tape, so
  the extra degree does not move the stop; it changes the size of the turn the firmware plans (89 or 91 degrees
  for a quarter-turn) and the direction of a half-turn (below).
- **Section 9, the turn before the next move.** Two thresholds, not one. An edge is prepared if the estimate is more
  than 5 degrees from what the edge needs, or the wheels must change between driving and strafing, or a rotate
  action has run since the last edge. Inside a preparation the body is turned only if the estimate is more than 2
  degrees off (`iNavMagDSII/inav_mag_ds.cpp:735-763`). *Verified.* After a rotate action the first test is always
  true, so the 2 degree test is the one that matters here, as section 9 said.
- **"No absolute heading" is too strong.** The floor tag reader reports an angle in whole degrees. The firmware sets
  the heading from it at a relocation (`project.cpp:1136-1143`) and, while driving, accepts a tag only if that
  angle is within 3 degrees of the stored heading (`inav_mag_ds.cpp:1951`). *Verified.* It is not used during or
  after a rotate action. Its accuracy is unknown, and whole degrees is too coarse for the 0.5 degree goal.

**New findings that bear on the ticket.**

1. **A rotate action that follows another, with no move between, runs its whole angle at the creep rate**
   (*code verified, effect inferred*). The profile keeps a flag, "slowing has started"
   (`m_is_triger_turn_reduce`). It is set near the end of any turn larger than `turn_stop_region` and cleared in one
   place only, the preparation of an edge (`inav_mag_ds.cpp:750`). A rotate action does not clear it. With the flag
   set, the rate never rises above `turn_min_rate` (`:860-880`).
   - On hito16 that predicts 15 s for a quarter-turn and 30 s for a half-turn, against 10.6 s and 19.6 s after a
     move. With the repository's 2 degrees per second it would be 45 s and 90 s.
   - It does not change where the body stops: the approach to the tape is at the creep rate either way.
   - It matters for Volley's timeouts, and for the creep-rate decision: lowering `turn_min_rate` makes every such
     turn slower in proportion.
   - Block C of the test plan (four quarter-turns with no drive between) tests it: the second to fourth turns should
     take about 15 s each.
2. **The direction of a half-turn follows from the code** (*verified; the knife edge is inferred*). The body takes
   the shorter way by the sign of stored heading minus target, wrapped into [−180, 180), and turns clockwise when
   that is above 0 (`inav_mag_ds.cpp:2969-2971`).
   - Volley heading −90 to 90: the target is 181, the difference is +179, the turn is clockwise and planned as 179
     degrees. This is robust.
   - Volley heading 90 to −90: the target is exactly 0 and the difference is exactly ±180. It wraps to −180, so the
     turn is counter-clockwise, as in the 2026-12-10 recording. If the stored heading were any amount below 180 the
     turn would be clockwise.
   - So the two half-turns in the test plan should go opposite ways, which is what the plan needs.
3. **What a stop does during a rotate action** (*code verified, motion inferred*). This answers the software half of
   section 8's safety question.

   | What arrives | Effect on a rotate action |
   |---|---|
   | Scanner stop, slow or protection zone | None. The zones are evaluated only in run status `RS_ARUNNING`; a rotate action is `RS_AACTING` (`project.cpp:2914-2941`) |
   | Pause, e-stop button, bumper, software e-stop | The application leaves its running state and puts navigation in path mode with no path (`project.cpp:2386`). Both wheels get a zero speed command from the next tick, with no ramp (`inav_mag_ds.cpp:3259-3266`) |
   | Drive fault, tape sensor offline, scanner fault | `stop(-1)` is called every pass, but the rotation reads the stop state only while its rate is rising to or holding the maximum (`:885-905`). Once slowing has started, or in the last `turn_stop_region` degrees, the rotation carries on to the tape |
   | `cancelOrder` | The task is deleted and the path removed: zero command, body left where it is (section 2) |

   A resumed rotate action continues with its old progress and its old rate, and whatever the body coasted while
   paused is not in the heading. What the safety circuit does by itself, whatever the program commands, is not in
   this code.
4. **A stop model with one unknown** (*inferred*). The stop is commanded when a sensor first reads within 5 mm of
   the tape centre, which is 0.23 degrees before the tape on the front and back pair, and the body is still at the
   creep rate. If the 0.80 degrees past the tape of section 12 is that rate times a fixed delay, the delay is
   (0.80 + 0.23) / 6 = 0.17 s. Known parts of it: the sensor's median filter (20 to 30 ms) and the wait for the
   50 ms command timer; the rest would be the drive. The same delay predicts:

   | `turn_min_rate` | Predicted stop past the tape |
   |---|---|
   | 6 | 0.80° (the one sample the delay is fitted to) |
   | 3 | 0.29° |
   | 2 | 0.11° |

   One sample, and the model ignores that the two wheels stop at different moments. It gives Block E of the test
   plan a number to compare with.
5. **A candidate cause for the 1.4 percent** (*inferred*). During a rotation both wheels are steered to −85
   degrees, not −90 (`manual_tau`). That is the tangent for wheels at (905, 76.5) and (−905, −76.5) mm, the
   positions on Hito's wheel drawing, whose distance from the centre is 908 mm. The heading integration divides
   wheel travel by the config's 876 mm (`auto_f_rho`, `auto_b_rho`). If the drawing is right the estimate
   over-reads by 908 / 876 − 1 = 3.7 percent. The field fit is 1.4 percent, so the two do not agree, but the sign
   is right and `rho` is the first value to check with Hito.
6. **The pre-turn's tape test is one-sided** (*verified*). A rotate action stops a wheel when its sensor reads
   within 5 mm of centre. The turn before an edge stops a wheel when the reading has reached or passed −5 mm or
   +5 mm, depending on the turn direction (`inav_mag_ds.cpp:1137-1178`). So a turn-back that starts with the sensor
   already past the centre stops that wheel at once. This is the turn that follows a rotation whose estimate ended
   more than 2 degrees off: how far it moves the body depends on the sensor signs, which were not checked on a
   vehicle.
7. **The heading left by a rotation lasts until the next edge or a relocation** (*verified*). Nothing else writes
   it. Whether a relocation runs between orders was not traced; the hito16 log shows three orders in a row with
   none.

**What this changes.**

- The ranking in section 10 stands. Finding 4 supports explanation 1 with a number to test; finding 5 gives
  explanation 2 a possible cause.
- The firmware fix asked for in section 4 (check the stop against the sensors and correct it) should also cover:
  resetting the profile's flag and rate at the start of a rotate action, a failure result when the tape is not
  found, and the stop requests that a rotation ignores.
- For the creep-rate mitigation, findings 1 and 4 pull against each other: 3 degrees per second should bring the
  stop under 0.5 degrees, and it makes a rotation that follows another take 30 s per quarter-turn.

## Files

- `../../investigations/hito_firmware/08-navigation-control.html`: the firmware notes page section 13 draws on.
- `garage_test_plan.md`: the plan for the controlled rotation test on comb (2026-12-14), with the reasoning, the
  moves, and the commands for recording and collecting the data.
- `scripts/rosbag_rotation_table.py`, `scripts/mqtt_tap_table.py`: the two scripts the plan uses to turn the
  recordings into one row per rotation.
- `log_check_guide.md`: how to pull and read the proxy and firmware logs, and what the 2026-12-11 check found.
  Section 9 above corrects four details in it.
- `scripts/`: the two parsers the guide uses.
- `logs/`: the raw lines the log check used (firmware excerpts from hito16 and hito17, and the proxy's lines).
- `deployed/hito16/`: hito16's `iconfig.yaml` (and its August backup), `INavMagDSII.xml`, `Magsensor.xml`,
  `TongYiSteerWheel.xml`, and `version_info.txt` with the binaries' checksums.
- `rosbag/`: the node accuracy samples and a16's heading trace extracted from the rosbag. The rosbag itself was not
  kept.
- `scripts/rosbag_read_topics.py`, `scripts/rosbag_yaw_trace.py`: the two readers. They need ROS 2 and the Volley
  workspace; they were run inside the `volley:user-develop-local` image with the workspace mounted.
- `review2_prompt.md`: the brief for the second review.
- `codex_review2_progress.md`: the 21 findings the second review saved. There is no second report.

- `codex_review.md`: the reviewer's full report.
- `codex_review_progress.md`: the checkpoints the reviewer saved while working; the report covers the same ground.
- `review_prompt.md`, `review_resume_prompt.md`: the briefs given to the reviewer.
