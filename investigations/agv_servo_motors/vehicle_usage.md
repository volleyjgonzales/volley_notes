# How the Hito uses the two motors

Source: a read-only study of the Hito firmware repo (`/home/jon-gonzales/repos/hito/hito-galaxybattleship-firmware`)
by the "agv firmware" Claude session, 2026-12-08. Paths below are relative to that repo. Config values come from
the repo's `config/iconfig.yaml`, and **the file on a vehicle can differ**. Numbers marked *derived* are arithmetic
on those values, which I checked.

## Summary

| | TY130SV-30030BA | TY60SV-04030BB |
|---|---|---|
| Role | **Traction** ("run" motor) | **Steering** ("turn" motor) |
| Count | 2: front and back steer-drive wheel | 2: front and back steer-drive wheel |
| CANopen node IDs (`can1`) | front 3, back 5 | front 4, back 6 |
| CiA 402 mode | 3: profile velocity | 1: profile position |
| Command unit | mm/s → 0.1 motor rpm | degrees → encoder counts |
| Gear ratio | 32 : 1 | 315 : 1 |
| Output | 200 mm diameter wheel | wheel steering angle |
| Encoder use | incremental, used for odometry only (speed comes from the drive) | absolute multi-turn, the steering angle is read directly with no homing |
| Configured rated current | `m_Rated_Current_r: 72` | `m_Rated_Current_t: 11` |

The code never names a motor model. The match to the nameplates rests on those rated-current values (72 A and
10.5 A on the plates) and on the gear ratios making sense for each role.

The wheel units are `TongYiSteerWheelII` objects "front" and "back" (`GalaxyBattleShip/hardware_ptr.cpp:74-75`).
Each has a run motor and a turn motor (`iElement/motor_driver/tongyi_steer_wheel.h:115-116`). The lift and turntable are a
separate `MixLiftUnit` built on Kinco motors (`GalaxyBattleShip/MixLiftUnit.h:21-39`), not these Tongyi motors.

## Kinematics (*derived*)

**Traction**: 32:1, a 200 mm wheel and 65536 counts/rev (`iconfig.yaml:310-312`).
- Wheel circumference: π × 200 = 628.3 mm, so 1 m/s = 95.5 wheel rpm = **3056 motor rpm**.
- Rated 3000 rpm therefore corresponds to **0.982 m/s**.
- Odometry resolution: 628.3 / (32 × 65536) ≈ 0.0003 mm per count.
- Rated torque at the wheel: 9.55 × 32 ≈ 306 N·m, about **3.1 kN of thrust** per wheel. Peak is about 19 × 32 ≈ 608 N·m,
  about 6.1 kN. Both are before gearbox losses.

**Steering**: 315:1 and 65536 counts/rev (`iconfig.yaml:314-315`).
- 315 × 65536 / 360 = **57,344 counts per degree** at the wheel.
- The ±120° clamp (`iconfig.yaml:317-318`, `tongyi_steer_wheel.cpp:34-37`) is ±105 motor turns. That's why a multi-turn absolute encoder
  is needed: a single-turn encoder would lose the angle at power-up.
- Profile velocity 3000 rpm gives 9.5 wheel rpm, which is **57 °/s** at the wheel.
- Rated torque at the steering axis: 1.27 × 315 ≈ 400 N·m.

The wheels sit 876 mm ahead of and behind the body centre (`iconfig.yaml:423-426`).

## CAN interface

All frames are in `iElement/src/tongyi_steer_wheel.cpp`.

| COB-ID | Direction | Content | Lines |
|---|---|---|---|
| 0x200 + id | to drive | controlword + mode | 268-281 |
| 0x300 + id | to drive | target position + target velocity | 283-301 |
| 0x400 + id | to drive | profile velocity | 303-316 |
| 0x180 + id | from drive | actual position + actual velocity | 82-85, 206-224 |
| 0x280 + id | from drive | statusword + error code | 86-89, 180-204 |
| 0x480 + id | from drive | actual current (0x6078) | 93-97, 235-252 |
| 0x700 + id | from drive | NMT state, node-guard RTR | 100-102, 343-350 |

- Commands go out every 50 ms (`GalaxyBattleShip/project.cpp:565-570`). Controlword 0x3F is re-sent each cycle to latch the
  steering target.
- The firmware never writes PDO mappings, so the mapping lives in the drives' own parameters.
- The bit rate wasn't found.

## Limits in firmware versus the ratings

| Limit | Firmware | Against the motor |
|---|---|---|
| Travel speed | 1000 mm/s empty, 800 loaded; strafe 400 / 200 (`iconfig.yaml:412-413, 420-421`) | 1000 mm/s is 3056 rpm, **≈2 % over the 3000 rpm rating**. The catalog curve runs to about 3100 rpm at 48 V, so this is on the knee: continuous torque there is roughly 70 % of rated, and peak torque has collapsed to about the same (from the digitized curve, approximate). A wheel can be commanded faster than the travel speed while it corrects. |
| Per-wheel speed clamp | `max_speed: 500` is loaded but **never used** (`tongyi_steer_wheel.cpp:612`) | The driver doesn't clamp speed |
| Steering angle | ±120° | n/a |
| Steering speed | profile velocity 3000 rpm (`iconfig.yaml:319`) | equal to the rating |
| Acceleration | navigation ramps the command (`run_speed_acc: 0.2`, `run_speed_dec: 0.12`) | The drive's 0x6083/0x6084 are never written, so the drive's own defaults also apply |
| Current / torque | **none set by firmware**. The rated-current values are loaded and never used, and the loader stores both into the traction variable (`tongyi_steer_wheel.cpp:624-625`, a bug) | Peak current protection is whatever the drive is configured for |

## Holding without brakes

- The Tongyi driver has no brake control. The only brake code is in the Phoenix wheel driver, which isn't used.
- At standstill, navigation commands speed 0 with the drive still enabled (`iNavMagDSII/inav_mag_ds.cpp:2781-2782,
  3262-3263`). **The vehicle is held only by the traction servo's zero-speed loop.**
- The firmware never disables the drives: the disable branches are commented out (`tongyi_steer_wheel.cpp:379-382, 393-396`).
- E-stop wiring, safe torque off, and any mechanical parking device are outside the code. Check the electrical
  schematic for what happens to the hold on an e-stop or a drive fault.

## Faults

- Motor warnings: offline, warn, unready (`iPlat/device/motor_driver.h:13-18`).
- Offline means no frame for 3000 ms (`offline_time`) or NMT state 0x7F/0xFF. It raises VDA5050 "Drive offline" (FATAL), then sends NMT
  start (`project.cpp:3045-3073`).
- A drive fault is statusword bit 3. Reset writes controlword 0x86, then 0x06 (`tongyi_steer_wheel.cpp:488-516`).
- Drive error codes from the 0x280 frame only go to the HMI. The firmware has no table of their meanings.

## Discrepancies to check on a vehicle

- **Encoder resolution:** the firmware uses 65,536 counts/rev for both axes. Tongyi's drawings give a 2500 PPR incremental
  encoder on the 130 (10,000 counts/rev in quadrature) and a 17-bit absolute encoder on the 60 (131,072 counts/rev). Steering
  works on the vehicle, so the drives must be rescaling position to 65,536 user units. Check the drive parameters,
  because odometry and the 57,344 counts/° steering factor both depend on it.
- **Steering encoder battery:** the 60's multi-turn count is kept on a backup battery (encoder pins VB±). With no homing
  in firmware, a flat battery means a wrong steering angle at power-up.

- **CAN node clash:** the repo config also puts the lift on `can1` nodes 5 and 6 (`iconfig.yaml:362-364`), the same as the back
  wheel. Read the vehicle's own `iconfig.yaml`.
- **Drive model:** the firmware calls the drives "TongYi", but `investigations/hito_mag_sensors/README.md` (from the BOM)
  lists FD124S ×2 and FD164S ×2, which look like Kinco FD-series part names (my recognition, not verified). Possibly those are the lift and turntable drives (MixLiftUnit
  is Kinco-based). Check the cabinet.
