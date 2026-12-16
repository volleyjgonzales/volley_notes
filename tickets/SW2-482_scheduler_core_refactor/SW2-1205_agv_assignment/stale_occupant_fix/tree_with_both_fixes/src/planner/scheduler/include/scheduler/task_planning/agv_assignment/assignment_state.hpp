#pragma once

#include <common_ros/discrete_garage_state.hpp>
#include <cstdint>
#include <motion_planner/interval.hpp>
#include <planner_core/event_dag.hpp>
#include <planner_core/schedule_events.hpp>
#include <rclcpp/logger.hpp>
#include <unordered_map>
#include <unordered_set>
#include <vector>

#include "scheduler/garage_services.hpp"
#include "scheduler/task_planning/agv_assignment/agv_assignment.hpp"

namespace volley::scheduler::task_planning::agv_assignment {

struct AssignmentContext {
  const GarageServices& services;
  const Input& input;
  const std::vector<uint16_t>& assignable_agv_ids;
  const rclcpp::Logger& logger;

  AssignmentContext& operator=(const AssignmentContext&) = delete;
  AssignmentContext& operator=(AssignmentContext&&) = delete;
};

struct NodeOccupancy {
  uint16_t agv_id = 0;
  ScheduleEventSPtr departure = nullptr;
};

struct AgvAssignmentState {
  AssignedPlan plan;
  EventDag pending_events;
  DiscreteGarageState working_state;
  std::unordered_map<uint16_t, ScheduleEventSPtr> last_event_by_agv = {};
  std::unordered_map<uint16_t, ScheduleEventSPtr> last_pickup_move_by_agv = {};
  std::unordered_map<uint32_t, NodeOccupancy> last_occupancy_by_node = {};
  std::unordered_map<uint16_t, uint32_t> occupied_node_by_agv = {};
  std::unordered_map<uint16_t, motion_planner::Interval::Duration> busy_duration_by_agv = {};
  std::unordered_map<ScheduleEventSPtr, motion_planner::Interval::Duration> earliest_start_by_event = {};
  std::unordered_map<uint16_t, ScheduleEventSPtr> held_bay_transition_by_agv = {};
  std::unordered_set<uint16_t> assignable_agv_ids = {};
};

}  // namespace volley::scheduler::task_planning::agv_assignment
