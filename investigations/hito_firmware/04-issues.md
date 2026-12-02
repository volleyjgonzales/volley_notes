# 04. Issues, quirks and risks

Ranked within each group, most serious first. Markers (`[v]`, `[i]`, unmarked) are explained in
[README.md](README.md).

**The safety items describe what the code does.** Whether each one is a hazard depends on the safety circuit, the
I/O microcontroller firmware and the drive settings, none of which are in this repository. Each item says what has
to be checked on a vehicle.

## Safety

### 1. The I/O board is never reported offline

`Ex5510RtMcu::isAlive()` computes the time since the last frame, then returns `true` unconditionally under a
`/*testing*/` comment (`iElement/src/mcu.cpp:1387-1392`). `[v]` `Project::mcu_detect()` relies on it
(`GalaxyBattleShip/project.cpp:3272`). `[v]` The `offline_time: 500` setting has no effect.

The e-stop, bumper, laser-zone and lift-limit inputs all arrive through this board over `/dev/ttyS0`. If the link
stops, the inputs keep their last values and no warning is raised.

**Check on a vehicle:** unplug or stall the MCU serial link while stationary and see whether anything stops or
alarms.

### 2. The touchscreen server accepts commands from the network

A Modbus-TCP server binds `0.0.0.0:8000` with no authentication (`GalaxyBattleShip/hmi_kinco.cpp:308`). `[v]` Its
write handlers include `[v]`:

| Line | Register | Effect |
|---|---|---|
| `:478` | `SOFT_REBOOT` | `system("reboot")` |
| `:491` | `BTN_MANUAL_AUTO` | Switches manual / automatic mode |
| `:495` | `BTN_LASER_DISABLE` | Sets `LaserEnable_ = false` (see item 4) |
| `:500` | `BTN_ESTOP_Disable` | Toggles the e-stop mask flag (see item 6) |

The audit also reports handlers that rewrite `/etc/network/interfaces.d/enp1s0` (`hmi_kinco.cpp:675`,
`GalaxyBattleShip/ip_addr.cpp:66`) and the fleet-manager address in `/root/vdaAgent/config.yaml`
(`project.cpp:80, 430`), and a request parser that trusts a byte count from the request
(`iPlat/src/imodbus.cpp:197`).

AGV 16 was listening on TCP 8000 on all interfaces on 2026-11-12.

### 3. A TCP port accepts drive commands

`JoystickTcp` binds port 8003 on all interfaces and turns each 4-byte frame into a manual-control event
(`iElement/src/app_joystick.cpp:37, 89-94`). `[v]` It is instantiated (`GalaxyBattleShip/hardware_ptr.cpp:86`).
`[v]` There is no authentication. The single-client guard never engages: `m_connected` is declared `false` and only
ever assigned `false` (`:26, 82`). `[v]`

**Not checked:** whether the commands act outside manual mode. Mode can be switched through port 8000 (item 2).

AGV 16 was listening on TCP 8003 on 2026-11-12.

### 4. The laser scanners can be masked in software, three ways

- **Touchscreen button.** With `LaserEnable_ == false`, the combined laser state has `err`, `prot`, `warn1` and
  `warn2` forced to false (`project.cpp:2819-2826`). `[v]` The audit reports it is re-enabled only when the next path
  segment starts (`:1282`).
- **Run state.** Laser handling is skipped whenever the mode state is not `RS_ARUNNING` (`project.cpp:2883-2890`).
  `[v]` Manual driving therefore has no laser handling in this program.
- **Map data.** A laser group of `-1` sets `m_enable = false` (slow / stop zone ignored); `-2` sets
  `m_enablePort = false`, which also clears the protective zone (`iElement/src/hinson_safe_laser.cpp:45-54, 83-88`,
  tagged `R_wll0032`). `[v]` The mask persists until a later edge sets a group from 1 to 16.

A comment at `project.cpp:2881` reads, translated: "moved 2023-06-13; the laser protective zone is masked, because
the laser is not a safety laser". `[v]`

The audit also reports that a protective-zone trip is now a WARNING that does not leave automatic running, with the
stop left to the dynamic speed logic, and that the lasers' error inputs are disabled in the sample config.

**Check on a vehicle:** whether the scanners' protective outputs are also wired to a hardware stop, independent of
this program.

### 5. `OneKeyCtrl` accepts power commands over UDP

`OneKeyCtrl` is instantiated at start (`project.cpp:3614`). `[v]` Every `Cycle` ms (2000) it sends a UDP request to
`OneKeyCtrl.Server` on port 8009, and it accepts responses on UDP 8009 (`GalaxyBattleShip/OneKeyCtrl.cpp:37-95`).
`[v]` A response with command 1, 2 or 3 becomes an `I_POWERCTRL_SIG` event: 1 moves the state machine to
`sleep_state`, 2 sets `ready_to_wake = true`, 3 sets it false (`project.cpp:1956-2011`). `[v]`

`ready_to_wake` gates the CAN flush to the wheel drives (`project.cpp:563`). The response's source address is not
checked. `[i]`

The configured server, `192.168.11.221`, is not on our network, so the vehicle sends a packet into the void every
2 seconds. (One agent reported this module as unused; that was wrong.)

### 6. The e-stop mask output

In manual modes, when the mask flag is set, `EStopDisableOpt` switches on the digital output `Estop_Disable_Out`,
DO4 (`project.cpp:3834-3853`, tagged `R_wll0017`). `[v]` The flag is set from the touchscreen, including over the
network (item 2).

**Check on a vehicle:** what DO4 bypasses in the safety circuit, and what state it takes if the program dies while
it is on.

### 7. Nothing stops the drives when the program dies

- The handler for `SIGSEGV`, `SIGTERM` and the other fatal signals logs a backtrace and calls `exit()`
  (`iPlat/src/iplat.cpp:79-102`). `[v]` It sends no stop.
- The audit found no heartbeat from this program to the MCU, and only node-guard request frames to the drives, with
  no guard or life time configured from the code (`iElement/src/tongyi_steer_wheel.cpp:343`).
- The speed command is re-sent from RefreshThread every 50 ms from stored values. If EventThread hangs while
  RefreshThread keeps running, the last speed keeps being sent. `[i]`
- The handler calls spdlog, `backtrace_symbols` and `exit()`, none of which are safe in a signal handler, so a crash
  can leave the process hung instead of dead. `[i]`

**Check on a vehicle:** kill `main` while the vehicle is moving slowly in a clear area and measure whether and when
the drives stop.

### 8. The bumper input may fail open

The bumper needs 200 ms of continuous contact, and any bounce restarts the timer
(`iElement/src/delay_button.cpp:285-327`). Its input is not inverted by `DI_Reverse`, so a broken wire would read as
"not pressed". Suspected, not verified.

## Correctness

### 9. Out-of-bounds read at the start of every edge

`getMainPathForkAttr` evaluates `ForkDir[p->path_id % 2]` (`iNavMagDSII/inav_mag_ds.cpp:494`), and `path_id` is
initialized to −1 and never assigned another value (`iPlat/api/api_data.h:179, 273`). `[v]` The index is −1.

### 10. Inputs that would crash the process `[i]`

- An unknown instant-action type: `instant_action_func_[type](...)` default-constructs an empty `std::function` and
  calls it (`iPlat/src/api_dispatcher.cpp:595`).
- The node actions `pick`, `drop`, `carTurnsShelfStays` and `refindOrigin`: accepted by the API but with no handler,
  same mechanism (`project.cpp:1038`).
- An order with no nodes: `request->nodes().at(0)` (`api_dispatcher.cpp:102`).
- A non-numeric `tagId` in the map: unchecked `stoi` (`iPlat/src/itask.cpp:251`, `project.cpp:1733, 2117`).
- A non-numeric laser group in a map edge: unchecked `stoi` (`project.cpp:3358`).

### 11. Order handling reports success on failure

Every `Order` and `InstantActions` outcome returns `success = true`. `[v]` An `orderUpdateId` that skips a number is
ignored with no error at all (`api_dispatcher.cpp:893`). `[v]` One rejection returns the wrong message text
(`:152` vs `:154`).

### 12. Shared state without locking

- gRPC threads write `errors_`, `actions_state_`, `nodes_` and `path__` without the mutex that the State builder
  takes (`api_dispatcher.cpp:615-664, 874-875, 1203-1206`; reader at `iPlat/src/api_client.cpp:57-205`).
- `RefreshInterface::readyToRefresh` unlocks a `std::mutex` that another thread locked with `try_lock`
  (`iPlat/src/irefresh.cpp:50-63`). `[v]` That is undefined behaviour.
- Safety flags such as `LaserEnable_` and `EStop_Disable` are plain `bool`s shared across threads
  (`GalaxyBattleShip/hardware_ptr.h:115, 118`).
- Wheel targets are written every 20 ms on EventThread and read every 50 ms on RefreshThread.

The README change log acknowledges earlier crashes of this kind (B0021, B0002, R_wll0033, B_wll0006).

### 13. Pre-rotation stop check tests one wheel twice

`ns_math::is_equal(steer_rt_pos_dev[0], 2) && ns_math::is_equal(steer_rt_pos_dev[0], 2)`
(`inav_mag_ds.cpp:963-964`). `[v]` The second operand was presumably meant to be index 1.

### 14. Relocation can use a stale tag

Relocation takes the last RFID tag id even when no new read has arrived, and sets `init_position_info_over = true`
whatever the lookup returns (`project.cpp:1102-1118`, `GalaxyBattleShip/hinson_rfid.cpp:173-183`). If the tag is not
in the map, the pose is (0, 0) with `positionInitialized = true`.

### 15. Control tokens provide no control

One constant token is returned to any caller of `TakeControl` and logged in clear
(`iPlat/api/api_data.h:330`, `api_dispatcher.cpp:59`). `RenewControl` checks the client id only. `AuthTimer`, which
would release control after 15 s without a heartbeat, is defined but never instantiated
(`iPlat/api/api_auth.h:130`). `[v]` The server is bound to localhost, which limits the exposure.

### 16. `assert` with side effects

About 28 calls of the form `assert(loadProject())`, `assert(loadParam())`, `assert(CanBus::getInstance())`. A build
with `NDEBUG` (CMake's Release type) removes the calls, and the program would not initialize. `make.sh` passes no
build type, so the asserts are active in Hito's builds. **Do not build with `-DCMAKE_BUILD_TYPE=Release`.**

### 17. Config loaders rewrite `iconfig.yaml`

A missing key makes a loader insert its default and save the whole file, then abort through `assert`. The defaults
for the RFID reader and the lamp strip both point at `/dev/ttyS6`.

## Housekeeping

- **Plain-text root password** for the vehicles in `make.sh`, `make_debug.sh` and `make_release.sh`. Those scripts
  also run `killall -9 main` over SSH on hardcoded vehicle IPs with host-key checking off. The same scripts sit in
  Hito's shared Drive folder, which is readable by anyone with the link.
- **No active licence lock.** A check comparing `eth0`'s MAC address with `IAGV.CarVersion` runs, but its result is
  ignored (`iPlat/src/iagv.cpp:91-96`). `[v]` A date-based check, `TimeAuthTool`, exists but is never instantiated.
- **Version string** `"V2.2.5"` is a constant in `iPlat/api/api_data.h:334`.
- **Dead code:** roughly 550 commented-out lines in `project.cpp` and 670 in `inav_mag_ds.cpp`; unused KJ-laser,
  Phoenix, Kinco, roller, `RemoteRelease` and inertial / QR navigation code; a legacy log module that shells out to
  `rm` and `mv` but is never created.
- **Features added then disabled** per the README change log: `R_wll0030` / `_01`, `R_wll0038` / `_01`. `R_wll0040`
  (theta rotation off) has a `_1` entry saying it was re-enabled, but the code still has it off.
- **Build defects:** see [07-build.md](07-build.md).

## Not examined

The lift (`MixLiftUnit`), the lights (`dmx_light_system`, `HitoDmx512`), HMI register bounds, event-object
ownership, the CAN layer, and the internals of individual drivers.
