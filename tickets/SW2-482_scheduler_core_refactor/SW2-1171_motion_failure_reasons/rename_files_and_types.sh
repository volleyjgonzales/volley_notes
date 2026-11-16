#!/usr/bin/env bash
# Commit 4 of the SW2-1171 split: rename motion_planner's files and types to their final names.
# Run from the workspace root on the commit before it. Rerun and diff to review the commit.
set -euo pipefail

mp=src/planner/motion_planner
files=(
  include/motion_planner/chugg.hpp:include/motion_planner/event_trajectory_planner.hpp
  include/motion_planner/continuous_state.hpp:include/motion_planner/garage_timeline.hpp
  include/motion_planner/sipp_agv.hpp:include/motion_planner/safe_interval_agv_planner.hpp
  include/motion_planner/path_search.hpp:include/motion_planner/best_first_search.hpp
  include/motion_planner/garage_graph_pathing.hpp:include/motion_planner/static_path_planning.hpp
  include/motion_planner/static_graph_filtering.hpp:include/motion_planner/traversability_mask.hpp
  include/motion_planner/blocking_tray_search.hpp:include/motion_planner/tray_path_search.hpp
  include/motion_planner/agv_hiding_search.hpp:include/motion_planner/agv_arrangement_under_trays.hpp
  src/chugg_common.cpp:src/event_trajectory_planner.cpp
  src/chugg_sequential.cpp:src/event_trajectory_planner_sequential.cpp
  src/continuous_state.cpp:src/garage_timeline.cpp
  src/sipp_agv.cpp:src/safe_interval_agv_planner.cpp
  src/path_search.cpp:src/best_first_search.cpp
  src/garage_graph_pathing.cpp:src/static_path_planning.cpp
  src/static_graph_filtering.cpp:src/traversability_mask.cpp
  src/blocking_tray_search.cpp:src/tray_path_search.cpp
  src/agv_hiding_search.cpp:src/agv_arrangement_under_trays.cpp
  test/chugg_tests.cpp:test/event_trajectory_planner_tests.cpp
  test/continuous_state_tests.cpp:test/garage_timeline_tests.cpp
  test/sipp_agv_tests.cpp:test/safe_interval_agv_planner_tests.cpp
  test/path_search_tests.cpp:test/best_first_search_tests.cpp
  test/garage_graph_pathing_tests.cpp:test/static_path_planning_tests.cpp
  test/static_graph_filtering_tests.cpp:test/traversability_mask_tests.cpp
  test/blocking_tray_search_tests.cpp:test/tray_path_search_tests.cpp
  test/agv_hiding_search_tests.cpp:test/agv_arrangement_under_trays_tests.cpp
  test/safe_interval_planning_tests.cpp:test/safe_interval_path_planning_tests.cpp
)

sed_args=()
for pair in "${files[@]}"; do
  old=${pair%%:*}
  new=${pair##*:}
  git mv "$mp/$old" "$mp/$new"
  old_base=$(basename "$old")
  new_base=$(basename "$new")
  # Include paths and CMake source paths.
  sed_args+=(-e "s#\\b${old//./\\.}\\b#${new}#g")
  sed_args+=(-e "s#motion_planner/${old_base//./\\.}#motion_planner/${new_base}#g")
  # CMake test target names (file stem).
  if [[ $old == test/* ]]; then
    sed_args+=(-e "s#\\b${old_base%.cpp}\\b#${new_base%.cpp}#g")
  fi
done

types=(
  -e 's/\bChugg\b/EventTrajectoryPlanner/g'
  -e 's/ContinuousState/GarageTimeline/g'
  -e 's/SippAgv/AgvPlanner/g'
  -e 's/GraphFilterProperties/TraversabilityMask/g'
  -e 's/\bGetActionId\b/GetEventId/g'
  -e 's/\bGetDelta\b/GetStateChange/g'
  -e 's/\bFindAgvUnderTrayAssignment\b/FindAgvArrangementUnderTrays/g'
  -e 's/\bTEST(AgvHidingSearchTests,/TEST(AgvArrangementUnderTrays,/g'
  -e 's/\bStaticFilteringTest\b/TraversabilityMaskTest/g'
  -e 's/\bTEST(SingleSourceSearch,/TEST(BestFirstSearch,/g'
  -e 's/\bTEST(GarageGraphPathTests,/TEST(StaticPathPlanning,/g'
  -e 's/\bTEST(SafeIntervalPlanningTests,/TEST(SafeIntervalPathPlanning,/g'
  -e 's/\bTEST(BlockingTraySearch,/TEST(TrayPathSearchFindPath,/g'
  -e 's/\bTEST(OpenSpaceSearch,/TEST(TrayPathSearchFindPathToOpenSpace,/g'
)

mapfile -t sources < <(git ls-files src | grep -E '\.(hpp|cpp|h)$|CMakeLists\.txt$')
sed -i "${sed_args[@]}" "${types[@]}" "${sources[@]}"
