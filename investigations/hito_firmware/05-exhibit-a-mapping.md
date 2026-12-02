# 05. Exhibit A mapped to the code

Exhibit A of the source code agreement is the software issue list (`CN&EN停车场功能需求20261109_V1.1.xlsx` in
Drive). This table maps its items to what v2.2.5 does. It covers the items where the code was read; items not listed
were not examined. V2.2.6 changes items 1.1 to 1.4; see [What V2.2.6 changes](#what-v226-changes).

"Hito says" is Hito's answer in the list. "Our test" is the Volley remark of 2026-11-09, made against v2.x on the
vehicle. Markers (`[v]`, `[i]`, unmarked) are explained in [README.md](README.md).

| Item | Requirement | Hito says | Our test | What v2.2.5 does | Where |
|---|---|---|---|---|---|
| 1.1 | Single-node order at the current node rotates to its theta | Can be implemented | | A single-node update is accepted, but node theta is never used. Changed in V2.2.6. | `iPlat/src/api_dispatcher.cpp:162-177, 733` |
| 1.2 | Rotate to the final node's theta | Already implemented | Not implemented | `has_theta` forced to `false` in new and update paths `[v]`. Changed in V2.2.6. | `api_dispatcher.cpp:733, 965` |
| 1.3 | `driving` true whenever commanded wheel speed is non-zero | Can be implemented | | True only above 30 mm/s linear; false while rotating `[v]`. Changed in V2.2.6. | `iPlat/src/api_client.cpp:45-46` |
| 1.4 | `driving` false at zero commanded speed | Can be implemented | | Follows from 1.3. Changed in V2.2.6. | same |
| 2.5 | Instant action FINISHED only after it has taken effect | Already implemented | Not implemented | FINISHED set synchronously in the handler; RUNNING never used `[v]` | `api_dispatcher.cpp:218-229, 588-596` |
| 2.6 | `stopPause` FINISHED after returning to auto-run | Will update | | FINISHED on receipt | `api_dispatcher.cpp:232-239` |
| 3.1 | On cancel, stop at the next node if it can | Difficult | | Path is truncated after the current or next edge | `api_dispatcher.cpp:428-470` |
| 3.3 | Stop at the last released node when the next edge is unreleased | Already implemented | Overshoots on straight continuations | "Undecided" case sets the end speed to the next edge's `max_speed` `[v]` | `iNavMagDSII/inav_mag_ds.cpp:488, 1550` |
| 3.5 | Time-based off-tape check only while commanded speed is non-zero | Already implemented | Fires while paused | No speed condition; fires after 200 ticks `[v]` | `inav_mag_ds.cpp:2332-2362` |
| 3.6 | Stop within 10 mm of the node, no overshoot | Already implemented | Overshoots on cancel and short final edges | No overshoot correction; braking per edge | `inav_mag_ds.cpp:2208-2262, 1446` |
| 3.7 | Rotation within ±1.5°, overshoot under 0.5° | Needs hardware | Software | Stops on the tape sensor reading; no correction after overshoot | `inav_mag_ds.cpp:1065-1178` |
| 4.1 | Visualization rate from `iconfig.yaml` | No such parameter | | Hardcoded, about 1 s `[v]` | `api_client.cpp:475` |
| 4.2 | CommonMessage rate from `iconfig.yaml` | No such parameter | | Hardcoded, with Visualization `[v]` | `api_client.cpp:480-485` |
| 5.1, 5.13 | RFID signal strength and reading in CommonMessage | Can be added | | CommonMessage has only the four tape offsets | `api_client.cpp:281-293` |
| 5.4 | All HMI error codes in `State.errors` | Will supplement | | About 15 hand-written errors; warning codes not mapped | `iPlat/src/iwarn.cpp`, `project.cpp:3659-3702` |
| 5.5 | `errorType` from a defined enumeration | Can be implemented | | Free-form English message strings | `api_dispatcher.cpp:613-657` |
| 5.8 | `errorDescription` on every error | Will add | | Never set `[v]` | (no call sites) |
| 5.10 | x, y, theta at an agreed rate | Already implemented | About 1 Hz / every 2 s | Hardcoded 1 s and 2 s `[v]` | `api_client.cpp:475-477` |
| 5.11 | x, y, theta from a state estimate | Already implemented | Not implemented | Interpolated along the map edge from wheel distance `[v]` | `inav_mag_ds.cpp:2277-2329` |
| 5.12 | Theta from a state estimate | Already implemented | Not implemented | Edge direction while driving; encoder integration while rotating | `inav_mag_ds.cpp:947-956, 1027-1044` |
| 5.14 | Velocity vx, vy, omega | Already implemented | vx only | Commanded `vx`; `vy` and `omega` hardcoded 0 `[v]` | `api_client.cpp:271-277` |
| 5.15 | Current laser field in CommonMessage | Can be added | | Not sent | `api_client.cpp:281-293` |
| 7.7 | Brake early enough for any final-edge length | Needs hardware | Software | Remaining distance is the current edge only `[v]` | `inav_mag_ds.cpp:1446, 1511-1533` |
| 7.8 | Braking distance across consecutive edges | Single edge only | | Confirmed: single edge | same |
| 7.9 | Start braking on an earlier edge when needed | Duplicate | | Not possible with the current structure | same |

## What this means for the disputed classifications

- **7.7 to 7.9 are software.** The limitation is in `calc_run_speed`: it has one edge's remaining length to work
  with. Fixing it means carrying a remaining-distance-to-stop across edges that continue in the same mode. No drive
  or brake change is involved.
- **3.3 and 3.6 share a cause with 7.7.** The end-of-edge logic decides stop, pass or undecided from the next edge
  only, and inside the last `run_stop_region` it no longer re-checks.
- **3.7 is at least partly software.** The rotation has no correction step after overshoot and stops each wheel on a
  one-sided tape reading. Whether ±1.5° is reachable with the existing sensors was not analysed here.
- **1.2 is a one-line switch plus an unreachable code path.** `has_theta` is forced off, and the rotate-to-angle
  routine (`runToAimAngle`, `inav_mag_ds.cpp:3010-3240`) already exists. V2.2.6 made that switch.

## What V2.2.6 changes

V2.2.6 is Hito's update of 2026-12-02 (their tags `R_wll0040` and `R_wll0046`), on our `main` as merge `6bba6ff`.
It touches items 1.1 to 1.4 and nothing else in the table above. Read on 2026-12-01; line numbers in this section
are at `6bba6ff`. It has not been run on a vehicle.

| Item | V2.2.5 | V2.2.6 | Where |
|---|---|---|---|
| 1.1 | Node theta never used | An order with no edges is flagged as a current-node task and takes the "origin task" branch, which rotates to the node's theta whenever the order gives one `[v]` | `iPlat/src/iproject.cpp:47-51`; `GalaxyBattleShip/project.cpp:1483-1518` |
| 1.2 | `has_theta` forced to `false` | `has_theta` is set from the order again. At the end node of any edge whose theta is more than 1° from the vehicle's heading, the vehicle is forced to stop and rotate `[v]` | `iPlat/src/api_dispatcher.cpp:732, 964`; `project.cpp:1329-1352, 1461` |
| 1.3 | True above 30 mm/s commanded linear speed | True when either wheel's measured rolling speed is 30 mm/s or more, checked every 50 ms `[v]` | `project.cpp:813-838, 2097`; `iPlat/src/api_client.cpp:45` |
| 1.4 | Follows from 1.3 | False when both measured wheel speeds are below 30 mm/s `[v]` | same |

**What to check when testing it:**

- **1.2 applies to every node, not only the last.** A theta on an intermediate node that differs from the vehicle's
  heading by more than 1° forces a stop and a rotation there. What the fleet manager sends on intermediate nodes
  decides whether this shows.
- **1.3 and 1.4 still do not match the requirement's wording.** The requirement is about commanded speed being
  non-zero. The code uses measured speed with a 30 mm/s threshold, so `driving` is false below 30 mm/s and while a
  wheel only steers.
- **`driving` may flicker at the end of a rotation** `[i]`. At the sample config's minimum turn rate of 2°/s the
  wheels roll at $876 \times 2 \times \pi / 180 = 30.6$ mm/s, just above the threshold.
- **The rotation target is offset by 1°.** The target is theta + 1 when a theta is positive, theta − 1 when it is
  negative, and theta when it is zero (`project.cpp:1336-1347`, `:1496-1507`) `[v]`. In the edge branch the sign is
  taken from the order's first node, not from the node being rotated to. The purpose was not determined. It matters
  for item 3.7 (±1.5°).
- **`DealNodeRotate` has no return value for two action states**, `ACT_CAN_DO_NEXT` and `ACT_ERROR`
  (`project.cpp:1085-1117`); the compiler warns about it. The navigation code sets only new, processing and over
  (`iNavMagDSII/inav_mag_ds.cpp:2514, 2941, 2962`), so that path is not reached today `[i]`.
- **`runToAimAngle` is now live.** It was unreachable in V2.2.5 and was not reviewed in detail.
- **The code comment gives the threshold as mm/min.** The value compared is in mm/s
  (`iElement/src/tongyi_steer_wheel.cpp`, `getRtSpeedAngle`).

## Not covered here

Items 2.1 to 2.4 (MQTT retained flags, Last Will, connection state) are implemented in `vdaAgent`, whose source we
do not have.
