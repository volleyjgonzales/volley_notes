# PR text for SW2-1172, first group (PR #1074)

Head `jmg/SW2-1172/scheduler-rclcppx` (`358a9a94d`, `ba8b1ef18` after Jon's rewrite on 2026-11-16), base `main`
(`c34d2778b`). SW2-1172 stays open after this merges: its second group (domain types in `PlanContext`, the
`ExcludeCommittedResources` rename) follows the motion planner stack. The exact test commands are in notes.md.

---

Title: `[SW2-1172] Run the scheduler on rclcppx and require its startup parameters`

# What

The scheduler node now starts and reads its parameters the same way as the other nodes already on rclcppx (for example vrc). It no longer uses the older common_ros node and component wrappers. Planning is unchanged: every recorded scheduler scenario gives the same plan as on `main`.

What changes when the scheduler starts:

- **The layout and the motion cost parameters are now required.** These are the AGV, VRC, bay and VECS speeds and timings the scheduler uses to estimate how long moves take. Until now, a missing one was replaced by 0 with only a warning, and the scheduler planned with it. Now the scheduler does not start, and its error names every missing parameter. A negative value, or one too large for a float, is rejected the same way. `params.yaml` sets the motion cost parameters and the launcher sets the layout, for every site, so no launch changes.
- **A bad parameter stops only the scheduler.** Until now, a wrong parameter or an unknown layout shut down the whole central container. Now the scheduler alone fails to load and logs one error, and the other central nodes keep running. The garage then comes up without a scheduler, so that error line is the thing to look for.
- **The plugin is renamed** `volley::scheduler::SchedulerComponent`, in the scheduler namespace like the other rclcppx components. The launcher is updated; a launch file outside this repo that loads the scheduler needs the new name.
- **Parameters are read-only.** As on the other rclcppx nodes, they can be read with `ros2 param get` but not changed while the node runs. The node also offers the standard parameter services and publishes `/parameter_events`, which the common_ros wrapper had turned off. The optional parameters (`printdags`, `scheduler.cost_audit`, `scheduler.bay_readiness_ratio`) keep their defaults but no longer log a warning when unset.

### Scope

This is the first half of SW2-1172. The second half, which takes the remaining ROS message types out of the planning context, follows once the motion planner PRs have merged.

# Why

The scheduler already logged and created its services through rclcppx; its node and parameters were the last parts on common_ros. Moving them makes the scheduler one more node on the shared rclcppx layer, read and configured like the others.

The scheduler needs real speeds and timings to estimate how long moves take, so it now starts only when they are set and says which ones are missing.

# Testing

- [x] Each commit builds with 0 warnings; `prek` and `clang-tidy` pass
- [x] scheduler, scheduler_advanced_tests and agvhito_tools tests pass on each commit with `SCHEDULER_CHECK_RECORDINGS=1`; no recording changes
- [x] New `SchedulerRos` tests: missing parameters are all named, a wrong-typed or out-of-range parameter and an unknown layout stop the start, valid parameters start (about 0.2 s on `tiny_lot`)
- [x] The first commit keeps the same 24 parameter names, types and defaults as `main`
- [x] Every launch configuration (central and sim, every installation) sets the required parameters
- [x] In a component container: the scheduler starts with `params.yaml`; with parameters removed it does not start and names each one; the old plugin name is not found
- [x] CI passes, including the simulated system tests

Refs: SW2-1172
