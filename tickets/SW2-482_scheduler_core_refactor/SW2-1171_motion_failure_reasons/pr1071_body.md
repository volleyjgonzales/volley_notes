# What

This PR cleans up the motion planner before the rewrites that follow it. Plans are unchanged: every recorded scheduler scenario gives the same plan as on `main`.

- **Unused code is removed.** The motion planner carried a second way to plan several AGVs at once (conflict-based search) that nothing calls; the planner plans AGVs one after another. A few helper functions with no callers outside their own tests go with it. `WheelTurnDuration` stays, with a TODO for its follow-up.
- **The garage graph is easier to loop over.** Its vertex and edge lists can be used directly in a `for` loop, and an edge can give its start and end vertex. Existing callers still compile.
- **The planning behind the clean garage job is named clear waypoints.** It reparks trays stashed on waypoints and moves AGVs under trays, so its functions and scenario files now say so. The scenario files are only renamed; their recorded plans are unchanged.
- **Small tidy-ups.** A repeated TODO and two unused motion planner dependencies are removed (`site_config` for tests, and `rclcppx`). A later PR in this series adds `rclcppx` back when the motion planner starts using its logging macros.

The four commits can be reviewed one at a time.

# Why

This is the first of five PRs that rework the motion planner for SW2-1171. Removing and renaming first keeps the PRs that change behaviour smaller and easier to review.

# Testing

- [x] Builds with 0 warnings; `prek` and `clang-tidy` pass
- [x] cost_functions, planner_core, motion_planner, scheduler, scheduler_advanced_tests and agvhito_tools pass with `SCHEDULER_CHECK_RECORDINGS=1`: every scenario reproduces its recorded plan
- [ ] CI passes

Refs: SW2-1249, SW2-1171
