## Scope and notation for rotation and stopping

The two sections after this one, [Rotation in place](#rotation-in-place) and [Stopping](#stopping), were written
later than the rest of this tab and from a newer commit.

**Scope and limits of these two sections (2026-12-14):**

- Read at commit `63f9c37` (tag `v2.3.0`, `main`). The rest of this tab was read at `6bba6ff`. Between the two,
  `iNavMagDSII/inav_mag_ds.cpp` lost two log lines: a line number below `:1799` is the same at both commits, and one
  above it is one lower here. `GalaxyBattleShip/project.cpp` is unchanged.
- A bare `:LINE` is a line of `iNavMagDSII/inav_mag_ds.cpp`. Every other file is named.
- "Sample value" is the repository's `config/iconfig.yaml`. "hito16" is the file read from that vehicle on 2026-12-11
  (`tickets/SW2-1457_rotation_node_skew/deployed/hito16/iconfig.yaml`). No other vehicle's file was read.
- Nothing here was run on a vehicle, and sign conventions were not checked against the hardware. The text assumes what
  the code intends: a turn reduces the difference between the heading and its target. Field figures are quoted from
  the SW2-1457 analysis ([README](../../tickets/SW2-1457_rotation_node_skew/README.md)) and say so.

**Notation.** Symbols from [Notation and variables](#notation-and-variables) keep their meaning. The tables below
add the ones these two sections need. The stored heading $p_\theta$ (`m_pose.angle`, the angle in the reported pose,
in $[0, 360)$) is defined in the State estimation tab, which explains where it comes from in each situation
([Heading](#se-heading)).

$\operatorname{wrap}(x)$ brings an angle into $[-180^\circ, 180^\circ)$ by adding or subtracting $360^\circ$
(`getAngleDiff`, `iPlat/src/imath.cpp:97-102`) `[v]`.

### Parameters: rotation and stopping

Config keys are under `INavMagDS` and are loaded in `loadParam` (`:3320-3329`) `[v]`.

| Symbol | Unit | Meaning | Source | Sample value |
|---|---|---|---|---|
| $\omega_{min}$ | deg/s | Creep rate: the yaw rate near the target and during the tape search. Not the steering motor limit $\omega_{t,max}$. | Key `turn_min_rate` | 2 |
| $\omega_{max}$ | deg/s | Largest yaw rate of a rotation in place | Key `turn_max_rate` | 10 |
| $\dot{\omega}_{acc}$ | deg/s² | Rate at which the yaw rate rises | Key `turn_rate_acc`, in deg/s per ms | 20 |
| $\dot{\omega}_{dec}$ | deg/s² | Rate at which the yaw rate falls | Key `turn_rate_dec`, in deg/s per ms | 200 |
| $\theta_{slow}$ | deg | Remaining angle below which the rotation creeps | Key `turn_stop_region` | 35 |
| $\theta_{pre}$ | deg | Angle before the target at which the tape search begins | Key `pre_stop_angle` | 2 |
| $\theta_{over}$ | deg | Angle past the target at which the tape search is given up | Key `allow_turn_incream` | 25 |
| $\delta_{rot}$ | deg | Steering angle of both wheels during a rotation in place | Keys `auto_f_theta` plus `manual_tau`, and `auto_b_theta` minus 180 plus `manual_tau` (`:2990-2991`, `:3344-3355`) | −85 |
| $m_{tol}$ | mm | Distance from the sensor centre inside which the tape counts as found | Hardcoded (`:3150`, `:3159`; `:1139-1169`). No config key. | 5 |
| $\Delta s_{still}$ | mm | Wheel travel in one tick below which a wheel counts as still | Hardcoded (`:2236`, `:3074`, `:3122`). No config key. | 1 |
| $N_{still}$ | ticks | Consecutive still ticks needed before a stop counts as complete | Hardcoded as a count above 10 (`:2241`, `:3077`, `:3125`) | 11 |
| $\theta_{bias}$ | deg | Amount added to a node's heading to make the rotate target | Hardcoded (`GalaxyBattleShip/project.cpp:1338`, `GalaxyBattleShip/project.cpp:1498`) | 1 |
| $\theta_{skip}$ | deg | Heading difference below which a node heading is ignored in an order with edges | Hardcoded (`GalaxyBattleShip/project.cpp:1330`) | 1.0 |
| $\theta_{prep}$ | deg | Heading difference above which an edge is always prepared | Hardcoded (`:738`) | 5 |
| $\theta_{turn}$ | deg | Heading difference above which a preparation turns the body | Hardcoded (`:756-759`) | 2 |
| $d_{pass}$ | mm | Remaining distance at which an edge that is passed through is complete | Hardcoded (`:1284`) | 5 |
| $v_{drv}$ | mm/s | Wheel speed at or above which the vehicle reports `driving` | Hardcoded (`GalaxyBattleShip/project.cpp:822`) | 30 |

### Signals: rotation and stopping

| Symbol | Unit | Meaning | Code name |
|---|---|---|---|
| $\theta_{node}$ | deg | Heading an order asks for at a node, in $[0, 360)$ | `theta` of a node (`iPlat/api/api_data.h:98`) |
| $\theta_{tgt}$ | deg | Target heading of a rotation | `aim_action_angle` in a rotate action, `m_aim_head_angle` in a pre-turn |
| $\Theta$ | deg | Angle to turn, fixed when the rotation starts | `l_pre_turn_aim_angle_abs` |
| $\varphi$ | deg | Angle turned so far: the sum of the absolute heading increments | `l_pre_turn_ontime_angle_abs` |
| $\theta_r$ | deg | Remaining angle by the estimate, $\lvert \operatorname{wrap}(p_\theta - \theta_{tgt}) \rvert$ | Argument of `calc_turn_speed` |
| $\sigma$ | none | Direction of the turn: $+1$ raises $p_\theta$, $-1$ lowers it, $0$ means no turn | `l_pre_turn_dir` |
| $\kappa$ | none | Stop level: the argument of the last `stop()` call. It multiplies the deceleration; a negative value means "at once". | `stop_level` |

## Rotation in place

<!-- md-only -->
> This file is included in [content.md](content.md) and is part of the Motion control tab.
<!-- /md-only -->
The firmware rotates the body in place in two situations, with two copies of nearly the same code. A **rotate action**
turns the body to the heading an order gives for a node, after the edge into the node is complete (`runToAimAngle`,
`:3009`). A **pre-turn** turns the body to the heading the next edge needs, as part of that edge's preparation phase
`Step_Pre` (`preprocess_preTurnCtrl`, `:1001`). Both end by searching for the tape with the tape sensors. The
subsections follow a rotate action in the order it happens, then give the pre-turn as a list of differences.

### From the order to the rotate action

A node's heading arrives in radians and is stored in degrees in $[0, 360)$ (`iPlat/src/api_dispatcher.cpp:731-737`)
`[v]`. The application then makes it a rotate action in one of two places in `Project::OnTimerA_Run`, which runs every
20 ms (`GalaxyBattleShip/project.cpp:1873`) `[v]`:

| Order | Where | When the action is created | Condition |
|---|---|---|---|
| One node, no edges (the code calls it the origin task) | `GalaxyBattleShip/project.cpp:1490-1518` | On the first pass after the order is accepted | The node has a heading. The current heading is not looked at, so the action always runs. |
| Nodes joined by edges | `GalaxyBattleShip/project.cpp:1325-1352` | When the edge into the node is first handed to navigation, before the edge is driven | The end node has a heading and $\lvert \operatorname{wrap}(p_\theta - \theta_{node}) \rvert > \theta_{skip}$, with $p_\theta$ read at that moment. The edge is also marked "must stop". |

`[v]` for both rows. According to the SW2-1457 analysis, Volley sends a trailing rotation as its own one-node order,
so in the fleet both "rotate in place" and "rotate after a move" take the first row.

**The target is not the node's heading.** In both places it is
$\theta_{tgt} = \operatorname{trunc}(\theta_{node} + \theta_{bias})$ when the tested heading is above 0, and
$\operatorname{trunc}(\theta_{node})$ when it is exactly 0:

- **Truncation:** the action's value is an `int` (`iPlat/api/api_data.h:83`), so the target is a whole number of
  degrees `[v]`.
- **The branch that subtracts $\theta_{bias}$ cannot run:** it tests for a heading below 0, and the stored heading is
  never negative `[v]`.
- **In an order with edges the test looks at the wrong node:** it reads the heading of the order's first node
  (`nodes_[0].theta`, `GalaxyBattleShip/project.cpp:1336`), not of the node being rotated on `[v]`.
- **Effect:** the target is up to $\theta_{bias}$ above the node's heading whichever way the body turns. A turn that
  raises $p_\theta$ has $\theta_{bias}$ more to go, and a turn that lowers it has $\theta_{bias}$ less `[i]`.

**How the action is run.** `DealNodeRotate` (`GalaxyBattleShip/project.cpp:1085-1117`) hands a new action to
navigation once (`setRotateAction`, `:3426`), then on every pass calls `doRotateAction(true)` (`:3433`) and reads the
action's state back `[v]`. `doRotateAction` puts navigation in action mode and calls `start()`. While the action runs
the vehicle's run status is `RS_AACTING` (`GalaxyBattleShip/project.cpp:1464`, `GalaxyBattleShip/project.cpp:1515`).
When the state reads "over" the application logs `Rotate action over, target: X, now: Y` and goes on to the node's
other actions. `DealNodeRotate` has no failure branch `[v]`.

### Sequence of a rotate action

In action mode the navigation timer calls `onTimerAction` (`:2899`) every $t_s$, which calls `processRotateAction`
(`:2925`) and sends the two wheel commands `[v]`:

| Step | Function | What happens | Ends when |
|---|---|---|---|
| 1 | `preAdjSteer` (`:2984`) | Both wheels steer to $\delta_{rot}$ with zero rolling speed | Both measured steering angles are within 1.0° of $\delta_{rot}$ |
| 2 | `runToAimAngle` (`:3009`) | The body rotates, then searches for the tape | The search or the overshoot branch reports done |
| 3 | `adjSteerBack` (`:3241`) | Nothing: the function only returns true | At once. The action's state becomes "over". |

- **The wheels stay at $\delta_{rot}$** after the action. They are steered back by the preparation of the next edge,
  which a rotate action forces (see [The pre-turn before a drive](#the-pre-turn-before-a-drive)).
- **Step 1 takes time** `[i]`: 85° at the steering rate limit of 57°/s is at least 1.5 s, and 175° is at least 3.1 s
  when the wheels start at the strafing angle.

### Direction and angle to turn

Both are fixed once, in the tick in which step 1 completes, and the angle turned so far, $\varphi$, is set to 0
(`:2967-2973`) `[v]`:

```math
\Theta = \lvert \operatorname{wrap}(p_\theta - \theta_{tgt}) \rvert,
\qquad
\sigma =
\begin{cases}
-1 & \text{if } \operatorname{wrap}(p_\theta - \theta_{tgt}) > 0 \\
+1 & \text{otherwise}
\end{cases}
```

- **The body takes the shorter way round.** $\sigma$ does not change during the turn, even if the estimate passes the
  target. A rotate action always has a direction: with $\Theta = 0$ it is $+1$, and the turn begins inside the tape
  search (below).
- **A half-turn's direction depends on the bias** `[i]`. From $p_\theta = 0$ to a node heading of 180 the target is 181,
  so the body turns 179° with $\sigma = -1$. From 180 to a node heading of 0 there is no bias and $\sigma = +1$.

### Heading estimate during the turn

Each tick the heading is advanced by the yaw that the two wheels' travel implies (`:3036-3054`) `[v]`:

```math
\Delta\theta = \tfrac{1}{2}\left(\frac{\Delta s_b}{\rho} - \frac{\Delta s_f}{\rho}\right),
\qquad
p_{\theta,k+1} = p_{\theta,k} - \tfrac{180}{\pi}\, \Delta\theta,
\qquad
\varphi_{k+1} = \varphi_k + \tfrac{180}{\pi}\, \lvert \Delta\theta \rvert
```

$p_\theta$ is the stored heading in degrees: the angle of the pose $(p_x, p_y, p_\theta)$ that the firmware keeps
and reports (`m_pose.angle`). The $p$ stands for pose, and the subscript $k$ counts ticks. $\varphi$ is the angle
turned so far in this rotation, and $\Delta\theta$ is this tick's yaw increment in radians.

**Why a minus for $p_\theta$ and a plus for $\varphi$.** The two lines add different things. $\varphi$ adds the size
of the increment, $\lvert \Delta\theta \rvert$, so it grows whichever way the body turns. $p_\theta$ adds the signed
increment, so it rises in a turn one way and falls in a turn the other way. The minus does not mean that the
heading decreases. It is a fixed change of sign: the code first computes $\Delta\theta$ as back wheel minus front
wheel (the branch taken when `steer_in_13` is true, its default, `:415`), then negates it in a line of its own
(`:3046`), then adds it to the heading `[v]`. The equation keeps that step visible. The same update with the sign
folded into the difference is

```math
p_{\theta,k+1} = p_{\theta,k} + \tfrac{180}{\pi} \cdot \tfrac{1}{2}\left(\frac{\Delta s_f}{\rho} - \frac{\Delta s_b}{\rho}\right)
```

@fig:heading-signs@ checks these signs against the coordinate frames. With the signs in the code and in both
config files, a counter-clockwise turn ($\sigma = +1$) raises $p_\theta$ by $\omega\, t_s$ each tick and a clockwise
turn lowers it by the same amount `[i]`. The speed commands are multiplied by `Steer_F_Run_Dir` and
`Steer_B_Run_Dir`, both −1, before they are sent (`:2917-2918`), and the encoder counts by `Steer_F_Pos_Dir` and
`Steer_B_Pos_Dir`, both +1 (`:1911-1912`) `[v]`. The sign of the encoder count itself is assumed, and none of this
was measured on a vehicle.

<!-- widget: heading-signs -->

**Where the first equation comes from.** The config says each drive wheel sits a distance $\rho$ from the body
centre. When the body turns about its centre, each wheel moves along a circle of that radius, and the length of
arc it rolls is the radius times the angle turned, with the angle in radians. Read backwards, the angle is the arc
divided by the radius: one wheel's increment over $\rho$ is already an estimate of the turn. The two wheels are on
opposite sides of the centre and roll in opposite senses, so their increments have opposite signs and the
difference in the equation adds their sizes. The factor $\tfrac{1}{2}$ makes it the mean of the two wheels'
estimates, and $180 / \pi$ turns radians into degrees. @fig:heading-integration@ draws this.

<!-- widget: heading-integration -->

- **$\Delta s_f$ and $\Delta s_b$** are the encoder increments of the two drive wheels in this tick
  (`calc_driver_data`, `:1903`). An increment above 100 mm is replaced by 0.
- **The minus sign** is hardcoded in the rotate action (`:3046`). The pre-turn takes it from key
  `m_Angle_Direction_Upload`, which is −1 in both config files (`:1037`). $p_\theta$ is wrapped into $[0, 360)$ and
  written to the shared pose every tick, so the reported heading moves during the turn.
- **Two different quantities steer the logic.** The rate profile uses $\theta_r$, from $p_\theta$. The choice of region
  at the end uses $\varphi$ against $\Theta$. With no outside change to the pose they agree:
  $\theta_r = \Theta - \varphi$. The table under this list compares the two.
- **More on the estimate** is in the State estimation tab:
  [Regime 2: rotating in place](#se-regime-2-rotating-in-place-heading-from-the-encoders) and
  [Across drive, rotate, drive](#se-across-drive-rotate-drive).
- **Nothing but the encoders enters.** The tape sensors do not correct $p_\theta$ during or after a rotate action. A
  wrong $\rho$, wheel slip or a wheel that is not where the config says all go straight into $p_\theta$ and $\varphi$
  `[i]`.

**$p_\theta$ and $\varphi$ compared.** Both are built from the same increment, in two adjacent lines
(`:3048-3049`) `[v]`. They are kept apart because they answer different questions.

| | Stored heading $p_\theta$ | Angle turned so far $\varphi$ |
|---|---|---|
| Question it answers | Which way does the body face in the map? | How far has the body turned in this rotation? |
| Starts from | The heading before the turn | 0, reset when a turn starts (`:2968`, and `:762` for the pre-turn) |
| Sign | Signed: rises or falls with the turn direction | Unsigned: it only grows |
| Range | Wrapped into $[0, 360)$ | Not wrapped |
| Lifetime | Kept after the turn, shared and reported outward | Used only inside the turn |
| Used for | The remaining angle $\theta_r$, which sets the turn rate | The start of the tape search, $\varphi > \Theta - \theta_{pre}$ (`:3091`), and the point at which it is given up, $\varphi > \Theta + \theta_{over}$ (`:3071`) |
| Code name | `m_pose.angle` | `l_pre_turn_ontime_angle_abs` |

In a turn that goes one way throughout, $\varphi$ equals the size of the change in $p_\theta$ since the turn began.
They part in two cases:

- **The wheels reverse.** If the increment changes sign during the turn, $p_\theta$ moves back and $\varphi$ keeps
  growing.
- **Something else writes the pose.** $p_\theta$ is read from the shared pose at the start of every tick (`:3012`) and
  written back at the end (`:3054`) `[v]`. A write from elsewhere in between would change $p_\theta$ and not
  $\varphi$. Whether anything writes it during a rotate action was not checked.

Both carry the same encoder increments and the same $\rho$, so they share any scale error, and the tape corrects
neither `[i]`.

### The rate profile

`calc_turn_speed` (`:823-916`) gives the yaw rate for this tick from the last one and the remaining angle $\theta_r$
`[v]`. Slowing starts, once, in the first tick in which
$\theta_r - \theta_{slow} \le \omega_k^2 / (2\, \dot{\omega}_{dec})$. The rate is then

```math
\omega_{k+1} =
\begin{cases}
\min(\omega_k + \dot{\omega}_{acc}\, t_s,\ \omega_{min}) & \text{if } \theta_r \le \theta_{slow} \\
\min(\omega_k + \dot{\omega}_{acc}\, t_s,\ \omega_{min}) & \text{if slowing and } \omega_k < \omega_{min} \\
\max(\omega_k - \dot{\omega}_{dec}\, t_s,\ \omega_{min}) & \text{if slowing and } \omega_k \ge \omega_{min} \\
\max(\omega_k - \kappa\, \dot{\omega}_{dec}\, t_s,\ 0) & \text{if not slowing and the state is brake or stop} \\
\min(\omega_k + \dot{\omega}_{acc}\, t_s,\ \omega_{max}) & \text{otherwise}
\end{cases}
```

The cases are tested in that order. "Slowing" means slowing has started. In the fourth case a negative $\kappa$ gives
0 at once.

- **Inside $\theta_{slow}$ the rate is $\omega_{min}$,** whatever it was (`:833-841`). A turn of $\theta_{slow}$ or
  less never leaves the first case, so it runs at $\omega_{min}$ throughout: any turn up to 35° with the sample
  values, up to 20° on hito16.
- **The profile never ramps to zero.** Its floor is $\omega_{min}$. The rotation stops only when the end logic sets
  the rate to 0.
- **Only the fourth case looks at the stop state.** A `stop()` is ignored once slowing has started or inside
  $\theta_{slow}$. [A stop during a rotation](#a-stop-during-a-rotation) follows this up.
- **"Slowing has started" is a stored flag** (`m_is_triger_turn_reduce`). It is cleared only when an edge preparation
  starts (`:750`). A rotate action does not clear it `[v]`. If a turn has reached its slowing point since the last
  preparation, the next rotate action starts with the flag set, takes the second case, and runs its whole angle at
  $\omega_{min}$ `[i]`. Two orders that each only rotate, one after the other, are the simplest case: the second would
  take $\Theta / \omega_{min}$, which is 45 s for 90° with the sample values and 15 s on hito16. The starting rate is
  not reset either; it is 0 after any rotation that ended by itself.

**With the sample values** the rate rises by 0.4°/s per tick and falls by 4°/s per tick. From $\omega_{max}$ the
slowing point is 0.25° before $\theta_{slow}$ and the fall to $\omega_{min}$ takes two ticks, which is a step and not
a ramp `[i]`.

**Worked example,** for an angle to turn $\Theta$ of 90° and 180°, an ideal heading estimate and a tape exactly at the
target. The tape window is reached $m_{tol}$ before the sensor centre, which is 0.23° before the tape for the front
and back pair (below).

| Phase | Sample, 90° | Sample, 180° | hito16, 90° | hito16, 180° |
|---|---|---|---|---|
| Rise from 0 to $\omega_{max}$ | 0.5 s, 2.5° | 0.5 s, 2.5° | 0.5 s, 2.5° | 0.5 s, 2.5° |
| Hold $\omega_{max}$ until the slowing point | 52.25°, 5.2 s | 142.25°, 14.2 s | 67.25°, 6.7 s | 157.25°, 15.7 s |
| Fall to $\omega_{min}$ | 2 ticks | 2 ticks | 1 tick | 1 tick |
| Creep at $\omega_{min}$ to the tape window | 34.9°, 17.4 s | 34.9°, 17.4 s | 19.9°, 3.3 s | 19.9°, 3.3 s |
| **Total rotating** | **23.2 s** | **32.2 s** | **10.6 s** | **19.6 s** |

Wheel steering before the rotation and the still test after it come on top. The SW2-1457 analysis records 10.9 s and
10.7 s of `driving` for two 90° turns and about 20 s for a 180° turn on hito16, which fits the hito16 columns.

@fig:turn-profile@ draws the profile for any turn and lets the three keys that differ most between vehicles be
changed.

<!-- widget: turn-profile -->

### Wheel commands

In every tick of step 2 both wheels hold the steering angle $\delta_{rot}$ and roll at the same speed in opposite
senses (`:3222-3236`) `[v]`:

```math
v_{cmd,f} = -\rho\, \omega\, \sigma\, \frac{\pi}{180},
\qquad
v_{cmd,b} = +\rho\, \omega\, \sigma\, \frac{\pi}{180},
\qquad
\delta_f = \delta_b = \delta_{rot}
```

- **Before sending,** each speed is multiplied by its direction constant (`Steer_F_Run_Dir`, `Steer_B_Run_Dir`), as in
  tape following (`:2917-2918`). Key `quadrant_13` selects the signs above; both config files have `1_3`.
- **Speeds with the sample geometry:** $\rho \pi / 180$ is 15.3 mm per degree, so the wheels roll at 153 mm/s at
  10°/s, 92 mm/s at 6°/s and 30.6 mm/s at 2°/s.
- **$\delta_{rot}$ is −85°, not −90°.** For wheels on the body's $x$ axis, where the config puts them, the tangent to
  the turning circle is at ±90°. Hito's wheel drawing has the wheel centres at (905, 76.5) and (−905, −76.5) mm, where
  the tangent is at −85.2° and the radius is 908 mm, so the steering angle fits the drawing and not the config `[i]`.
  The rolling speed and the heading estimate use $\rho$ = 876 mm. If the drawing is right the estimate reads 3.7% more
  yaw than the body makes; the SW2-1457 analysis fitted about 1.4% from field data, so the two are not reconciled.

### The end of the turn

Each tick `runToAimAngle` picks one of three regions from the angle turned so far `[v]`:

| Region | Condition | Behaviour | Lines |
|---|---|---|---|
| Rotate | $\varphi \le \Theta - \theta_{pre}$ | Rate from the profile | `:3217-3221` |
| Tape search | $\Theta - \theta_{pre} < \varphi \le \Theta + \theta_{over}$ | Creep, and stop each wheel when its sensor finds the tape | `:3091-3216` |
| Overshoot | $\varphi > \Theta + \theta_{over}$ | Rate 0, wait for the wheels to be still, finish | `:3071-3089` |

The tape search is one region in the code on `main`, but it behaves in two ways: until both wheels are latched the
body creeps, and once both are latched both wheels are held while the still test runs `[v]`. The unmerged branch
`jmg/SW2-1457/rotate-in-place-functional-core` names this choice `SelectPhase` and gives it four phases, splitting
the search by the latch into creeping onto the tape and settling on it; its wheel commands are the same as `main`'s
in a host test. @fig:rotation-phases@ draws the four phases against $\varphi$, for any $\Theta$, $\theta_{pre}$ and
$\theta_{over}$.

<!-- widget: rotation-phases -->

**Which sensors.** The search reads one pair of the four tape sensors (`:3097-3116`): the left and right pair if the
last edge driven was a strafe and key `only_use_fb_mgs` is 0, otherwise the front and back pair. The first sensor of
the pair is tied to the front wheel and the second to the back wheel, so after a strafe the left sensor stops the
front wheel and the right sensor stops the back wheel.

**The search, tick by tick** (`:3118-3215`):

1. The rate is $\omega_{min}$ (the profile is called with $\theta_{pre}$ as its remaining angle).
2. A wheel's sensor has found the tape when it is on tape and within $m_{tol}$ of its centre: $\bar{z} = 1$ and
   $\lvert \bar{m} \rvert < m_{tol}$. The test is the same for both turn directions.
3. When a wheel's sensor finds the tape, that wheel's rolling speed is set to 0 and a bit is set for it in a latch
   (`temp_ready_flag`). The other wheel keeps rolling at $\rho\, \omega_{min}\, \pi / 180$. A set bit is never cleared
   during the action: the wheel stays stopped whatever its sensor reads afterwards.
4. When both bits are set, the rate is 0 and both wheels are commanded to 0.
5. Step 2 of the action is done when both wheels have moved less than $\Delta s_{still}$ per tick for $N_{still}$
   ticks in a row (`:3122-3129`). The latch is cleared at this exit, and only at this exit. $\Delta s_{still}$ per
   tick is 50 mm/s, or 3.3°/s of yaw, so the test mainly sets a minimum of 0.22 s before the action ends.

**How wide the window is.** A sensor of the front and back pair sits $\ell / 2$ from the body centre:

| Pair | $\ell / 2$ | $m_{tol}$ as yaw | Sensor speed at 2°/s | Sensor speed at 6°/s |
|---|---|---|---|---|
| Front and back | 1227 mm | 0.23° | 43 mm/s | 128 mm/s |
| Left and right | 747 mm | 0.38° | 26 mm/s | 78 mm/s |

**After the first wheel stops** `[i]`, the body pivots about that wheel at about half the yaw rate. The held wheel's
sensor is not at the pivot, so it keeps moving, and the latch does not notice.

**Where the body ends** `[i]`. The stop is commanded when a sensor crosses a threshold at full creep rate. Nothing
slows the approach, and nothing looks at the sensors after the stop. Between the crossing and the wheel slowing there
is the sensor filter (20 to 30 ms), the wait for the command timer (0 to 50 ms) and the drive's own response. On
hito16 one rotation was measured at rest 0.80° past the tape (SW2-1457). With the 0.23° window that is 0.17 s of
travel at 6°/s. The same 0.17 s at 2°/s would be 0.34°, ending about 0.1° past the tape.

**The overshoot branch.** If the tape is not found by $\Theta + \theta_{over}$, the rate is set to 0 and the action
finishes after the same still test. It finishes as a success: no warning is raised, the return value is the same, and
the application cannot tell the two endings apart `[v]`. The latch is not cleared here, so a bit set by one sensor
stays set for the next rotate action, whose wheel then stops as soon as that action enters its search `[i]`.

### What is and is not checked at the end

| Question | Checked? | Detail |
|---|---|---|
| Did each sensor come within $m_{tol}$ of the tape centre? | Yes, once per sensor | Latched at the first reading inside the window |
| Are both sensors inside the window at the same time, at rest? | No | The two bits can be set seconds apart, and nothing is read after the stop |
| Is the body's yaw to the tape within a tolerance? | No | No yaw is computed from the pair |
| Was the tape found at all? | No | The overshoot branch ends as a success |
| Did the rotation take too long, or the wheels not move? | No | There is no timeout. If the wheels do not turn, $\varphi$ does not grow and the action never ends `[i]` |
| Is the tape lost, or a tag wrong? | No | Those guards run only while an edge is driven |
| Is there an obstacle? | No | Scanner zones are not evaluated during a rotate action (see [Obstacle zones](#obstacle-zones)) |
| Is the reported heading corrected to the tape or the target? | No | $p_\theta$ stays at the integrated value until the next edge starts |
| Are the wheels steered back? | No | `adjSteerBack` is empty |

`[v]` for the "No" rows as statements about `runToAimAngle` and `processRotateAction` (`:2925-3245`).

### One tick of a rotate action as equations

This subsection writes step 2 of a rotate action as one chain of equations, from the inputs of a tick to the
commands it sends. Each line uses only the lines before it, and $k$ counts ticks of $t_s$.

**Two sources.** The equations follow `main`. The function name in brackets after each step's title is the one that
computes that step on the unmerged branch `jmg/SW2-1457/rotate-in-place-functional-core` (`iNavMagDSII/rotation.cpp`,
and `runToAimAngle` in `inav_mag_ds.cpp`); those functions are not on `main`. The `:LINE` references are `main`'s,
like the rest of this page. The branch gives the same wheel commands as `main` in a host test, with one difference
noted at step 6.

**Symbols this chain adds.** $\rho_f$ and $\rho_b$ are the two wheels' distances from the body centre (keys
`auto_f_rho`, `auto_b_rho`, both 876 mm on hito16); the sections above call both $\rho$. $s$ is $+1$ when key
`quadrant_13` is `1_3`, as in both config files, and $-1$ otherwise. $\theta_f$ and $\theta_b$ are the steering zero
offsets (keys `auto_f_theta`, and `auto_b_theta` minus 180) and $\tau$ is key `manual_tau`. $L_f$ and $L_b$ are the
two wheels' tape latches, $\lambda$ the "slowing has started" flag, and $n$ the count of still ticks.

**0. Once, when the turn starts** (`:2967-2973`)

```math
\Theta = \lvert \operatorname{wrap}(p_{\theta,0} - \theta_{tgt}) \rvert,
\qquad
\sigma =
\begin{cases}
-1 & \text{if } \operatorname{wrap}(p_{\theta,0} - \theta_{tgt}) > 0 \\
+1 & \text{otherwise}
\end{cases},
\qquad
\varphi_0 = 0
```

**1. Wheel travel** (`calc_driver_data`, `:1903`). $c_{i,k}$ is wheel $i$'s drive encoder count times its direction constant,
and $\mu_i$ is the travel per count.

```math
\Delta s_{i,k} =
\begin{cases}
(c_{i,k} - c_{i,k-1})\, \mu_i & \text{if } \lvert (c_{i,k} - c_{i,k-1})\, \mu_i \rvert \le 100\ \text{mm} \\
0 & \text{otherwise}
\end{cases},
\qquad i \in \{f, b\}
```

**2. Heading and angle turned** (`UpdateProgressFromEncoders`; `:3036-3054`)

```math
\begin{aligned}
\Delta\psi_k &= -\frac{s}{2}\left(\frac{\Delta s_{b,k}}{\rho_b} - \frac{\Delta s_{f,k}}{\rho_f}\right)\frac{180}{\pi} \\[4pt]
p_{\theta,k} &= p_{\theta,k-1} + \Delta\psi_k \quad (\text{wrapped into } [0, 360)) \\[4pt]
\varphi_k &= \varphi_{k-1} + \lvert \Delta\psi_k \rvert
\end{aligned}
```

**3. Phase** (`SelectPhase`; `:3071`, `:3091`, `:3119`), from the latches of the last tick. The tests are made in this order:

```math
P_k =
\begin{cases}
\text{settling past target} & \text{if } \varphi_k > \Theta + \theta_{over} \\
\text{settling on tape} & \text{if } \varphi_k > \Theta - \theta_{pre} \text{ and } L_{f,k-1} \text{ and } L_{b,k-1} \\
\text{creeping onto tape} & \text{if } \varphi_k > \Theta - \theta_{pre} \\
\text{rotating} & \text{otherwise}
\end{cases}
```

**4. Still count and the end** (`SettleOnTape`, `SettlePastTarget`; `:3071-3089`, `:3119-3140`)

```math
n_k =
\begin{cases}
n_{k-1} + 1 & \text{if } P_k \text{ is a settling phase and } \max(\lvert \Delta s_{f,k} \rvert,\ \lvert \Delta s_{b,k} \rvert) < \Delta s_{still} \\
0 & \text{otherwise}
\end{cases}
```

```math
\text{done} \iff P_k \text{ is a settling phase and } n_k \ge N_{still}
```

**5. Tape latches** (`MeasureTapeSearchSensors`, `CreepOntoTape`; `:3097-3215`). $\bar{m}_{i,k}$ and $\bar{z}_{i,k}$ come from
the sensor tied to wheel $i$ (see [The end of the turn](#the-end-of-the-turn)).

```math
L_{i,k} =
\begin{cases}
L_{i,k-1} \lor \left(\bar{z}_{i,k} \land \lvert \bar{m}_{i,k} \rvert < m_{tol}\right) & \text{if } P_k = \text{creeping onto tape} \\
0 & \text{if } P_k = \text{settling on tape and done} \\
L_{i,k-1} & \text{otherwise}
\end{cases}
```

**6. Yaw rate** (`ComputeTurnSpeed`, `ComputeCreepSpeed`; `calc_turn_speed`, `:823-916`, called at `:3143` and `:3219`). With the remaining angle, the angle needed to brake,
and the last rate taken one step up and one step down

```math
\theta_{r,k} = \lvert \operatorname{wrap}(p_{\theta,k} - \theta_{tgt}) \rvert,
\qquad
\theta_{brake,k} = \frac{\omega_{k-1}^2}{2\, \dot{\omega}_{dec}}
```

```math
\omega^{+}_k = \omega_{k-1} + \dot{\omega}_{acc}\, t_s,
\qquad
\omega^{-}_k = \omega_{k-1} - \dot{\omega}_{dec}\, t_s
```

the rate is, testing the cases in this order,

```math
\omega_k =
\begin{cases}
\min(\omega^{+}_k,\ \omega_{min}) & \text{if rotating and } \theta_{r,k} \le \theta_{slow} \\
\min\!\big(\max(\omega_{min},\ \omega^{-}_k),\ \omega^{+}_k\big) & \text{if rotating and } (\lambda_{k-1} \text{ or } \theta_{r,k} - \theta_{slow} \le \theta_{brake,k}) \\
0 & \text{if rotating, a stop is requested and } \kappa < 0 \\
\max(\omega_{k-1} - \kappa\, \dot{\omega}_{dec}\, t_s,\ 0) & \text{if rotating and a stop is requested} \\
\min(\omega^{+}_k,\ \omega_{max}) & \text{if rotating} \\
\min(\omega^{+}_k,\ \omega_{min}) & \text{if creeping onto tape} \\
0 & \text{if settling}
\end{cases}
```

$\lambda_k$ is set in the second case, cleared in the third to fifth, and kept in the others. A stop is
requested when the work state is stop or brake.

**The one difference from `main`.** On `main` the creep calls the profile with $\theta_{pre}$ as its remaining
angle (`:3143`), so it goes through the cases above as if rotating. The branch uses the creep case directly. The two
agree whenever $\theta_{pre} \le \theta_{slow}$, which holds in both config files.

**7. Rolling speeds** (`ComputeDriveSpeeds`; `:3144-3236`)

```math
v_{f,k} = -s\, \sigma\, \rho_f\, \omega_k\, \frac{\pi}{180},
\qquad
v_{b,k} = +s\, \sigma\, \rho_b\, \omega_k\, \frac{\pi}{180}
```

```math
v_{i,k} \leftarrow 0 \ \text{ if } L_{i,k} \text{ and } P_k \in \{\text{creeping onto tape},\ \text{settling on tape}\}
```

**8. Steering angles**, the same in every tick and set in step 1 of the action (`preAdjSteer`, `:2984`; the offsets are loaded at `:3344-3355`)

```math
\delta_f = \theta_f + s\, \tau,
\qquad
\delta_b = \theta_b + s\, \tau
```

$(v_{f,k}, \delta_f)$ and $(v_{b,k}, \delta_b)$ are multiplied by the direction constants and sent to the two
drives. $p_{\theta,k}$ is written to the shared pose and $\omega_k$ is published as the angular speed.

### Which loops are closed in a rotate action

Steps 7 and 8 are commands, and the firmware does not check that the wheels follow them during the turn:

| Loop | Measured | Compared with | Where it is closed |
|---|---|---|---|
| Rolling speed of each wheel | The drive's own encoder `[i]` | $v_{i,k}$ | In the drive `[i]`. The firmware puts the traction drive in mode 3, profile velocity (`iElement/src/tongyi_steer_wheel.cpp:392`), and sends $v_{i,k}$ as its target velocity (`:324` of that file) `[v]`. |
| Steering angle of each wheel | The drive's own encoder `[i]` | $\delta_i$ | In the drive `[i]`. The firmware puts the steering drive in mode 1, profile position (`iElement/src/tongyi_steer_wheel.cpp:415`), and sends $\delta_i$ as its target position (`:335-337` of that file) `[v]`. It compares the measured angle with $\delta_i$ once, before the turn (within 1.0°, `preAdjSteer`, `:2984`), and not during it `[v]`. |
| Heading | Drive encoder travel, steps 1 and 2 | $\theta_{tgt}$ | In the firmware, through $\theta_r$ in step 6 and $\varphi$ in step 3 `[v]` |
| Body on the tape | Tape sensors, step 5 | $m_{tol}$ | In the firmware, once per wheel: a latch, not a continuous correction `[v]` |

What the drives do inside those modes (their loops, gains and limits) is not in this repository. It is covered, as
far as it is known, in [Wheel motors and drives](#wheel-motors-and-drives) and the
[servo motor notes](../agv_servo_motors/vehicle_usage.md).

- **The measured wheel speed is not used** `[v]`. `calc_driver_data` stores it every tick (`steer_rt_speed`), and
  nothing in navigation reads it. A wheel that runs slower than commanded is not detected as such.
- **The heading loop corrects lag, not error** `[i]`. If the wheels lag the command, the encoders report less travel,
  $\theta_r$ falls more slowly, and the profile keeps the rate up for longer, so the turn still ends at the right
  encoder angle. What the loop cannot see is a difference between wheel travel and body yaw: slip, or a $\rho$ that is
  not the real radius. The measurement and the command share the encoders, so such an error is not in the loop.
- **The heading loop is not a proportional controller** `[i]`. $\theta_r$ only decides when to slow; the rate it
  gives is the profile's, and inside $\theta_{slow}$ it is $\omega_{min}$ whatever the error.
- **Only the tape looks at the body** `[i]`. It enters through the latches of step 5, during the search, and nothing
  reads it after the latch. A steering angle off from $\delta_i$ during the turn would show only as slip against the
  encoders, and is not checked.

### The pre-turn before a drive

When the application hands navigation an edge (`run_path`, `:2421`), `auto_run_preprocessing(true)` (`:711`) decides
whether the edge needs a preparation phase, `Step_Pre` `[v]`. The target heading is the edge's starting direction
minus the travel-mode angle: $\theta_{tgt} = \text{edge direction} - \beta$, wrapped into $[0, 360)$ (`:729-731`).

**Preparation runs if either holds** (`:735-740`); otherwise the edge starts at once:

- **The wheels must be re-steered** (`need_adj_steer`, `:918-941`): the travel mode changes between driving (forward
  or backward) and strafing (left or right), or a rotate action has run since the last edge. The second reason is a
  flag the rotate action sets (`:2909`) and this test clears (`:930-935`).
- **The heading is off:** $\lvert \operatorname{wrap}(p_\theta - \theta_{tgt}) \rvert > \theta_{prep}$.

**Within a preparation, the body turns only if**
$\lvert \operatorname{wrap}(p_\theta - \theta_{tgt}) \rvert > \theta_{turn}$ (`:753-762`). $\sigma$ follows the same
rule as in a rotate action, and is 0 otherwise.

| Step | Function | What happens | Ends when |
|---|---|---|---|
| 0 | `preprocess_stopStable` (`:960`) | Both rolling speeds are set to 0 | The front wheel moved less than 2 mm in the last tick. The line tests the front wheel twice and never the back wheel (`:963-964`), and one tick is enough. With $\sigma = 0$ the next step is 3. |
| 1 | `preprocess_adjSteer2RotateState` (`:976`) | Both wheels steer to $\delta_{rot}$ | Both are within 1.5° |
| 2 | `preprocess_preTurnCtrl` (`:1001`) | Rotation and tape search | Tape found, or overshoot |
| 3 | `preprocess_adjSteer2RunState` (`:1225`) | Both wheels steer to the travel angle of the edge (0° or 90°) | Both are within 1.5° |

`[v]`. When step 3 is done the edge's run phase is initialised, and that sets the pose to the edge's start node and
the heading to the edge's direction (`:1412-1414`). Whatever heading error the estimate carried is discarded there,
without a measurement.

**How step 2 differs from the rotate action** `[v]`:

| | Rotate action (`:3009`) | Pre-turn (`:1001`) |
|---|---|---|
| Target | Node heading plus bias, whole degrees | Edge direction minus $\beta$ |
| Turns at all | Always | Only if more than $\theta_{turn}$ off |
| Tape found | $\lvert \bar{m} \rvert < m_{tol}$ | One-sided: $\bar{m} > -m_{tol}$ when $\sigma > 0$, $\bar{m} < m_{tol}$ otherwise (`:1137-1178`) |
| Sensor pair | By the last edge driven | By the edge about to be driven |
| Latch cleared | Only at the tape-found exit | Also on every tick of the rotate region and in the overshoot branch (`:1081`, `:1207`) |
| Rate and slowing flag reset at the start | No | Yes (`:748-750`) |
| Sign of the heading increment | Hardcoded | Key `m_Angle_Direction_Upload` |
| Steering tolerance before the turn | 1.0° | 1.5° |
| Afterwards | Wheels left at $\delta_{rot}$, estimate kept | Wheels to the travel angle, heading set from the edge |
| Run status | `RS_AACTING` | `RS_ARUNNING` |

**The one-sided test** `[i]` reads as "the tape centre has been reached or passed". A sensor that is already beyond
the centre when the search begins stops its wheel at once, where the rotate action's two-sided test would keep
turning. It only works if the sensor's sign matches $\sigma$ as the code assumes, which was not checked on a vehicle.

**After a rotate action, the next edge** does one of two things `[i]`. If the estimate is within $\theta_{turn}$ of
the edge's heading, the wheels steer from $\delta_{rot}$ to the travel angle and the edge starts; any real skew left
by the rotate action is taken out by the tracking law on the move. If it is further off, the body first turns back by
the estimate's error and searches for the tape. The SW2-1457 analysis saw this after a half-turn that ended with the
estimate 3.4° past its target. When an order ends on the rotate action, neither happens until the next order.

### Config keys for rotation

All under `INavMagDS` (`config/iconfig.yaml:403-410` for the first eight) `[v]`.

| Key | Symbol | Role | Sample | hito16 |
|---|---|---|---|---|
| `turn_min_rate` | $\omega_{min}$ | Creep rate, in deg/s: inside $\theta_{slow}$ and during the tape search | 2 | 6 |
| `turn_max_rate` | $\omega_{max}$ | Largest rate, in deg/s | 10 | 10 |
| `turn_rate_acc` | $\dot{\omega}_{acc}$ | Rise of the rate, in deg/s per ms | 0.02 | 0.02 |
| `turn_rate_dec` | $\dot{\omega}_{dec}$ | Fall of the rate, in deg/s per ms. Also the base of a stop during a turn. | 0.2 | 0.2 |
| `turn_stop_region` | $\theta_{slow}$ | Remaining angle below which the rate is $\omega_{min}$, in deg | 35 | 20 |
| `pre_stop_angle` | $\theta_{pre}$ | Angle before the target at which the search begins, in deg | 2 | 2 |
| `allow_turn_incream` | $\theta_{over}$ | Angle past the target at which the search is given up, in deg | 25 | 25 |
| `only_use_fb_mgs` | | 1 forces the front and back pair for the search | 0 | 0 |
| `auto_f_rho`, `auto_b_rho` | $\rho$ | Wheel distance from the centre, in mm: scales both the rolling speed and the heading estimate | 876 | 876 |
| `auto_f_theta`, `auto_b_theta`, `manual_tau` | $\delta_{rot}$ | Together give the steering angle of the rotation | 0, 180, −85 | 0, 180, −85 |
| `quadrant_13`, `m_Angle_Direction_Upload` | | Sign convention of the rotation commands; sign of the heading increment in the pre-turn | `1_3`, −1 | `1_3`, −1 |
| `mgs_distance_fb`, `mgs_distance_lr` | $\ell$ | Not used by the rotation. They set how much yaw $m_{tol}$ stands for. | 2454, 1494 | 2454, 1494 |
| `turn_max_mag_diff` | | Loaded (`:3380`), used only in commented-out code | 60 | 60 |

### Open questions on rotation

- How far past the tape does the body stop at each creep rate? One sample exists (0.80° at 6°/s on hito16). Rotations
  at 6, 3 and 2°/s with the sensor readings logged at rest would give the curve.
- Does a rotate action run at $\omega_{min}$ throughout when the slowing flag is already set? Two rotate-only orders
  in a row, timed, would show it.
- Which wheel radius is right for the heading estimate: 876 mm from the config, 908 mm from the drawing, or the 1.4%
  fitted from logs?
- Is the sign of $\bar{m}$ on each sensor what the pre-turn's one-sided test assumes, in both turn directions?
- Does steering the wheels to and from $\delta_{rot}$ at rest turn the body?

## Stopping

"Stopping" covers four different things in this firmware: the planned stop at the end of an edge, a ramp to zero
commanded while an edge is driven, a jump to zero on a serious warning, and the removal of the path. They use
different decelerations and leave navigation in different states.

### The stop entry point and the stop level

`INavMagDS::stop(level)` (`:2381-2387`) does two things and nothing else `[v]`. It sets the work state to "brake",
unless the state is already "stop". And it stores the level in $\kappa$; a level of 0, which is also the default
argument, is stored as 1. `start()` (`:2375-2380`) sets the state to "start" and $\kappa$ to 1. Neither function
touches a speed. A stop takes effect only where a speed calculation reads the state:

| Where | What a brake or stop state does there | Lines |
|---|---|---|
| Travel speed in `Step_Run` | The ramp's limit becomes 0 and its deceleration becomes $\kappa\, a_{dec}$. With $\kappa < 0$ the speed is 0 at once. | `:1430-1444`, `:1465-1468`, `:1606-1607` |
| Yaw rate in a rotation | The rate falls by $\kappa\, \dot{\omega}_{dec}$ per second, or to 0 at once with $\kappa < 0$, but only before slowing has started and outside $\theta_{slow}$ | `:885-905` |
| Final stop in `Step_Over` | Nothing. The speed already ramps to 0 at $a_{stop}$. | `:1618-1635` |
| Steering steps of a preparation or a rotate action | Nothing. The rolling speed is already 0. | |

In path mode the timer calls the same code in every work state: `onTimerPathStop` only calls `onTimerPathRun`
(`:3302-3306`) `[v]`. So a stop does not freeze the edge's phase logic. Tape following, tag detection and odometry go
on while the speed ramps down, and a preparation goes on through its steps.

In a brake or stop state the travel ramp of [Speed planning](#speed-planning) becomes
$\bar{v}_{t,k+1} = \max(\bar{v}_{t,k} - \kappa\, a_{dec}\, t_s,\ 0)$, or 0 at once when $\kappa < 0$. The callers
and their levels `[v]`:

| Level | Caller | Line in `GalaxyBattleShip/project.cpp` | From 1000 mm/s with the sample $a_{dec}$ | With hito16's |
|---|---|---|---|---|
| 1 | No task; the current edge is not released; a one-node order, on every pass | 1242, 1267, 1486 | 8.3 s, 4.2 m | 5.0 s, 2.5 m |
| 3 | Scanner stop zone while an edge is driven | 1427 | 2.8 s, 1.4 m | 1.7 s, 0.83 m |
| 5 | Every pass in the suspended state with no fatal warning: pause, and after a cancel | 1594 | 1.7 s, 0.83 m | 1.0 s, 0.50 m |
| −1 | A fatal warning, in the running and the suspended state | 1223, 1409, 1590 | At once | At once |

When the speed is 0 the tracking law sends zero rolling speed and leaves both steering angles where they were
(`:1753-1759`).

hito16 differs from the sample file in five keys that matter for stopping `[v]`: `run_speed_dec` ($a_{dec}$) is 0.2
against 0.12 mm/s per ms, `run_stop_region` ($d_{stop}$) 250 against 500 mm, `tag_pre_detect_dis` ($d_{tag}$) 90
against 55 mm, `blind_dis` 400 against 450 mm, and `laser_Dec_Trig_Speed` 600 mm/s against an absent key with default
100 (`GalaxyBattleShip/project.cpp:472`).

### Stopping at the end of an edge

Whether the vehicle stops at the end of an edge is decided when the edge starts (`stop_at_end_decide`, `:451-491`)
`[v]`. It stops if any of these holds, tested in this order: there is no next edge; the application marked the edge
"must stop", because the end node has at least one action or a rotate action was created for it
(`GalaxyBattleShip/project.cpp:1319-1335`); the next edge has a different travel mode; the direction at the end of
this edge and at the start of the next differ by more than 10° (hardcoded). Otherwise it passes through if the next
edge is released, and is undecided if it is not.

**The approach,** for an edge that stops. [Speed planning](#speed-planning) has the ramp; the stop-specific parts are:

1. **Slow down** at $a_{dec}$ to $v_{min}$, timed to finish $d_{stop}$ before the end.
2. **Final approach:** inside the last $d_{stop}$ the speed is $v_{min}$. The code returns $v_{end}$ directly here,
   without the ramp and without the external limit (`:1511-1516`) `[v]`, so a speed that is still higher steps down to
   $v_{min}$ in one tick. With the sample values this stretch takes 7.1 s, and 3.6 s on hito16.
3. **The end tag** is read $d_{tag}$ before the node. It sets $s$ to the edge length minus $d_{tag}$ and marks the end
   as detected (`:1973-1979`). For a node without a tag, the end counts as detected when odometry says less than
   $d_{pre}$ remains (`:1262-1263`).
4. **The crossing tape** (`:1264-1274`, `getMagStopAttr`, `:637`) `[v]`. Once the end is detected, one sensor of the
   other pair is read: the right sensor when driving forward, the left when driving backward, the front when strafing
   left and the back when strafing right. While it sees tape, $s$ is set to the edge length plus its reading
   $\bar{m}$, so the remaining distance is $-\bar{m}$: the distance of that sensor from a tape that crosses the path
   at the node. This is always on; the node attribute that used to enable it is commented out.
5. **The final stop** begins when the end is detected and less than $d_{pre}$ remains (`:1275-1280`). The phase
   becomes `Step_Over` and the speed falls to 0 at $a_{stop}$, still following the tape (`:2207-2234`). From $v_{min}$
   with the sample values that takes 0.14 s and 4.9 mm.
6. **Stopped** means both wheels moved less than $\Delta s_{still}$ per tick for $N_{still}$ ticks in a row
   (`:2236-2260`). The edge is then marked complete and released. On the last edge this passes through `Step_End`
   first, one tick later (`:2195-2202`).

**Where the vehicle ends** `[i]`. With a crossing tape, and if the sensor's sign is what the code assumes, the final
stop begins when the crossing is $d_{pre}$ before the sensor centre. Braking uses half of that, and the delays between
the sensor and the wheels use 6 to 8 mm more at $v_{min}$. Without a crossing tape the position rests on the tag being
read exactly $d_{tag}$ before the node and on $d_{tag}$ of odometry.

**After the stop,** navigation has no path. It sends zero speed with the last steering angles every tick
(`:3259-3266`), and the application runs the node's rotate action and its other actions before it hands over the next
edge (`GalaxyBattleShip/project.cpp:1461-1480`) `[v]`. **If the end tag is never read,** the edge runs on. More than
100 mm past its length the speed is cut to $v_{min}$ or to 0 and a fatal "lost tag" warning is raised (`:1449-1461`),
which leads to the fatal stop below.

### Passing through a node

An edge that passes through has no final approach and no `Step_Over` `[v]`:

- **Speed:** $v_{end}$ is the next edge's speed. If that is lower than this edge's, the ramp slows to it by the end of
  the edge.
- **Completion:** when the end is detected and less than $d_{pass}$ remains, the edge is marked complete
  (`:1281-1286`). Navigation keeps driving it until the application, on its next pass, hands over the next edge.
- **The next edge starts without preparation** if its travel mode is the same, no rotate action ran, and the heading
  differs by no more than $\theta_{prep}$. The speed carries over.

**An undecided edge** becomes a pass-through in the tick in which the next edge is released (`:1557-1559`). That check
is skipped inside the last $d_{stop}$ (`:1511-1516`), so a release that arrives there is too late and the vehicle
stops at the node `[v]`. While the edge is undecided, $v_{end}$ is overwritten each tick with the next edge's stored
speed, with no limit applied (`:1550`) `[v]`. The effect on the approach when the next edge is never released is an
open question.

### Pause and resume

**Triggers** `[v]` include the instant action `startPause` (`iPlat/src/api_dispatcher.cpp:219-230`), the stop and
reset button (`GalaxyBattleShip/hardware_ptr.cpp:26`) and the HMI's stop (`GalaxyBattleShip/hmi_kinco.cpp:442`). All
move the application from its running state to its suspended state (`GalaxyBattleShip/project.cpp:2519-2535`).

**The suspended state** (`OnTimerA_Suspend`, `GalaxyBattleShip/project.cpp:1572-1619`) `[v]` calls `stop(5)` on every
pass, or `stop(-1)` while a fatal warning is present, sets the run status to `RS_ATASKPAUSE` and reports `paused`. On
entry it also puts navigation in path mode (`GalaxyBattleShip/project.cpp:2386`). While an edge is being driven the
speed ramps to 0 at $5\, a_{dec}$ with tape following still active. The edge, the distance $s$ and the phase are kept.

**Resume** `[v]`: `stopPause` (`iPlat/src/api_dispatcher.cpp:233-240`) or the start button returns the application to
its running state. The next pass calls `start()` (`GalaxyBattleShip/project.cpp:1431`) and the speed ramps up at
$a_{acc}$ from 0. Inside the final approach the speed is returned directly, so there it steps from 0 to $v_{min}$.

### Order cancel

What `cancelOrder` does depends on the run status when it arrives (`iPlat/src/api_dispatcher.cpp:391-507`) `[v]`:

| Run status | What happens | Motion |
|---|---|---|
| `RS_ARUNNING`: an edge is being driven, including its preparation | The remaining route is cut after the current edge, or after the next edge if that one is released and its end direction equals the current edge's start direction. No stop is commanded. | The vehicle drives on and makes the normal end-of-edge stop at the node where the route now ends |
| `RS_AACTING`: a rotate action or a node action is running | A cancel event is published. The application deletes the task, calls `run_path(nullptr, nullptr)` and goes to its suspended state (`GalaxyBattleShip/project.cpp:2552-2563`). | Navigation has no path and sends zero speed from the next tick. No ramp. |
| `RS_ATASKPAUSE`: paused | The task is cancelled and the status set to waiting | Already stopped |

`run_path(nullptr, nullptr)` clears both edges and sets the work state to "stop" (`:2423-2432`). The HMI's cancel
publishes the same event in any status (`GalaxyBattleShip/hmi_kinco.cpp:473`).

### Obstacle zones

The scanners give three zone signals. `safe_dev_detect` (`GalaxyBattleShip/project.cpp:2885-3001`) turns them into a
stop flag and a speed limit, and `OnTimerA_Run` applies both, but only in the branch where an edge is handed over and
not yet complete (`GalaxyBattleShip/project.cpp:1414-1432`) `[v]`:

| Zone | Effect | Deceleration |
|---|---|---|
| Stop zone (`warn1`) | `stop(3)` on every pass while it is set, `start()` on every pass when it is clear. The external limit is also set to 0. | $3\, a_{dec}$ down; $a_{acc}$ back up, with no operator action |
| Slow zone (`warn2`) | External speed limit set to key `laser_Dec_Trig_Speed` (default 100 mm/s; 600 on hito16) | $a_{dec}$ |
| Protection zone (`prot`) | External speed limit set to 0 | $a_{dec}$, unless the stop zone is also set |

- **The external limit** is `dynamic_aim_speed`, set through `resetSpeed` (`:2464`). It lowers $v_{lim}$
  (`:1590-1591`) but is bypassed inside the final approach.
- **The zones are evaluated only while the run status is `RS_ARUNNING`** (`GalaxyBattleShip/project.cpp:2914-2941`).
  In any other status the scanner warnings are cleared and the limit is lifted.
- **During a rotate action the status is `RS_AACTING`.** The zones are not evaluated, and the branch that would call
  `stop(3)` is not reached `[v]`. A rotate action does not react to the scanners.
- **During a pre-turn the status is `RS_ARUNNING`,** so `stop(3)` is called. Whether it has an effect depends on where
  the turn is; see [A stop during a rotation](#a-stop-during-a-rotation).

A source comment says the protection zone was masked in June 2023 because the scanner is not a safety scanner
(`GalaxyBattleShip/project.cpp:2913`), but the zone is still in the table the code walks below it.

### Fatal warnings: e-stop, tape lost, drive faults

On every pass, before anything else, the running state asks whether a warning of level "fatal" is present
(`GalaxyBattleShip/project.cpp:1217-1233`) `[v]`. If so it calls `stop(-1)` and returns. Each warning also carries a
flag that says whether it should leave the running state:

| Warning | Raised in | Leaves the running state? |
|---|---|---|
| E-stop button, or the instant action that sets a software e-stop | `GalaxyBattleShip/project.cpp:2650-2701` | Yes |
| Bumper edge | `GalaxyBattleShip/project.cpp:2737-2761` | Yes |
| Tape lost for 200 ticks or for `blind_dis` of travel | `:2331-2361`, in `Step_Run` and `Step_Over` only | Yes |
| Lost tag (overrun), wrong tag | `:1449-1461`, `:1980-1993` | Yes |
| Drive offline, drive error, drive not ready | `GalaxyBattleShip/project.cpp:3045-3126`, flag at `GalaxyBattleShip/project.cpp:292` | No |
| A tape sensor offline | `GalaxyBattleShip/project.cpp:704-730`, flag at `GalaxyBattleShip/project.cpp:289` | No |
| Scanner fault | `GalaxyBattleShip/project.cpp:2889-2902` | No |

- **While an edge is driven** the travel speed is 0 from the next navigation tick, with no ramp in the software.
- **A warning that leaves the running state** moves the application to the suspended state, which keeps calling
  `stop(-1)` until the warning is cleared and then `stop(5)`. The order is kept and the status is `RS_ATASKPAUSE`.
  Driving again needs the same start as after a pause.
- **A warning that does not leave it** holds the speed at 0 for as long as it is present. When it clears, the next
  pass calls `start()` and the vehicle ramps up again without an operator action `[v]`.
- **Tape-lost and tag guards do not run** during a preparation or a rotate action.

### A stop during a rotation

The rotation code has no stop of its own. What happens depends on which rotation it is and on how the stop arrives.

**During a rotate action** `[v]` for the code paths, `[i]` for the motion:

| What arrives | Path through the code | Motion |
|---|---|---|
| Pause, e-stop, bumper, or any warning that leaves the running state | The suspended state puts navigation back in path mode (`GalaxyBattleShip/project.cpp:2386`). There is no path, so `onTimerPath` sends zero rolling speed (`:3259-3266`). | Zero command from the next tick, no ramp. The wheels stay at $\delta_{rot}$. |
| Cancel | The same, and the task is deleted | The same. The body is left wherever it was, off the tape. |
| A fatal warning that does not leave the running state | `stop(-1)` on every pass. Navigation stays in action mode and keeps running the rotation. The rate is zeroed only by the fourth case of the profile. | Stops at once while rising to or holding $\omega_{max}$. Once slowing has started or inside $\theta_{slow}$ it does not stop: the rotation creeps on to the tape. |
| Scanner zones | Not evaluated | None |
| `stop()` at any level from the application's own passes | Overwritten by the `start()` in `doRotateAction` on the same pass | None |

**Resuming a paused rotate action.** Nothing resets it. The step, $\Theta$, $\varphi$, the latch and the last rate are
all kept, and the next `doRotateAction(true)` continues from them `[v]`. Two consequences `[i]`: the rate jumps back
to its old value instead of ramping, and whatever the body coasted after the zero command is not in $\varphi$ or
$p_\theta$, because the heading is integrated only inside `runToAimAngle`. After a cancel, the latch, the slowing flag
and the last rate likewise keep their values for the next rotate action `[v]`.

**During a pre-turn** navigation is in path mode with the edge still set, so the preparation keeps running in every
work state `[v]`:

| What arrives | Motion |
|---|---|
| Pause (`stop(5)`), scanner stop zone (`stop(3)`), any fatal warning (`stop(-1)`) | While the rate is rising to or holding $\omega_{max}$: the rate falls at $\kappa\, \dot{\omega}_{dec}$, or to 0 at once for a fatal warning. Once slowing has started, or inside $\theta_{slow}$, or in the tape search: no effect. The turn finishes on the tape, the wheels steer to the travel angle, and the vehicle then holds at zero travel speed. |
| Cancel in `RS_ARUNNING` | No effect on the turn. The route is shortened and the edge is still driven. |
| HMI cancel | The path is removed and the rolling speed is 0 from the next tick |

So for a pre-turn of $\theta_{slow}$ or less, which is every small correction, no stop that goes through `stop()` has
any effect on the rotation `[i]`. This says nothing about the safety circuit, which this code does not show.

### The kinds of stop compared

| Kind | Trigger | How the speed goes to zero | Handled in | State afterwards |
|---|---|---|---|---|
| End of edge | End detected and less than $d_{pre}$ remains, on an edge that stops | $a_{dec}$ to $v_{min}$, $v_{min}$ over $d_{stop}$, then $a_{stop}$ | Navigation: `Step_Run`, `Step_Over` | Edge complete after the still test. No path. Node actions run. |
| Pass-through | End detected and less than $d_{pass}$ remains | It does not | Navigation: `Step_Run` | Edge complete, next edge handed over |
| Pause | `startPause`, stop buttons | Ramp at $5\, a_{dec}$ | Application suspended state, `stop(5)` | `RS_ATASKPAUSE`, edge and $s$ kept |
| Cancel while driving | `cancelOrder` in `RS_ARUNNING` | Normal end-of-edge stop at the shortened route's end | `api_dispatcher.cpp`, then navigation | Order ends at that node |
| Cancel during an action | `cancelOrder` in `RS_AACTING`, HMI cancel | Zero command at once | Application: `run_path(nullptr, nullptr)` | Suspended, no task, no path |
| Scanner stop zone | `warn1` while an edge is driven | Ramp at $3\, a_{dec}$ | Application running state, `stop(3)` | `RS_ARUNNING`; restarts when clear |
| Scanner slow or protection zone | `warn2`, `prot` while an edge is driven | Ramp at $a_{dec}$ to the limit | Application, `resetSpeed` | `RS_ARUNNING`; limit lifted when clear |
| Fatal, leaves running | E-stop, bumper, tape lost, lost or wrong tag | Zero at once | Application, `stop(-1)`, then suspended state | `RS_ATASKPAUSE`, order kept |
| Fatal, stays running | Drive fault, sensor offline, scanner fault | Zero at once | Application running state, `stop(-1)` | `RS_ARUNNING`; restarts when clear |
| No task, or edge not released | Every pass in that condition | Ramp at $a_{dec}$, normally from rest | Application, `stop()` | Waiting, or `RS_AAVOIDING` |
| Rotate action, tape found | Both sensor bits latched | Each wheel's command steps from creep to 0 | Navigation: `runToAimAngle` | Action over after the still test |
| Rotate action, tape not found | $\varphi > \Theta + \theta_{over}$ | Both commands step to 0 | Navigation: `runToAimAngle` | Action over, reported as success |

### What "stopped" means to the rest of the system

There are three separate signals, and they do not switch together `[v]`:

- **The still test** inside navigation: both wheels under $\Delta s_{still}$ per tick, which is 50 mm/s, for
  $N_{still}$ ticks. It ends an edge that stops, a rotate action and a pre-turn. It is the only one of the three that
  gates what the vehicle does next.
- **`driving`** in the reported state: true when the measured rolling speed of either wheel is at or above $v_{drv}$,
  false when both are below (`GalaxyBattleShip/project.cpp:813-838`). It is recomputed every $t_c$ with no hysteresis
  and no minimum time, and it does not look at orders, phases or steering.
- **The order's node and edge states.** For an order with edges, the node and edge of the current segment stay listed
  until the application moves to the next segment, which it does after the rotate action and the node's actions are
  finished (`GalaxyBattleShip/project.cpp:1461-1480`, `GalaxyBattleShip/project.cpp:1550`). For a one-node order the
  node is listed only while one of its actions is unfinished, and a rotate action is not one of them
  (`iPlat/src/api_client.cpp:83-109`).

What follows `[i]`:

- **`driving` is false while the wheels steer at rest:** at the start of a rotate action, and in steps 0, 1 and 3 of a
  preparation. A rotate-only order therefore shows nothing in its state for the first 1.5 s or more: no node, no edge,
  not driving.
- **A rotation at $\omega_{min}$ sits on the threshold with the sample values:** 2°/s is 30.6 mm/s at the wheel,
  against $v_{drv}$ of 30. With hito16's 6°/s it is 92 mm/s.
- **A rotate action has no action state.** It is not a VDA5050 action. For a one-node order, `driving` is the only
  reported sign that it is running, and the log line `Rotate action over` the only record that it ended. A new
  `orderId` is refused meanwhile: it is accepted only in the waiting or avoiding status
  (`iPlat/src/api_dispatcher.cpp:109`) `[v]`.

### Open questions on stopping

- Does the safety circuit stop the wheels by itself on an e-stop, a bumper or a scanner field, whatever this program
  commands? The software paths above leave a rotation running in several cases.
- What do the drives do with a rolling-speed command that steps to zero, and how far does the body travel?
- How accurate is the stop on a crossing tape, and which nodes have no crossing tape?
- What happens on an undecided edge whose next edge is never released? $v_{end}$ is then the next edge's stored speed,
  not $v_{min}$, including inside the final approach.
- Should `driving` cover steering at rest, and should it have hysteresis? A consumer that reads "no node states, no
  edge states, not driving" as "order finished" can see that pattern before a rotate-only order has begun to turn.
