# Motion control

How the vehicle moves: what it measures, the control law that follows the tape, the speed plan, how it rotates in
place, how it stops, and the likely reasons for the design. How it knows where it is and which way it faces is the
other tab, [State estimation](#tab-state). Markers (`[v]`, `[i]`, unmarked) are explained in [README.md](README.md).

<!-- md-only -->
> This file is the source text of the Motion control tab of
> [08-navigation-control.html](../../08-navigation-control.html), which is the document to read. The sections on
> rotation and stopping are in [rotation_stopping.md](rotation_stopping.md), pulled in by an include line, and the
> State estimation tab is [state_estimation.md](state_estimation.md). Links and image paths here are relative to that page, not to this folder. After editing,
> rebuild the page with `python3 investigations/hito_firmware/scripts/build_nav_html.py`.
<!-- /md-only -->

**Scope and limits of this reading (2026-12-01):**

- Read at commit `6bba6ff` (V2.2.6 on `main` of `volley-automation/hito-galaxybattleship-firmware`).
  `iNavMagDSII/inav_mag_ds.cpp` is identical at `b2ad081`, so its line numbers match the other documents.
- The equations use a symbol for every configured or hardcoded value. Numbers appear only in the "Sample value"
  columns and in lines that say "with the sample values". They are from the repository's sample
  `config/iconfig.yaml` and were not compared with a vehicle's file, except where noted.
- Sign conventions were not checked against the hardware. The signs below assume what the code intends: every
  correction acts to reduce its error.
- Nothing here was run on a vehicle.

## Summary

The vehicle follows magnetic tape with a proportional-derivative law on lateral offset and a proportional law on
heading. Both corrections are fractions of the travel speed. Wheel odometry and floor tags give progress along the
edge, and a trapezoidal ramp sets the speed. All of it is one class, `INavMagDS`, on a 20 ms timer.

The same class rotates the body in place, at a node or before an edge: both wheels turn tangent to a circle about
the body centre and roll in opposite directions, at a rate that drops to a fixed minimum near the target, until the
tape sensors find the tape ([Rotation in place](#rotation-in-place)). A stop is one of several different things: the
planned stop on the end tag, a ramp to zero, a jump to zero on a serious warning, or the removal of the path
([Stopping](#stopping)).

## Where the code lives

| Layer | Path | Role |
|---|---|---|
| Application | `GalaxyBattleShip/project.cpp:1357` (`:1328` at `b2ad081`) | Turns a VDA5050 order into edges and calls `run_path(current, next)` |
| Navigation | `iNavMagDSII/inav_mag_ds.cpp` | `INavMagDS`, 3,446 lines: state machine, speed ramp, tracking law |
| Devices | `iElement/src/tongyi_steer_wheel.cpp`, `hinson_mgs.cpp` | Steer wheel and magnetic sensor drivers |
| Platform | `iPlat/` | Config loading, shared pose / speed / bias values, the API |

The timer (`NAV_TIME_SETP 20`, `:99`) calls `onTimer` (`:2555`) → `onTimerPath` (`:3247`) → `onTimerPathRun`
(`:3269`), which dispatches on the segment phase `[v]`: The full call tree of a tick, and the threads behind
it, are in [When the wheel travel is computed](#se-when-the-wheel-travel-is-computed) on the State estimation tab.

| Phase | Function | What happens |
|---|---|---|
| `Step_Pre` | `auto_run_preprocessing` (`:673`) | Stop, rotate in place to the new heading, set the wheels to the base angle |
| `Step_Run` | `auto_run_running` (`:1238`) | Tape following, described below |
| `Step_Over` | `auto_run_overprocessing` (`:2208`) | Brake to a stop on the end tag, still tracking the tape |
| `Step_End` | `auto_run_endprocessing` (`:2196`) | Mark the edge complete and release it |

<!-- widget: phase-flow -->

Each tick in `Step_Run` `[v]`:

1. `calc_driver_data` (`:1904`): encoder increments, wheel speeds and steering angles.
2. Read the leading and trailing tape sensors (`:1245-1246`).
3. `tagDetectProcess` (`:1938`): check for a start or end tag.
4. `calc_position` (`:2277`): add the distance travelled and place the pose on the edge.
5. `on_track_detected` (`:2332`): raise an error if the tape is lost.
6. `calc_diff` (`:2007`): lateral and heading error.
7. `calc_run_speed` (`:1424`): the ramped travel speed.
8. `calc_ctrl_decision` (`:1636`): a speed and a steering angle for each wheel.
9. `updateAimSpeedAngle` on both wheels (`:3291-3292`).

## Classes and where variables live

`[v]`, read from the class declarations. @fig:class-diagram@ is a UML class diagram of the navigation code and the
devices it uses. Click a class to list its members with the symbol each one has in these notes.

<!-- widget: class-diagram -->

**Reading the diagram:**

| Line | UML name | Meaning here |
|---|---|---|
| Solid line, hollow triangle | Generalization | The class at the tail inherits from the class at the triangle |
| Solid line, filled diamond | Composition | The class at the diamond creates the other object and holds it as a member |
| Solid line, open arrow | Association | The class at the tail holds a pointer to the other. The label is the member's name and the number is how many it holds. |
| Dashed line, open arrow | Dependency | The class at the tail calls the other but holds no member of that type |

**The hierarchy, class by class:**

| Class | Declared at | Inherits from | Role |
|---|---|---|---|
| `INavMagDS` | `iNavMagDSII/inav_mag_ds.cpp:133` | `IHsm`, `iNavFrame` | Navigation: state machine, speed ramp, tracking law, rotation. One object, created by `iplat::GetNavObj()` (`:3416-3421`). |
| `iNavFrame` | `iPlat/plat/inav.h:48` | None | What the application can ask of any navigation module, and the pose, work mode and work state every one of them has |
| `IHsm` | `iPlat/plat/ihsm.h:22` | None | State machine base: holds the current state and delivers events to it |
| `SteerWheel` | `iPlat/device/motor_driver.h:115` | None | Interface to one steered drive wheel, whatever its maker |
| `TongYiSteerWheelII` | `iElement/motor_driver/tongyi_steer_wheel.h:28` | `SteerWheel`, `CanDev` | Driver for one wheel: a traction drive and a steering drive on the CAN bus |
| `MagSensor` | `iPlat/device/magsensor.h:23` | None | Interface to one tape sensor. `MagTapeSensor` is a second name for the same type (`:32`). |
| `HinsonMagTapeSensor` | `iElement/magsensors/hinson_mgs.h:18` | `MagSensor`, `CanDev` | Driver for one tape sensor |
| `RfidIface` | `iPlat/device/rfid.h:28` | None | Interface to the floor tag reader |
| `HinsonRfidReader` | `GalaxyBattleShip/hinson_rfid.h:14` | `RfidIface` | Driver for the tag reader, on a serial port |
| `CanDev` | `iPlat/io_service/ican_dev.h:16` | None | Anything that receives CAN frames: it registers identifiers and gets `dealCanFrame` called for each frame |
| `HardwarePtr` | `GalaxyBattleShip/hardware_ptr.h:71` | None | One object that creates and holds every device driver (`hardware_ptr.cpp:64-75`) |
| `Project` | `GalaxyBattleShip/project.h:54` | `IHsm`, `IPrj` | The application: turns orders into edges and calls navigation |

Navigation never names a device class. It holds pointers of the interface types and gets them at start-up from
three functions, `iplat::GetSteerModule`, `GetMagSensorModule` and `GetRfidModule` (`:2520-2524`), which the
application implements by returning the objects in `HardwarePtr` (`project.cpp:3651-3668`). So a call such as
`m_steers[0]->getRtPosition()` in navigation runs the code in `TongYiSteerWheelII`.

**Following one variable across classes.** A quantity changes name each time it crosses a class. The three chains
below are the ones the rest of these notes rely on.

Encoder count to heading:

| Step | Class | Variable | Symbol | Where |
|---|---|---|---|---|
| 1 | `TongYiSteerWheelII` | Member `m_position_r` | $N_f$, $N_b$ | Set from the drive's frame (`tongyi_steer_wheel.cpp:206-215`) |
| 2 | `SteerWheel` | Return value of `getRtPosition()` | $N$ and $q_s$ | Called through `m_steers[]` (`:1909-1910`) |
| 3 | `INavMagDS` | Locals `cur_pos[]`, `last_pos[]`, then member `steer_rt_pos_dev[]` | $\Delta s_f$, $\Delta s_b$ | `calc_driver_data` (`:1903-1936`) |
| 4 | `INavMagDS` | Local `real_angle` | $\Delta\theta$ | `runToAimAngle` (`:3038-3046`) |
| 5 | `iNavFrame` | Member `m_pose.angle`, inherited by `INavMagDS` | $p_\theta$ | `:3048` |
| 6 | `INavMagDS` | Member `l_pre_turn_ontime_angle_abs` | $\varphi$ | `:3049` |
| 7 | `Global_<IPose>` | The shared copy of the pose | $p_\theta$ | `Set` at `:3054`; read by `iplat::GetPose()` (`iPlat/src/inav.cpp:18-23`) |

Tape position to tracking error:

| Step | Class | Variable | Symbol | Where |
|---|---|---|---|---|
| 1 | `HinsonMagTapeSensor` | Members `data_cache[]`, `lost_tap_cache[]` | $\tilde{m}$, $z$ | Set from the sensor's frame (`hinson_mgs.cpp:143-149`) |
| 2 | `MagSensor` | Outputs and return value of `getCenterData()` | $\bar{m}$, $\bar{z}$ | Called through `front_mgs` and `back_mgs` (`:1245-1246`) |
| 3 | `INavMagDS` | Members `center_f[]`, `center_b[]`, `on_tap_f`, `on_tap_b` | $\bar{m}$, $\bar{z}$ | The same two lines |
| 4 | `INavMagDS` | Members `m_dis_diff[]`, `m_angle_diff` | $e_{y,f}$, $e_{y,b}$, $e_\theta$ | `calc_diff` (`:2006-2089`) |
| 5 | None: a file-level variable | `rt_bs.normal` | $e_y$ | `:2085` |
| 6 | `Global_<IBias>` | The shared copy of the tape error | $e_y$ | `Set` at `:2087` |

Wheel command to the drive:

| Step | Class | Variable | Symbol | Where |
|---|---|---|---|---|
| 1 | `INavMagDS` | Members `ctrl_decision_f[]`, `ctrl_decision_b[]` | $v_{cmd,f}$, $\delta_f$, $v_{cmd,b}$, $\delta_b$ | `calc_ctrl_decision` (`:1636-1765`) |
| 2 | `SteerWheel` | Arguments of `updateAimSpeedAngle()` | The same, with the speed times `Steer_F_Run_Dir` or `Steer_B_Run_Dir` | Called through `m_steers[]` (`:3290-3291`) |
| 3 | `TongYiSteerWheelII` | Members `m_aim_speed`, `m_aim_angle` | The same, times the driver's own `Run_Dir` and `Turn_Dir`, the angle clamped to $\pm\delta_{max}$ | `tongyi_steer_wheel.cpp:30-43` |
| 4 | `TongYiSteerWheelII` | CAN frames to the two drives | | `flushCtrlData` (`:320`), called by the application's timer (`project.cpp:565-566`) |

**Names that are easy to confuse:**

- **Two pose copies.** `m_pose` is a member that `INavMagDS` inherits from `iNavFrame`. `Global_<IPose>` is a
  separate, process-wide copy. See [The pose and its two copies](#se-the-pose-and-its-two-copies).
- **Two direction signs on the wheel speed.** Navigation has `Steer_F_Run_Dir` and `Steer_B_Run_Dir` (both −1 on
  AGV 16). The wheel driver has its own `Run_Dir` key, stored as `m_Run_Dir` (1 on AGV 16). Both are applied, one
  after the other.
- **Two members named `m_last_time`.** `CanDev` has one, which both CAN drivers inherit and use for the traction
  drive or the sensor. `HinsonRfidReader` declares its own.
- **`front_mgs` is not always the front sensor.** `m_msgs[0]` to `[3]` are the front, back, left and right sensors.
  `front_mgs` and `back_mgs` point to the leading and trailing one for the current travel mode (`:605-631`).
- **File-level variables.** `rt_bs`, `rt_speed` and `rotate_action` are not members of any class. They are
  variables in `inav_mag_ds.cpp` (`:44-45`, `:74`) that only that file can see.
- **Local variables.** `real_angle`, `cur_pos`, `delta_dis_diff` and `current_speed_limit` exist only inside one
  function, so they do not appear in the diagram.

## Notation and variables

**Conventions:**

- Scalars are lowercase italic: $e_y$, $k_p$.
- Vectors are bold lowercase, always columns: $\mathbf{e}$.
- Matrices are bold uppercase: $\mathbf{K}_p$.
- Each vector and matrix is given with its dimension, such as $\mathbb{R}^2$ or $\mathbb{R}^{2 \times 2}$.
- A subscript $k$ is the tick index of the navigation timer. Where it is omitted, the value is the current tick's.
- A subscript $n$ counts the frames from one tape sensor, which arrive on their own clock. A subscript in
  parentheses, as in $\tilde{m}_{(2)}$, is a rank by size.
- Angles are in degrees, as in the code. Lengths are in mm and speeds in mm/s.
- A bar on a speed, a velocity or a yaw rate marks a target: $\bar{v}_t$ is the target travel speed and
  $\bar{\mathbf{v}}_f$ is the velocity the law wants at the front wheel, not measured ones. On the two sensor
  values $\bar{m}$ and $\bar{z}$ the bar means "after the driver's filter" instead.
- The subscript $cmd$ marks a value sent to a wheel drive: $v_{cmd,f}$ is the speed commanded to the front wheel.
  It equals $\bar{v}_t$ only while the wheel points along the travel axis.
- A hat marks a unit vector, of length 1: $\hat{\mathbf{x}}$.
- Numbers that remain in the equations are geometry or unit conversion, not settings: $90^\circ$, $180^\circ$,
  $\tfrac{1}{2}$ and $\pi / 180$.

**Two meanings of the subscripts $f$ and $b$:**

- On **errors** ($e_{y,f}$, $e_{y,b}$) they mean the leading and trailing tape sensor in the direction of travel. The
  physical sensors swap roles with the travel mode (`:602-633`).
- On **wheels** ($\bar{\mathbf{v}}_f$, $v_{cmd,f}$, $\delta_f$ and the $b$ versions) they mean the physical front and back
  wheel, which never swap.

**The error is named by axis.** The error vector is bold, $\mathbf{e} = [e_y, e_\theta]^\top$: where the body is
relative to the edge frame, sideways and in heading. Its entries are scalars in italics: $e_y$ in mm and $e_\theta$ in
degrees. $e_{y,f}$ and $e_{y,b}$ are the same lateral error taken at the leading and the trailing sensor, and
$\Delta e_{y,k}$ and $\Delta e_{y,max}$ are scalars too.

**The error is the actual pose minus the reference.** $e_y$ is positive when the body is to the left of the tape,
looking along the travel direction, and $e_\theta$ is positive when the body is turned counter-clockwise from the
edge. Control texts often use the opposite sign (reference minus actual).

### Parameters: configured or hardcoded

All config keys are under `INavMagDS` in `iconfig.yaml` unless noted, and are loaded in `loadParam` (`:3309`) `[v]`.

| Symbol | Unit | Meaning | Source | Sample value |
|---|---|---|---|---|
| $t_s$ | s | Tick period | Hardcoded, `NAV_TIME_SETP` (`:99`), in ms | 0.02 |
| $k_p$ | 1/mm | Proportional gain on $e_y$ | Key `kp` | 0.005 |
| $k_d$ | 1/mm | Derivative gain on $\Delta e_{y,k}$ | Key `kd` | 0.006 |
| $k_a$ | 1/deg | Proportional gain on $e_\theta$ | Key `ka` | 0.08 |
| $\Delta e_{y,max}$ | mm | Largest change in $e_y$ per tick passed to the derivative term | Key `max_delta_diff` → `m_max_delta_diff` (`:3382`). Member default 5 (`:343`). AGV 16's file also has 8 (read 2026-12-01). | 8 |
| $c_{y,max}$ | none | Limit on the lateral correction | Hardcoded, `dis_influence_factor` (`:396`). No config key. | 0.4 |
| $c_{\theta,max}$ | none | Limit on the heading correction | Hardcoded, `angle_influence_factor` (`:395`). No config key. | 0.3 |
| $m_{max}$ | mm | Largest offset a sensor can report, either side of its centre | Sensor hardware (CNS-MGS-160N manual). Not in the code or the config. | 75 |
| $T_m$ | s | Time between two frames from one tape sensor | A setting inside the sensor ("CAN broadcast time"). Not in the code or the config. | 0.01 on AGV 16, from a CAN log |
| $g$ | mm | Offset added to a sensor's reading | Key `gain` under each sensor in `MagSensor` (`iElement/src/hinson_mgs.cpp:198`) | 0 |
| $\ell$ | mm | Distance between the two sensors in use | Key `mgs_distance_fb` driving, `mgs_distance_lr` strafing | 2454, 1494 |
| $\rho$ | mm | Distance of each wheel from the body centre | Keys `auto_f_rho`, `auto_b_rho` | 876 |
| $\delta_{max}$ | deg | Steering limit applied in the wheel driver | Keys `min_angle`, `max_angle` under each `TongYiSteerWheelII` wheel | 120 |
| $t_c$ | s | Period at which the wheel commands are sent to the drives | Hardcoded, `AGV_TIMER_LOOP` (`GalaxyBattleShip/hardware_ptr.h:51`), in ms | 0.05 |
| $n_r$ | none | Traction reduction: motor turns per turn of the drive wheel | Key `gear_ratio_r` under each `TongYiSteerWheelII` wheel | 32 |
| $n_t$ | none | Steering reduction: motor turns per turn of the steering axis | Key `gear_ratio_t`, same place | 315 |
| $D_w$ | mm | Diameter of the drive wheel | Key `diameter`, same place | 200 |
| $N_{rev}$ | counts | Position counts per motor revolution, as the drive reports them | Keys `cycle_pulse_r` and `cycle_pulse_t`, same place | 65536 |
| $\omega_{t,max}$ | rpm | Speed limit of the steering motor during a move | Key `max_turn_motor_speed`, same place | 3000 |
| $\dot{\delta}_{max}$ | deg/s | Fastest steering rate, $6\, \omega_{t,max} / n_t$ | Derived | 57 |
| $v_{min}$ | mm/s | Lowest travel speed while moving | Key `run_min_speed` | 70 |
| $v_{max}$ | mm/s | Cap on travel speed, by travel mode and load | Four keys, see [Speed planning](#speed-planning) | 200 to 1000 |
| $a_{acc}$ | mm/s² | Acceleration of the ramp | Key `run_speed_acc`, in mm/s per ms | 200 |
| $a_{dec}$ | mm/s² | Deceleration of the ramp | Key `run_speed_dec`, in mm/s per ms | 120 |
| $a_{stop}$ | mm/s² | Deceleration of the final stop | Key `run_speed_dec_over`, in mm/s per ms | 500 |
| $d_{stop}$ | mm | Length of the slow final approach before a stop | Key `run_stop_region` | 500 |
| $d_{pre}$ | mm | Remaining distance at which the final stop begins | Key `pre_stop_distance` | 10 |
| $d_{tag}$ | mm | Distance before the node at which the end tag is detected | Key `tag_pre_detect_dis` | 55 |
| $k_{p,arc}$, $k_{d,arc}$ | deg/mm | Gains of the arc law | Keys `kp_arc`, `kd_arc` | 0.004, 0.004 |

### Signals: measured or computed each tick

| Symbol | Unit | Meaning | Code name |
|---|---|---|---|
| $k$ | | Tick index of the navigation timer | |
| $n$ | | Index of the frames arriving from one tape sensor | |
| $t_n$ | s | Arrival time of frame $n$ | |
| $m$ | mm | Position of the tape centre along a sensor bar, as the sensor reports it: a whole number from $-m_{max}$ to $m_{max}$. $m_n$ is the reading in frame $n$. | `center` in `dealCanFrame` |
| $z$ | none | Tape-seen flag of a frame: 1 if tape was seen, 0 if not. $z_n$ belongs to frame $n$. | `lost_tap_cache[]`, inverted |
| $\tilde{m}$ | mm | A reading as the driver stores it: $m_n$, or 0 when $z_n = 0$ | `data_cache[]` in the sensor driver |
| $\bar{m}$ | mm | A sensor's reading after the driver's filter and offset. $\bar{m}_k$ is the value at tick $k$. | Output of `getCenterData` |
| $\bar{z}$ | none | "On tape" as navigation gets it: 1 only if all five frames in the window saw tape | Return value of `getCenterData`; `on_tap_f`, `on_tap_b` |
| $e_{y,f}$ | mm | Tape offset at the leading sensor: its $\bar{m}$ | `m_dis_diff[0]` |
| $e_{y,b}$ | mm | Tape offset at the trailing sensor: its $\bar{m}$, negated | `m_dis_diff[1]` |
| $e_y$ | mm | Lateral error: how far the body centre is to the left of the tape, measured along the sensor bars (a scalar) | `rt_bs.normal` |
| $y_c$ | mm | True perpendicular distance of the body centre from the tape centre line, positive to the left of travel. Not computed by the code; $e_y = y_c / \cos e_\theta$. | |
| $e_\theta$ | deg | Heading error: the body's heading minus the edge's heading, counter-clockwise positive | `m_angle_diff` |
| $\Delta e_{y,k}$ | mm | Change in $e_y$ since the last tick, after its limit (a scalar) | `delta_dis_diff` |
| $r_y$, $r_\theta$ | none | Lateral and heading corrections before their limits | |
| $c_y$ | none | Lateral correction after its limit, as a fraction of $\bar{v}_t$ | `dis_adj_v` |
| $c_\theta$ | none | Heading correction after its limit, as a fraction of $\bar{v}_t$ | `vf`, `vb` |
| $\beta$ | deg | Angle from the body's front $\hat{\mathbf{x}}$ to its travel axis $\hat{\mathbf{t}}$: 0 forward, 180 backward, 90 leftside, −90 rightside | `m_angle_base` |
| $\bar{\omega}$ | rad/s | Target yaw rate of the body while tracking, counter-clockwise positive: $\bar{v}_t c_\theta / \rho$, which is $-\bar{v}_t k_a e_\theta / \rho$ inside the limit | Not a variable in the code; it follows from the rotate term |
| $\bar{v}_t$ | mm/s | Target travel speed: how fast the body should move along its travel axis $\hat{\mathbf{t}}$. It comes from the speed ramp and is never negative. A wheel's commanded speed can be larger. | `m_last_run_ctrl_speed` |
| $v_{edge}$ | mm/s | Speed the edge asks for | `m_cur_path->max_speed` |
| $v_{cruise}$ | mm/s | Cruise speed for the edge, after the caps | `m_run_speed_limit` |
| $v_{lim}$ | mm/s | Speed the ramp is heading for this tick | `current_speed_limit` |
| $v_{end}$ | mm/s | Speed wanted at the end of the edge | `m_end_part_speed_limit` |
| $d$ | mm | Remaining distance at which braking starts | `m_decelerate_distance` |
| $s$ | mm | Distance travelled along the current edge | `m_segment_mileage` |
| $v_{cmd,f}$, $v_{cmd,b}$ | mm/s | Drive speed commanded to the front and back wheel: the length of the wheel's target velocity, not the travel speed | `ctrl_decision_f[0]`, `ctrl_decision_b[0]` |
| $\delta_f$, $\delta_b$ | deg | Steering angle commanded to the front and back wheel | `ctrl_decision_f[1]`, `ctrl_decision_b[1]` |
| $\omega$ | deg/s | Yaw rate during rotation in place | `m_last_turn_ctrl_speed` |
| $\Delta s_f$, $\Delta s_b$ | mm | Distance each wheel rolled in one tick | `steer_rt_pos_dev[0]`, `[1]` |
| $\Delta\theta$ | rad | Body rotation in one tick during rotation in place | `real_angle` (stored in degrees) |

### Vectors

| Symbol | Dimension | Entries | Meaning |
|---|---|---|---|
| $\mathbf{y}$ | $\mathbb{R}^2$ | $[e_{y,f}, e_{y,b}]^\top$ | Measurement: the two tape offsets |
| $\mathbf{e}$ | $\mathbb{R}^2$ | $[e_y, e_\theta]^\top$ | Tracking error: lateral offset and heading error |
| $\mathbf{r}$ | $\mathbb{R}^2$ | $[r_y, r_\theta]^\top$ | Corrections before their limits |
| $\mathbf{c}$ | $\mathbb{R}^2$ | $[c_y, c_\theta]^\top$ | Corrections after their limits |
| $\mathbf{d}(\alpha)$ | $\mathbb{R}^2$ | $[\cos\alpha, \sin\alpha]^\top$ | Unit vector at angle $\alpha$ in the body frame |
| $\hat{\mathbf{x}}$, $\hat{\mathbf{y}}$ | $\mathbb{R}^2$ | $[1, 0]^\top$, $[0, 1]^\top$ in the body frame | Unit vectors fixed to the body: out of its front and out of its left side |
| $\hat{\mathbf{x}}_e$, $\hat{\mathbf{y}}_e$ | $\mathbb{R}^2$ | $[1, 0]^\top$, $[0, 1]^\top$ in the edge frame | Unit vectors fixed to the edge: along the tape in the direction of travel, and to its left |
| $\hat{\mathbf{t}}$ | $\mathbb{R}^2$ | $\mathbf{d}(\beta)$ in the body frame | Unit vector along the body's travel axis: the way the body moves when it applies no correction |
| $\hat{\mathbf{z}}$ | none | Out of the floor plane | Unit vector pointing up out of the floor: the axis the body turns about, counter-clockwise positive |
| $\mathbf{r}_f$, $\mathbf{r}_b$ | $\mathbb{R}^2$ | $\rho\,\hat{\mathbf{x}}$, $-\rho\,\hat{\mathbf{x}}$ | Position of the front and back wheel, from the body centre |
| $\bar{\mathbf{v}}$ | $\mathbb{R}^2$ | $\bar{v}_t\,(\hat{\mathbf{t}} - c_y\,\hat{\mathbf{y}}_e)$ | Target velocity of the body centre, in mm/s. $c_y$ is $k_p e_y$ plus the derivative term, inside its limit. |
| $\bar{\mathbf{v}}_f$, $\bar{\mathbf{v}}_b$ | $\mathbb{R}^2$ | $[\bar{v}_{i,1}, \bar{v}_{i,2}]^\top$ in the body frame | Target velocity at the front and back wheel, in mm/s: $\bar{\mathbf{v}}$ plus the part that comes from turning. Its length is the wheel speed $v_{cmd,i}$ and its angle from $\hat{\mathbf{x}}$ the steering angle $\delta_i$ |
| $\mathbf{u}$ | $\mathbb{R}^4$ | $[v_{cmd,f}, \delta_f, v_{cmd,b}, \delta_b]^\top$ | Input vector: what is sent to the two wheel drives each tick |

### Matrices

| Symbol | Dimension | Meaning |
|---|---|---|
| $\mathbf{K}_p$ | $\mathbb{R}^{2 \times 2}$ | Proportional gains, diagonal |
| $\mathbf{K}_d$ | $\mathbb{R}^{2 \times 2}$ | Derivative gains; only the lateral entry is non-zero |
| $\mathbf{B}$ | $\mathbb{R}^{4 \times 3}$ | Mixing matrix: turns travel, slide and rotate into the two wheel velocities |
| $\mathbf{F}$ | $\mathbb{R}^{2 \times 2}$ | How the error changes per mm travelled with no correction |
| $\mathbf{G}$ | $\mathbb{R}^{2 \times 2}$ | How the corrections change the error per mm travelled |
| $\mathbf{A}$ | $\mathbb{R}^{2 \times 2}$ | Closed loop: $\mathbf{A} = \mathbf{F} + \mathbf{G}\mathbf{K}_p$ |

### The input vector, entry by entry

$\mathbf{u} = [v_{cmd,f}, \delta_f, v_{cmd,b}, \delta_b]^\top \in \mathbb{R}^4$ is the only output of the navigation to the
drives (`:3291-3292`) `[v]`.

| Entry | Symbol | Unit | Meaning |
|---|---|---|---|
| 1 | $v_{cmd,f}$ | mm/s | Rolling speed of the front wheel along the direction it is steered to. Positive in forward and leftside travel, negative in backward and rightside travel. |
| 2 | $\delta_f$ | deg | Steering angle of the front wheel in the body frame. 0° points along the body's forward axis and 90° along its $+y$ axis. |
| 3 | $v_{cmd,b}$ | mm/s | Rolling speed of the back wheel, same convention as $v_{cmd,f}$ |
| 4 | $\delta_b$ | deg | Steering angle of the back wheel, same convention as $\delta_f$ |

How each entry is computed is in step 5 of the tracking law, and how large each can get is in
[How large the wheel commands get](#how-large-the-wheel-commands-get).

- **Before sending**, each speed is multiplied by a per-wheel direction constant (keys `Steer_F_Run_Dir`,
  `Steer_B_Run_Dir`, both −1 in the sample config).
- **In the driver**, each angle is clamped to $\pm\delta_{max}$ without reporting it
  (`iElement/src/tongyi_steer_wheel.cpp:34-37`) `[v]`.
- **When $\bar{v}_t = 0$**, both speeds are set to 0 and both angles keep their last values (`:1753-1759`).

## Vehicle and measurements

- **Wheels:** two steer-drive wheels, one in front of the body centre and one behind. The code has them on the
  body's $x$ axis, each $\rho$ from the centre; Hito's wheel drawing has them slightly off it (see
  [The law as kinematics](#the-law-as-kinematics)).
- **Sensors:** four tape sensors. Forward and backward travel use the front / back pair; strafing uses the left /
  right pair. The pair and its spacing $\ell$ are chosen in `initModeRelatedParams` (`:592`) `[v]`.
- **Travel mode:** forward, backward, leftside or rightside, from the edge's orientation (`getMainPathMoveMode`,
  `:511`). It sets $\beta$ (`calc_angle_base`, `:942`).

### How $e_{y,f}$ and $e_{y,b}$ are obtained

`[v]`, from `iElement/src/hinson_mgs.cpp` and `calc_diff` (`:2007`).

The result is step 7, the main relationship: the two errors the control law uses are the filtered readings of the
leading and trailing sensors. Steps 1 to 6 show where each filtered reading comes from.

**Two clocks are involved, and they are not synchronised:**

| Clock | Index | Period | What runs on it |
|---|---|---|---|
| Sensor frames | $n$ | $T_m$, a setting inside the sensor | `dealCanFrame`, on the I/O thread, each time a frame arrives |
| Navigation ticks | $k$ | $t_s$ | `getCenterData` and the rest of the law, on the navigation timer |

Frame $n$ arrives at time $t_n$, and $t_n - t_{n-1} = T_m$. The subscript $n$ counts frames from one sensor; it is
not the tick index $k$.

1. **The sensor measures and sends.** Each tape sensor is a bar that finds the tape centre itself. Frame $n$ carries
   one reading $m_n$, the position of the tape centre along the bar at time $t_n$, and a flag $z_n$ that is 1 when
   tape was seen and 0 when it was not (`dealCanFrame`, `hinson_mgs.cpp:86-109`). $m_n$ is a whole number of
   millimetres from $-m_{max}$ to $m_{max}$; see [What a sensor can output](#what-a-sensor-can-output).
2. **The driver stores each frame as it arrives** (`updateOriginData`, `hinson_mgs.cpp:143-155`). A frame with no
   tape is stored as 0:

   ```math
   \tilde{m}_n =
   \begin{cases}
   m_n & \text{if } z_n = 1 \\
   0 & \text{if } z_n = 0
   \end{cases}
   ```

   It keeps the five most recent stored values and their flags, overwriting the oldest. The five is hardcoded
   (`CACHE_SIZE`).
3. **At tick $k$, navigation asks for a value** (`getCenterData`, `hinson_mgs.cpp:34-60`). Let $n$ be the newest
   frame that has arrived by then. The driver looks at this window, oldest first:

   ```math
   \begin{array}{lccccc}
   \text{stored value} & \tilde{m}_{n-4} & \tilde{m}_{n-3} & \tilde{m}_{n-2} & \tilde{m}_{n-1} & \tilde{m}_{n} \\
   \text{arrived at} & t_n - 4T_m & t_n - 3T_m & t_n - 2T_m & t_n - T_m & t_n
   \end{array}
   ```

   The window covers the last $4 T_m$ of readings.
4. **It sorts the five values by size.** This step discards the time order. The same five values, smallest first,
   are written with the rank in parentheses:

   ```math
   \tilde{m}_{(1)} \le \tilde{m}_{(2)} \le \tilde{m}_{(3)} \le \tilde{m}_{(4)} \le \tilde{m}_{(5)}
   ```

   $\tilde{m}_{(1)}$ is the smallest of the five and $\tilde{m}_{(5)}$ the largest, whenever they arrived.
5. **It drops the smallest and the largest, averages the middle three, and adds the offset $g$.** This is the value
   navigation gets at tick $k$:

   ```math
   \bar{m}_k = \tfrac{1}{3}\left(\tilde{m}_{(2)} + \tilde{m}_{(3)} + \tilde{m}_{(4)}\right) + g
   ```

   Key `negative_dir` then flips the sign of $\bar{m}_k$ for a sensor mounted the other way round (0 for all four
   sensors in the sample config).
6. **It reports "on tape" only if all five frames in the window saw tape:**

   ```math
   \bar{z}_k = z_{n-4}\, z_{n-3}\, z_{n-2}\, z_{n-1}\, z_n
   ```

7. **The main relationship: navigation picks the pair for the travel mode** (`:602-633`) and takes the two filtered
   readings as the errors, the trailing one negated:

   ```math
   \boxed{\; e_{y,f} = \bar{m}_{lead}, \qquad e_{y,b} = -\bar{m}_{trail} \;}
   ```

   where *lead* and *trail* are the sensors at the leading and trailing end in the direction of travel
   (`:2033`, `:2055`, `:2075`). The minus sign puts both readings in the same left-right sense `[i]`.

**A worked example,** with one bad reading in the window and $g = 0$:

| | Oldest | | | | Newest |
|---|---|---|---|---|---|
| Frame | $n-4$ | $n-3$ | $n-2$ | $n-1$ | $n$ |
| Arrived at | $t_n - 4T_m$ | $t_n - 3T_m$ | $t_n - 2T_m$ | $t_n - T_m$ | $t_n$ |
| Stored value $\tilde{m}$ (mm) | 3 | 4 | 44 | 5 | 4 |
| Sorted by size (mm) | 3 | 4 | 4 | 5 | 44 |
| Rank | $(1)$, dropped | $(2)$ | $(3)$ | $(4)$ | $(5)$, dropped |

The result is $\bar{m}_k = (4 + 4 + 5) / 3 = 4.33$ mm. The 44 never reaches the control law.

<!-- widget: median-filter -->

**What the two clocks imply** `[i]`:

- **Frames per tick:** $t_s / T_m$ new frames arrive between two ticks. With the 10 ms recorded on AGV 16 that is
  two, so consecutive ticks share three of their five frames.
- **Delay:** for a reading that changes steadily, the sorted order is the time order, and the middle three average
  to the value from two frames back. The filter delays by $2 T_m$, plus up to $T_m$ of waiting for the next tick.
- **After the tape returns,** "on tape" needs five good frames in a row: $5 T_m$.
- **No lock:** the cache is written on the I/O thread and copied on the navigation thread with no lock between them
  (`hinson_mgs.cpp:38`, `:145-146`), so a tick can read a value and a flag that are one frame apart.

**The branch logic in `calc_diff` has no effect with this driver** `[v]`. `calc_diff` (`:2009-2075`) expects two
centres per sensor and has rules for when they are more than 50 mm apart, and for the edge's fork attribute. The
driver returns the same number for both (`hinson_mgs.cpp:44-45`), so every rule gives $\bar{m}$. The driver can ask
the sensor to follow the left or right branch (`setSelectSide`, `hinson_mgs.cpp:119`), but nothing in the navigation
or vehicle code calls it.

### What a sensor can output

`[v]` for the frame and the driver. The sensor's own range and resolution are from its manual, by way of the sensor
notes in [../hito_mag_sensors/README.md](../hito_mag_sensors/README.md).

![The four tape sensors on the vehicle, and one sensor bar with its 16 sensing points and reading scale](../hito_mag_sensors/figures/agv_mag_sensor_layout.svg "Panel A is the vehicle seen from above, with its four tape sensors: front, back, left and right. Panel B is one sensor bar: 16 sensing points 10 mm apart, and the scale of the reading it sends, from −75 to +75 mm.")

Panel B of @fig:agv-mag-sensor-layout@ is the sensor bar that @fig:sensor-bar@ lets you move the tape under.

<!-- widget: sensor-bar -->

Each frame carries one position and two status bytes. How its bytes are split into fields, and what the strip
status means, is in [Reading a sensor frame, byte by byte](#reading-a-sensor-frame-byte-by-byte).

**The sensor maker's manual** is in this repository:
[cns-mgs-160n_manual_v1.6.6_google_translate.pdf](../hito_mag_sensors/sources/cns-mgs-160n_manual_v1.6.6_google_translate.pdf) (CNS-MGS-160N manual V1.6.6, 75
pages, copied from Drive on 2026-12-02). It is a machine translation; the original Chinese file is not in Drive. Page
numbers below are the ones printed at the foot of its pages.

**The sensor measures more than this frame carries.** From the manual ([section 6.1, p. 26-27](../hito_mag_sensors/sources/cns-mgs-160n_manual_v1.6.6_google_translate.pdf#page=26); [section 7.1, p. 33-35](../hito_mag_sensors/sources/cns-mgs-160n_manual_v1.6.6_google_translate.pdf#page=33); [section 7.3, p. 52-59](../hito_mag_sensors/sources/cns-mgs-160n_manual_v1.6.6_google_translate.pdf#page=52)):

- **Up to three strips.** The sensor can follow three strips at once, which the manual calls left, middle and
  right, and it holds a position for each. A single strip always counts as the middle one. With two, the one nearer
  the bar's centre is the middle one.
- **How many positions reach the host depends on the protocol the sensor is set to:**

| Protocol | What one message carries |
|---|---|
| "CAN-HS", the maker's own CAN protocol: a 4-byte frame sent with the sensor's address as its ID. **This is the one the driver reads.** | Status, strip status, and one position: that of the selected strip |
| CANopen | One message with the selected strip's position, field strength and point count; another with the left, middle and right positions |
| RS232 or RS485 | One reply with the left, middle and right positions |

- **The selected strip** is set by the second byte of the start frame: 0 for straight on (the middle strip), 1 for
  the left strip, 2 for the right strip, 3 for straight on at a fork. The driver always sends 0, because nothing
  calls `setSelectSide` `[v]`.
- **So this firmware gets one position per frame.** Byte 1 tells it whether other strips are in view, and it does
  not look at that.
- **That the vehicles' sensors are set to the 4-byte frame is inferred** `[i]`: the driver discards a frame of any
  other length, and the debug note's CAN log shows the sensors' addresses as IDs with a status code and one
  position. The raw log was not re-read here.
- **The interface was built for two values.** `getCenterData` returns a left and a right value and `calc_diff` has
  rules for both, but this driver fills both with the same number, as noted above.

**Left, right and middle in the firmware source** `[v]`. A search of every source and header file for these names
(2026-12-02, at `185569a`) finds no structure holding three measurements. What exists:

| Where | What it is | Used? |
|---|---|---|
| `enum SIDE_SELECT { Middle = 0, Right = 1, Left = 2 }` (`iElement/magsensors/hinson_mgs.h:22-27`) | The strip the driver asks the sensor to follow, sent as the second byte of the start frame. It is a command, not a measurement. | Only `Middle`. `setSelectSide` has no callers. |
| `left_side`, `right_side` (`hinson_mgs.h:40-41`) | Two integers in the driver | Both are set to the one position in the frame (`hinson_mgs.cpp:149`). `getOriginData`, which returns them, has no callers. |
| `getCenterData(l, r)` (`iPlat/device/magsensor.h`) | Two outputs of the sensor interface | Both get the same filtered value |
| `m_fork_attr`: 0 none, 1 left, 2 right (`inav_mag_ds.cpp:240`, `:496-508`) | An edge's fork attribute, which picks the first or second output | It makes no difference, since the two outputs are equal |
| `left_mag_dias_`, `right_mag_dias_`, with front and back (`iPlat/api/api_data.h:385-386`) | The readings of the four sensors, reported as `LeftMagDias` and so on | Yes, but these are four sensors, not three strips |

- **The enum's codes are the reverse of the manual's** `[i]`. The manual gives 1 for the left strip and 2 for the
  right; the enum has `Right = 1` and `Left = 2`. It has no effect today, but it would matter if fork selection
  were switched on. The manual was read in machine translation, so check the original before relying on this.

**How often a frame is sent:**

- **The sensor sends by itself.** The driver sends one start frame (ID `0x80` + the sensor's address, bytes `88` and
  the branch choice) when it starts, and again whenever a sensor has been silent for key `offline_time_out` (sample
  100 ms) (`GalaxyBattleShip/project.cpp:618-641`, `:708-711`) `[v]`. After that the sensor broadcasts on its own.
- **The period $T_m$ is a setting inside the sensor**, the manual's "CAN broadcast time": 0 (off) to 500 ms, with 5
  to 40 ms recommended ([p. 44](../hito_mag_sensors/sources/cns-mgs-160n_manual_v1.6.6_google_translate.pdf#page=44)). The firmware does not set it or check it.
- **On AGV 16 it was 10 ms,** 100 frames a second from each sensor, according to the debug note's CAN log of
  2026-11-16 (linked from the sensor notes). The log itself was not re-read here, and the setting was not read from
  a sensor.
- **The manual gives the sensor's own response time as 5 ms** ([p. 4](../hito_mag_sensors/sources/cns-mgs-160n_manual_v1.6.6_google_translate.pdf#page=4)).

**The values:**

| Value | Domain | Unit |
|---|---|---|
| What two bytes can carry | Whole numbers from −32768 to 32767 | |
| $m_n$, what the sensor sends | Whole numbers from $-m_{max}$ to $m_{max}$: 151 values with the sample $m_{max}$, and 0 when the tape is centred under the bar | mm |
| $\tilde{m}_n$, what the driver stores | $m_n$, or 0 for a "no tape" frame | mm |
| $\bar{m}$, after the filter and offset | Multiples of ⅓ from $-m_{max} + g$ to $m_{max} + g$ | mm |
| $e_{y,f}$, $e_{y,b}$ | The same as $\bar{m}$ | mm |
| $e_y$ | Multiples of ⅙ from $-m_{max}$ to $m_{max}$, when $g = 0$ | mm |

- **The unit is millimetres** `[i]`. The driver applies no scale factor and the code never names a unit. Millimetres
  follows from the manual (±75 mm to 1 mm) and from how the value is used: it is combined directly with lengths in
  mm, such as $\ell$, and with gains per mm.
- **The driver does not check the range.** A value outside $\pm m_{max}$ would be used as it is.
- **Which end of the bar reads positive is not confirmed.**
- **What the sensor sends at the edge of its range, or over two strips, was not tested.** With two strips byte 1
  changes, for example from `02` to `06`, and bytes 2 and 3 give the position of the one strip the sensor is
  following. The debug note recorded exactly that on AGV 16's left sensor.

**When a sensor loses the tape** `[v]`:

- **The driver** stores 0 for each "no tape" frame, and reports "not on tape" until five frames in a row have seen
  tape again. One lost frame does not change $\bar{m}$. With two, three and four lost frames among the five,
  $\bar{m} - g$ steps to ⅔, ⅓ and then 0 of the last reading, one step per $T_m$.
- **The straight-edge law does not look at the "on tape" flag.** `calc_diff` (`:2007-2090`) uses $\bar{m}$ either
  way, so a sensor that has lost the tape reads as "no error at this end".
- **Only the tape-lost guard acts on the flag** (see [Progress along the edge](#progress-along-the-edge)).
- **The arc law does use the flag:** a wheel whose sensor is off the tape holds its last angle (`:1776-1777`).

### Reading a sensor frame, byte by byte

`[v]` for what the driver does (`dealCanFrame`, `iElement/src/hinson_mgs.cpp:86-109`). The layout is the sensor
maker's "CAN-HS" protocol, from the manual ([section 7.2.4, p. 45-48](../hito_mag_sensors/sources/cns-mgs-160n_manual_v1.6.6_google_translate.pdf#page=45)).

<!-- widget: can-frame -->

**What arrives.** A CAN frame has an identifier, a length, and up to eight data bytes. For a tape sensor:

| Part | Size | Content | Meaning |
|---|---|---|---|
| Identifier | 11 bits | The sensor's address: key `node_id`, 33 to 36 in the sample config (`0x21` to `0x24`) | Which sensor sent the frame. The driver is called only for its own identifier (`hinson_mgs.cpp:29`). |
| Length | 4 bits | 4 | How many data bytes follow |
| Data byte 0 | 8 bits | Sensor status | 0 is normal. Anything else is a sensor fault. |
| Data byte 1 | 8 bits | Strip status | Which strips the sensor sees: one bit each for left, middle and right. See below. |
| Data bytes 2 and 3 | 16 bits | Position $m_n$ | Where the selected strip is along the bar, in mm: one signed number, high byte first |

**The strip status, byte 1.** The sensor can see up to three strips of tape under its bar at once. It names them by
where they lie across the bar: left, middle and right. Byte 1 has one bit for each, and a bit is 1 when that strip is
seen. Written as a number, the byte is the sum of the values of the bits that are set, which is what "added
together" means: left counts 1, middle counts 2, right counts 4.

| Byte 1 | Bits 2, 1, 0 (right, middle, left) | Sum | Strips seen |
|---|---|---|---|
| `00` | 0 0 0 | 0 | None: no tape under the bar |
| `02` | 0 1 0 | 2 | Middle only. **The normal case:** one tape. |
| `03` | 0 1 1 | 2 + 1 | Middle and left |
| `06` | 1 1 0 | 4 + 2 | Middle and right. Recorded on AGV 16 when a second signal appeared. |
| `07` | 1 1 1 | 4 + 2 + 1 | All three |
| `01`, `04`, `05` | 0 0 1, 1 0 0, 1 0 1 | 1, 4, 4 + 1 | Left or right without a middle strip. Not expected: see the next point. |

- **One strip is always "middle"**, wherever it is under the bar. Left and right appear only when there is more than
  one strip: with two, the one nearer the bar's centre is the middle one and the other is left or right of it
  ([manual p. 26-27](../hito_mag_sensors/sources/cns-mgs-160n_manual_v1.6.6_google_translate.pdf#page=26)).
- **The position in bytes 2 and 3 belongs to one strip only,** the selected one, which is the middle strip unless
  the driver asks otherwise. It never does.
- **The driver uses byte 1 as yes or no.** Zero means no tape. Any other value means tape, and how many strips there
  are is not looked at (`hinson_mgs.cpp:100`, `:146`).

**The driver's steps** on each frame, in order (`hinson_mgs.cpp`):

1. **Length** (`:88`). If it is not 4, store 0 with "no tape" and stop.
2. **Sensor status** (`:93`). If byte 0 is not 0, raise "mag sensor error", store 0 with "no tape" and stop.
3. **Sign of life** (`:99`). Note the time. A sensor is "alive" only while frames keep reaching this step.
4. **Strip status** (`:100`). If byte 1 is 0, store 0 with "no tape".
5. **Position** (`:102`). Otherwise join bytes 2 and 3 into one signed 16-bit number. With $b_2$ and $b_3$ the two
   bytes as numbers from 0 to 255:

   ```math
   m_n =
   \begin{cases}
   256\, b_2 + b_3 & \text{if } b_2 < 128 \\
   256\, b_2 + b_3 - 65536 & \text{if } b_2 \ge 128
   \end{cases}
   ```

6. **Store** (`:103`, `:143-149`). Put $m_n$ in the five-frame cache with $z_n = 1$.

**Worked examples.** These are built from the layout, not captured from a vehicle:

| Data bytes | Sensor status | Strips | Position | What the driver stores |
|---|---|---|---|---|
| `00 02 00 0C` | Normal | Middle | 256 × 0 + 12 = +12 mm | 12, tape seen |
| `00 02 FF F2` | Normal | Middle | 256 × 255 + 242 − 65536 = −14 mm | −14, tape seen |
| `00 06 00 05` | Normal | Middle and right | +5 mm | 5, tape seen. The second strip goes unnoticed. |
| `00 00 00 00` | Normal | None | Not read | 0, no tape |
| `01 02 00 0C` | Fault | Not read | Not read | 0, no tape, and a sensor error |
| Three bytes only | Not read | Not read | Not read | 0, no tape |

**What the manual confirms, and what it leaves open:**

- **Confirmed:** the identifier is the sensor's address, the length is 4, byte 0 is the sensor status, byte 1 is the
  strip status with the values 4, 2 and 1, and bytes 2 and 3 are the position of the selected strip
  ([p. 47](../hito_mag_sensors/sources/cns-mgs-160n_manual_v1.6.6_google_translate.pdf#page=47), with an example on [p. 48](../hito_mag_sensors/sources/cns-mgs-160n_manual_v1.6.6_google_translate.pdf#page=48)).
- **Byte order is not stated for this protocol.** "High byte first" is what the driver assumes. The manual's
  serial-protocol example uses the same order and the same form for a negative number, `FF F2` for −14 mm
  ([p. 35](../hito_mag_sensors/sources/cns-mgs-160n_manual_v1.6.6_google_translate.pdf#page=35)) `[i]`.
- **Three-byte frames are the sensor's other output mode,** one bit per sensing point ([p. 49](../hito_mag_sensors/sources/cns-mgs-160n_manual_v1.6.6_google_translate.pdf#page=49)). The
  manual's sequence diagram shows the sensor sending 3-byte frames until it receives the start frame, and 4-byte
  frames after it ([p. 46](../hito_mag_sensors/sources/cns-mgs-160n_manual_v1.6.6_google_translate.pdf#page=46)) `[i]`. That fits the firmware: 3-byte frames never reach step 3, so a
  sensor that has restarted looks silent, and the driver sends the start frame again.

**The start frame,** from the driver to the sensor (`sendHandShakeFrm`, `hinson_mgs.cpp:156-165`; manual
[p. 46](../hito_mag_sensors/sources/cns-mgs-160n_manual_v1.6.6_google_translate.pdf#page=46)):

| Part | Content |
|---|---|
| Identifier | `0x80` + the sensor's address |
| Length | 2 |
| Data byte 0 | `88`, fixed |
| Data byte 1 | The strip to follow: 0 straight on, 1 left, 2 right, 3 straight on at a fork (the manual's values). The driver always sends 0. |

### From the measurement to the error

**Three frames are involved.** All are right-handed, seen from above, with angles counter-clockwise:

| Frame | Origin | Axes | What is expressed in it |
|---|---|---|---|
| Map | A fixed point on the floor, from `map.json` | $x_{map}$ and $y_{map}$ of the node coordinates | The reported pose. Each edge runs at its own heading in this frame. |
| Edge | The start node of the current edge | $x_e$ along the edge toward its end node, $y_e$ to the left of it | Progress $s$ along $x_e$, and the true lateral offset $y_c$ and heading $e_\theta$ of the body |
| AGV | The body centre | $x$ forward, $y$ to the left | Sensor and wheel positions, the travel direction $\beta$, and the target wheel velocities $\bar{\mathbf{v}}_f$, $\bar{\mathbf{v}}_b$ |

The edge frame is used here to explain the error. The code does not name it; it keeps only $s$, $e_y$ and $e_\theta$. When
the travel mode is not forward, the AGV's $x$ axis does not point along $x_e$: the travel direction $\beta$ does.

<!-- widget: error-geometry -->

The error $\mathbf{e} \in \mathbb{R}^2$ is computed from the measurement $\mathbf{y} \in \mathbb{R}^2$ (`:2084`)
`[v]`:

```math
\mathbf{y} = \begin{bmatrix} e_{y,f} \\ e_{y,b} \end{bmatrix},
\qquad
\mathbf{e} = \begin{bmatrix} e_y \\ e_\theta \end{bmatrix}
= \begin{bmatrix} \tfrac{1}{2}(e_{y,f} + e_{y,b}) \\ \operatorname{atan2}(e_{y,f} - e_{y,b},\ \ell) \end{bmatrix}
```

- **$e_y$** is the average of the two offsets: how far the body centre is from the tape.
- **$e_\theta$** comes from their difference over the sensor spacing: if the leading end is further off the tape than
  the trailing end, the body is turned relative to the tape.

**Is the geometry right?** Yes, for a straight tape `[i]`. Put the body centre a perpendicular distance $y_c$ to
the left of the tape centre line and turn the body by $e_\theta$. Each bar lies at right angles to the travel axis,
$\ell / 2$ ahead of or behind the centre, so the tape crosses the two bars at

```math
e_{y,f} = \frac{y_c + \tfrac{\ell}{2} \sin e_\theta}{\cos e_\theta},
\qquad
e_{y,b} = \frac{y_c - \tfrac{\ell}{2} \sin e_\theta}{\cos e_\theta}
```

Putting these into the two formulas of the code gives

```math
\tfrac{1}{2}(e_{y,f} + e_{y,b}) = \frac{y_c}{\cos e_\theta},
\qquad
\operatorname{atan2}(e_{y,f} - e_{y,b},\ \ell) = \operatorname{atan2}(\ell \tan e_\theta,\ \ell) = e_\theta
```

- **The heading is exact.**
- **The lateral error is $y_c / \cos e_\theta$,** the offset measured along the bars, not the perpendicular distance
  $y_c$. Inside the sensors' range the two differ by at most 0.02 mm when driving and 0.06 mm when strafing, with
  the sample values.
- **Checked numerically** in all four travel modes, with the sensor positions from @fig:agv-mag-sensor-layout@: 80,000 random
  poses, and both identities held to rounding error.
- **What it relies on:** the tape is straight between the two sensors; each bar is at right angles to the travel
  axis; and the two sensors are $\ell / 2$ either side of the body centre. The sample $\ell$ values are exactly
  twice the sensor distances in the layout drawing (2 × 1227 and 2 × 747 mm).
- **The minus sign in $e_{y,b}$** is right if the two sensors of a pair count in opposite directions. The debug note
  recorded that for the left and right pair on AGV 16: −47 and +54 for the same position. It was not confirmed for
  the front and back pair.
- **Resolution:** one millimetre of difference between the two readings is $\arctan(1 / \ell)$ of heading: 0.023°
  driving and 0.038° strafing, with the sample values.

## Tracking law on straight edges

The law is read here in two passes. The first is kinematics: what the body is asked to do, and what that means at
each wheel. The second is the code, `calc_ctrl_decision` (`:1636-1765`), with each of its terms matched to the first
pass.

### The law as kinematics

`[i]`: the code does not state the law this way. The equations below give the same wheel commands as the code's;
[the second pass](#the-same-law-as-the-code-computes-it) shows the match term by term.

**Three unit vectors carry all the geometry.**

| Unit vector | Fixed to | Points |
|---|---|---|
| $\hat{\mathbf{y}}_e$ | The edge | To the left of the tape, looking along the travel direction. Its partner $\hat{\mathbf{x}}_e$ points along the tape. |
| $\hat{\mathbf{t}}$ | The body | Along the body's travel axis: out of its front when driving forward, out of its left side when strafing left, and so on. It is at the angle $\beta$ from the body's front $\hat{\mathbf{x}}$, and the travel mode sets $\beta$. |
| $\hat{\mathbf{y}}$ | The body | Out of the body's left side. |

**The two errors say where the body is against the tape.**

- **$e_y$ is the lateral error:** how far the body centre is to the left of the tape, along $\hat{\mathbf{y}}_e$.
- **$e_\theta$ is the heading error:** the angle from the tape direction $\hat{\mathbf{x}}_e$ round to the travel
  axis $\hat{\mathbf{t}}$. With no heading error the travel axis lies along the tape.

**What the body is asked to do.** A rigid body on the floor has a velocity and a yaw rate, and the law sets a target
for each. Each error is multiplied by a gain, $k_p$ for the lateral error and $k_a$ for the heading error, and
$\bar{v}_t$ is the travel speed from the speed ramp:

```math
\bar{\mathbf{v}} = \bar{v}_t \left(\hat{\mathbf{t}} - k_p\, e_y\, \hat{\mathbf{y}}_e\right),
\qquad
\bar{\omega} = -\frac{\bar{v}_t\, k_a\, e_\theta}{\rho}
```

| Part | What it asks for |
|---|---|
| $\bar{v}_t\, \hat{\mathbf{t}}$ | Travel: move along the body's travel axis at the travel speed |
| $-\bar{v}_t\, k_p\, e_y\, \hat{\mathbf{y}}_e$ | Slide: move straight towards the tape, in proportion to the lateral error. It is zero on the tape and changes side with the error. |
| $\bar{\omega}$ | Turn: rotate about the body centre, in proportion to the heading error, in rad/s. Counter-clockwise is positive, so the minus sign turns the travel axis back onto the tape. |

$k_p e_y$ and $k_a e_\theta$ are plain numbers, fractions of the travel speed. The code also adds a small derivative
term to the first and holds each within a limit. The second pass names the results $c_y$ and $c_\theta$; steps 1 to
3 there give them in full.

**What each wheel is asked to do.** A point fixed to a rigid body, at position $\mathbf{r}$ from its centre, moves
with the centre's velocity plus a part from the turning, $\bar{\omega}\, \hat{\mathbf{z}} \times \mathbf{r}$:
at right angles to $\mathbf{r}$ and in proportion to its length. $\hat{\mathbf{z}}$ points up out of the floor.
The wheels are at $\mathbf{r}_f = \rho\, \hat{\mathbf{x}}$ and $\mathbf{r}_b = -\rho\, \hat{\mathbf{x}}$, so:

```math
\bar{\mathbf{v}}_f = \bar{\mathbf{v}} + \bar{\omega}\, \hat{\mathbf{z}} \times \mathbf{r}_f = \bar{\mathbf{v}} + \bar{\omega} \rho\, \hat{\mathbf{y}},
\qquad
\bar{\mathbf{v}}_b = \bar{\mathbf{v}} + \bar{\omega}\, \hat{\mathbf{z}} \times \mathbf{r}_b = \bar{\mathbf{v}} - \bar{\omega} \rho\, \hat{\mathbf{y}}
```

Turning adds a velocity of $\bar{\omega} \rho = -\bar{v}_t k_a e_\theta$ along $\hat{\mathbf{y}}$ at the front wheel and
takes the same away at the back wheel. That is the only difference between the two wheels.

**The wheel commands are each target velocity as a speed and an angle.** For each wheel $i \in \{f, b\}$, the drive
speed $v_{cmd,i}$ is the length of $\bar{\mathbf{v}}_i$ and the steering angle $\delta_i$ is the angle from the body's
front $\hat{\mathbf{x}}$ round to $\bar{\mathbf{v}}_i$:

```math
v_{cmd,i} = \lVert \bar{\mathbf{v}}_i \rVert, \qquad \delta_i = \angle\!\left(\hat{\mathbf{x}},\ \bar{\mathbf{v}}_i\right)
```

@fig:wheel-vectors@ builds this up one piece at a time.

<!-- widget: wheel-vectors -->

**Where the wheels are.** The config gives each wheel a distance and an angle from the body centre (keys
`auto_f_rho`, `auto_f_theta`, `auto_b_rho`, `auto_b_theta`), and the code takes the turning part at right angles
to that position (`:1715-1716`) `[v]`. The sample config has 876 mm at 0° and at 180°: both wheels on the body's
$x$ axis, which is where $\mathbf{r}_f = \rho\, \hat{\mathbf{x}}$ and $\mathbf{r}_b = -\rho\, \hat{\mathbf{x}}$
come from. Hito's wheel location drawing, which @fig:agv-mag-sensor-layout@ follows, has the wheel centres at
(905, 76.5) and (−905, −76.5) mm instead. With those positions the turning part would be 4.8° off
$\hat{\mathbf{y}}$ and 3.7% longer `[i]`. @fig:cross-product@ shows the cross product in three dimensions, with
either set of positions.

<!-- widget: cross-product -->

**One departure from the usual form.** A path-following law would usually ask for travel along the tape,
$\bar{v}_t\, \hat{\mathbf{x}}_e$. This law asks for travel along the body's own travel axis, $\bar{v}_t\, \hat{\mathbf{t}}$. The two
differ by the heading error, so while the body is turned it also drifts across the tape at $\bar{v}_t \sin e_\theta$.
[What the law does to the body](#what-the-law-does-to-the-body) works out the effect.

### The same law, as the code computes it

`calc_ctrl_decision` (`:1636-1765`) `[v]`. The code works in the body frame, with every velocity divided by $\bar{v}_t$
until the last step.

**Step 1: how fast the lateral error is changing** (`:1668-1673`). This is the input to the derivative term in
step 2. $\Delta e_{y,k}$ is a scalar: the change in the lateral offset $e_y$ since the last tick, held within
$\pm\Delta e_{y,max}$ so that one jump in a sensor reading cannot produce a large correction:

```math
\Delta e_{y,k} =
\begin{cases}
\Delta e_{y,max} & \text{if } e_{y,k} - e_{y,k-1} > \Delta e_{y,max} \\
e_{y,k} - e_{y,k-1} & \text{if } -\Delta e_{y,max} \le e_{y,k} - e_{y,k-1} \le \Delta e_{y,max} \\
-\Delta e_{y,max} & \text{if } e_{y,k} - e_{y,k-1} < -\Delta e_{y,max}
\end{cases}
```

**Step 2: the corrections before their limits** (`:1679`, `:1691`). The lateral correction has a
proportional and a derivative term, and the derivative term uses $\Delta e_{y,k}$ from step 1. The heading correction is
proportional only:

```math
r_y = k_p\, e_{y,k} + k_d\, \Delta e_{y,k}, \qquad r_\theta = -k_a\, e_{\theta,k}
```

The same two lines in matrix form, with $\mathbf{r}_k \in \mathbb{R}^2$ and
$\mathbf{K}_p, \mathbf{K}_d \in \mathbb{R}^{2 \times 2}$:

```math
\mathbf{r}_k = \begin{bmatrix} r_y \\ r_\theta \end{bmatrix}
= \mathbf{K}_p \begin{bmatrix} e_{y,k} \\ e_{\theta,k} \end{bmatrix}
+ \mathbf{K}_d \begin{bmatrix} \Delta e_{y,k} \\ 0 \end{bmatrix},
\qquad
\mathbf{K}_p = \begin{bmatrix} k_p & 0 \\ 0 & -k_a \end{bmatrix},
\qquad
\mathbf{K}_d = \begin{bmatrix} k_d & 0 \\ 0 & 0 \end{bmatrix}
```

- **The first vector is the error** $\mathbf{e}_k$.
- **The second vector is the derivative input.** Its first entry is $\Delta e_{y,k}$ from step 1. Its second entry is 0
  because the code has no derivative term on heading. It is not $\mathbf{e}_k - \mathbf{e}_{k-1}$: the lateral entry
  is limited and the heading entry is dropped.
- **Both matrices are diagonal:** the lateral correction uses only the lateral error, and the heading correction
  only the heading error.

**Step 3: the limits** (`:1681-1682`, `:1692-1698`). $\mathbf{c} = [c_y, c_\theta]^\top \in \mathbb{R}^2$:

```math
c_y =
\begin{cases}
c_{y,max} & \text{if } r_y > c_{y,max} \\
r_y & \text{if } -c_{y,max} \le r_y \le c_{y,max} \\
-c_{y,max} & \text{if } r_y < -c_{y,max}
\end{cases}
\qquad
c_\theta =
\begin{cases}
c_{\theta,max} & \text{if } r_\theta > c_{\theta,max} \\
r_\theta & \text{if } -c_{\theta,max} \le r_\theta \le c_{\theta,max} \\
-c_{\theta,max} & \text{if } r_\theta < -c_{\theta,max}
\end{cases}
```

**Step 4: the target velocity at each wheel** (`:1720-1734`). In the notation of @fig:wheel-vectors@, each wheel
gets the body's target velocity, which is travel plus slide, and then its own turning part:

```math
\bar{\mathbf{v}}_f = \underbrace{\bar{v}_t \left(\hat{\mathbf{t}} - k_p e_y\, \hat{\mathbf{y}}_e\right)}_{\bar{\mathbf{v}}}
\; \underbrace{-\; \bar{v}_t\, k_a e_\theta\, \hat{\mathbf{y}}}_{\bar{\omega}\, \hat{\mathbf{z}} \times \mathbf{r}_f}
```

```math
\bar{\mathbf{v}}_b = \underbrace{\bar{v}_t \left(\hat{\mathbf{t}} - k_p e_y\, \hat{\mathbf{y}}_e\right)}_{\bar{\mathbf{v}}}
\; \underbrace{+\; \bar{v}_t\, k_a e_\theta\, \hat{\mathbf{y}}}_{\bar{\omega}\, \hat{\mathbf{z}} \times \mathbf{r}_b}
```

Both products are clamped. The code holds $k_p e_y$, with its small derivative term, within $\pm c_{y,max}$ and
$k_a e_\theta$ within $\pm c_{\theta,max}$; steps 1 to 3 call the clamped values $c_y$ and $-c_\theta$, and the code's
form below uses those names.

**Applied in the code.** The code has no vectors, only their two components in the body frame. It writes each unit
vector by its angle from the body's front, with $\mathbf{d}(\alpha) = [\cos\alpha, \sin\alpha]^\top$:

```math
\hat{\mathbf{t}} = \mathbf{d}(\beta), \qquad
-\hat{\mathbf{y}}_e = \mathbf{d}(\beta - e_\theta - 90^\circ), \qquad
\hat{\mathbf{y}} = \mathbf{d}(90^\circ) = \begin{bmatrix} 0 \\ 1 \end{bmatrix}
```

Putting these into the two equations above gives what the code evaluates:

```math
\bar{\mathbf{v}}_f = \bar{v}_t \left[\, \mathbf{d}(\beta) + c_y\, \mathbf{d}(\beta - e_\theta - 90^\circ) + c_\theta\, \hat{\mathbf{y}} \,\right]
```

```math
\bar{\mathbf{v}}_b = \bar{v}_t \left[\, \mathbf{d}(\beta) + c_y\, \mathbf{d}(\beta - e_\theta - 90^\circ) - c_\theta\, \hat{\mathbf{y}} \,\right]
```

The code builds the sum in the brackets here, one component at a time, and multiplies by $\bar{v}_t$ in step 5; the result
is the same.

How the two forms match, term by term `[v]` for the code column:

| In the notation of @fig:wheel-vectors@ | In the code's form | In the code | Why they are the same |
|---|---|---|---|
| Travel, $\hat{\mathbf{t}}$ | $\mathbf{d}(\beta)$ | `cos` and `sin` of `m_angle_base` | The travel axis is at the angle $\beta$ from the body's front |
| Slide, $-k_p e_y\, \hat{\mathbf{y}}_e$ | $c_y\, \mathbf{d}(\beta - e_\theta - 90^\circ)$ | `dis_adj_v` times `cos` and `sin` of `dis_adj_angle`, which is `m_angle_base - m_angle_diff - 90` | Seen from the body, the tape runs along $\mathbf{d}(\beta - e_\theta)$: the travel axis turned back by the heading error. A further −90° is the right of the tape, which is $-\hat{\mathbf{y}}_e$. |
| Turning part, $\bar{\omega}\, \hat{\mathbf{z}} \times \mathbf{r}_f$ and $\bar{\omega}\, \hat{\mathbf{z}} \times \mathbf{r}_b$ | $+c_\theta\, \hat{\mathbf{y}}$ and $-c_\theta\, \hat{\mathbf{y}}$ | `vf` and `vb` times `cos` and `sin` of `angle_adj_angle[0]` and `[1]`, which are the wheel's angle plus 90° | $\bar{\omega} = \bar{v}_t c_\theta / \rho$ and the wheels are at $\pm\rho\, \hat{\mathbf{x}}$, so the cross product is $\pm \bar{v}_t c_\theta\, \hat{\mathbf{y}}$ |
| $\bar{\mathbf{v}}_f / \bar{v}_t$, $\bar{\mathbf{v}}_b / \bar{v}_t$ | The sums in the brackets | `vx_f`, `vy_f` and `vx_b`, `vy_b` | The code keeps the two components of each sum |
| $k_p e_y$, $-k_a e_\theta$ | $c_y$, $c_\theta$ | `dis_adj_v`, and `vf`, `vb` | The same products after clamping, with the derivative term added to the first (steps 1 to 3) |

The same thing as one product, with the mixing matrix $\mathbf{B} \in \mathbb{R}^{4 \times 3}$, in both forms:

```math
\begin{bmatrix} \bar{\mathbf{v}}_f \\ \bar{\mathbf{v}}_b \end{bmatrix}
= \bar{v}_t\, \mathbf{B} \begin{bmatrix} 1 \\ c_y \\ c_\theta \end{bmatrix},
\qquad
\mathbf{B} =
\begin{bmatrix}
\hat{\mathbf{t}} & -\hat{\mathbf{y}}_e & \hat{\mathbf{y}} \\
\hat{\mathbf{t}} & -\hat{\mathbf{y}}_e & -\hat{\mathbf{y}}
\end{bmatrix}
=
\begin{bmatrix}
\mathbf{d}(\beta) & \mathbf{d}(\beta - e_\theta - 90^\circ) & \hat{\mathbf{y}} \\
\mathbf{d}(\beta) & \mathbf{d}(\beta - e_\theta - 90^\circ) & -\hat{\mathbf{y}}
\end{bmatrix}
```

If the two wheels were at different distances from the centre, the nearer wheel's $c_\theta$ would be scaled by the
ratio of the distances (`:1689-1712`). That is what $\bar{\omega}\, \hat{\mathbf{z}} \times \mathbf{r}$ requires: the
turning part grows with the distance from the centre. The sample config gives both the same $\rho$.

**Step 5: the input vector** (`:1736-1762`). $\bar{v}_t$ is the travel speed of the body for this tick. It comes from the
speed ramp in [Speed planning](#speed-planning) and does not depend on the tracking error. The two commands for a
wheel are its target velocity written as a length and an angle. For each wheel $i \in \{f, b\}$:

```math
v_{cmd,i} = \lVert \bar{\mathbf{v}}_i \rVert, \qquad \delta_i = \operatorname{atan2}(\bar{v}_{i,2},\ \bar{v}_{i,1}),
\qquad
\mathbf{u} = \begin{bmatrix} v_{cmd,f} \\ \delta_f \\ v_{cmd,b} \\ \delta_b \end{bmatrix} \in \mathbb{R}^4
```

For backward and rightside travel the code then negates $v_{cmd,i}$ and adds 180° to $\delta_i$:

```math
(v_{cmd,i},\ \delta_i) \leftarrow
\begin{cases}
(-v_{cmd,i},\ \delta_i + 180^\circ) & \text{if the mode is backward or rightside} \\
(v_{cmd,i},\ \delta_i) & \text{if the mode is forward or leftside}
\end{cases}
```

The steering angle therefore stays near 0° (forward, backward) or 90° (strafing), and the sign of the wheel speed
gives the direction.

<!-- widget: tracking-law -->

### How large the wheel commands get

`[i]`, derived from step 4.

**The two travel cases, read off the geometry.** Write each wheel's target velocity, in units of $\bar{v}_t$, as its part
along the body's $x$ axis and its part along the body's $y$ axis. With $e_\theta$ small the tape lies along the travel
axis, so the lateral term is square to travel, and the heading term is always along the body's $y$ axis:

| Case | Front wheel, $\bar{\mathbf{v}}_f / \bar{v}_t$ | Back wheel, $\bar{\mathbf{v}}_b / \bar{v}_t$ |
|---|---|---|
| Driving forward: travel along the body's $x$ axis | $[1,\ -k_p e_y - k_a e_\theta]^\top$ | $[1,\ -k_p e_y + k_a e_\theta]^\top$ |
| Strafing left: travel along the body's $y$ axis | $[k_p e_y,\ 1 - k_a e_\theta]^\top$ | $[k_p e_y,\ 1 + k_a e_\theta]^\top$ |

Both products are clamped: the code holds $k_p e_y$, with its small derivative term, within $\pm c_{y,max}$ and
$k_a e_\theta$ within $\pm c_{\theta,max}$ (steps 1 to 3). The expressions are for errors inside those limits.

- **Driving: travel is along the body's $x$ axis and both terms push along its $y$ axis.** Each wheel's target
  velocity is a right triangle: 1 forward and a sideways leg. The lateral term is the same sideways push on both
  wheels, so both steer the same way and the body moves crabwise towards the tape. The heading term is an opposite
  sideways push on the two wheels, so they steer opposite ways and the body turns. The front wheel's steering angle
  is $-\arctan(k_p e_y + k_a e_\theta)$ and its speed is $\bar{v}_t \sqrt{1 + (k_p e_y + k_a e_\theta)^2}$.
- **Strafing: travel is along the body's $y$ axis, so the 1 moves to the second entry.** The lateral term is now
  along the body's $x$ axis, still square to travel, and steers both wheels the same way, away from 90°. The
  heading term is still along the body's $y$ axis, which is now the travel direction, so it cannot steer anything:
  it makes one wheel roll faster and the other slower, and that difference turns the body. The front wheel's speed
  is $\bar{v}_t \sqrt{(k_p e_y)^2 + (1 - k_a e_\theta)^2}$.

@fig:wheel-cases@ draws both cases, wheel by wheel.

<!-- widget: wheel-cases -->

**Why a wheel rolls faster than $\bar{v}_t$ while it corrects.** The law keeps the progress along the travel axis at $\bar{v}_t$
and puts the corrections on top of it. When driving, a wheel's target velocity has a leg of $\bar{v}_t$ along travel and a
sideways leg, and the wheel has to roll along the hypotenuse. By Pythagoras its speed is
$\bar{v}_t \sqrt{1 + (\text{sideways leg})^2}$, which is $\bar{v}_t / \cos\delta$ for a wheel steered $\delta$ away from travel.
Read the other way round, the wheel's speed projected back onto the travel axis is still $\bar{v}_t$. That is the point of
the scaling: if the law held the wheel speed at $\bar{v}_t$ and only steered, the vehicle would slow to $\bar{v}_t \cos\delta$ along
the edge every time it corrected.

Two small departures from "exactly $\bar{v}_t$ along the edge":

- **When strafing, the heading term lies along travel.** The two wheels then progress at $\bar{v}_t(1 - k_a e_\theta)$ and
  $\bar{v}_t(1 + k_a e_\theta)$, which is what turns the body. Their average, the progress of the body centre, is still $\bar{v}_t$.
- **The travel axis is turned from the tape by $e_\theta$.** Progress along the tape itself is $\bar{v}_t \cos e_\theta$,
  within 0.5% of $\bar{v}_t$ for the heading errors the sensors can report.

The largest values, when both products are at their limits with the signs that add:

| | Driving forward or backward | Strafing | With the sample values |
|---|---|---|---|
| Wheel speed | $\bar{v}_t \sqrt{1 + (c_{y,max} + c_{\theta,max})^2}$ | $\bar{v}_t \sqrt{c_{y,max}^2 + (1 + c_{\theta,max})^2}$ | $1.22 \bar{v}_t$ and $1.36 \bar{v}_t$ |
| Steering angle away from its base | $\arctan(c_{y,max} + c_{\theta,max})$ | $\arctan\big(c_{y,max} / (1 - c_{\theta,max})\big)$ | 35.0° and 29.7° |

- **The speed caps apply to $\bar{v}_t$, not to the wheels.** A wheel can roll faster than $v_{max}$ by the factors above
  while a correction is active.
- **The steering angle when strafing must stay inside the driver's limit:**

  ```math
  90^\circ + \arctan\!\left(\frac{c_{y,max}}{1 - c_{\theta,max}}\right) \le \delta_{max}
  ```

  With the sample values this is 119.7° against 120°.

**The sensor range bounds the error before the law's limits do** `[i]`. A sensor cannot report more than $m_{max}$
either side, so with $g = 0$:

```math
\lvert e_y \rvert \le m_{max},
\qquad
\lvert e_\theta \rvert \le \arctan\!\left(\frac{2\, m_{max}}{\ell}\right)
```

| Quantity | Largest value | With the sample values |
|---|---|---|
| $r_y$ | $k_p\, m_{max} + k_d\, \Delta e_{y,max}$ | 0.423 against $c_{y,max}$ = 0.4 |
| $e_\theta$, driving | $\arctan(2 m_{max} / \ell)$ | 3.50° |
| $e_\theta$, strafing | $\arctan(2 m_{max} / \ell)$ | 5.73° |
| $r_\theta$, driving | $k_a \arctan(2 m_{max} / \ell)$ | 0.280 against $c_{\theta,max}$ = 0.3 |
| $r_\theta$, strafing | $k_a \arctan(2 m_{max} / \ell)$ | 0.459 against $c_{\theta,max}$ = 0.3 |

- **The lateral limit is almost out of reach.** The proportional term alone gives at most $k_p m_{max}$ (0.375). The
  limit engages only beyond $(c_{y,max} - k_d \Delta e_{y,max}) / k_p$ (70.4 mm) while the error is still growing at
  $\Delta e_{y,max}$ per tick.
- **The heading limit cannot be reached when driving**, and is reached when strafing beyond $c_{\theta,max} / k_a$
  (3.75°).
- **The largest values in the table above are therefore upper bounds.** When driving, the heading correction stays
  below $c_{\theta,max}$.

**The two travel cases look different at the wheels:**

| | The lateral term $k_p e_y$ becomes | The heading term $k_a e_\theta$ becomes |
|---|---|---|
| Forward / backward | The same steering angle on both wheels | Opposite steering angles |
| Strafing | The same steering angle on both wheels, away from 90° | A speed difference, $\bar{v}_t(1 - k_a e_\theta)$ and $\bar{v}_t(1 + k_a e_\theta)$ |

The block comment at `:1650-1652` describes the heading correction as a steering-angle change that must be kept
small when strafing. For this wheel layout the code does the opposite: when strafing, the heading correction is a
speed difference, and it is the lateral correction that uses the steering range.

## What the law does to the body

The body slides sideways at $\bar{v}_t c_y$ and yaws at $\bar{v}_t c_\theta / \rho$ (in rad/s), independently `[i]`.

**Without correction**, per mm travelled, a heading error turns into lateral error, because the travel vector
follows the body axis and not the tape. **With correction**, the slide reduces $e_y$ and the rotation reduces $e_\theta$.
For small $e_\theta$, with $\mathbf{F}, \mathbf{G} \in \mathbb{R}^{2 \times 2}$:

```math
\frac{d\mathbf{e}}{ds} \approx \mathbf{F}\, \mathbf{e} + \mathbf{G}\, \mathbf{c},
\qquad
\mathbf{F} = \begin{bmatrix} 0 & \dfrac{\pi}{180} \\ 0 & 0 \end{bmatrix},
\qquad
\mathbf{G} = \begin{bmatrix} -1 & 0 \\ 0 & \dfrac{180}{\pi \rho} \end{bmatrix}
```

Away from the limits, and ignoring the small derivative term, $\mathbf{c} = \mathbf{K}_p \mathbf{e}$, so with
$\mathbf{A} \in \mathbb{R}^{2 \times 2}$:

```math
\frac{d\mathbf{e}}{ds} \approx \mathbf{A}\, \mathbf{e},
\qquad
\mathbf{A} = \mathbf{F} + \mathbf{G}\mathbf{K}_p
= \begin{bmatrix} -k_p & \dfrac{\pi}{180} \\ 0 & -\dfrac{180\, k_a}{\pi \rho} \end{bmatrix}
```

| Entry of $\mathbf{A}$ | Unit | Meaning | With the sample values |
|---|---|---|---|
| $a_{11} = -k_p$ | 1/mm | Lateral error decays over $1 / k_p$ of travel | −0.0050; 200 mm |
| $a_{12} = \pi / 180$ | mm/mm per deg | Each degree of heading error adds this much lateral error per mm travelled | 0.0175 |
| $a_{21} = 0$ | deg/mm per mm | Lateral error does not disturb heading | 0 |
| $a_{22} = -180 k_a / (\pi \rho)$ | 1/mm | Heading error decays over $\pi \rho / (180 k_a)$ of travel | −0.0052; 191 mm |

Because $\mathbf{c}$ is a fraction of $\bar{v}_t$, the response is fixed per distance travelled, not per second. In time:

```math
\frac{d\mathbf{e}}{dt} \approx \bar{v}_t\, \mathbf{A}\, \mathbf{e},
\qquad
\text{time constants } \frac{1}{k_p\, \bar{v}_t} \ \text{ and } \ \frac{\pi \rho}{180\, k_a\, \bar{v}_t}
```

With the sample values both are about $200 / \bar{v}_t$ seconds:

| Travel speed $\bar{v}_t$ | Time constant |
|---|---|
| 1000 mm/s | 0.2 s |
| 400 mm/s | 0.5 s |
| 200 mm/s | 1.0 s |
| 70 mm/s | 2.9 s |

Other consequences `[i]`:

| Quantity | Expression | With the sample values |
|---|---|---|
| Lateral offset at which $c_y$ reaches its limit | $c_{y,max} / k_p$ | 80 mm, more than a sensor can report |
| Heading error at which $c_\theta$ reaches its limit | $c_{\theta,max} / k_a$ | 3.75° |
| Lead added by the derivative term | $k_d t_s / k_p$ | 24 ms, so it does little |
| Standing lateral error per degree of steering zero offset (there is no integral term) | $\pi / (180 k_p)$ | 3.5 mm |

## Wheel motors and drives

The tracking law ends in a speed and a steering angle for each wheel. This section covers what turns those two
numbers into motion: which motors are on the vehicle, how the firmware configures them, and how quickly they can
follow a command.

The motor data comes from the notes in [../agv_servo_motors/](../agv_servo_motors/README.md), which hold the
nameplate photos, Tongyi's drawings and the selection manual ([specs.md](../agv_servo_motors/specs.md)). The code
references are to `iElement/src/tongyi_steer_wheel.cpp` unless another file is named, at the same commit as the rest
of this page. Added 2026-12-08.

### Which motors, and how we know

Each of the two wheel modules has two motors `[v]`: a "run" motor that rolls the wheel and a "turn" motor that
steers it (`iElement/motor_driver/tongyi_steer_wheel.h:115-116`). The two modules are the objects "front" and "back"
(`GalaxyBattleShip/hardware_ptr.cpp:74-75`). The code never names a motor model, so the identification rests on
five pieces of evidence.

![Nameplates of the two motor types on the vehicle](figures/motor_nameplates.jpg "The nameplates of the two motor types, cropped from the photos Brandon took on an AGV on 2026-12-08. Panel A is the small motor: 0.4 kW, 48 V, 10.5 A, 1.27 N·m, 3000 rpm. Panel B is the large motor: 3.0 kW, 48 V, 72 A, 9.55 N·m, 3000 rpm. The photos do not show which axis each motor is mounted on.")

| Evidence | What it shows | What it leaves open |
|---|---|---|
| **Nameplates** (@fig:motor-nameplates@) | Two motor types are on the vehicle: Tongyi TY60SV-04030BB and TY130SV-30030BA | Which axis each one drives, and which vehicle was photographed |
| **Rated currents in the config** | `m_Rated_Current_r: 72` and `m_Rated_Current_t: 11` (`config/iconfig.yaml:320-321`). The large motor's plate says 72 A. Tongyi's drawing of the small motor says 11 A ±10%, and its plate says 10.5 A. | The firmware loads these two values and never uses them, so they are a label, not a setting |
| **Encoder type** | The firmware never homes the steering (`resetAngle` is empty, `:63-66`), and the steering range is $\pm\, \delta_{max}\, n_t / 360$ motor turns. That needs an encoder that keeps a multi-turn angle through power-off. The small motor's model code ends in the letter for a multi-turn absolute encoder; the large motor's ends in the letter for an incremental one. | |
| **Hito's manual** | Section 4.2.2 describes two steering-wheel units, each with a drive motor and a steering motor (cited in [the sensor notes](../hito_mag_sensors/README.md)) | It gives no motor model |
| **Power and speed** | The large motor at rated speed, through $n_r$ and a wheel of diameter $D_w$, gives 0.98 m/s, which matches the top travel speed in the config. Swapped, the small motor would give only about 0.4 kN of thrust per wheel. | |

With the sample values the steering range is ±105 motor turns.

**Conclusion** `[i]`: the large motor is traction and the small one is steering, two of each. Nobody has confirmed it
by looking at a wheel module or tracing a cable. The lift and the turntable use different motors, driven by
`MixLiftUnit`, and are not covered here.

Motor data, from Tongyi's drawings and manual:

| | Steering: TY60SV-04030BB | Traction: TY130SV-30030BA |
|---|---|---|
| Rated power | 0.4 kW | 3.0 kW |
| Rated torque | 1.27 N·m | 9.55 N·m |
| Peak torque | 2.54 N·m | 19.1 N·m |
| Rated speed | 3000 rpm | 3000 rpm |
| Rated current | 10.5 A | 72 A |
| Rotor inertia | 0.34 × 10⁻⁴ kg·m² | 17.3 × 10⁻⁴ kg·m² |
| Electrical time constant | 3.0 ms | 4.6 ms |
| Encoder | Absolute: 17 bits per turn, 16 bits of turns, kept by a backup battery | Incremental, 2500 lines, with hall sensors |
| Holding brake | None | None |

### How they are configured

Configuration lives in three places. The firmware controls the first two.

**1. The wheel's block in `iconfig.yaml`.** There is one block per wheel under `TongYiSteerWheelII`, loaded in
`loadParams` (`:569`) `[v]`:

| Key | Sample value | What the firmware does with it |
|---|---|---|
| `port_index` | 1 | CAN port: index 1 is `can1` |
| `node_id_run`, `node_id_turn` | Front 3 and 4, back 5 and 6 | CANopen node of the traction drive and of the steering drive |
| `offline_time` | 3000 ms | A drive that sends nothing for this long is reported offline |
| `auto_refresh` | 0 | With 0, commands wait for the command timer of period $t_c$. With 1, each new command is sent at once (`:41-42`). |
| `gear_ratio_r`, `diameter`, `cycle_pulse_r` | 32, 200 mm, 65536 | $n_r$, $D_w$ and $N_{rev}$: convert speed and odometry |
| `gear_ratio_t`, `cycle_pulse_t` | 315, 65536 | $n_t$ and $N_{rev}$: convert the steering angle |
| `angle_correct` | 0 | Offset added to every steering angle, in degrees: the steering zero |
| `min_angle`, `max_angle` | −120, 120 | Clamp on the steering command (`:34-37`) |
| `max_turn_motor_speed` | 3000 rpm | $\omega_{t,max}$, sent once as the speed limit for steering moves |
| `Run_Dir`, `Turn_Dir` | 1, −1 | Sign of the speed and of the angle |
| `max_speed` | 500 | **Loaded and never used** (`:612`). The driver does not clamp wheel speed. |
| `m_Rated_Current_r`, `m_Rated_Current_t` | 72, 11 | **Loaded and never used.** Both lines also store into the same variable (`:624-625`). |

**2. What the firmware sends over CANopen** `[v]`:

| | Traction | Steering |
|---|---|---|
| Mode | 3, profile velocity (`:390`) | 1, profile position (`:413`) |
| Sent once at start-up | Enable sequence | Enable sequence, then the profile velocity $\omega_{t,max}$ (`:466-467`) |
| Sent every $t_c$ | Target velocity (`:322`) | Target position (`:333`), then a control word that tells the drive to take the new target immediately (`:335`) |
| Unit of the command | 0.1 rpm of the motor | Counts of the motor encoder |
| Conversion | $\dfrac{600\, n_r}{\pi D_w}$ per mm/s (`:715`) | $\dfrac{n_t N_{rev}}{360}$ per degree (`:719`) |
| With the sample values | 30.56 per mm/s, so 1000 mm/s is 3056 rpm | 57,344 counts per degree |

The top travel speed in the sample config, 1000 mm/s, is 2% above the traction motor's rated 3000 rpm, and a wheel
that is correcting is commanded faster than the travel speed (see
[How large the wheel commands get](#how-large-the-wheel-commands-get)).

The check that the drive accepted the profile velocity uses `=` where `==` was meant (`:468`), so it passes on any
non-zero reply.

**3. The drive's own stored parameters.** The firmware never writes these, and nobody on our side has read them
`[i]`:

- The profile acceleration and deceleration (objects 0x6083 and 0x6084), which set how hard a steering move starts
  and stops.
- The position-loop and speed-loop gains, and the current limit.
- The scaling of position to $N_{rev}$ counts per turn. The encoders give 131,072 and 10,000 counts per turn, so the
  drives must rescale.
- The content and period of the frames each drive sends back.
- The drive model itself. The code only says "TongYi", and the speed unit it uses, 0.1 rpm, is described in a
  comment as Tongyi's (`:714`). Hito's bill of materials lists four servo drives, FD124S ×2 and FD164S ×2, and
  [the sensor notes](../hito_mag_sensors/README.md) record their current readings as "F/B-Dev-R-C" and "T-C", which
  reads as the run and turn current of the front and back unit. Two and two fits the four wheel motors, but those
  part names have not been matched to a maker or a manual.

### How fast the wheels follow

**A steering command passes through these delays** before the wheel has moved:

| Stage | Delay | With the sample values |
|---|---|---|
| Median filter on the tape sensor, [described above](#how-e_yf-and-e_yb-are-obtained) | $2 T_m$, plus up to $T_m$ of waiting for the tick | 20 to 30 ms |
| Waiting for the command timer. The tracking law runs every $t_s$, but `updateAimSpeedAngle` only stores its result. A separate timer sends the stored values every $t_c$ (`GalaxyBattleShip/project.cpp:565-566`) `[v]`. | 0 to $t_c$, on average $t_c / 2$ | 25 ms |
| The command is then held until the next one | Equivalent to $t_c / 2$ | 25 ms |
| Drive and motor | Not known. At best about 10 to 30 ms for a correction of 1° or less (below). | 10 to 30 ms |
| **Total** `[i]` | | **About 80 to 110 ms** |

With the sample values the law computes five results in every 100 ms and the drives receive two of them. This
command period is the largest delay we can see in the code, and it is larger than the motor's own best-case
response.

**The steering motor itself, in the best case** `[i]`:

- **Top rate.** $\dot{\delta}_{max} = 6\, \omega_{t,max} / n_t$, which is 57°/s with the sample values.
- **Time to reach the top rate.** The rotor alone, at rated torque, reaches 3000 rpm in 0.34 × 10⁻⁴ × 314 / 1.27 =
  8 ms. The wheel module's inertia is divided by $n_t^2$, about 99,000, before the motor feels it, so it adds
  little. The friction of turning a loaded wheel on the floor is not known.
- **Time for a move** is therefore about the angle divided by $\dot{\delta}_{max}$, plus 8 ms:

| Steering change | Time, best case |
|---|---|
| 0.3° | 13 ms |
| 1° | 26 ms |
| 5° | 0.10 s |
| 30° | 0.53 s |
| 90°, driving to strafing | 1.6 s |

This is a best case because the drive's own acceleration setting applies on top, and it is unknown. A cautious
setting would make every row slower, the small moves most of all.

**What tracking asks of the steering** `[i]`. While an error decays, the steering angle unwinds at:

```math
\dot{\delta} \approx \frac{180}{\pi}\, k_p^2\, \bar{v}_t\, e_y
\qquad \text{and} \qquad
\dot{\delta} \approx \left(\frac{180}{\pi}\right)^2 \frac{k_a^2}{\rho}\, \bar{v}_t\, e_\theta
```

| Travel speed $\bar{v}_t$ | Rate per mm of $e_y$ | Rate per degree of $e_\theta$ | Errors that need $\dot{\delta}_{max}$ |
|---|---|---|---|
| 1000 mm/s | 1.4°/s | 24°/s | 40 mm or 2.4° |
| 400 mm/s | 0.6°/s | 10°/s | 100 mm or 6° |

Errors of a few millimetres and a few tenths of a degree need a few degrees per second, far below the top rate. The
rate limit only matters after a large disturbance at full speed.

**Effect on stability** `[i]`. Each of the two error loops in
[What the law does to the body](#what-the-law-does-to-the-body) behaves like an integrator with gain $k_p \bar{v}_t$
per second. A pure delay $T_d$ in such a loop removes $k_p \bar{v}_t T_d$ radians from a phase margin of 90°, and the
loop becomes unstable at $T_d = \pi / (2 k_p \bar{v}_t)$.

| Travel speed $\bar{v}_t$ | Loop gain | Margin left after 100 ms of delay | Delay at which the loop is unstable |
|---|---|---|---|
| 1000 mm/s | 5 /s | About 60° | 0.31 s |
| 400 mm/s | 2 /s | About 80° | 0.79 s |

So with the sample gains the steering looks fast enough, provided the drive's acceleration setting is not far slower
than the motor allows. The margin shrinks in proportion to gain times speed. At 1000 mm/s, an extra lag of 0.1 s in
the drive would leave about 35°, and 0.2 s would leave about 15°.

**Large steering changes do not enter the tracking loop**, because the firmware waits for them `[v]`. Before an edge
starts and around a rotation in place, it holds the travel speed at zero until both measured steering angles are
within 1.5° of their targets (`:996-997`, `:1234-1235`, `:2895-2896`; 1.0° at `:3004-3005`). A change between driving
and strafing therefore costs about 1.6 s of standing time. These are the only places the measured steering angle is
used. While tracking, the law assumes each wheel is where it was told to be.

**Traction** `[i]`. The speed ramp asks for $a_{acc}$, which is 0.2 m/s² with the sample values. The two traction
motors at rated torque give $2 \times 2\, n_r \times 9.55 / D_w$ = 6.1 kN at the floor (with $D_w$ in metres, before
gearbox losses), enough
to accelerate 30 t at that rate. The vehicle's mass is not known to us, but it is far below that, so traction
follows the ramp easily. The tight spot is top speed, as noted above: at 3056 rpm the motor is past its rating.
Read off Tongyi's torque curve at 48 V, the torque available there is roughly 70% of rated, and the curve ends near
3100 rpm. The firmware applies no clamp.

**How to measure it.** Each drive already reports its position. A passive capture of `can1` during one change from
driving to strafing and during normal tracking would give the steering command (frame 0x300 + node) and the position
(frame 0x180 + node) side by side: the rate, the acceleration, the lag and the frame period. This has not been done.

## Speed planning

`auto_run_running(bool first)` (`:1307`) sets the limits once per edge; `calc_run_speed` (`:1424`) ramps every tick
`[v]`.

**The ramp** (`:1593-1614`):

```math
\bar{v}_{t,k+1} =
\begin{cases}
\min(\bar{v}_{t,k} + a_{acc}\, t_s,\ v_{lim}) & \text{if } \bar{v}_{t,k} < v_{lim} \\
\max(\bar{v}_{t,k} - a_{dec}\, t_s,\ v_{lim}) & \text{if } \bar{v}_{t,k} > v_{lim} \\
\bar{v}_{t,k} & \text{if } \bar{v}_{t,k} = v_{lim}
\end{cases}
```

**The cruise speed for the edge** (`:1337-1354`). An edge with no speed uses the unloaded driving cap as
$v_{edge}$:

```math
v_{cruise} =
\begin{cases}
v_{min} & \text{if } v_{edge} < v_{min} \\
v_{edge} & \text{if } v_{min} \le v_{edge} \le v_{max} \\
v_{max} & \text{if } v_{edge} > v_{max}
\end{cases}
```

**The cap $v_{max}$** depends on travel mode and load (`:1348-1351`):

| | Unloaded | Loaded |
|---|---|---|
| Forward / backward | Key `run_max_speed`, sample 1000 mm/s | Key `run_max_speed_load`, sample 800 mm/s |
| Strafing | Key `max_slidespeed_limit`, sample 400 mm/s | Key `max_slidespeed_limit_load`, sample 200 mm/s |

Loaded is one boolean, true when the lift is at the top (`GalaxyBattleShip/project.cpp:573-580`, set in
`GalaxyBattleShip/MixLiftUnit.cpp:703`, `:987`).

**The limit $v_{lim}$ the ramp heads for.** $v_{end}$ is $v_{min}$ before a stop, or the next edge's speed when
passing through. Braking starts when the remaining distance is below $d$ (`:1479`, `:1525`):

```math
d = \frac{\bar{v}_t}{a_{dec}} \cdot \frac{\bar{v}_t + v_{end}}{2},
\qquad
v_{lim} =
\begin{cases}
0 & \text{if the vehicle is in the stop or brake state} \\
v_{end} & \text{if braking has started} \\
v_{cruise} & \text{otherwise}
\end{cases}
```

- **$d$ is longer than the exact distance** $(\bar{v}_t^2 - v_{end}^2) / (2 a_{dec})$. With the sample values, from
  1000 mm/s to $v_{min}$: 4458 mm against 4146 mm.
- **Final approach:** the last $d_{stop}$ before a stop runs at $v_{min}$. Before a stop, $d$ is measured to the
  start of that approach.
- **Stop:** when the end tag has been seen and less than $d_{pre}$ remains, the phase changes to `Step_Over` and the
  speed ramps to zero at $a_{stop}$ (`calc_stop_speed`, `:1618`).
- **External limit:** `dynamic_aim_speed`, set through `resetSpeed` (`:2465`), lowers $v_{lim}$ further (`:1590`).
  Its caller is the scanner-zone logic; see [Obstacle zones](#obstacle-zones).
- **Stop or brake state:** the deceleration is multiplied by `stop_level`; a negative level sets the speed to zero
  at once (`:1434-1438`, `:1607`). [Stopping](#stopping) lists who sets which level.

<!-- widget: speed-ramp -->

## Progress along the edge

This is the short version. The State estimation tab has the full account, including what the stored heading is in
each situation ([Position along a segment](#se-position-along-a-segment), [Heading](#se-heading)).

- **Distance:** each tick adds $\tfrac{1}{2}\lvert \Delta s_f + \Delta s_b \rvert$ to $s$ (`:1242`, `:2294`). An
  increment above 100 mm in one tick is discarded; the 100 is hardcoded (`:1922-1925`).
- **Tags:** the start tag sets $s$ to 0; the end tag sets it to the edge length minus $d_{tag}$ (`:1968-1980`).
- **Pose:** $s$ is placed on the edge's line, arc or Bezier curve, and the heading is taken from the edge
  (`:2301-2328`). The tape error $\mathbf{e}$ is not part of the reported pose.

**Guards** `[v]`:

- **Tape lost:** both sensors must see tape. The error is fatal after 200 ticks without it (hardcoded,
  `LOST_JUDGE`, `:41`) or after key `blind_dis` of travel without it (sample 450 mm) (`:2332-2361`).
- **Overrun:** more than 100 mm (hardcoded) past the end of the edge with no tag raises a fatal "lost tag"
  (`:1449-1461`).

## Arcs

`calc_ctrl_decision_arc` (`:1766`) `[v]`. Here the subscripts are $l$ for the leading wheel and $t$ for the trailing
wheel in the direction of travel. Each wheel steers from the tape offset at its own end, with its own gains. The
trailing wheel's speed is scaled so both wheels have the same speed along the body axis:

```math
\delta_i = -(k_{p,arc}\, e_{y,i} + k_{d,arc}\, \Delta e_{y,i}) \quad \text{for } i \in \{l, t\},
\qquad
v_{cmd,l} = \bar{v}_t, \qquad v_{cmd,t} = \bar{v}_t \left\lvert \frac{\cos\delta_l}{\cos\delta_t} \right\rvert
```

$e_{y,l} = e_{y,f}$ and $e_{y,t} = e_{y,b}$, and each $\Delta e_{y,i}$ is limited to $\pm\Delta e_{y,max}$ as in step 1. A wheel whose
sensor is off the tape holds its last angle. There is no limit on $\delta_i$ other than the driver's
$\pm\delta_{max}$.

<!-- include: rotation_stopping.md -->

## What does not vary

Relevant to requirements 7.4 and 7.5 (gains by speed and load):

- **Tracking gains are fixed.** $\mathbf{K}_p$ and $\mathbf{K}_d$ do not depend on speed, load or travel direction
  `[v]`.
- **Only the cap $v_{max}$ varies**, by travel mode and by the loaded boolean.
- **The correction limits $c_{y,max}$ and $c_{\theta,max}$ cannot be changed without a rebuild.**
- **`max_pos_bias` is loaded but never used** (`:3339`).
- **`m_s_Dec_k_Param` is computed and then commented out of the deceleration formulas** (`:1607`, `:1609`, `:1627`).

## Why it is probably built this way

The first point is stated in the code. The rest are inferences `[i]`.

- **Slide, don't steer.** The comment at `:1644` says it uses a "translation law", not the rotation law of
  differential-drive vehicles. Two steerable wheels can move the body sideways without turning it, so the vehicle
  stays parallel to the tape while it corrects.
- **Corrections scaled by speed.** One gain set gives the same path shape at every speed. The cost is that the loop
  gets faster in time as speed rises, with no allowance for steering lag.
- **The limits protect the steering range.** With the hardcoded $c_{y,max}$ and $c_{\theta,max}$, the strafing worst
  case is 0.3° inside $\delta_{max}$. The two values look chosen for that.
- **No integral term.** Sliding sideways makes the error a pure integral of the command, so proportional control
  reaches zero on a straight tape with ideal wheels.
- **Tape, tags and encoders.** Tape gives only sideways position, so tags supply the absolute position along the
  edge, and the slow final approach absorbs the tag detection delay.
- **One vector formula for four directions.** Only $\beta$ and the sensor pair change, which is why strafing and
  driving share gains.

## Open questions

- Do the signs in `calc_diff` and the limits $c_{y,max}$ and $c_{\theta,max}$ behave as described on the vehicle? A
  log of $\mathbf{e}$ and $\mathbf{u}$ on a straight edge would settle it.
- How fast do the steering axes respond on the vehicle? [Wheel motors and drives](#wheel-motors-and-drives)
  estimates 80 to 110 ms of delay in the best case, against a limit of 0.31 s at 1000 mm/s. The unknown part is the
  drive: its acceleration setting, its loop gains and its model. A CAN capture would measure it.
- Which motor is on which axis? The match of the large motor to traction and the small one to steering rests on the
  rated currents in the config and on the encoder types, not on anyone looking at a wheel module.
- Do the drives rescale position to 65,536 counts per turn? The encoders give 131,072 and 10,000. Odometry and the
  steering angle both depend on it.
- Where is the backup battery of the steering encoder, and what happens when it runs flat? The firmware never homes
  the steering, so a lost turn count would be a wrong steering angle at power-up.
- Should the wheel commands be sent every tick? They are computed every 20 ms and sent every 50 ms.
- What values does each vehicle's `iconfig.yaml` hold for the parameters above?
- Where are the drive wheels? The sample config puts both on the body's $x$ axis, 876 mm from the centre. Hito's
  wheel location drawing puts their centres at (905, 76.5) and (−905, −76.5) mm. If the drawing is right, the
  turning part of each wheel command is about 5° off and 4% short.
- Is $T_m$ 10 ms on every sensor of every vehicle? The filter's delay is a multiple of it. A CAN capture on the
  vehicle, or the sensor's configuration tool, would show it.
- Which end of each sensor bar reads positive, and what does a sensor send at the edge of its range or over two
  strips?
