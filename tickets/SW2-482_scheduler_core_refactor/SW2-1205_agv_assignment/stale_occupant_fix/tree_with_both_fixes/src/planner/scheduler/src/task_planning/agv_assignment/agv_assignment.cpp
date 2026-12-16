#include "scheduler/task_planning/agv_assignment/agv_assignment.hpp"

#include <algorithm>
#include <common/enum.hpp>
#include <common_ros/collision_geometry.hpp>
#include <common_ros/discrete_garage_state.hpp>
#include <common_ros/pose_utils.hpp>
#include <cstdint>
#include <format>
#include <interfaces/msg/agv_lift_changed.hpp>
#include <interfaces/msg/agv_pose_changed.hpp>
#include <interfaces/msg/bay_report.hpp>
#include <interfaces/msg/discrete_agv_state.hpp>
#include <interfaces/msg/discrete_tray_state.hpp>
#include <interfaces/msg/garage_pose.hpp>
#include <interfaces/msg/scheduler_job.hpp>
#include <memory>
#include <motion_planner/interval.hpp>
#include <motion_planner/static_path_planning.hpp>
#include <optional>
#include <planner_core/event_dag.hpp>
#include <planner_core/schedule_events.hpp>
#include <rclcpp/logger.hpp>
#include <rclcppx/logging.hpp>
#include <stdx/expected.hpp>
#include <string>
#include <unordered_set>
#include <utility>
#include <variant>
#include <vector>

#include "scheduler/agv_chargers.hpp"
#include "scheduler/garage_services.hpp"
#include "scheduler/move_events.hpp"
#include "scheduler/plan_context.hpp"
#include "scheduler/task_planning/agv_assignment/assignment_state.hpp"
#include "scheduler/task_planning/agv_assignment/costs.hpp"
#include "scheduler/task_planning/agv_assignment/matching.hpp"
#include "scheduler/task_planning/agv_assignment/move_ordering.hpp"
#include "scheduler/utils.hpp"

namespace volley::scheduler::task_planning::agv_assignment {

namespace {

struct ClassifiedAgvIds {
  std::vector<uint16_t> assignable;
  std::vector<uint16_t> unassignable;
  std::vector<uint16_t> disabled;
};

[[nodiscard]] ClassifiedAgvIds ClassifyAgvs(const Input& input) {
  ClassifiedAgvIds agv_ids;
  for(const auto& [agv_id, agv_state] : input.initial_state.GetAgvs()) {
    if(agv_state.disabled) {
      agv_ids.disabled.push_back(agv_id);
      continue;
    }
    if(input.unassignable_agvs.contains(agv_id)) {
      agv_ids.unassignable.push_back(agv_id);
      continue;
    }
    agv_ids.assignable.push_back(agv_id);
  }
  return agv_ids;
}

[[nodiscard]] std::string FormatAgvIdList(std::vector<uint16_t> agv_ids) {
  if(agv_ids.empty()) {
    return "none";
  }
  std::ranges::sort(agv_ids);
  std::string list;
  for(const auto agv_id : agv_ids) {
    list += std::format("{}a{}", list.empty() ? "" : ", ", agv_id);
  }
  return list;
}

[[nodiscard]] std::string DescribeNoAssignableAgv(const ClassifiedAgvIds& agv_ids) {
  return std::format("No available AGVs to attempt assignment (unassignable: {}; disabled: {})",
      FormatAgvIdList(agv_ids.unassignable), FormatAgvIdList(agv_ids.disabled));
}

bool IsAnyTrayMovePlanned(const EventDag& event_dag) {
  const auto [first_vertex, end_vertex] = event_dag.GetVertices();
  return std::any_of(first_vertex, end_vertex, [&event_dag](const auto vertex) {
    return event_dag.GetEvent(vertex)->GetType() == ScheduleEventType::TRAY_MOVE;
  });
}

bool IsAnyBayOpenedByRebalance(const Input& input) {
  const auto [first_vertex, end_vertex] = input.event_dag.GetVertices();
  return std::any_of(first_vertex, end_vertex, [&input](const auto vertex) {
    const auto& event = *input.event_dag.GetEvent(vertex);
    const auto job_index = event.GetJobIndex();
    const bool is_rebalance =
        job_index < input.scheduled_jobs.size() &&
        input.scheduled_jobs[job_index].job.type == interfaces::msg::SchedulerJob::TYPE_REBALANCE_GARAGE;
    return is_rebalance && FindBayOpenedForInsert(event).has_value();
  });
}

[[nodiscard]] ScheduleEventSPtr FindEventAtSameVertex(
    const EventDag& from, const EventDag& to, const ScheduleEventSPtr& event) {
  const auto vertex_opt = from.GetVertex(event);
  if(!vertex_opt.has_value()) {
    return event;
  }
  return to.GetEvent(vertex_opt.value());
}

AssignedPlan CopyInputPlan(const Input& input) {
  AssignedPlan plan {.event_dag = input.event_dag};
  const auto [first_vertex, end_vertex] = plan.event_dag.GetVertices();
  for(auto vertex = first_vertex; vertex != end_vertex; ++vertex) {
    const auto event = plan.event_dag.GetEvent(*vertex);
    ScheduleEventSPtr clone;
    if(const auto* tray_move = dynamic_cast<const TrayMove*>(event.get())) {
      clone = std::make_shared<TrayMove>(*tray_move);
    }
    else if(input.agv_evictions.contains(event)) {
      clone = std::make_shared<AgvMove>(dynamic_cast<const AgvMove&>(*event));
    }
    else {
      continue;
    }
    plan.event_dag.Replace(event, clone);
  }
  for(const auto& [tray_id, event] : input.first_event_by_tray) {
    plan.first_event_by_tray.emplace(tray_id, FindEventAtSameVertex(input.event_dag, plan.event_dag, event));
  }
  for(const auto& event : input.agv_evictions) {
    plan.agv_evictions.insert(FindEventAtSameVertex(input.event_dag, plan.event_dag, event));
  }
  return plan;
}

[[nodiscard]] AgvAssignmentState MakeAgvAssignmentState(const AssignmentContext& context) {
  auto plan = CopyInputPlan(context.input);
  auto pending_events(plan.event_dag);
  AgvAssignmentState state {
      .plan = std::move(plan),
      .pending_events = std::move(pending_events),
      .working_state = context.input.initial_state,
  };
  for(const auto agv_id : context.assignable_agv_ids) {
    state.busy_duration_by_agv[agv_id] = motion_planner::Interval::Duration::zero();
    state.assignable_agv_ids.insert(agv_id);
    const auto node_id = state.working_state.GetAgv(agv_id).value().pose.node_id;
    state.last_occupancy_by_node[node_id] = {.agv_id = agv_id};
    state.occupied_node_by_agv[agv_id] = node_id;
  }
  return state;
}

ScheduleEventSPtr FindTransitionReleasedBy(
    const AgvAssignmentState& state, uint16_t agv_id, const ScheduleEvent& event) {
  const auto held_it = state.held_bay_transition_by_agv.find(agv_id);
  if(held_it == state.held_bay_transition_by_agv.end()) {
    return nullptr;
  }
  const auto bay_id = FindBayOpenedForInsert(*held_it->second).value();
  const auto destination = FindMoveDestination(event);
  return destination.has_value() && destination.value().node_id != bay_id ? held_it->second : nullptr;
}

void ChainAgvEvent(AgvAssignmentState& state, uint16_t agv_id, const ScheduleEventSPtr& event) {
  if(const auto it = state.last_event_by_agv.find(agv_id); it != state.last_event_by_agv.end()) {
    state.plan.event_dag.AddDependency(it->second, event);
  }
  state.last_event_by_agv[agv_id] = event;
  if(const auto released_transition = FindTransitionReleasedBy(state, agv_id, *event)) {
    state.plan.event_dag.AddDependency(event, released_transition);
    state.held_bay_transition_by_agv.erase(agv_id);
  }
}

void RecordDepartureFromOccupiedNode(AgvAssignmentState& state, uint16_t agv_id, uint32_t destination_node_id,
    const ScheduleEventSPtr& departure) {
  const auto occupied_node_it = state.occupied_node_by_agv.find(agv_id);
  if(occupied_node_it == state.occupied_node_by_agv.end() ||
      occupied_node_it->second == destination_node_id) {
    return;
  }
  const auto occupancy_it = state.last_occupancy_by_node.find(occupied_node_it->second);
  if(occupancy_it != state.last_occupancy_by_node.end() && occupancy_it->second.agv_id == agv_id) {
    occupancy_it->second.departure = departure;
  }
}

/// Fails if the prior occupant has no events, so the caller can pick another assignment.
[[nodiscard]] stdx::Result OrderArrivalAfterPriorOccupant(AgvAssignmentState& state,
    uint32_t destination_node_id, uint16_t arriving_agv_id, const ScheduleEventSPtr& arrival) {
  const auto prior_occupancy_it = state.last_occupancy_by_node.find(destination_node_id);
  if(prior_occupancy_it != state.last_occupancy_by_node.end() &&
      prior_occupancy_it->second.agv_id != arriving_agv_id) {
    const auto& prior_occupancy = prior_occupancy_it->second;
    if(prior_occupancy.departure != nullptr) {
      state.plan.event_dag.AddDependency(prior_occupancy.departure, arrival);
    }
    else {
      const auto prior_event_it = state.last_event_by_agv.find(prior_occupancy.agv_id);
      if(prior_event_it == state.last_event_by_agv.end()) {
        // Nothing to gate the arrival on, and the dispatcher would reject the plan, so fail here and let
        // the caller pick another AGV or relocate the idle occupant.
        return stdx::Unexpected("a{} cannot arrive at node {}: a{} is idle there with no scheduled departure",
            arriving_agv_id, destination_node_id, prior_occupancy.agv_id);
      }
      state.plan.event_dag.AddDependency(prior_event_it->second, arrival);
    }
  }
  RecordDepartureFromOccupiedNode(state, arriving_agv_id, destination_node_id, arrival);
  state.last_occupancy_by_node[destination_node_id] = {.agv_id = arriving_agv_id};
  state.occupied_node_by_agv[arriving_agv_id] = destination_node_id;
  return {};
}

bool IsTrayMove(const ScheduleEventSPtr& event) {
  return event->GetType() == ScheduleEventType::TRAY_MOVE;
}

struct HeldBayTransition {
  ScheduleEventSPtr transition;
  uint16_t agv_id = 0;
};

std::optional<uint16_t> FindAssignableAgvInOpenedBay(
    const AgvAssignmentState& state, const ScheduleEvent& event) {
  const auto opened_bay_id = FindBayOpenedForInsert(event);
  if(!opened_bay_id.has_value()) {
    return std::nullopt;
  }
  for(const auto& [agv_id, agv_state] : state.working_state.GetAgvs()) {
    const bool is_assignable = state.assignable_agv_ids.contains(agv_id);
    if(is_assignable && agv_state.pose.node_id == opened_bay_id.value()) {
      return agv_id;
    }
  }
  return std::nullopt;
}

DiscreteGarageState ProjectBayStates(const DiscreteGarageState& state, const EventDag& pending_events) {
  auto projected_state = state;
  const auto pending_events_in_order =
      pending_events.GetEventsInTopologicalOrder().value_or(std::vector<ScheduleEventSPtr> {});
  for(const auto& event : pending_events_in_order) {
    if(dynamic_cast<const BayTransition*>(event.get()) != nullptr) {
      static_cast<void>(event->ApplyTo(projected_state));
    }
  }
  return projected_state;
}

bool IsBayTakingCar(uint8_t bay_state) {
  using interfaces::msg::BayReport;
  switch(bay_state) {
  case BayReport::STATE_TRANSITIONING_TO_INSERT:
  case BayReport::STATE_READY_TO_INSERT:
  case BayReport::STATE_AWAITING_VEHICLE:
  case BayReport::STATE_GUIDING_VEHICLE:
  case BayReport::STATE_AWAITING_INSERT_CONFIRMATION:
  case BayReport::STATE_VERIFYING_INSERT:
  case BayReport::STATE_ABORTING_INSERT:
  case BayReport::STATE_AWAITING_INSERT_JOB:
    return true;
  default:
    return false;
  }
}

bool IsAgvNeededOutsideBays(const AgvAssignmentState& state, const DiscreteGarageState& projected_state) {
  for(const auto& [agv_id, agv] : projected_state.GetAgvs()) {
    const bool is_assignable = state.assignable_agv_ids.contains(agv_id);
    if(is_assignable && IsAgvFreeForTrayMoves(projected_state, agv)) {
      return false;
    }
  }
  for(const auto& [bay_id, bay] : projected_state.GetBays()) {
    if(IsBayTakingCar(bay.state) && !projected_state.GetAgvOnNode(bay_id).has_value()) {
      return true;
    }
  }
  return false;
}

std::shared_ptr<AgvMove> FindStandbyMove(const GarageServices& services, const Input& input,
    const DiscreteGarageState& working_state, const std::vector<HeldBayTransition>& held_transitions,
    const rclcpp::Logger& logger) {
  const auto keep_out_mask_it = input.keep_out_masks.find(common::EnumInteger(CollisionEntityId::AGV));
  if(keep_out_mask_it == input.keep_out_masks.end()) {
    return nullptr;
  }
  const std::unordered_set<uint32_t> excluded_charger_node_ids;
  for(const auto& [transition, agv_id] : held_transitions) {
    const auto agv = working_state.GetAgv(agv_id).value();
    const auto charger_poses = FindUnoccupiedChargersByTravelTime(services,
        {
            .agv_keep_out_mask = keep_out_mask_it->second,
            .working_state = working_state,
            .agv = agv,
            .excluded_charger_node_ids = excluded_charger_node_ids,
        },
        logger);
    if(!charger_poses.empty()) {
      return MakeAgvPoseMove(transition->GetJobIndex(), agv_id, agv.pose, charger_poses.front());
    }
  }
  return nullptr;
}

[[nodiscard]] stdx::Result ApplyNonTrayEvent(
    const AssignmentContext& context, AgvAssignmentState& state, const ScheduleEventSPtr& root_event) {
  if(state.plan.agv_evictions.contains(root_event)) {
    auto& eviction = dynamic_cast<AgvMove&>(*root_event);
    eviction.SetSourcePose(state.working_state.GetAgv(eviction.GetAgvId()).value().pose);
  }
  if(const auto applied = root_event->ApplyTo(state.working_state); !applied) {
    return stdx::Unexpected("Could not apply non-tray event: {}", applied.error());
  }
  if(auto* agv_move = dynamic_cast<AgvMove*>(root_event.get())) {
    const auto move_duration = ComputeAgvMoveDuration(context.services, *agv_move, state.working_state);
    if(!move_duration.has_value()) {
      return stdx::Unexpected(move_duration.error());
    }

    const auto agv_id = agv_move->GetAgvId();
    state.busy_duration_by_agv[agv_id] += move_duration.value();
    ChainAgvEvent(state, agv_id, root_event);
    if(const auto* pose_change = std::get_if<interfaces::msg::AgvPoseChanged>(&agv_move->GetStateChange())) {
      const auto arrival_order =
          OrderArrivalAfterPriorOccupant(state, pose_change->node_id_next, agv_id, root_event);
      if(!arrival_order) {
        return stdx::Unexpected(
            "Failed to assign AGVs: AGV pose-change arrival infeasible: {}", arrival_order.error());
      }
    }
  }
  return {};
}

[[nodiscard]] stdx::Result ApplyNonTrayRootEvents(
    const AssignmentContext& context, AgvAssignmentState& state) {
  while(true) {
    const auto roots = state.pending_events.GetRootEvents();
    std::vector<HeldBayTransition> held_transitions;
    bool is_event_applied = false;
    for(const auto& root : roots) {
      if(IsTrayMove(root)) {
        continue;
      }
      if(const auto agv_in_bay = FindAssignableAgvInOpenedBay(state, *root)) {
        held_transitions.push_back({.transition = root, .agv_id = agv_in_bay.value()});
        continue;
      }
      if(const auto applied = ApplyNonTrayEvent(context, state, root); !applied) {
        return applied;
      }
      state.pending_events.Remove(root);
      is_event_applied = true;
    }
    if(is_event_applied) {
      continue;
    }
    for(const auto& [transition, agv_id] : held_transitions) {
      state.held_bay_transition_by_agv[agv_id] = transition;
    }
    const bool is_tray_move_ready = std::ranges::any_of(roots, IsTrayMove);
    if(is_tray_move_ready || held_transitions.empty()) {
      return {};
    }
    if(IsAgvNeededOutsideBays(state, ProjectBayStates(state.working_state, state.pending_events))) {
      if(const auto standby_move = FindStandbyMove(
             context.services, context.input, state.working_state, held_transitions, context.logger)) {
        state.plan.event_dag.AddEvent(standby_move);
        if(const auto applied = ApplyNonTrayEvent(context, state, standby_move); !applied) {
          return applied;
        }
      }
    }
    for(const auto& [transition, agv_id] : held_transitions) {
      state.held_bay_transition_by_agv.erase(agv_id);
      if(const auto applied = ApplyNonTrayEvent(context, state, transition); !applied) {
        return applied;
      }
      state.pending_events.Remove(transition);
    }
  }
}

/// Ordered after the AGVs and trays it must wait for.
[[nodiscard]] stdx::Expected<motion_planner::Interval::Duration> AddAgvPickupMove(
    const AssignmentContext& context, AgvAssignmentState& state, const interfaces::msg::DiscreteAgvState& agv,
    const interfaces::msg::DiscreteTrayState& tray, const std::shared_ptr<TrayMove>& tray_move,
    const Dag<uint16_t>& agv_order_dag) {
  const auto agv_id = agv.id;
  const auto pickup_pose = ChoosePickupPose(agv, tray);
  const auto pickup_move = MakeAgvPoseMove(tray_move->GetJobIndex(), agv_id, agv.pose, pickup_pose);
  state.plan.event_dag.AddEvent(pickup_move);
  ChainAgvEvent(state, agv_id, pickup_move);

  // Mirror the AGV's prior move-to-tray events as deps on this move to keep cross-AGV ordering.
  const auto [first_vertex, end_vertex] = agv_order_dag.GetVertices();
  const auto agv_vertex = std::find_if(
      first_vertex, end_vertex, [&](const auto vertex) { return *agv_order_dag.GetNode(vertex) == agv_id; });
  if(agv_vertex == end_vertex) {
    return stdx::Unexpected("Failed to find AGV vertex in DAG");
  }
  for(const auto& parent_agv_id : agv_order_dag.GetParents(*agv_vertex)) {
    if(const auto pickup_move_it = state.last_pickup_move_by_agv.find(*parent_agv_id);
        pickup_move_it != state.last_pickup_move_by_agv.end()) {
      state.plan.event_dag.AddDependency(pickup_move_it->second, pickup_move);
    }
  }

  if(const auto arrival_order =
          OrderArrivalAfterPriorOccupant(state, pickup_pose.node_id, agv_id, pickup_move);
      !arrival_order) {
    return stdx::Unexpected("Failed to assign AGVs: {}", arrival_order.error());
  }
  const auto pickup_path = motion_planner::FindPosePath(
      context.services.motion_graph, agv.pose, pickup_pose, context.services.cost_model);
  if(pickup_path.empty()) {
    return stdx::Unexpected("assigned event cost is infeasible");
  }
  // Without this, pickup_move can pass a node before its tray is moved and ValidateEventSequence rejects the
  // plan.
  OrderPickupAfterBlockingTrays(context.input.initial_state, pickup_path, pickup_move, tray_move, state.plan);
  state.last_pickup_move_by_agv[agv_id] = pickup_move;

  if(const auto applied = pickup_move->ApplyTo(state.working_state); !applied) {
    std::string error_message =
        std::format("AGV Assignments post matching: Failed to apply {} while moving assigned AGV to Tray: {}",
            pickup_move->ToString(), applied.error());
    LOG_ERROR(context.logger, "{}", error_message);
    return stdx::Unexpected("AGV Assignment failure: {}", error_message);
  }
  return motion_planner::ComputePathDuration(
      pickup_path, context.services.motion_graph, context.services.cost_model, IsCarryingTray(agv));
}

struct LiftChange {
  uint16_t agv_id;
  LiftDirection direction;
  size_t job_index;
};

/// Ordered after the AGV's last event.
[[nodiscard]] stdx::Expected<motion_planner::Interval::Duration> AddAgvLiftChange(
    const AssignmentContext& context, AgvAssignmentState& state, const LiftChange& lift_change) {
  interfaces::msg::AgvLiftChanged lift_changed;
  lift_changed.agv_id = lift_change.agv_id;
  lift_changed.raised = lift_change.direction == LiftDirection::RAISE;
  auto lift_event = std::make_shared<AgvMove>(lift_change.job_index, lift_changed);
  state.plan.event_dag.AddEvent(lift_event);
  ChainAgvEvent(state, lift_change.agv_id, lift_event);

  if(const auto applied = lift_event->ApplyTo(state.working_state); !applied) {
    const std::string verb = lift_change.direction == LiftDirection::RAISE ? "lifting" : "lowering";
    std::string error_message = std::format(
        "Failed to apply {} while AGV {} Tray: {}", lift_event->ToString(), verb, applied.error());
    LOG_ERROR(context.logger, "{}", error_message);
    return stdx::Unexpected("AGV Assignment failure: {}", error_message);
  }
  return ComputeAgvLiftDuration(context.services, lift_change.direction);
}

[[nodiscard]] stdx::Expected<motion_planner::Interval::Duration> AssignAgvToTrayMove(
    const AssignmentContext& context, AgvAssignmentState& state, uint16_t agv_id,
    const std::shared_ptr<TrayMove>& tray_move, const Dag<uint16_t>& agv_order_dag) {
  const auto destination_opt = tray_move->GetDestination();
  if(!destination_opt.has_value()) {
    return stdx::Unexpected("Failed to assign AGVs: tray move has no destination");
  }
  const auto& destination = destination_opt.value();
  const auto tray = state.working_state.GetTray(tray_move->GetTrayId().value()).value();
  auto assignment_duration = motion_planner::Interval::Duration::zero();
  const auto job_index = tray_move->GetJobIndex();

  const auto agv = state.working_state.GetAgv(agv_id).value();
  // The cost functions never assign an AGV carrying a different tray, so it holds this tray or none.
  if(agv.tray_id != tray.id) {
    if(tray.pose.node_id != agv.pose.node_id ||
        !IsSameOrOppositeHeading(agv.pose.heading, tray.pose.heading)) {
      const auto pickup_travel_duration_or =
          AddAgvPickupMove(context, state, agv, tray, tray_move, agv_order_dag);
      if(!pickup_travel_duration_or.has_value()) {
        return stdx::Unexpected(pickup_travel_duration_or.error());
      }
      assignment_duration += pickup_travel_duration_or.value();
    }
    const auto lift_duration_or = AddAgvLiftChange(context, state,
        {
            .agv_id = agv_id,
            .direction = LiftDirection::RAISE,
            .job_index = job_index,
        });
    if(!lift_duration_or.has_value()) {
      return stdx::Unexpected(lift_duration_or.error());
    }
    assignment_duration += lift_duration_or.value();
  }

  tray_move->SetAgvId(agv_id);
  ChainAgvEvent(state, agv_id, tray_move);
  // The tray move relocates the AGV to its destination; treat it as an arrival there.
  if(const auto arrival_order = OrderArrivalAfterPriorOccupant(state, destination.node_id, agv_id, tray_move);
      !arrival_order.has_value()) {
    return stdx::Unexpected(
        "Failed to assign AGVs: tray-move destination arrival infeasible: {}", arrival_order.error());
  }

  const auto agv_at_pickup_opt = state.working_state.GetAgv(agv_id);
  if(!agv_at_pickup_opt.has_value()) {
    return stdx::Unexpected("Failed to assign AGVs: assigned AGV missing from working state");
  }
  const auto& agv_at_pickup = agv_at_pickup_opt.value();

  const auto tray_travel_duration_opt =
      ComputeTrayCarryDuration(context.services, agv_at_pickup, tray, destination);
  if(!tray_travel_duration_opt.has_value()) {
    return stdx::Unexpected("assigned event cost is infeasible");
  }
  assignment_duration += tray_travel_duration_opt.value();
  if(const auto applied = tray_move->ApplyTo(state.working_state); !applied.has_value()) {
    const auto error_message =
        std::format("AGV Assignments post matching: Failed to apply {} while assigning AGVs: {}",
            tray_move->ToString(), applied.error());
    LOG_ERROR(context.logger, "{}", error_message);
    return stdx::Unexpected("AGV Assignment failure: {}", error_message);
  }

  const auto lower_duration_or = AddAgvLiftChange(context, state,
      {
          .agv_id = agv_id,
          .direction = LiftDirection::LOWER,
          .job_index = job_index,
      });
  if(!lower_duration_or.has_value()) {
    return stdx::Unexpected(lower_duration_or.error());
  }
  return assignment_duration + lower_duration_or.value();
}

[[nodiscard]] stdx::Result PropagateEarliestStartToChildren(AgvAssignmentState& state,
    const ScheduleEventSPtr& event, motion_planner::Interval::Duration assignment_duration) {
  auto& earliest_start_by_event = state.earliest_start_by_event;
  const auto event_vertex_opt = state.plan.event_dag.GetVertex(event);
  if(!event_vertex_opt.has_value()) {
    return stdx::Unexpected("Failed to get AGV vertex in DAG");
  }
  const auto event_end = earliest_start_by_event[event] + assignment_duration;
  for(const auto& child : state.plan.event_dag.GetChildren(event_vertex_opt.value())) {
    auto& earliest_start = earliest_start_by_event[child];
    earliest_start = std::max(earliest_start, event_end);
  }
  return {};
}

[[nodiscard]] stdx::Result AssignMatchedTrayMoves(const AssignmentContext& context, AgvAssignmentState& state,
    const TrayMoveByAgv& tray_move_by_agv, const Dag<uint16_t>& agv_order_dag,
    const std::vector<Dag<uint16_t>::Vertex>& agv_assignment_order) {
  for(const auto& vertex : agv_assignment_order) {
    const uint16_t agv_id = *agv_order_dag.GetNode(vertex);
    const auto& tray_move = tray_move_by_agv.at(agv_id);
    // No event matched to this AGV (more AGVs than root events).
    if(tray_move == nullptr) {
      continue;
    }
    const auto assignment_duration_or = AssignAgvToTrayMove(context, state, agv_id, tray_move, agv_order_dag);
    if(!assignment_duration_or.has_value()) {
      return stdx::Unexpected(assignment_duration_or.error());
    }
    state.pending_events.Remove(tray_move);

    const auto assignment_duration = assignment_duration_or.value();
    if(const auto propagated = PropagateEarliestStartToChildren(state, tray_move, assignment_duration);
        !propagated.has_value()) {
      return stdx::Unexpected(propagated.error());
    }
    state.busy_duration_by_agv[agv_id] += assignment_duration;
  }
  return {};
}

[[nodiscard]] stdx::Expected<AgvAssignmentState> AssignReadyTrayMoves(
    const AssignmentContext& context, AgvAssignmentState state) {
  // Non-tray roots first: they can expose tray-move roots that BottleneckAssignment must see together.
  if(const auto non_tray_events = ApplyNonTrayRootEvents(context, state); !non_tray_events) {
    return stdx::Unexpected(non_tray_events.error());
  }

  std::vector<std::shared_ptr<TrayMove>> ready_tray_moves;
  for(const auto& event : state.pending_events.GetRootEvents()) {
    if(auto tray_move = std::dynamic_pointer_cast<TrayMove>(event)) {
      ready_tray_moves.push_back(std::move(tray_move));
    }
  }
  if(ready_tray_moves.empty()) {
    return state;
  }

  const auto tray_move_by_agv_or = MatchReadyTrayMoves(context, state, ready_tray_moves);
  if(!tray_move_by_agv_or.has_value()) {
    return stdx::Unexpected(tray_move_by_agv_or.error());
  }

  const auto& tray_move_by_agv = tray_move_by_agv_or.value();
  const auto agv_order_dag_or = BuildAgvOrderDag(context.services, tray_move_by_agv, state.working_state);
  if(!agv_order_dag_or.has_value()) {
    return stdx::Unexpected(agv_order_dag_or.error());
  }
  const auto& agv_order_dag = agv_order_dag_or.value();

  const auto agv_assignment_order_opt = agv_order_dag.GetTopologicalOrdering();
  if(!agv_assignment_order_opt.has_value()) {
    return stdx::Unexpected("Failed to assign AGVs: the assigned AGVs block each other's pickups");
  }

  if(const auto assigned = AssignMatchedTrayMoves(
         context, state, tray_move_by_agv, agv_order_dag, agv_assignment_order_opt.value());
      !assigned) {
    return stdx::Unexpected(assigned.error());
  }
  return state;
}

[[nodiscard]] stdx::Expected<AssignedPlan> OrderAssignedEvents(
    const AssignmentContext& context, AssignedPlan plan) {
  auto agv_ordered_dag_or = OrderAgvMovesAfterBlockingAgvs(
      context.services, context.input.initial_state, std::move(plan.event_dag));
  if(!agv_ordered_dag_or.has_value()) {
    return stdx::Unexpected(agv_ordered_dag_or.error());
  }
  plan.event_dag = std::move(agv_ordered_dag_or).value();

  if(const auto reduced = plan.event_dag.RemoveRedundantEdges(); !reduced) {
    return stdx::Unexpected(reduced.error());
  }

  auto lift_ordered_dag_or =
      OrderTransitionsAroundAgvLifts(context.input.initial_state, std::move(plan.event_dag), context.logger);
  if(!lift_ordered_dag_or.has_value()) {
    return stdx::Unexpected(lift_ordered_dag_or.error());
  }
  plan.event_dag = std::move(lift_ordered_dag_or).value();
  return plan;
}

}  // namespace

stdx::Expected<AssignedPlan> AssignAgvs(
    const GarageServices& services, const Input& input, const rclcpp::Logger& logger) {
  const auto agv_ids = ClassifyAgvs(input);
  const bool is_tray_move_planned = IsAnyTrayMovePlanned(input.event_dag);
  const bool is_standby_possible = !agv_ids.assignable.empty() && IsAnyBayOpenedByRebalance(input);
  if(!is_tray_move_planned && !is_standby_possible) {
    return CopyInputPlan(input);
  }
  if(agv_ids.assignable.empty()) {
    return stdx::Unexpected(DescribeNoAssignableAgv(agv_ids));
  }

  const AssignmentContext context {
      .services = services,
      .input = input,
      .assignable_agv_ids = agv_ids.assignable,
      .logger = logger,
  };
  auto state = MakeAgvAssignmentState(context);
  while(!state.pending_events.GetRootEvents().empty()) {
    auto next_state_or = AssignReadyTrayMoves(context, std::move(state));
    if(!next_state_or.has_value()) {
      return stdx::Unexpected(next_state_or.error());
    }
    state = std::move(next_state_or).value();
  }
  return OrderAssignedEvents(context, std::move(state.plan));
}

Input MakeInput(const PlanContext& ctx) {
  return {
      .initial_state = ctx.initial_state,
      .event_dag = ctx.event_dag,
      .first_event_by_tray = ctx.first_event_by_tray,
      .agv_evictions = ctx.agv_evictions,
      .unassignable_agvs = ctx.unassignable_agvs,
      .scheduled_jobs = ctx.scheduled_jobs,
      .keep_out_masks = ctx.keep_out_masks,
  };
}

void StoreAssignedPlan(AssignedPlan&& assigned_plan, PlanContext& ctx) {
  auto&& [event_dag, first_event_by_tray, agv_evictions] = std::move(assigned_plan);
  for(auto& [entity, event] : ctx.last_event_by_entity) {
    event = FindEventAtSameVertex(ctx.event_dag, event_dag, event);
  }
  ctx.event_dag = std::move(event_dag);
  ctx.first_event_by_tray = std::move(first_event_by_tray);
  ctx.agv_evictions = std::move(agv_evictions);
}

}  // namespace volley::scheduler::task_planning::agv_assignment
