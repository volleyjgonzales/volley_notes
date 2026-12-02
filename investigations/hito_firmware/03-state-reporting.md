# 03. State reporting

What the program reports to `vdaAgent`, and where each value comes from. All of it is in `iPlat/src/api_client.cpp`
unless noted. Markers (`[v]`, `[i]`, unmarked) are explained in [README.md](README.md).

## When messages are sent

The outbound client (`ApiAsynClient`) is created on the first successful `Connect`, using the address in that
request (`iPlat/src/api_dispatcher.cpp:62-67`). It is never re-created.

A 100 ms timer drives `refreshTimerClick` (`:472-490`) `[v]`:

| Message | Period | Configurable |
|---|---|---|
| Visualization | every 10 ticks, about 1 s | No, `static int iMaxTickTimesMax = 10` (`:475`) |
| CommonMessage | with Visualization | No |
| State | every 20 ticks, about 2 s (`R_wll0029`) | No, `static int iMaxPushState_TimeMax = 20` (`:477`) |
| FactSheet | 3 times at `Connect`, and on `factsheetRequest` | |

State is also pushed on events: about 40 `publishEvent(new PushStateEvent())` call sites cover order receipt, action
transitions, e-stop changes, relocation, node reached and mode changes. Each event-driven push resets the 2-second
counter (`:313`).

`OnPushState` and `OnFactSheet` run on EventThread. Calls are asynchronous unary with no deadline; failures are only
logged (`:311-459`). `is_connected_` is never set back to false.

## Position (`agvPosition` in State and Visualization)

Both messages report `Global_<IPose>` converted from millimetres to metres, with theta normalized to (−180°, 180°]
and converted to radians (`:237-268`).

| Situation | How x, y, theta are produced | Where |
|---|---|---|
| Driving an edge | `k = distance_travelled / edge_length`, capped at 1; x, y interpolated between the two map node coordinates. Theta = the edge's direction minus a mode offset. `[v]` | `iNavMagDSII/inav_mag_ds.cpp:2277-2329`, `:947-956` |
| Start of an edge | Snapped to the start node's coordinates and direction | `inav_mag_ds.cpp:1412-1414` |
| In-place rotation | x, y frozen; theta integrated from steering-wheel encoder deltas | `inav_mag_ds.cpp:1027-1044` |
| Stationary | Last pose held | |
| Program start | (0, 0, 0) | `GalaxyBattleShip/project.cpp:1831-1833` |
| Relocation on a tag | theta = angle from the RFID reader; x, y = the map node with that `tag_id`, or (0, 0) if none | `project.cpp:1110-1117, 1718-1761` |

- Distance travelled is `|Δleft + Δright| / 2` from the wheel encoders (`inav_mag_ds.cpp:1246-1253`).
- **The tape sensors' lateral offset feeds the steering controller only, never the pose.**
- The only sensor correction is RFID, which resets distance along the edge (`inav_mag_ds.cpp:1967-1978`).

So the reported position is dead reckoning projected onto the map's ideal line, not a state estimate.

## Velocity

- **Visualization:** `vx = commanded_speed × direction / 1000`; `vy` and `omega` are set to 0 (`:271-277`). `[v]` The
  measured encoder speed is not used. Sideways motion appears as `vx`.
- **State:** `velocity` is never filled.

## Flags and status fields

| Field | Source |
|---|---|
| `driving` | `fabs(commanded_linear_speed) > 30` mm/s. The angular term is commented out (`R_wll0046`), so in-place rotation reports `false` (`:45-46`). `[v]` |
| `paused` | A flag set by `startPause` / `stopPause` and by the state machine on entering task-pause |
| `operatingMode` | AUTOMATIC by default; switched on manual / auto mode changes |
| `positionInitialized` | Copied from `iplat::init_position_info_over` each refresh. It becomes true after a relocation even when the tag is not in the map. |
| `lastNodeId`, `lastNodeSequenceId` | Set in `switch2NextPath` by looking the RFID tag up in the map (`iPlat/src/itask.cpp:246-262`). A new order resets the sequence id to 0. |
| Battery | `batteryCharge` = integer state of charge; `charging` = current > 0. Defaults to 100 until the first read. |
| `safetyState.eStop` | MANUALACK for the button or bumper, REMOTEACK for the software e-stop, AUTOACK when a laser zone trips |
| `safetyState.fieldViolation` | True when any laser zone trips, including the slow-down zone |
| `loads` | From the lift limit switches: up → `"shelf"`, between → `"in-between"`, down → none. No load sensing. |

Never filled: `State.velocity`, `distanceSinceLastNode`, `zoneSetId`, `information`, `localizationScore`.

## Order progress

- `nodeStates` and `edgeStates` are rebuilt on each push from the remaining entries of the path deque, starting at
  `cur_path_idx_` (`:113-131`). The index advances in `switch2NextPath`.
- There is no explicit completion message. Completion is visible only as empty node and edge lists.
- Cancel sets the index to the end and also adds an error whose text says a cancel was triggered.

## Action states

**Node actions:**

- WAITING on order receipt; an unsupported type is FAILED immediately.
- `liftUp`, `liftDown`, `timedWaiting` and `waitForTrigger` go to RUNNING on their first tick and FINISHED when the
  effect completes (`project.cpp:810-1010`).
- An e-stop or cancel while acting turns RUNNING actions into FAILED.

**Instant actions:**

- The handler runs synchronously and sets FINISHED before returning (`api_dispatcher.cpp:588-596`). `[v]`
- `startPause`, `stopPause`, `cancelOrder`, `exceptionClear` and `eStop` therefore report FINISHED on receipt, not
  when the effect has happened. For example `startPause` reports FINISHED while the vehicle is still decelerating
  (`api_dispatcher.cpp:218-229`). `[v]`
- RUNNING is never reported for instant actions.
- `downloadMap` is the exception: FINISHED only after the map is saved. If the RPC fails it stays WAITING forever.
- An entry is deleted right after the first State that carries its final status (`:173-183`). If that push fails,
  the result is lost.
- The result text is written to `actionDescription`, not `resultDescription` (`iPlat/api/api_dispatcher.h:211`).

## Errors

- `State.errors` is filled by about 15 hand-written `AddError` calls: lasers, e-stop, drive offline, battery, tag and
  track errors, cancel.
- **Internal warning codes are not mapped.** `iPlat/src/iwarn.cpp` never touches `ApiData`, so most of the codes
  listed in `warn_notes.txt` never reach the fleet manager.
- `errorType` is the English message string, which is also the map key. `errorLevel` is WARNING or FATAL.
- `errorDescription` is never set. `[v]`
- A reset (`STOP_RESET`) clears all errors.

## CommonMessage

Only four strings: `frontMagDias`, `BackMagDias`, `LeftMagDias`, `RightMagDias`, each the filtered tape-centre offset
of one sensor (`:281-293`). A value updates only while its sensor sees tape and goes stale otherwise. No RFID
reading, signal strength or laser field is sent.

## FactSheet

Contains only `vehicleConfig.versions = [{firmwareVersion: "V2.2.5"}]` (`:296-308`). The version string is a
constant in `iPlat/api/api_data.h:334`, not derived from the build.
