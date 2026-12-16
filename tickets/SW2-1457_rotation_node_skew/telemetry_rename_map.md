# Rotation telemetry: rename map (f82e5df, jmg/SW2-1457/rotation-telemetry-test)

The rules are in `/home/jon-gonzales/.claude/projects/-home-jon-gonzales-repos-hito/memory/firmware-cpp-naming-style.md`.
Where a value already has a name on `jmg/SW2-1457/rotate-in-place-functional-core` (`iNavMagDSII/rotation.h`), the
new name is that name, so the two branches read the same. Units go in same-line comments, not in names.

## Mirror types for rotation_debug.h

`rotation.h` does not exist on main, so `rotation_debug.h` carries small copies with the branch's field names. On
the branch they are filled field by field from the real types.

```cpp
namespace agv::controls::rotation::telemetry {

enum class RotationSource {   // was RotationDebug::source 0/1/2
  kNone,
  kRotateAction,              // runToAimAngle
  kPreTurn,                   // preprocess_preTurnCtrl
};

enum class Phase {            // was phase 0-4; the branch's Phase plus kNone
  kNone,
  kRotating,                  // 1
  kCreepingOntoTape,          // 2
  kSettlingOnTape,            // 3
  kSettlingPastTarget,        // 4
};

enum class SpeedRegime {      // was speed_case 1-5; the branch's SpeedRegime plus kNone
  kNone,
  kCapAtMinSpeed,             // main case 1
  kRampToMinSpeed,            // main cases 2 and 3 (previous yaw speed below / at or above the minimum)
  kRampToZero,                // main case 4 with stop_level >= 0
  kCutToZero,                 // main case 4 with stop_level < 0
  kRampToMaxSpeed,            // main case 5
};

enum class RotateActionStep { // was NavSnapshot::action_step 0-3 (processRotateAction)
  kIdle,                      // 0: no action in progress
  kSteeringToRotate,          // 1: preAdjSteer
  kRotating,                  // 2: runToAimAngle
  kSteeringBack,              // 3: adjSteerBack
};

enum class PreTurnStep {      // was pre_turn_step 0-3 (m_pre_turn_ctrl_step)
  kStopping,                  // 0: preprocess_stopStable
  kSteeringToRotate,          // 1: preprocess_adjSteer2RotateState
  kRotating,                  // 2: preprocess_preTurnCtrl
  kSteeringToRun,             // 3: preprocess_adjSteer2RunState
};

enum class PoseWriteSite {    // was onPoseWrite(int site, ...) 1/2
  kRfidTag,                   // 1: RFID trigger in project.cpp
  kInitPosition,              // 2: init_pos_data
};

struct TapeLatch {
  bool is_front_latched = false;
  bool is_back_latched = false;
};

struct TurnProgress {
  double heading_angle = 0.0;           // deg
  double accumulated_turn_angle = 0.0;  // deg
  int stationary_ticks = 0;
  TapeLatch latch;
};

struct TurnSpeed {
  double yaw_speed = 0.0;  // deg/s
  bool is_ramp_to_min_latched = false;
};

struct StopRequest {
  bool is_requested = false;
  int level = 0;
};

struct MagneticTapeMeasurement {
  bool is_on_tape = false;
  double tape_position = 0.0;  // mm
};

struct MagneticTapeMeasurements {
  MagneticTapeMeasurement front_module;
  MagneticTapeMeasurement back_module;
};

}  // namespace agv::controls::rotation::telemetry
```

For the work mode, work state, procedure, move mode and action state, use HITO's own enum types
(`iNavFrame::WORK_MODE`, `iNavFrame::WORK_STATE`, `Procedure`, `MoveMode`, `IAction` flags) rather than `int`.

## RotationDebug, renamed RotationTrace

| Old | New | Note |
|---|---|---|
| struct `RotationDebug` | `RotationTrace` | Plain record of one tick of rotation code |
| `driver_data_read` | `is_drive_travel_measured` | |
| `count_read[2]` | `raw_drive_encoder_counts[2]` | Branch local `raw_drive_encoder_count` |
| `count_used[2]` | `drive_encoder_counts[2]` | Branch local `drive_encoder_count`, after the direction sign |
| `count_prev[2]` | `previous_drive_encoder_counts[2]` | Branch member `previous_drive_encoder_counts_` |
| `mm_per_count[2]` | `distance_per_drive_encoder_count[2]` | mm. Branch local of the same name |
| `travel_raw[2]` | `raw_drive_travel[2]` | mm, before the 100 mm guard |
| `guard_fired[2]` | `is_drive_travel_rejected[2]` | |
| `source` (int 0-2) | `RotationSource source` | enum above |
| `heading_read` | `previous_progress.heading_angle` | deg |
| `heading_step` | `yaw_increment_angle` | deg. Branch local in `UpdateProgressFromEncoders` |
| `heading_written` | `progress.heading_angle` | deg |
| `turned_before` | `previous_progress.accumulated_turn_angle` | deg |
| `turned_after` | `progress.accumulated_turn_angle` | deg |
| `angle_to_turn` | `target_turn_angle` | deg. `SelectPhase` parameter (Θ) |
| `turn_dir` | `turn_direction` | +1 ccw, -1 cw. `ComputeDriveSpeeds` parameter |
| `target_heading` | `target_heading_angle` | deg. `runToAimAngle` parameter |
| `remaining` | `heading_error_angle` | deg, signed. Branch local in `RotateTowardsTarget` |
| `angle_dir_upload` | `pre_turn_heading_sign` | ±1, key `m_Angle_Direction_Upload` |
| `stable_before` | `previous_progress.stationary_ticks` | |
| (new) | `progress.stationary_ticks` | Today only in NavSnapshot `stable_count` |
| `turn_speed_before` | `previous_turn_speed.yaw_speed` | deg/s |
| `reduce_before` | `previous_turn_speed.is_ramp_to_min_latched` | |
| `latch_valid` | `is_latch_known` | Main's latch is a block-scope static |
| `latch_before` (bits) | `previous_progress.latch` | `TapeLatch` |
| `latch_after` (bits) | `progress.latch` | `TapeLatch` |
| `phase` (int 0-4) | `Phase phase` | enum above |
| `finished` | `is_finished` | Branch local `is_finished` |
| `only_use_fb` | `is_tape_search_front_back_only` | Branch member `is_tape_search_front_back_only_` |
| `move_mode` (int) | `MoveMode move_mode` | HITO's enum. Rotate action: the edge just driven. Pre-turn: the next edge |
| `tape_read` | `is_tape_measured` | |
| `sensor_pair` (0/1) | `is_using_side_sensors` | Branch local in `MeasureTapeSearchSensors` |
| `tape_used[0]`, `on_tape_used[0]` | `tape.front_module` (`tape_position`, `is_on_tape`) | mm |
| `tape_used[2]`, `on_tape_used[1]` | `tape.back_module` | mm |
| `tape_used[1]`, `tape_used[3]` | drop | Always equal to [0] and [2]: `getCenterData` sets `r = l` |
| `speed_calls` | `turn_speed_call_count` | |
| `speed_arg` | `remaining_turn_angle` | deg. `ComputeTurnSpeed` parameter |
| `speed_case` (int 1-5) | `SpeedRegime speed_regime` | enum above |
| `stop_request`, `stop_level` | `StopRequest stop` (`is_requested`, `level`) | |
| `decel_window_valid` | `is_braking_angle_computed` | |
| `decel_window` | `braking_angle` | deg. `theta_brake` in `SelectSpeedRegime` |

## NavSnapshot, renamed NavigationTickSnapshot

| Old | New | Note |
|---|---|---|
| struct `NavSnapshot` | `NavigationTickSnapshot` | |
| `tick` | `tick_count` | onTimer calls since start |
| `start_us`, `end_us` | `tick_start_time`, `tick_end_time` | µs, steady clock |
| `work_mode`, `work_state` | same names, HITO enum types | |
| `process`, `process_before` (-1 = no path) | `procedure`, `previous_procedure`, plus `is_path_loaded` | `Procedure` enum, no -1 code |
| `pre_turn_step`, `pre_turn_step_before` | `PreTurnStep pre_turn_step`, `previous_pre_turn_step` | |
| `action_step`, `action_step_before` | `RotateActionStep rotate_action_step`, `previous_rotate_action_step` | |
| `action_flag`, `action_flag_before` | `rotate_action_state`, `previous_rotate_action_state` | `IAction` flag type |
| `action_target` | `rotate_action_target_heading_angle` | deg, whole degrees (`act_data` is an int) |
| `do_action_mode` | `is_action_mode` | |
| `move_mode` | `MoveMode move_mode` | |
| `rotate_flag` | `published_rotate_flag` | `nav_module::rotate_flag`: ±1 direction, 2 pre-turn, 0 none |
| `is_turning` | `is_turning` | Unchanged |
| `stop_level` | `stop_level` | Unchanged (HITO member name) |
| `only_use_fb` | `is_tape_search_front_back_only` | |
| `angle_dir_upload` | `pre_turn_heading_sign` | |
| `steer_rt_pos_dev[2]` | `wheel_travel` (`front_distance`, `back_distance`) | mm. Branch `WheelTravel` |
| `steer_rt_speed[2]` | `drive_wheel_speeds[2]` | mm/s |
| `steer_rt_angle[2]` | `steer_wheel_angles[2]` | deg |
| `ctrl_f[0]`, `ctrl_b[0]` | `commanded_front_drive_speed`, `commanded_back_drive_speed` | mm/s, before `Steer_*_Run_Dir`. Branch `DriveSpeeds` |
| `ctrl_f[1]`, `ctrl_b[1]` | `commanded_front_steer_angle`, `commanded_back_steer_angle` | deg. Branch `Geometry::front_steer_angle` |
| `turned` | `accumulated_turn_angle` | deg |
| `angle_to_turn` | `target_turn_angle` | deg |
| `turn_dir` | `turn_direction` | |
| `stable_count` | `stationary_ticks` | |
| `turn_speed`, `reduce` | `turn_speed` (`TurnSpeed`: `yaw_speed`, `is_ramp_to_min_latched`) | |
| `aim_head_angle` | `pre_turn_target_heading_angle` | deg (`m_aim_head_angle`) |
| `nav_pose_angle` | `navigation_heading_angle` | deg (`m_pose.angle`) |
| `pose_x`, `pose_y`, `pose_angle` | `shared_pose_x`, `shared_pose_y`, `shared_heading_angle` | mm, mm, deg (`Global_<IPose>`) |
| `linear_speed`, `angular_speed` | `published_linear_speed`, `published_yaw_speed` | mm/s, deg/s (`rt_speed`) |
| `segment_mileage` | `edge_travelled_distance` | mm |
| `path_length` | `edge_length` | mm |
| `path` | `current_edge` | Pointer, compared only |
| `edge_id` | `edge_id` | Unchanged |
| `end_stop` | `is_stopping_at_edge_end` | |
| `reduce_at_start`, `turn_speed_at_start` | `tick_start_turn_speed` (`TurnSpeed`) | Same values as `trace.previous_turn_speed` unless something writes between; keep one |
| `stable_at_start` | `tick_start_stationary_ticks` | As above |
| `dbg` | `trace` | `RotationTrace` |

## inav_mag_ds.cpp

| Old | New |
|---|---|
| `m_rot_dbg` | `rotation_trace_` |
| `m_tlm` | `navigation_snapshot_` |
| `m_tlm_tick` | `telemetry_tick_count_` |
| `tlmTickStart()` | `BeginTelemetryTick()` |
| `tlmPush()` | `PushTelemetryTick()` |
| `tlmPushConfig()` | `PushTelemetryConfig()` |

## rotation_telemetry.h and project.cpp

| Old | New |
|---|---|
| `namespace rotation_telemetry` | `namespace agv::controls::rotation::telemetry` |
| `nowUs()` | `GetSteadyTime()` (µs) |
| `pushConfig()` | `PushConfig()` |
| `onNavTick()` | `RecordNavigationTick()` |
| `onRotateRequest(..., double sign_theta, int act_data, bool origin)` | `RecordRotateRequest(..., const double bias_sign_node_theta, const int target_heading_angle, const bool is_single_node_order)` |
| `onPoseWrite(int site, before_x, ..., after_angle)` | `RecordPoseWrite(const PoseWriteSite site, const IPose& previous_pose, const IPose& pose)` |
| locals `tlm_before` (project.cpp) | `previous_pose` |
| All parameters | `const` |

## Drivers

The user's rule is drive and steer for the two motors, not run and turn. Getters start with a verb.

| Old | New |
|---|---|
| Hinson `tlmFrames()`, `tlm_frames_` | `GetReceivedFrameCount()`, `received_frame_count_` |
| Hinson `tlmLastUs()`, `tlm_last_us_` | `GetLastFrameTime()` (µs), `last_frame_time_` |
| `tlmNodeId()`, `tlmCanPort()`, `tlmName()` | `GetNodeId()`, `GetCanPort()`, `GetName()` |
| Tongyi `tlmFramesRun()`, `tlm_frames_run_` | `GetReceivedDriveFrameCount()`, `received_drive_frame_count_` |
| `tlmFramesTurn()`, `tlm_frames_turn_` | `GetReceivedSteerFrameCount()`, `received_steer_frame_count_` |
| `tlmLastRunUs()`, `tlm_last_run_us_` | `GetLastDriveFrameTime()`, `last_drive_frame_time_` |
| `tlmLastTurnUs()`, `tlm_last_turn_us_` | `GetLastSteerFrameTime()`, `last_steer_frame_time_` |
| `tlmCmdSpeedArg()`, `tlm_cmd_speed_arg_` | `GetLastCommandedDriveSpeed()`, `last_commanded_drive_speed_` (mm/s) |
| `tlmCmdAngleArg()`, `tlm_cmd_angle_arg_` | `GetLastCommandedSteerAngle()`, `last_commanded_steer_angle_` (deg) |
| `tlmCmdCalls()`, `tlm_cmd_calls_` | `GetCommandCount()`, `command_count_` |
| `tlmNodeIdRun()`, `tlmNodeIdTurn()` | `GetDriveNodeId()`, `GetSteerNodeId()` |
| `tlmPushConfig()` (both) | `PushTelemetryConfig()` |

## telemetry.proto, new messages only

Dan's messages (Header, Limits, NavSample, Event, RoutePath, Route, Record's first fields) stay as they are. Field
names follow the struct names above. Units go in comments. That drops the `_mm`, `_deg` and `_us` suffixes, so
the decoder should write a units row (from a table in the decoder) into the CSV. **Open for the user:** the rule
says no unit postfix, but Dan's fields have them (`time_ms`, `_mm_s`), and the same file would then mix both.

| Message | Old field | New field |
|---|---|---|
| `CanFrame` | `tx` | `is_sent` |
| | `iface` | `can_port` |
| `WheelTick` → `WheelSample` | `count_read`, `count_used`, `count_prev` | `raw_drive_encoder_count`, `drive_encoder_count`, `previous_drive_encoder_count` |
| | `mm_per_count` | `distance_per_drive_encoder_count` |
| | `travel_raw_mm`, `travel_mm` | `raw_drive_travel`, `drive_travel` |
| | `guard_fired` | `is_drive_travel_rejected` |
| | `fb_speed_mm_s`, `fb_angle_deg` | `drive_wheel_speed`, `steer_wheel_angle` |
| | `ctrl_speed_mm_s`, `ctrl_angle_deg` | `commanded_drive_speed`, `commanded_steer_angle` |
| | `cmd_speed_arg`, `cmd_angle_arg`, `cmd_calls` | `sent_drive_speed`, `sent_steer_angle`, `command_count` |
| | `aim_speed`, `aim_angle` | `driver_drive_speed`, `driver_steer_angle` (after the driver's sign, clamp and offset) |
| | `frames_run`, `frames_turn` | `drive_frame_count`, `steer_frame_count` |
| | `age_run_us`, `age_turn_us` | `drive_frame_age`, `steer_frame_age` (µs) |
| `TapeTick` → `TapeSample` | `reading_mm`, `on_tape`, `alive` | `tape_position`, `is_on_tape`, `is_alive` |
| | `frames`, `age_us` | `frame_count`, `frame_age` (µs) |
| `NavTick` → `NavigationTick` | every field | As in `NavigationTickSnapshot` and `RotationTrace` above. Use nested messages `TurnProgress previous_progress`, `TurnProgress progress`, `TurnSpeed previous_turn_speed`, `TurnSpeed turn_speed`, `StopRequest stop` and `MagneticTapeMeasurements tape`, and proto enums `RotationSource`, `Phase`, `SpeedRegime`, `RotateActionStep`, `PreTurnStep` in place of the int codes |
| | `tape_used_0..3`, `on_tape_used_f/b` | `tape.front_module`, `tape.back_module`; drop the duplicates `tape_used_1` and `tape_used_3` |
| | `prev_end_after_log_us` | `previous_tick_end_time_after_push` (µs) |
| | `sampled_every_tick` | `is_sampled_every_tick` |
| `RotEvent` → `RotationEvent` | `Type` values | `ROTATE_ACTION_START`, `ROTATE_ACTION_STEP`, `TURN_TARGET_FIXED`, `PHASE_CHANGE`, `WHEEL_LATCHED`, `ROTATE_ACTION_END`, `POSE_WRITE`, `PATH_START`, `PATH_END`, `DRIVE_TRAVEL_REJECTED`, `ROTATE_REQUEST`, `PRE_TURN_START`, `PRE_TURN_END`, `PRE_TURN_STEP` |
| | `Reason` values | `NONE`, `SETTLED_ON_TAPE`, `SETTLED_PAST_TARGET`, `OTHER` |
| | `old_value`, `new_value` | `previous_value`, `value` |
| | `wheel` | `idx_wheel` |
| | `target_heading`, `start_heading`, `heading` | `target_heading_angle`, `start_heading_angle`, `heading_angle` |
| | `angle_to_turn`, `turn_dir` | `target_turn_angle`, `turn_direction` |
| | `steer_fb_angle_f/b` | `front_steer_wheel_angle`, `back_steer_wheel_angle` |
| | `steer_cmd_angle_f/b` | `commanded_front_steer_angle`, `commanded_back_steer_angle` |
| | `tape_mm`, `on_tape` | `tape_position`, `is_on_tape` |
| | `before_x/y/angle`, `after_x/y/angle` | `previous_pose_x/y`, `previous_heading_angle`, `pose_x/y`, `heading_angle` (use nested `Pose previous_pose`, `Pose pose` to avoid the clash with `heading_angle`) |
| | `travel_mm` | `raw_drive_travel` |
| | `sign_theta`, `act_data` | `bias_sign_node_theta` (rad), `target_heading_angle` (deg, int) |
| `Record` | `nav_tick`, `rot_event` | `navigation_tick`, `rotation_event` (field numbers unchanged) |

`Config` keeps its fields.
