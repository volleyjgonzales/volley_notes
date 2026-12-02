# 02. Order flow

How a VDA5050 order travels from the gRPC call to CAN frames on the wheel drives. Markers (`[v]`, `[i]`, unmarked)
are explained in [README.md](README.md). Reporting back is in [03-state-reporting.md](03-state-reporting.md).

```mermaid
flowchart LR
    FM[Fleet manager] -- MQTT --> VA[vdaAgent]
    VA -- "gRPC :50051<br/>Auth, Dispatcher" --> D[api_dispatcher.cpp<br/>gRPC threads]
    D -- "SetTaskEvent" --> Q[(event queue)]
    Q --> P[Project state machine<br/>EventThread, 20 ms]
    P -- "run_path / start / stop" --> N[INavMagDS<br/>EventThread, 20 ms]
    N -- "target speed, angle" --> S[TongYi steer-wheel driver]
    S -- "CAN, flushed every 50 ms<br/>RefreshThread" --> W[Wheel drives]
    P -- "ApiData" --> C[api_client.cpp]
    C -- "gRPC :50052<br/>RCS" --> VA
```

## 1. The gRPC interface (`protoc/api.proto`)

| Service | Served by | Calls |
|---|---|---|
| `Auth` | this program | `TakeControl`, `RenewControl`, `ReleaseControl`, `ForceReleaseControl` |
| `Dispatcher` | this program | `Connect`, `Order`, `InstantActions`, `SendMessage` |
| `RCS` | `vdaAgent` | `State`, `Visualization`, `FactSheet`, `DownloadMap`, `SendMessage` |

- **`OrderRequest`** (`:100-107`): client token, `orderId`, `orderUpdateId`, `zoneSetId`, `nodes[]`, `edges[]`.
- **`Node`** (`:110-120`): `nodeId`, `sequenceId`, `released`, `nodePosition` (x, y, optional theta, mapId),
  `actions[]`.
- **`Edge`** (`:165-189`): `edgeId`, `sequenceId`, `released`, start / end node ids, optional `maxSpeed`,
  `orientation`, `orientationType`, `length`, `trajectory`, `actions[]`.
- **`Action`** (`:143-149`): `actionType`, `actionId`, `blockingType` (HARD = 0, NONE = 1, SOFT = 2), parameters.

The server is synchronous, bound to `127.0.0.1:50051`, and started on a detached thread
(`iPlat/src/iplat.cpp:204-246`). Handlers run on gRPC's own thread pool, so calls can overlap. `[i]`

## 2. Taking control (`iPlat/api/api_auth.h`)

1. `TakeControl`: if nobody holds control, stores the caller's `client_id` and returns the token (`:54-65`).
2. `Connect` (`iPlat/src/api_dispatcher.cpp:44-67`): loads `config/api_config.json`, enables the configured map, and
   creates the outbound `RCS` client to the address in the request.
3. Every later call compares `client_id` and token (`api_dispatcher.cpp:57, 94, 587`). `[v]`

The token is one compile-time constant, and the 15-second heartbeat timeout class is never instantiated. See
[04-issues.md](04-issues.md), item 15.

## 3. `Dispatcher.Order` (`api_dispatcher.cpp:92-202`)

| Case | Checks | Result |
|---|---|---|
| New `orderId` | First node equals the last node passed; run state is idle (`RS_AWAITRUN`) or avoiding | `ProcessNewOrder` |
| Same `orderId`, higher `orderUpdateId`, order still running | First node and sequence id equal the last released ("base") node | `ProcessUpdateOrder` |
| Same `orderId`, higher `orderUpdateId`, order finished | First node equals the last node passed | `ProcessUpdateOrder` |
| Same `orderId`, `orderUpdateId` not higher | | Rejected: "orderUpdateId too low" |

**Every outcome returns gRPC `OK` with `success = true`.** `[v]` A rejection only fills `error_message` and adds an
entry to the errors that the next State message carries (`:613-657`).

### `ProcessNewOrder` (`:669-889`)

- Each node becomes an `IMainNode`, keyed by `sequenceId`. Positions convert from metres to millimetres (`:713`).
- The node's RFID `tag_id` is looked up in the maps loaded from `config/map.json` (`:716-727`). An unknown node id
  leaves `tag_id = 0` and the order still runs.
- **`has_theta` is forced to `false`** (`:733`, tagged `R_wll0040`), so a commanded node heading is stored but never
  used. `[v]` The update path does the same at `:965`. `[v]`
- Node actions are kept only for released nodes. **Edge actions are never parsed.**
- Each edge becomes an `IMainPath`. Its endpoints are taken from `nodes[seq-1]` and `nodes[seq+1]`; the message's
  `startNodeId` and `endNodeId` are ignored (`:776-777`).
- Edge speed is the lower of the map's and the order's `maxSpeed` (`:784-831`). Every edge is forced to type `Line`
  (`:834`), so the arc controller is never used.
- Unreleased (horizon) nodes and edges are stored with `is_enable = 0` and no actions.
- The result goes into a `NewDispatchTask` under `ITask::_mtxtask`, with copies in `ApiData`.

### `ProcessUpdateOrder` (`:891-1214`)

- Acts only when the new `orderUpdateId` is exactly the previous one plus 1 (`:893`). `[v]` Any other jump is ignored
  and still returns success.
- Merges nodes and edges by `sequenceId` into the same task object the vehicle is already executing. No event is
  published; the vehicle sees the change because it holds a `shared_ptr` to the same task. `[i]`

### Hand-off

`ProcessNewOrder` ends with `publishEvent(new SetTaskEvent(I_SET_TASK_SIG, cur_task_))` (`:888`). From here on,
everything runs on EventThread.

## 4. Instant actions (`api_dispatcher.cpp:585-605`)

For each action the handler records a WAITING state, queues a State push, then calls the registered function
synchronously (`:595`). `[v]`

| `actionType` | What it does |
|---|---|
| `startPause` | Sets `paused_`, publishes `StopResetEvent` (`:218-229`) `[v]` |
| `stopPause` | Clears `paused_`, publishes `I_ARUN_START_SIG` (`:232-239`) |
| `cancelOrder` | Depends on run state (`:390-506`): cancels the task when paused, publishes `OrderCancelEvent` when acting, truncates the path after the current or next edge when running |
| `enableMap` | Only when idle: enables one map, persists `map_id`, triggers relocation (`:242-295`) |
| `downloadMap` | Asks the agent for the map over `RCS.DownloadMap`, saves it to `map.json`, reloads (`:298-337`) |
| `deleteMap`, `stateRequest`, `factsheetRequest`, `trigger` | Publish an event |
| `exceptionClear` | `StopResetEvent` plus a start signal, only when paused |
| `eStop` | Sets the atomic `dispatch_eStop_`, read at `GalaxyBattleShip/project.cpp:2619` |

## 5. Pick-up by the vehicle state machine (`GalaxyBattleShip/project.cpp`)

States: `wait_init_finish` → `auto_suspend` ↔ `auto_run`, plus `manual_stop`, `manual_run` and `sleep_state`.

- In `auto_suspend`, `I_SET_TASK_SIG` stores the task, transitions to `auto_run`, sets run state `RS_ATASKPAUSE`
  and sets `paused_ = true` (`:2376-2386`). `[v]` **A new order does not move until `stopPause` arrives.**
- In `auto_run` it stores the task and sets `RS_ARUNNING` (`:2478-2484`).
- In `manual_run` it is ignored (`:2270-2273`).

## 6. The run loop: `OnTimerA_Run` (`project.cpp:1171-1529`, every 20 ms)

1. A fatal warning calls `stop(-1)` (`:1189-1203`).
2. On a new current edge: `GetNavObj().run_path(cur, next)` (`:1328`).
3. While the edge runs: `start()`, or `stop(3)` when the lasers demand it (`:1396-1403`).
4. When the edge reports `OVER`: node rotation, then node actions, then `switch2NextPath` (`:1432-1524`;
   `iPlat/src/itask.cpp:220-306`).

Edges are consumed in order from a deque. The only look-ahead is the next edge.

## 7. Navigation: `INavMagDS` (`iNavMagDSII/inav_mag_ds.cpp`)

Per-edge procedure: `Step_Pre` (rotate or re-steer) → `Step_Run` → `Step_Over` (stopping) → `Step_End`
(`:258-264`, dispatched in `onTimerPathRun` `:3269-3292`).

### Travel mode

`getMainPathMoveMode` (`:511-590`) maps the edge's orientation to forward, backward, left or right, with ±2°
tolerance. No orientation means forward. `initModeRelatedParams` (`:592-635`) then picks which pair of tape sensors
acts as "front" and "back" and the steering base angle (0° or 90°).

An in-place rotation happens in `Step_Pre` when the mode changes the steering orientation, or when the heading is
more than 5° off the edge direction (`:722-770`).

### Tape following (`calc_diff` `:2007-2090`, `calc_ctrl_decision` `:1636-1765`)

- Lateral error `e = (d_front − d_back) / 2`, with its change per tick clamped to ±`max_delta_diff`.
- Correction velocity `v_d = kp·e + kd·Δe`, clamped to ±0.4, applied perpendicular to travel.
- Heading error `atan2(d_front − d_back, sensor_spacing)`, wheel term `−ka × heading_error`, clamped to ±0.3.
- The terms add as vectors per wheel; the magnitude scales the commanded speed and `atan2` gives the steering angle.

### Speed planning (`calc_run_speed` `:1424-1617`)

- **Limit:** the edge's `max_speed`, or `run_max_speed` if that is ≤ 0, clamped to the mode and load maximum
  (`:1337-1354`).
- **Ramps:** applied once per 20 ms tick, `+20 × run_speed_acc` and `−20 × run_speed_dec` mm/s.
- **Remaining distance** is `m_cur_path->length − m_segment_mileage` (`:1446`). `[v]` **It covers the current edge
  only.**
- **Braking trigger** (`:1520-1533`) `[v]`:
  `remain − run_stop_region < (v / run_speed_dec / 1000) × (v + run_min_speed) / 2`.
- **End zone:** inside the last `run_stop_region` the function returns `m_end_part_speed_limit` directly
  (`:1511-1515`). `[v]` That is a step, not a ramp.

Consequence `[i]`: when the final edge is shorter than the braking distance at the entry speed, braking starts at
once but cannot finish, and the command steps down at `run_stop_region` before the node.

### Stop or pass at the end of an edge (`stop_at_end_decide` `:451-491`) `[v]`

| Condition | Decision |
|---|---|
| No next edge | Stop |
| `force_stop` set on this edge | Stop |
| Next edge has a different travel mode | Stop |
| Direction changes by more than 10° | Stop |
| Otherwise, next edge released | Pass |
| Otherwise | Undecided |

Any node action also forces a stop (`project.cpp:3311-3324`).

In the Undecided case, each tick sets `m_end_part_speed_limit = m_next_path->max_speed` (`:1550`). `[v]` So the
vehicle approaches an unreleased straight continuation at the next edge's speed. A release that arrives inside the
last `run_stop_region` is not re-checked, because of the early return above. A turn or mode change always stops,
released or not.

### Detecting the node and stopping

- The end RFID tag sets distance to `length − tag_pre_detect_dis` (`:1974-1979`). A tag is accepted after two
  consecutive reads that agree within 3°.
- A tag that is neither the start nor the end tag of the edge raises a FATAL error.
- After the tag, the cross-tape sensor can override the distance (`:1264-1274`).
- When `remain < pre_stop_distance` the edge moves to `Step_Over`, which ramps down with `run_speed_dec_over` and
  counts as stopped after 11 ticks with under 1 mm of encoder change (`:2208-2262`).
- **There is no reverse move and no overshoot correction.**

### Rotation (`Step_Pre`, `:960-1237`)

1. Wait for the wheels to stop. The check tests `steer_rt_pos_dev[0]` twice and never index 1 (`:963-964`). `[v]`
2. Steer both wheels to the tangent, then rotate while integrating the angle from wheel odometry.
3. Within `pre_stop_angle` of the target, creep, and stop each wheel when its tape sensor shows the tape on the
   expected side (`:1137-1178`).
4. If the rotation passes the target by more than `allow_turn_incream`, stop and carry on as success, with no error
   (`:1065-1082`).
5. Overwrite the heading with the edge's direction (`:1412`).

There is no correction after overshoot. The code path for rotating to a node's commanded theta (`runToAimAngle`,
`:3010-3240`) exists but is unreachable while `has_theta` is forced off.

### Cancel and pause

- **`cancelOrder` while paused or acting:** `I_DEL_TASK_SIG` → `delete_task` → `run_path(nullptr)`; the next tick
  commands speed 0 and keeps the steering angles (`:3260-3264`).
- **`cancelOrder` while running:** the gRPC handler truncates the path instead.
- **Pause:** `OnTimerA_Suspend` calls `stop(5)` every tick (`project.cpp:1565`), which decelerates at 5 ×
  `run_speed_dec` wherever the vehicle is on the edge. Resume continues the same edge.

### Off-tape detection (`on_track_detected` `:2332-2362`) `[v]`

"On tape" requires both active sensors. The check raises FATAL when either:

- distance travelled since last on tape exceeds `blind_dis`, or
- more than 200 consecutive ticks (about 4 s) pass off tape.

Neither test looks at the commanded speed, so the time-based check fires while the vehicle is paused off the tape.

## 8. Wheel commands

- Navigation calls `updateAimSpeedAngle` every 20 ms. With `auto_refresh: 0` this only stores the values
  (`iElement/src/tongyi_steer_wheel.cpp:30-43`).
- The CAN send, `flushCtrlData`, runs in `Project::refresh` on RefreshThread every 50 ms, and only while
  `onekey_ns::ready_to_wake` is true (`project.cpp:563-567`). `[v]`
- Frames (`tongyi_steer_wheel.cpp:283-336`): drive speed on `0x300 + node`, steering target position on
  `0x300 + node`, control word `0x003f` on `0x200 + node`.

The stored values are written on EventThread and read on RefreshThread with no lock. `[i]`

## 9. Node actions (`project.cpp:810-1051`)

- Polled only after the edge is `OVER`, so the vehicle is already stopped.
- The API accepts `liftUp`, `liftDown`, `pick`, `drop`, `carTurnsShelfStays`, `waitForTrigger`, `timedWaiting` and
  `refindOrigin` (`iPlat/api/api_dispatcher.h:156-164`). `[v]`
- Only `liftUp`, `liftDown`, `waitForTrigger` and `timedWaiting` have handlers (`project.cpp:340-361`). `[v]`
- `blockingType` NONE behaves like SOFT, and motion waits for every action regardless.
- Lift actions poll the lift's limit switches until they report done.

## 10. Maps

- `config/map.json` holds an array of maps: `mapId`, version, nodes (`nodeId`, `tagId`), edges (`maxSpeed`,
  `extendInfo`).
- An order's node ids are used only to find RFID tag ids and per-edge speed and custom data. Geometry comes from the
  order itself.
- All maps are disabled until `Connect` runs, because the configured map id is not loaded before then.

## Parameters

The tuning values live under `INavMagDS` in `iconfig.yaml`. The repository's sample config and AGV 16's file differ,
so quote the vehicle's values when reasoning about behaviour:

| Parameter | Repo sample | AGV 16 (2026-11-12) |
|---|---|---|
| `run_stop_region` | 500 | 250 |
| `blind_dis` | 450 | 400 |
| `turn_stop_region` | 35 | 20 |
| `turn_min_rate` / `turn_max_rate` | 2 / (not noted) | 6 / 10 |
| `run_speed_acc` / `run_speed_dec` | 0.2 / 0.12 | 0.2 / 0.2 |
| `kp` / `kd` / `ka` | 0.005 / 0.006 / 0.08 | 0.005 / 0.006 / 0.08 |
| `tag_pre_detect_dis` | (not noted) | 90 |
| `pre_stop_distance` | (not noted) | 10 |
