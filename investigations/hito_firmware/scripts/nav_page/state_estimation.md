# State estimation

How the firmware knows where the vehicle is and which way it faces: what it stores, what it measures, what it
assumes, and what it reports. The short answer is that it stores one pose, measures only distance along the edge,
and takes the rest from the map. Markers (`[v]`, `[i]`, unmarked) are explained in [README.md](README.md).

**Scope and limits of this reading (2026-12-14):**

- Read at commit `63f9c37` (tag `v2.3.0` on `main`). The motion-control tab was read at `6bba6ff`, so line numbers
  differ between the two tabs: by one or two lines in `iNavMagDSII/inav_mag_ds.cpp`, and by more in
  `GalaxyBattleShip/project.cpp` and `iPlat/src/api_client.cpp`.
- A reference written as `:LINE` with no file name is in `iNavMagDSII/inav_mag_ds.cpp`. The exception is a
  `:LINE` that follows a named file inside the same parentheses or table cell: it continues that file.
- Sample values are from the repository's `config/iconfig.yaml`. Where AGV 16's deployed file differs, the table
  says so. That file was copied from the vehicle for ticket SW2-1457 and read on 2026-12-14.
- Sign conventions were not checked against the hardware. The text assumes what the code intends: a
  counter-clockwise turn increases the heading.
- Nothing here was run on a vehicle. A few statements quote a log from AGV 16 that is already in the SW2-1457
  ticket folder (`logs/rot1.txt`, recorded 2026-12-12 on the build deployed then); each says so where it appears.

## Summary

The firmware keeps one pose: a position and a heading in the map frame. It is not a filter and has no model of
uncertainty. While the vehicle drives an edge, the position is the distance travelled, measured by the wheel
encoders, laid along the straight line between the edge's two nodes, and the heading is copied from the direction
of that line. While the vehicle rotates in place, the heading is integrated from the wheel encoders and the
position is frozen. A floor tag resets the distance along the edge. The tag reader also reports an angle, which
sets the heading only at a relocation (defined in [Heading](#se-heading)). The tape sensors steer the vehicle but,
with one exception at the end node, never change the pose.

| Quantity | While driving an edge | While rotating in place | At a relocation on a tag |
|---|---|---|---|
| Position along the edge | Measured: wheel encoders, reset by floor tags | Not updated | Set to the map node of the tag |
| Position across the edge | Assumed zero: the pose is placed on the line between the nodes | Not updated | Set to the map node of the tag |
| Heading | Assumed: the edge's direction minus the travel-mode angle $\beta$ | Dead reckoning: wheel encoders divided by the configured wheel radius $\rho$ | Measured: the angle from the tag reader |

There is no gyro, no inertial unit, no laser localisation and no heading from the tape in the pose. The reported
heading while driving is therefore a statement about the map, not about the vehicle.

## Where the code lives

| Part | Path | Role here |
|---|---|---|
| Pose and distance | `iNavMagDSII/inav_mag_ds.cpp` | `calc_driver_data` (`:1903`), `calc_position` (`:2276`), `tagDetectProcess` (`:1937`), the two rotations (`:1001`, `:3009`) |
| Pose storage | `iPlat/plat/inav.h:102`, `iPlat/itools/iutility.h:210-231` | The member `m_pose` and the shared copy `Global_<IPose>` |
| Relocation and node id | `GalaxyBattleShip/project.cpp` | `relocationProcess` (`:1120`), `init_pos_data` (`:1747`), the tag event (`:2128`) |
| Tag reader | `GalaxyBattleShip/hinson_rfid.cpp` | Decodes the tag code and angle from the serial frame |
| Wheel drives | `iElement/src/tongyi_steer_wheel.cpp` | Position counts, the scale to millimetres, steering angle |
| Reporting | `iPlat/src/api_client.cpp` | Fills `agvPosition`, `lastNodeId`, `driving` and the four `MagDias` values |
| Order to edges | `iPlat/src/api_dispatcher.cpp:714-781` | Node coordinates, edge direction and edge length |

The classes behind these files, and which class holds which variable, are in
[Classes and where variables live](#classes-and-where-variables-live) on the Motion control tab.

## Notation and variables

Symbols that the motion-control tab already defines keep their meaning here: $t_s$, $t_c$, $\rho$, $\beta$, $s$,
$\Delta s_f$, $\Delta s_b$, $\Delta\theta$, $e_y$, $e_\theta$, $\bar{m}$, $\bar{z}$, $\bar{v}_t$, $\omega$, $D_w$,
$n_r$, $N_{rev}$, $d_{tag}$ and $d_{pre}$ (see [Notation and variables](#notation-and-variables) there). So do the
symbols of a rotation: its target $\theta_{tgt}$, its size $\Theta$, the angle turned so far $\varphi$, the
search window $\theta_{pre}$ and $\theta_{over}$, and the `driving` threshold $v_{drv}$ (see
[Scope and notation for rotation and stopping](#scope-and-notation-for-rotation-and-stopping)). The tables
below add only what is new. A subscript $k$ is the tick index, as there. Angles are in degrees, lengths in mm.

### Parameters: configured or hardcoded

Config keys are under `INavMagDS` in `iconfig.yaml` unless noted `[v]`.

| Symbol | Unit | Meaning | Source | Sample value |
|---|---|---|---|---|
| $q_s$ | mm/count | Distance a drive wheel rolls per position count: $\pi D_w / (N_{rev}\, n_r)$ | Computed once in the wheel driver, `counts_2_mm` (`iElement/src/tongyi_steer_wheel.cpp:718`) | 0.0003 |
| $\sigma_f$, $\sigma_b$ | none | Sign applied to the position count of the front and back traction drive | Keys `Steer_F_Pos_Dir`, `Steer_B_Pos_Dir` (`:3383-3384`) | 1, 1 |
| $\sigma_\theta$ | none | Sign applied to the heading increment in the turn before an edge | Key `m_Angle_Direction_Upload` (`:3389`). The rotation at a node does not read it; it uses a fixed −1 (`:3046`). | −1 |
| $\Delta s_{max}$ | mm | Largest wheel increment accepted in one tick | Hardcoded (`:1921-1924`) | 100 |
| $\theta_{off}$ | deg | Offset added to the angle from the tag reader | Key `angle_correct` under `RFID`, `rfid` (`GalaxyBattleShip/hinson_rfid.cpp:212`) | 0. AGV 16's file has 180. |
| $\theta_{gate}$ | deg | Largest difference between the stored heading and the tag angle at which a tag is accepted | Hardcoded (`:1951`) | 3 |
| $T_{tag}$ | s | Time within which a repeat of the last accepted tag is ignored | Hardcoded (`:1960`), in ms | 1 |
| $d_{blind}$ | mm | Travel allowed with a tape sensor off the tape | Key `blind_dis` (`:3342`) | 450. AGV 16's file has 400. |
| $T_{state}$, $T_{vis}$, $T_{msg}$ | s | Period of the State, Visualization and CommonMessage pushes | Keys `state_interval_ms`, `visualization_interval_ms`, `common_message_interval_ms` under `ApiClient`, in ms (`iPlat/src/api_client.cpp:473-500`) | 2, 1, 1. AGV 16's file has 0.2 for $T_{vis}$. |

### Signals: measured or computed each tick

| Symbol | Unit | Meaning | Code name |
|---|---|---|---|
| $p_x$, $p_y$ | mm | Stored position of the body centre in the map frame | `m_pose.x`, `m_pose.y` |
| $p_\theta$ | deg | Stored heading: the direction of the body's front in the map frame, counter-clockwise positive, kept in [0, 360) | `m_pose.angle` |
| $N_f$, $N_b$ | counts | Position count reported by the front and back traction drive | `m_position_r` in the wheel driver, `cur_pos[]` in navigation |
| $L$ | mm | Length of the current edge, as the order states it | `m_cur_path->length` |
| $x_0$, $y_0$ | mm | Start node of the current edge, from the order | `m_cur_path->node[0].x`, `.y` |
| $x_1$, $y_1$ | mm | End node of the current edge, from the order | `m_cur_path->node[1].x`, `.y` |
| $\psi$ | deg | Direction of the current edge in the map: the direction from its start node to its end node, in [0, 360) | `m_cur_path->node[0].dir_angle` |
| $\psi_1$ | deg | Direction of the edge at its end node. Equal to $\psi$ for every edge built from an order. | `m_cur_path->node[1].dir_angle` |
| $\lambda$ | none | Fraction of the edge covered: $s / L$, capped at 1 | `k` in `calc_position` |
| $\Delta\psi$ | deg | Signed sweep of an arc edge: negative when clockwise | `position_calc_cache[0]` for an arc |
| $\theta_{tag}$ | deg | Angle the tag reader reports for the tag under it, after $\theta_{off}$, in [−180, 180) | `last_angle_` in the reader driver |

## The state

### The pose and its two copies

The pose is three numbers, $p_x$, $p_y$ and $p_\theta$, in a struct `IPose` (`iPlat/plat/ibase_struct.h:67-75`)
`[v]`. Two copies exist:

- **`m_pose`**, a member of the navigation object (`iPlat/plat/inav.h:102`). Only the navigation code writes it.
- **`Global_<IPose>`**, a process-wide copy behind a mutex (`iPlat/itools/iutility.h:210-231`). Everything outside
  navigation reads and writes this one.

Navigation copies `m_pose` to the shared copy after each update (`:1044`, `:1255`, `:2226`, `:3054`) and copies the
shared copy back into `m_pose` at two moments: when an edge is handed over (`run_path`, `:2453`) and on every tick
of a rotation at a node (`:2932`, `:2947`, `:3012`) `[v]`. Between those moments a write to the shared copy from
outside is overwritten on the next tick.

Every writer of the pose, in both copies `[v]`:

| Where | When | What is written |
|---|---|---|
| `GalaxyBattleShip/project.cpp:1861-1862` | Program start | (0, 0, 0) |
| `project.cpp:1139-1143`, `:1771-1772`, `:1791` | Relocation while a tag is under the reader | $p_\theta$ from the tag reader; $p_x$, $p_y$ from the map node that has this tag |
| `:1412-1414` | Start of an edge | $p_x$, $p_y$ to the start node; $p_\theta$ to $\psi$. Not copied to the shared copy (`:1417` is commented out) and replaced on the next tick. |
| `:2302-2326` (`calc_position`) | Every tick while driving or braking on an edge | $p_x$, $p_y$ on the edge at fraction $\lambda$; $p_\theta$ from the edge direction |
| `:1037` | Every tick of the turn before an edge | $p_\theta$ only, integrated from the encoders |
| `:3048` | Every tick of the rotation at a node | $p_\theta$ only, integrated from the encoders |
| `:2478` (`reLocation`) | Never: nothing calls it | The whole pose |

Nothing writes the pose in manual mode: `onTimerCommand` (`:2576`) reads the encoders and drives the wheels but has
no pose update `[v]`. Nothing writes it while no edge is active either (`:3259-3266`).

### Other stored quantities

| Quantity | Declared | Written by | Read by |
|---|---|---|---|
| Distance along the edge, $s$ | `m_segment_mileage` (`:355`) | Edge start (`:1403`), every tick (`:2293`), tags (`:1971`, `:1977`), the cross tape (`:1271`), the overrun guard (`:1458`) | `calc_position`, the speed ramp (`:1446`), the end-of-edge tests (`:1262`, `:1275`, `:1284`), the tape guard (`:2337`, `:2343`) |
| Segment phase | `m_cur_process` (`:258-264`) | The phase functions | `onTimerPathRun` (`:3271-3287`). The pose is updated in `Step_Run` and `Step_Over`, and in step 2 of `Step_Pre`. |
| Work mode | `m_work_mode` (`iPlat/plat/inav.h:100`) | `run_path`, `run_cmd`, `setRotateAction` | `onTimer` (`:2554`): path, manual command, or node action |
| Travel mode and $\beta$ | `m_inner_move_mode` (`:238`), `m_angle_base` (`:307`) | `run_path` (`:2443`), `calc_angle_base` (`:942`) | `calc_position`, the choice of sensor pair |
| Per-tick wheel travel, $\Delta s_f$, $\Delta s_b$ | `steer_rt_pos_dev[2]` (`:401`) | `calc_driver_data`, every tick in every mode | Distance (`:1242`, `:2213`), both rotations, the standstill tests |
| Commanded speeds, $\bar{v}_t$ and $\omega$ | `m_last_run_ctrl_speed` (`:354`), `m_last_turn_ctrl_speed` (`:294`) | The speed ramps | Copied to `Global_<ISpeed>` (`:3293-3300`, `:2907-2908`), which Visualization reads |
| End tag seen | `m_is_detected_end_tag` (`:360`) | The end tag (`:1976`); travel alone when the end node has no tag (`:1262-1263`); cleared at edge start (`:1409`) | The stop and hand-over tests (`:1264`, `:1275`) |
| Last accepted tag and its time | `last_rfid_code`, `last_rfid_time` (`:439-440`) | `tagDetectProcess` | The repeat filter (`:1957-1966`) |
| Tag seen recently | `on_tag_flag` (`GalaxyBattleShip/hardware_ptr.h:180`) | Set to 20 on every tag event (`project.cpp:2130`), counted down every $t_c$ (`:2058-2061`) | Relocation (`project.cpp:1136`) |
| Tape error, $e_y$ and $e_\theta$ | `rt_bs` (`:45`), `m_dis_diff`, `m_angle_diff` (`:356-357`) | `calc_diff` (`:2006`) | The tracking law, and `Global_<IBias>` for the operator panel |
| Tape-lost counters | `out_of_tape_count`, `out_of_tape_distance` (`:442-443`) | `on_track_detected` (`:2331`) | The same function |

## Measurements available

### Wheel encoders

`[v]`, from `calc_driver_data` (`:1903-1936`) and `iElement/src/tongyi_steer_wheel.cpp`.

Each traction drive sends its position as a 32-bit count in the first four bytes of its CAN frame 0x180 + node id
(`tongyi_steer_wheel.cpp:82-84`, `:206-214`). The driver stores the latest count. Once per tick, in every work
mode, navigation takes the two counts, applies the signs $\sigma_f$ and $\sigma_b$, subtracts the counts of the
previous tick, and scales the differences to millimetres:

```math
\Delta s_f = q_s\, \sigma_f\, \Delta N_f,
\qquad
\Delta s_b = q_s\, \sigma_b\, \Delta N_b,
\qquad
q_s = \frac{\pi D_w}{N_{rev}\, n_r}
```

where $\Delta N_f$ and $\Delta N_b$ are the changes in $N_f$ and $N_b$ since the previous tick.

- **Scaling config:** $D_w$, $n_r$ and $N_{rev}$ are keys `diameter`, `gear_ratio_r` and `cycle_pulse_r` under each
  wheel (`tongyi_steer_wheel.cpp:609-613`). With the sample values $q_s$ is 0.0003 mm, about 3,340 counts per mm.
  AGV 16's file has the same three values.
- **Glitch guard:** an increment larger than $\Delta s_{max}$ in one tick is set to zero, not clamped
  (`:1921-1924`). The distance it stood for is lost.
- **First tick:** the previous counts start at zero (`:1905`), so the first increment after start-up is the whole
  count. The guard discards it unless the count happens to be small `[i]`.
- **Sampling:** the count is whatever frame arrived last. Navigation does not know the frame's age, and the drive's
  frame period is not in this repository. An increment is the travel between two frames, not between two ticks
  `[i]`.
- **Timing:** [When the wheel travel is computed](#se-when-the-wheel-travel-is-computed) shows the call stacks:
  who calls `calc_driver_data`, on which thread, and who reads its result.
- **Decoding:** [Reading a drive frame, byte by byte](#se-reading-a-drive-frame-byte-by-byte) follows one frame from
  its bytes to $\Delta s$.
- **Signed sum:** the two increments carry sign. In a straight move they have the same sign and in a rotation
  opposite signs, which is how one pair of numbers serves both uses.

### When the wheel travel is computed

`[v]`, from `onTimer` (`:2554-2575`), its three callees, and the platform's timer, event and CAN code in `iPlat/src/`.

`calc_driver_data()` runs once per navigation tick, every 20 ms, as the first thing the tick does. It does not run
when a drive's frame arrives. It has three call sites, one per work mode, and exactly one of them runs in a tick.
@fig:call-tree-tick@ is the call tree of one tick.

<!-- widget: call-tree-tick -->

- **Three callers, no others:** `onTimerPath` (`:3250`), `onTimerAction` (`:2903`) and `onTimerCommand` (`:2578`).
  Each calls it on its first line. A search of the source finds no fourth call.
- **Always before the readers:** every function that reads $\Delta s_f$ and $\Delta s_b$ sits lower in the same
  tree, so it sees the values of its own tick. The two values are class members and stay until the next tick
  overwrites them.
- **It runs when nothing reads it:** in path mode with no edge, in action mode with no action, and in manual
  mode, where no function reads the wheel travel. The previous count still follows the drive on those ticks, so
  travel made while waiting or under manual drive is discarded. It is not saved up and added to the pose later.
- **One previous count for all three callers:** the previous count is a static variable inside the function
  (`:1905`), not one per caller. A change from driving to rotating and back neither drops nor repeats an
  increment.
- **The one tick it misses:** if the work mode holds none of the three values, `onTimer` sets it to manual
  command and returns (`:2570-2574`). The next tick's increment then covers two ticks `[i]`.

**Who reads the result.**

| Phase | Reader | What it computes from $\Delta s_f$, $\Delta s_b$ |
|---|---|---|
| Driving an edge, `Step_Run` | `auto_run_running` (`:1242`) | Distance along the edge, $s$ |
| Stopping on the end tag, `Step_Over` | `auto_run_overprocessing` (`:2213`, `:2236`) | Distance $s$, then a standstill test |
| Turn before an edge, `Step_Pre` | `preprocess_stopStable` (`:963-964`) | Standstill test |
| Turn before an edge, `Step_Pre` | `preprocess_preTurnCtrl` (`:1027-1039`, `:1069-1070`, `:1115-1116`) | Heading $p_\theta$ and angle turned $\varphi$, then standstill tests |
| Rotation at a node | `runToAimAngle` (`:3036-3049`, `:3074-3075`, `:3122-3123`) | Heading $p_\theta$ and angle turned $\varphi$, then standstill tests |
| Manual command | None | Nothing |

**Which thread runs it.** The tick is not a direct call from a timer. Four threads take part, and
@fig:call-stacks-threads@ sets their call stacks side by side.

<!-- widget: call-stacks-threads -->

- **The tick is an event:** a thread that sleeps 1 ms at a time adds 1 ms to every timer
  (`iPlat/src/iplat.cpp:140-144`, `itimer.cpp:36`). When the navigation timer reaches 20 it puts the timer's
  event at the front of the event queue. The event thread takes one event at a time and passes it to each state
  machine that subscribed to it (`ievent.cpp:137`, `ihsm.cpp:174`). For navigation that ends in `onTimer`.
- **The count arrives on another thread:** the fast IO thread wakes for each CAN frame and the wheel driver
  stores the count there (`multiplexing_io.cpp:58`, `ican_bus.cpp:66`, `tongyi_steer_wheel.cpp:206`).
  `getRtPosition` then returns the stored count with no lock (`tongyi_steer_wheel.cpp:59`). So the tick reads the
  last frame, whatever its age, and the two wheels' counts can be of different ages.
- **The command leaves on a third thread:** `updateAimSpeedAngle` only stores the command. The refresh thread
  sends it in `flushCtrlData`, woken by the application's 50 ms timer (`AGV_TIMER_LOOP`, `hardware_ptr.h:51`;
  `project.cpp:1875`, `:565-566`). Two or three ticks' commands are computed for each one sent.
- **The tick is probably longer than 20 ms** `[i]`: the timer counts wake-ups, not clock time, and a 1 ms sleep
  lasts 1 ms plus the scheduler's delay. Twenty wake-ups therefore take more than 20 ms. The wheel travel does
  not depend on this, because it is a difference of counts. Not measured on a vehicle.
- **Late ticks run back to back** `[i]`: if the event thread is busy when the timer fires again, a second tick
  is queued behind the first and both run in a row. The second then sees little or no new travel. The sum is
  still right.

### Reading a drive frame, byte by byte

`[v]` for what the driver does (`dealCanFrame`, `iElement/src/tongyi_steer_wheel.cpp:67-155`, and
`decoderRealTimeSpeed`, `:206-215`). The layout is read from the driver. The firmware never sets up which values
the drive puts in this frame, so the mapping lives in the drive's own parameters and was not checked against a
drive manual ([servo motor notes](../agv_servo_motors/vehicle_usage.md)).

<!-- widget: encoder-frame -->

**What arrives.** Each traction drive sends one frame that carries its position and its speed:

| Part | Size | Content | Meaning |
|---|---|---|---|
| Identifier | 11 bits | `0x180` plus the drive's address: key `node_id_run`, 3 for the front wheel and 5 for the back in both config files, so `0x183` and `0x185` | Which drive sent the frame, and that it is the position and speed frame. The driver takes the frame type from the upper bits and the address from the lower seven (`:70`, `:73`). |
| Length | 4 bits | 8 | How many data bytes follow. The driver does not check it. |
| Data bytes 0 to 3 | 32 bits | Position count $N$ | The motor encoder's count: one signed number, low byte first |
| Data bytes 4 to 7 | 32 bits | Speed | The drive's measured speed: one signed number, low byte first. The driver converts it as 0.1 r/min of the motor. |

**The driver's steps** on each frame, in order:

1. **Sort the frame** (`:70-73`). The frame type is the identifier with its lower seven bits cleared, and the
   address is those seven bits.
2. **Sign of life** (`:75-78`). Note the time, for the traction drive or the steering drive by address. Every frame
   counts, whatever it carries.
3. **Speed and position** (`:82-85`, `:206-215`). For frame type `0x180` from the traction drive, join bytes 4 to 7
   into the speed and bytes 0 to 3 into the position. With $b_0$ to $b_3$ the four bytes as numbers from 0 to 255:

   ```math
   N =
   \begin{cases}
   b_0 + 256\, b_1 + 65536\, b_2 + 16777216\, b_3 & \text{if } b_3 < 128 \\
   b_0 + 256\, b_1 + 65536\, b_2 + 16777216\, b_3 - 4294967296 & \text{if } b_3 \ge 128
   \end{cases}
   ```

   The speed is joined the same way from $b_4$ to $b_7$. There is no test of the length, of a status byte or of
   the size of the value.
4. **Object index test** (`:72`, `:109-154`). The driver then reads bytes 1 and 2 of the same frame as an object
   index, $256\, b_2 + b_1$, and acts on it if it matches one in its list. This step is meant for the drive's
   answers to parameter requests, which have another frame type, but the code runs it on every frame. See
   "A frame read twice" below.
5. **Store.** The count is kept in `m_position_r` and the speed in `m_rt_speed`, each replacing the last value.

**What navigation does with the count** (`calc_driver_data`, `:1903-1936`) `[v]`, once per tick:

```math
\Delta N_f = \sigma_f N_f - \sigma_f N_{f,prev},
\qquad
\Delta s_f = q_s\, \Delta N_f,
\qquad
\Delta s_f := 0 \ \text{ if } \lvert \Delta s_f \rvert > \Delta s_{max}
```

and the same for the back wheel. The measured speed is divided by $600\, n_r / (\pi D_w)$, 30.56 with the sample
values, to give mm/s (`:55-58`, `:717`); navigation stores it and does not use it.

**Worked examples.** These are built from the layout, not captured from a vehicle. $q_s$ is 0.00029961 mm per
count, so 1 mm is about 3,338 counts and one turn of the wheel is 2,097,152 counts:

| Data bytes 0 to 3 | Sum | Count $N$ | Wheel travel |
|---|---|---|---|
| `0A 0D 00 00` | 10 + 256 × 13 | 3,338 | +1.000 mm |
| `00 00 20 00` | 65,536 × 32 | 2,097,152 | +628.3 mm, one turn of the wheel |
| `F6 F2 FF FF` | 246 + 256 × 242 + 65,536 × 255 + 16,777,216 × 255 − 4,294,967,296 | −3,338 | −1.000 mm |

| Data bytes 4 to 7 | Value | Speed |
|---|---|---|
| `BF 2F 00 00` | 191 + 256 × 47 = 12,223 | 12,223 ÷ 30.56 = 400.0 mm/s |

**A frame read twice** `[i]`. Step 4 runs on the position frame too. If bytes 1 and 2 of the count happen to be
`64 60`, the driver takes them for object index `0x6064`, "actual position", and replaces the count it has just
stored with bytes 4 to 7, which hold the speed (`:117-122`). This is read from the code and was not seen on a
vehicle.

- **When:** the count must lie in one window of 256 counts in every 16,777,216, which is 0.077 mm in every 5,027 mm
  of wheel travel (eight turns of the wheel).
- **What follows:** the stored value lasts until the drive's next frame. If navigation samples it in that time, the
  tick sees a jump of more than 1.8 m and the guard sets the increment to zero. The previous count is updated all
  the same (`:1925`), so the tick after sees the jump back and is zeroed too. The travel of that wheel over two
  ticks is lost: about 16 mm at 400 mm/s, and 0.12° of heading in a rotation at 6°/s.
- **How often:** navigation samples the count once per tick, so the chance of catching the wheel inside the window
  on one pass is at most the window over the travel in one tick: about 1% at 400 mm/s, 4% at 92 mm/s (a rotation at
  6°/s) and 13% at 31 mm/s (a rotation at 2°/s). The drive's frame period is not known; a period longer than a
  tick lowers these.
- **In a 90° rotation:** each wheel rolls 1,376 mm, so a window lies in its path about one time in four. With the
  4% above, about one rotation in fifty at 6°/s would lose 0.12°. This is an estimate, and it cannot explain a
  skew that repeats on every rotation.
- **The status word** has the same exposure: bytes `41 60` match object index `0x6041`, and the driver then takes
  bytes 4 and 5 as the drive's status word (`:111-116`) until the next status frame. What that does was not
  traced.

**Limits of the count:**

- **Range:** a signed 32-bit count covers ±2,147,483,648 counts, ±643 m of wheel travel. Past that the count wraps.
  The subtraction in navigation is done on 32-bit integers, so a wrap should give the right increment, but this
  was not tested `[i]`.
- **Resolution:** the firmware takes 65,536 counts per motor turn. The servo motor notes found that the motor's
  encoder gives 10,000, so $q_s$ depends on a setting in the drive that was not read
  ([servo motor notes](../agv_servo_motors/vehicle_usage.md)).

### Steering angles and wheel speeds

`calc_driver_data` also reads each wheel's steering angle and rolling speed (`:1928-1929`) `[v]`.

- **Steering angles** are used only to wait until a wheel has reached a commanded angle (`:996-997`, `:1234-1235`,
  `:2894-2895`, `:3003-3004`). They do not enter the pose, the distance or the heading `[v]`.
- **Measured rolling speeds** are stored in `steer_rt_speed` and used nowhere in navigation `[v]`. The `driving`
  flag reads them separately; see [What is reported outward](#se-what-is-reported-outward).

### Tape sensors

Four tape sensors, described in [Vehicle and measurements](#vehicle-and-measurements). The pair in the direction of
travel gives $e_y$ and $e_\theta$. A third sensor, at right angles to the travel direction, is read near the end of
an edge; see [The cross tape at the end node](#se-the-cross-tape-at-the-end-node).

### Floor tags

`[v]`, from `GalaxyBattleShip/hinson_rfid.cpp`.

One tag reader on a serial port. The driver sends the reader one command at start-up (`hinson_rfid.cpp:46`,
`:53-68`) and then only listens. Each 18-byte frame that passes its checksum carries a flag that a tag is present,
a 16-bit tag code and a 16-bit angle (`hinson_rfid.cpp:85-105`). The driver takes the angle as a whole number of
degrees and adds the offset (`hinson_rfid.cpp:115-116`):

```math
\theta_{tag} = \operatorname{wrap}_{[-180,\,180)}\left(a + \theta_{off}\right)
```

where $a$ is the 16-bit value in the frame. The code comment on $\theta_{off}$ says 0 is for a reader mounted on
the left of the vehicle and 180 for one on the right.

- **Two consumers:** navigation polls the reader each tick while on an edge (`getLastIDAngle`,
  `hinson_rfid.cpp:173-184`). The application gets an event for each frame that reports a tag
  (`hinson_rfid.cpp:106-108`), which sets `on_tag_flag` and may update `lastNodeId`.
- **The event carries the previous code.** It is published before the driver stores the new code
  (`hinson_rfid.cpp:108-113`), so the first frame from a new tag announces the old tag `[v]`. The application sees
  the new code one frame later.
- **Partial frames are dropped.** The receive buffer is cleared at the end of every read (`hinson_rfid.cpp:132`),
  so a frame that arrives split across two reads is lost `[i]`.
- **No lock:** the code, the angle and the new-data flag are written on the I/O thread and read on the navigation
  thread without one.

### What is absent

- **No gyro or inertial unit.** A gyro driver exists in the source tree (`iElement/src/mpls_gyro.cpp`,
  `iPlat/device/gyro.h`), but nothing in `GalaxyBattleShip/` or `iNavMagDSII/` creates or reads one `[v]`. The
  navigation class is given two wheels, four tape sensors and the tag reader, and nothing else (`:2520-2524`).
- **No continuous absolute heading.** The only absolute heading is $\theta_{tag}$, available on a tag and used as a
  value only at a relocation.
- **No absolute position between tags.** There is no laser or camera localisation.

**The gyro the unused driver is written for.** The driver has two classes, for two units from Suzhou MEMSPlus
Sensing Technology (苏州曼普拉斯传感科技). Both classes read a yaw rate from a CAN frame in steps of 0.1°/s and
integrate it into an angle `[v]`. The figures below are from the maker's product pages, which are the only
specification found: its download page has no data sheet for either unit. Copies of both pages, saved on
2026-12-14, are in [sources/memsplus_gyro](sources/memsplus_gyro/README.md).

| | Single-axis unit | Six-axis unit |
|---|---|---|
| Model | MPI204A, MPI204C | MPI625C |
| Maker's page | [MPI204A / MPI204C](http://www.memsplus.com/ProductsShow.asp?ProBid=18) | [MPI625C](http://www.memsplus.com/ProductsShow.asp?ProBid=19) |
| Driver class | `MPI1204C` (`iElement/imu/mpls_gyro.h:23`). The comment above it says MPI204C. | `MPI625C` (`iElement/imu/mpls_gyro.h:57`) |
| Measures | One gyro axis | Three gyro axes and three accelerometer axes. The driver's comment says it takes the Z gyro only. |
| Gyro range | Under 400°/s | ±400°/s |
| Gyro bias | Drift under 25°/h | Initial error under 0.2°/s, stability under 6°/h |
| Noise | Under 0.1°/s | Not stated |
| Angle output | Not stated | Resolution 0.1°, static accuracy under 0.1°, dynamic accuracy under 0.3°, yaw drift under 20°/h |
| Bandwidth | Not stated | 200 Hz |
| Interface | RS232, RS485 and CANopen on the MPI204C; a custom CAN protocol on the MPI204A | RS485 and CAN |
| Supply | 24 V DC, at most 40 mA | 12 to 30 V, under 45 mA |

- **Units:** the single-axis page prints its figures without the degree sign ("< 25 /hr"). They are read here as
  degrees.
- **Class name:** the maker's page calls the unit MPI204C, but the housing in its own product photo is marked
  MP1204C. The class name `MPI1204C` is taken as the same unit `[i]`.
- **Fitted or not:** not known. The firmware creates no gyro object and AGV 16's config file has no gyro section,
  but whether a unit is mounted on a vehicle was not checked.
- **What the drift would mean:** at 25°/h a rotation that lasts 15 s drifts about 0.1° `[i]`.

## Position along a segment

### Distance travelled

`[v]`. On each tick in `Step_Run` and `Step_Over` (`:1242`, `:2213`, `:2293`):

```math
s_{k+1} = s_k + \tfrac{1}{2}\left\lvert \Delta s_f + \Delta s_b \right\rvert
```

- **It only grows.** The absolute value means rolling backwards along the edge adds distance too.
- **It runs while braking.** A stop or pause keeps the same phase functions running (`:3302-3306`), so $s$ follows
  the vehicle to rest.
- **It starts at zero** at the first tick of each edge (`:1403`), wherever the vehicle is.

### From distance to a pose

`calc_position` (`:2276-2329`) `[v]`. For a straight edge:

```math
\boxed{\;
\lambda = \min\left(\frac{s}{L},\ 1\right),
\qquad
\begin{bmatrix} p_x \\ p_y \end{bmatrix}
= \begin{bmatrix} x_0 \\ y_0 \end{bmatrix}
+ \lambda \begin{bmatrix} x_1 - x_0 \\ y_1 - y_0 \end{bmatrix},
\qquad
p_\theta = \psi - \beta
\;}
```

- **Where the inputs come from:** the node coordinates are the order's `nodePosition` values, converted to mm. The
  direction $\psi$ is computed from those coordinates with `atan2`. The length $L$ is the order's edge `length`,
  converted to mm; it is not computed from the coordinates (`iPlat/src/api_dispatcher.cpp:714-715`, `:779-781`)
  `[v]`.
- **The cap:** once $s$ reaches $L$ the pose stays on the end node, however much further the vehicle rolls.
- **If $L$ and the node distance disagree,** the reported point moves faster or slower than the vehicle and jumps
  when the end tag sets $s$ `[i]`.
- **Every edge from an order is a straight line.** All four places that build an edge set its type to `Line`
  (`api_dispatcher.cpp:747`, `:835`, `:983`, `:1075`) and nothing sets another type `[v]`. The two branches below
  cannot be reached from an order in this build.

For an arc (`:2101-2115`, `:2306-2311`) the heading sweeps linearly from the start direction to the end
direction, and the position is the point at the same fraction of the sweep on a circle of the edge's radius,
starting at the start node. The signed sweep $\Delta\psi$ is the difference between $\psi_1$ and $\psi$:

```math
p_\theta = \psi + \lambda\, \Delta\psi - \beta
```

For a Bezier edge (`:2117-2185`, `:2313-2320`) the curve is sampled once at the start of the edge into 100 points
of equal arc length. The pose is the sample with index $\lfloor 100\,\lambda \rfloor$, capped at 99, and the heading
is the direction of that sample's chord minus $\beta$. The reported pose therefore moves in steps of $L / 100$.

### What a floor tag does

`tagDetectProcess` (`:1937-2004`) runs every tick in `Step_Run` and `Step_Over` `[v]`. It acts only on a new frame
from the reader.

1. **Heading gate.** The stored heading and the tag angle are each wrapped into [0, 360) and compared:

   ```math
   \left\lvert p_\theta - \theta_{tag} \right\rvert < \theta_{gate}
   ```

   The tag is used only when this holds for two new frames in a row (`:1951-1956`, `:1999-2002`). After a tag is
   used, the count of two starts again.
2. **Repeat filter.** If the code equals the last accepted code and less than $T_{tag}$ has passed since it was last
   accepted, the reading is dropped and the time is refreshed (`:1957-1966`).
3. **Begin tag.** If the code is the start node's tag, $s$ is set to 0 and the log says
   `Detect correct begin rfid` (`:1967-1972`).
4. **End tag.** If the code is the end node's tag, $s$ is set to $L - d_{tag}$, the end-tag flag is set, and the
   log says `Detect correct end rfid` (`:1973-1979`).
5. **Any other code** raises the fatal warning `WCODE_ERROR_TAG` (`:1980-1994`).

What follows from that:

- **The begin tag usually confirms, not corrects** `[i]`. The edge already starts with $s = 0$. After a stop at the
  node, the tag is still under the reader and is accepted within the first ticks. In the AGV 16 log
  (`logs/rot1.txt` in the SW2-1457 folder) the line follows `path begin` by 18 ms and by 43 ms.
- **Passing through a node skips the begin tag** `[i]`. The tag was accepted as the previous edge's end tag less
  than $T_{tag}$ earlier, and each further reading refreshes the time, so the new edge's $s$ comes from the
  hand-over alone.
- **The end tag is the only correction of $s$ during normal travel.** It replaces whatever the encoders
  accumulated over the edge. The stop then begins when $L - s < d_{pre}$, that is after $d_{tag} - d_{pre}$ more
  of encoder travel: 45 mm with the sample values, 80 mm with AGV 16's (`:1275-1280`).
- **The gate does not handle the wrap at 0.** The code is
  `std::fabs(std::fabs(pose.angle) - std::fabs(rfid_angle)) < 3` on two values that are both in [0, 360), so the
  inner `fabs` calls do nothing and 359 against 0 counts as 359 apart `[v]`. A vehicle whose stored heading is 0
  and whose reader reports 359 would have its tags ignored and would end in the overrun guard `[i]`.
- **A wrong stored heading blocks tags** `[i]`. While driving, $p_\theta$ is the map's value, so the gate compares
  the map with the reader. A tag laid more than $\theta_{gate}$ off, or a wrong $\theta_{off}$, has the same effect
  as a missing tag.
- **An end node with no tag** (a negative tag id) is treated as reached on distance alone, when $L - s < d_{pre}$
  (`:1262-1263`) `[v]`.

### The cross tape at the end node

`[v]` for the code. Besides the pair used for tracking, `run_path` selects one sensor at right angles to the travel
direction (`getMagStopAttr`, `:637-671`): the right sensor when driving forward, the left when driving backward,
the front when strafing left, the back when strafing right. Its bar lies along the travel direction, so it reads
the position of a tape that crosses the path.

After the end tag has been seen, on every tick in which this sensor is on tape, its reading replaces the distance
(`:1264-1274`):

```math
s = L + \bar{m}_{cross}
```

where $\bar{m}_{cross}$ is that sensor's filtered reading. The code line is
`m_segment_mileage = m_cur_path->length + c1;`.

- **This is the one path from a tape sensor into the pose.** It is always armed: the map attribute that once
  switched it on is commented out (`:640-670`).
- **Where it applies** `[i]`: at an end node where another tape crosses, for example where a strafing edge meets a
  driving edge. On a node with no crossing tape the sensor is never on tape and nothing happens.
- **Its sign and its zero were not checked.** The formula is right only if the sensor reads zero when the body
  centre is on the node and counts positive in the travel direction for all four modes.
- **It stops in `Step_Over`.** The braking phase does not apply it (`:2207-2234`).

### Guards

These are described in [Progress along the edge](#progress-along-the-edge); what matters for the estimate `[v]`:

- **Overrun:** when $s$ exceeds $L$ by more than 100 mm (hardcoded) with no end tag, the firmware raises the fatal
  "lost tag" and sets $s = L$ (`:1449-1461`).
- **Tape lost:** while either tracking sensor is off the tape, the firmware compares $s$ with its value at the
  last tick both were on tape. More than $d_{blind}$ apart raises the fatal "lost for mileage" (`:2343-2350`);
  200 ticks in a row off the tape raise the fatal "lost for time" (`:2351-2359`).
- **The stored comparison value is not cleared at the start of an edge** `[i]`. Only the tick count is (`:1419`).
  If the tape is not under both sensors on the first tick of a new edge, $s$ is 0 and the stored value is the
  previous edge's, so the distance test can fire at once. A jump of $s$ at a tag while off the tape counts as
  travel in the same way.

## Heading

### Travel modes and the base angle

`run_path` picks one of four travel modes from the order's edge orientation, with a tolerance of 2°
(`getMainPathMoveMode`, `:511-590`), and `calc_angle_base` sets $\beta$ from it (`:942-959`) `[v]`:

| Travel mode | $\beta$ | Stored heading while driving a straight edge |
|---|---|---|
| Forward | 0° | $\psi$ |
| Backward | 180° | $\psi - 180^\circ$ |
| Leftside | 90° | $\psi - 90^\circ$ |
| Rightside | −90° | $\psi + 90^\circ$ |

After each update the heading is wrapped into [0, 360) (`:1041`, `:1253`, `:2224`, `:3051`). The reported heading
on an edge can therefore take only these four values, whatever orientation the order asked for.

### Regime 1: driving, heading from the map

`[v]`. On every tick of `Step_Run` and `Step_Over`, `calc_position` writes

```math
p_\theta = \psi - \beta
```

(`:2304`). Nothing measured enters this. The encoders, the tape error $e_\theta$ and the tag angle are all
available on the same tick and none is used.

- **At the first tick of an edge** `auto_run_running(true)` writes $p_\theta = \psi$, without $\beta$ (`:1412`).
  This value is not copied to the shared pose and `calc_position` replaces it one tick later, so it is not
  reported `[v]`.
- **Whatever the heading was before is gone.** The write does not blend with or check against the previous value.

### Regime 2: rotating in place, heading from the encoders

Two functions rotate the vehicle, and each has its own copy of the integration `[v]`. The motion-control tab
calls the first the pre-turn and the second the rotate action, and covers how each is commanded and how it ends
([Rotation in place](#rotation-in-place)). This section is only about what they do to the stored heading.

| | Turn before an edge | Rotation at a node |
|---|---|---|
| Function | `preprocess_preTurnCtrl` (`:1001`), step 2 of `Step_Pre` | `runToAimAngle` (`:3009`), in action mode |
| Started by | `run_path`, when the stored heading and the heading the edge needs differ | The application, when a node of the order carries a `theta`. For the end node of an edge it must also differ by more than 1° from the stored heading at the moment the edge is handed over. (`GalaxyBattleShip/project.cpp:1327-1352`, `:1491-1510`) |
| Target $\theta_{tgt}$ | $\psi - \beta$ of the edge about to start (`:731`) | The node's `theta`, wrapped into [0, 360) (`iPlat/src/api_dispatcher.cpp:735-736`), plus 1° when a `theta` is above 0, cut to a whole number because the action's data field is an `int` (`iPlat/api/api_data.h:83`). For the last node of an order the `theta` tested is the node's own (`project.cpp:1496-1507`). For the end node of an edge it is that of the order's first stored node, `nodes_[0]` (`project.cpp:1336-1347`). |
| Sign of the increment | $\sigma_\theta$ from config (`:1037`) | Fixed −1 (`:3046`) |
| Reads the shared pose | Once, in `run_path` (`:2453`) | Every tick (`:2947`, `:3012`) |
| Tape test that ends it | Each wheel stops when its sensor is on tape and its reading has passed −5 mm or +5 mm, depending on the turn direction (`:1137-1178`) | Each wheel stops when its sensor is on tape and its reading is within 5 mm of centre (`:3150`, `:3159`) |

Both compute the same increment from the two wheels, each divided by its own radius key (`auto_f_rho`,
`auto_b_rho`; both are $\rho$ in the two config files read) (`:1027-1033`, `:3036-3042`):

```math
\Delta\theta = \tfrac{1}{2}\left(\frac{\Delta s_b}{\rho} - \frac{\Delta s_f}{\rho}\right),
\qquad
p_{\theta,k+1} = p_{\theta,k} + \sigma_\theta\, \frac{180}{\pi}\, \Delta\theta,
\qquad
\varphi_{k+1} = \varphi_k + \frac{180}{\pi}\left\lvert \Delta\theta \right\rvert
```

In the rotation at a node the code line is `real_angle = -real_angle;`, which is the same equation with
$\sigma_\theta = -1$.

- **Position is frozen.** Neither function touches $p_x$ or $p_y$. The body centre is assumed to stay where it was.
- **The two signs agree only while the config key is −1** `[i]`. Both config files have −1. Setting the key to 1
  would reverse the estimate in the turn before an edge and leave the rotation at a node unchanged.
- **The end of a rotation is decided by $\varphi$ and the tape, not by $p_\theta$** (`:1065-1083`,
  `:3071-3091`). Until $\varphi$ exceeds $\Theta - \theta_{pre}$ the vehicle turns at the ramped rate.
  From there each wheel keeps turning until its sensor finds the tape. If $\varphi$ exceeds
  $\Theta + \theta_{over}$ first, the rotation ends without the tape.
- **The heading is not set to the target at the end.** It stays at whatever the integration reached. A scale error
  in the integration therefore shows as a difference between $p_\theta$ and $\theta_{tgt}$ after every rotation,
  even when the body is square on the tape `[i]`. In the AGV 16 log a rotation with target 91 ended at 87.90.
- **A relocation during a rotation at a node replaces the heading being integrated** `[i]`, because that function
  re-reads the shared pose on every tick. In the turn before an edge the same write would be overwritten.

### Regime 3: relocation, heading from a tag

A relocation is the application's routine for setting the pose from the tag under the reader (`relocationProcess`,
`GalaxyBattleShip/project.cpp:1120-1177`) `[v]`. If a tag event arrived within the last 20 periods of $t_c$ (1 s),
it writes to the shared pose:

```math
p_\theta = \theta_{tag},
\qquad
(p_x,\ p_y) = \text{the map node whose tag id is the code read}
```

- **When it is requested** `[v]`: at the end of start-up (`project.cpp:1944`), on the gRPC `Connect`
  (`iPlat/src/api_dispatcher.cpp:46`), after a map is enabled or downloaded (`api_dispatcher.cpp:279`,
  `iPlat/src/api_client.cpp:381`), on the reset button (`project.cpp:2112`), on leaving manual driving
  (`project.cpp:2258`), and on entering and leaving the suspended automatic state (`project.cpp:2348`, `:2337`).
  Only the request type that reads the tag is ever sent.
- **Off a tag it changes nothing** (`project.cpp:1136-1149`). The pose keeps its old value, and
  `positionInitialized`, cleared by the request (`project.cpp:2119`), stays false.
- **A tag that is not in the map sets the heading but not the position** `[v]`. In `init_pos_data` the test that
  would zero the position can never be true, because the value it tests was overwritten two lines earlier
  (`project.cpp:1755-1756`, `:1782-1788`).
- **This is the only use of the node coordinates in the map file for the pose.** On an edge the coordinates come
  from the order.
- **Whether it takes effect depends on what runs next.** The value reaches navigation at the next `run_path` or
  rotation at a node. While an edge is being driven, the next tick overwrites it.

### Across drive, rotate, drive

The sequence below is an edge A, a rotation at its end node, and an edge B. It is `[v]` for each step's code and
`[i]` for the last column.

| Step | Code | Stored heading $p_\theta$ | Stored position | What can go wrong |
|---|---|---|---|---|
| 1. Drive edge A | `calc_position`, every tick | $\psi - \beta$ of A, constant | On the line of A at $\lambda$ | The body's real heading differs by the tape error and by any error in the map |
| 2. Stop at the end node | `Step_Over`, same function | Same | $\lambda$ near 1; exactly the end node once $s \ge L$ | |
| 3. Rotate at the node | `runToAimAngle` | Starts from step 2's value and integrates the encoders | Frozen | Scale error in $\rho$ or $q_s$, and wheel slip, accumulate in $p_\theta$ |
| 4. Edge B is handed over | `run_path` (`:2453`), `auto_run_preprocessing(true)` (`:711-771`) | Unchanged. Compared with $\theta_{tgt} = \psi - \beta$ of B. | Unchanged | The comparison uses the heading from step 3, error included |
| 5. Turn before the edge | `preprocess_preTurnCtrl` | Integrates the encoders again | Frozen | The body is turned by the difference found in step 4 |
| 6. First tick of edge B | `:1412`, then `calc_position` | $\psi - \beta$ of B | The start node of B, with $s = 0$ | The rotation's result is discarded |

Step 5 runs under these conditions (`:735-763`) `[v]`:

- Pre-processing starts if the two headings are more than 5° apart (hardcoded), or the wheels must change between
  driving and strafing, or a rotation at a node has just been done (`need_adj_steer`, `:918-941`).
- Inside pre-processing the body is turned only if the two headings are more than 2° apart (hardcoded). Otherwise
  the wheels are only set to the base angle.

So after a rotation at a node, any difference above 2° between the integrated heading and the next edge's heading
makes the firmware turn the body by that difference before it drives, even when the difference is an error of the
estimate and the body is already on the tape `[i]`. The turn is short: it starts looking for the tape after
$\Theta - \theta_{pre}$, and the tape is already there. In the AGV 16 log the rotation that ended at 87.90
was followed by an edge that needed 90. Pre-processing started with reason 1, the flag left by the rotation, and
`driving` was true for about 0.4 s before `path begin`. That fits a turn of the 2.1° difference, but the log does
not record the turn itself.

When an order ends on a rotation, steps 4 to 6 do not happen. The integrated heading stays in the pose, and is
reported, until the next edge or relocation.

@fig:heading-estimate@ draws the sequence. The scale error and the distance past the tape are set by hand there;
neither is something the firmware knows.

<!-- widget: heading-estimate -->

## Tape error and the pose

The tape pair gives two estimates on every tick: $e_y$, the body's offset from the tape, and $e_\theta$, its
heading relative to the tape. [From the measurement to the error](#from-the-measurement-to-the-error) shows that
both are geometrically sound.

Neither feeds the pose `[v]`. `calc_diff` (`:2006-2089`) stores them for the tracking law and copies them to
`Global_<IBias>`, which only the operator panel reads (`GalaxyBattleShip/hmi_kinco.cpp:1352`). `calc_position`
runs before `calc_diff` on each tick and takes no argument but the distance. The reported position is therefore
always on the line between the nodes, and the reported heading always along it, while the firmware holds a direct
measurement of how far both are from the truth relative to the tape. The best available estimate of the body's
heading while driving would be $\psi - \beta + e_\theta$; the firmware does not form it.

The one exception is the cross tape at the end node. The tape tests that end a rotation decide when the body
stops, not what heading is stored.

## What is reported outward

The firmware does not publish VDA5050 itself. It sends gRPC messages to `vdaAgent`, which is not in this
repository, and the agent publishes them. What follows is what the firmware puts in those messages `[v]`.

| Field | Source | Conversion | Updated |
|---|---|---|---|
| `agvPosition.x`, `.y` | The shared pose, read when the message is built (`iPlat/src/api_client.cpp:239-246`, `:257-267`) | mm to m | State: every $T_{state}$ and on events. Visualization: every $T_{vis}$. |
| `agvPosition.theta` | The shared pose (`api_client.cpp:247-249`, `:268-270`) | Wrapped into [−180°, 180°), then to radians | Same |
| `agvPosition.positionInitialized` | True after a relocation that found a tag; cleared by every relocation request (`GalaxyBattleShip/project.cpp:583-588`, `:2119`, `:1146`) | None | Copied every $t_c$ |
| `lastNodeId` | The map node whose tag id matches the tag last read | None | See below |
| `driving` | Measured rolling speed of the two drive wheels (`project.cpp:813-838`) | True when either is at or above $v_{drv}$ in size | Evaluated every $t_c$; sent with the next State |
| `frontMagDias`, `BackMagDias`, `LeftMagDias`, `RightMagDias` in CommonMessage | Each sensor's filtered reading $\bar{m}$ (`project.cpp:2075-2094`, `api_client.cpp:283-295`) | Number to text | Read every $t_c$, sent every $T_{msg}$ |
| `velocity.vx` in Visualization | The commanded travel speed $\bar{v}_t$, with a sign from the travel mode (`api_client.cpp:272-279`) | mm/s to m/s. `vy` and `omega` are set to 0. | Every $T_{vis}$ |

**Rates.** A 100 ms timer (`kTimerPeriodMs`, `iPlat/api/api_client.h:157`) checks three deadlines
(`api_client.cpp:502-518`). The periods come from the config and cannot be shorter than the timer. State is also
pushed on events, among them a new tag code during an order and a relocation that found its node.

**The pose is sampled, not time-stamped.** A message carries the shared pose as it was when the message was built.
At 1000 mm/s and the sample $T_{vis}$, two successive Visualization messages are 1 m apart.

**`lastNodeId` has three writers** `[v]`:

- The tag event (`project.cpp:2128-2163`). While an order exists, a tag code different from the previous one is
  looked up in the map and its node becomes `lastNodeId`, with an immediate State push. There is no heading gate
  here and no check that the tag belongs to the order. Because the event carries the previous code, this happens
  on the second frame from a new tag.
- The switch to the next edge (`iPlat/src/itask.cpp:245-262`, called at `project.cpp:1550`), which looks up the
  same last tag code and also sets `lastNodeSequenceId`.
- A relocation that finds the tag in the map (`project.cpp:1773`).

So `lastNodeId` follows the reader, not the pose: it changes when the reader first sees the tag, which is about
$d_{tag}$ before the pose reaches the node `[i]`. The firmware also uses it itself: a new order is accepted only if
its first node equals `lastNodeId` (`iPlat/src/api_dispatcher.cpp:103`).

**`driving` during a rotation** `[i]`. A wheel's rolling speed in a rotation is $\rho\, \omega\, \pi / 180$. With
the sample $\rho$ and the sample minimum rate of 2°/s that is 30.6 mm/s, just above $v_{drv}$, so the flag can
drop while the body is still turning. AGV 16's file has 6°/s.

**The `MagDias` values go stale.** Each is replaced only on a tick where its sensor has tape under all five frames
(`project.cpp:2076-2094`). Off the tape the last value stays, and the message does not say so. The four values are
raw sensor readings: the trailing sensor is not negated as it is in $e_{y,b}$.

## Error sources and what resets them

`[i]` throughout: these follow from the code and none was measured in this reading. The field figure in the second
row is from ticket SW2-1457.

| Error source | Effect on the stored pose | Cleared by |
|---|---|---|
| Scale of $q_s$: wheel diameter, wear, gear ratio, counts per turn | $s$ is off in proportion to the distance since the last reset | A begin or end tag; the cross tape; the start of the next edge |
| Scale of the rotation: $\rho$ against the real wheel positions, and $q_s$ | $p_\theta$ is off in proportion to the angle turned. One field measurement: a real turn of 180.9° was stored as 183.4°, about 1.4% over. | The first tick of the next edge; a relocation on a tag |
| Wheel slip while rotating | $p_\theta$ off by an unknown amount, either sign | Same |
| Wheel slip or skid while driving | $s$ too large or too small | A tag; the cross tape; the next edge |
| Heading assumed from the map | $p_\theta$ differs from the body's heading by $e_\theta$ and by any error in the node coordinates or the tape's lay | Never: the error is not in the pose to clear |
| Position assumed on the line | $p_x$, $p_y$ differ from the body centre by $e_y$ across the edge | Never |
| Edge length from the order | $\lambda$ advances at the wrong rate if $L$ is not the node distance; the pose jumps at the end tag | The end tag, for the rest of that edge |
| Where the tag is read: reader range, the two-frame gate, $d_{tag}$ | $s$ is set with that error, and the stop position inherits it | The cross tape, where there is one |
| Tag angle: whole degrees, $\theta_{off}$, how the tag was laid | $p_\theta$ after a relocation is off by at least the rounding | The first tick of the next edge |
| Rotation assumed about the body centre | $p_x$, $p_y$ do not move in a rotation; any real shift of the centre is unseen | The start of the next edge, which places the pose on the start node |
| Motion the estimate does not follow: manual driving, pushing, a cancelled edge | The pose keeps its last value | A relocation on a tag; the start of the next edge |
| Discarded encoder increments above $\Delta s_{max}$ | That travel is missing from $s$ or from $p_\theta$ | As for $s$ and $p_\theta$ above |
| Stale values in messages | A `MagDias` value from the last time on tape; a pose up to one publish period old | The next reading on tape; the next message |

Two resets do most of the work. The start of an edge sets the position to the start node and the heading to the
map's value, whatever the pose was, and whether or not the vehicle is there. The end tag sets the distance along
the edge. Neither is a measurement of where the body is: the first is an assumption and the second is one point on
one axis.

## Open questions

- What does the angle field of the tag frame measure, with what resolution and accuracy, and are all tags laid in
  one orientation? The firmware treats it as the vehicle's map heading in whole degrees. The reader's manual was
  not available. AGV 16's $\theta_{off}$ of 180 against the sample's 0 suggests its reader is on the other side.
- Does the reader ever report an angle just below 360 when the stored heading is 0? The gate would then reject
  every tag on that edge. A log of the tag angle while driving along the map's $x$ axis would show it.
- How often does a relocation run in normal operation? It runs when the state machine leaves the suspended state,
  but whether the vehicle is in that state between orders was not traced. The AGV 16 log shows three orders in a
  row with no relocation request logged between them. This decides whether a heading left by a rotation at the end
  of an order is corrected from the tag before the next order.
- Is there a crossing tape at any node, so that the cross-tape reading sets $s$? And does that sensor read zero
  when the body centre is on the node, with the sign the formula needs?
- What causes the rotation to over-read: $\rho$, the wheel diameter in $q_s$, the wheels sitting off the body's
  $x$ axis (see the motion-control tab's open questions), or slip? One turn in each direction, measured against
  the floor, would separate a scale error from slip.
- Does the order's edge `length` always equal the distance between its node positions? That is set by the fleet
  manager, outside this repository.
- What are the frame periods of the traction drives' position frame and of the tag reader, and what is the
  reader's range? The first sets how uneven the per-tick increments are. The others set how far the vehicle
  travels before the two-frame gate passes, which shifts every end-tag reset.
- Does `vdaAgent` change the pose, the node id or the flags before it publishes them?
