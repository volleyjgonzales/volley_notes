#include <algorithm>
#include <common_ros/discrete_garage_state_utils.hpp>
#include <common_ros/garage_occupancy_checker.hpp>
#include <format>
#include <interfaces/msg/discrete_payload_state.hpp>
#include <interfaces/msg/garage_node.hpp>
#include <interfaces/msg/garage_pose.hpp>
#include <map>
#include <motion_planner/interval.hpp>
#include <motion_planner/static_path_planning.hpp>
#include <motion_planner/traversability_mask.hpp>
#include <motion_planner/tray_path_search.hpp>
#include <optional>
#include <rclcppx/logging.hpp>
#include <set>
#include <span>
#include <string>
#include <unordered_map>
#include <unordered_set>
#include <utility>
#include <vector>

#include "scheduler/agv_chargers.hpp"
#include "scheduler/bays.hpp"
#include "scheduler/format.hpp"
#include "scheduler/move_events.hpp"
#include "scheduler/scheduler.hpp"
#include "scheduler/task_planning/tray_assignment/agv_eviction.hpp"
#include "scheduler/task_planning/tray_assignment/blocking_trays.hpp"
#include "scheduler/task_planning/tray_assignment/empty_tray.hpp"
#include "scheduler/task_planning/tray_assignment/masks.hpp"
#include "scheduler/task_planning/tray_assignment/root_path.hpp"
#include "scheduler/utils.hpp"

namespace volley::scheduler {

namespace tray_assignment = task_planning::tray_assignment;

struct TrayAssignmentState {
  DiscreteGarageState working_state;
  std::unordered_map<uint16_t, std::shared_ptr<ScheduleEvent>> last_event_by_tray = {};
  GarageOccupancyChecker<std::shared_ptr<ScheduleEvent>> occupancy_history;
  std::unordered_map<uint16_t, size_t> pending_move_count_by_agv = {};
};

namespace {

void ChainTrayEvent(
    PlanContext& ctx, TrayAssignmentState& state, uint16_t tray_id, const ScheduleEventSPtr& event) {
  if(const auto it = state.last_event_by_tray.find(tray_id); it != state.last_event_by_tray.end()) {
    ctx.event_dag.AddDependency(it->second, event);
  }
  else {
    ctx.first_event_by_tray[tray_id] = event;
  }
  state.last_event_by_tray[tray_id] = event;
}

[[nodiscard]] std::vector<ScheduleEventSPtr> CollectLastTrayEvents(const TrayAssignmentState& state) {
  const std::map<uint16_t, ScheduleEventSPtr> by_tray(
      state.last_event_by_tray.begin(), state.last_event_by_tray.end());
  std::vector<ScheduleEventSPtr> events;
  for(const auto& [_, event] : by_tray) {
    events.push_back(event);
  }
  return events;
}

[[nodiscard]] std::set<uint16_t> CollectAgvsWithPendingMoves(const TrayAssignmentState& state) {
  std::set<uint16_t> agv_ids;
  for(const auto& [agv_id, _] : state.pending_move_count_by_agv) {
    agv_ids.insert(agv_id);
  }
  return agv_ids;
}

[[nodiscard]] stdx::Result ApplyToWorkingState(
    const ScheduleEvent& event, DiscreteGarageState& working_state) {
  return event.ApplyTo(working_state).map_error([&event](const std::string& error) {
    return std::format("Failed to apply {} while assigning trays: {}", event.ToString(), error);
  });
}

enum class ChainKind : uint8_t {
  ROOT_PATH_CLEARING,
  PARKING_PLAN,
};

struct RootOccupancy {
  interfaces::msg::GaragePose source;
  interfaces::msg::GaragePose destination;
  std::span<const motion_planner::tray_path_search::PathStep> remaining_path;
  CollisionEntityId_t collision_id;
};

struct TrayDagWriter {
  TrayDagWriter& operator=(const TrayDagWriter&) = delete;
  TrayDagWriter& operator=(TrayDagWriter&&) = delete;

  [[nodiscard]] stdx::Result OrderAfterPriorOccupants(const interfaces::msg::GaragePose& pose,
      CollisionEntityId_t collision_id, const ScheduleEventSPtr& event) {
    const auto blockers_or = state.occupancy_history.GetBlockers(pose, collision_id);
    if(!blockers_or.has_value()) {
      return stdx::Unexpected(blockers_or.error());
    }
    for(const auto& blocker : blockers_or.value()) {
      if(blocker == event) {
        continue;
      }
      const auto is_dependency_added = ctx.event_dag.AddDependency(blocker, event);
      LOG_DEBUG_IF(logger, is_dependency_added, "Adding dependency on move to {} on move to {}",
          event->ToString(), blocker->ToString());
    }
    return {};
  }

  [[nodiscard]] stdx::Expected<std::shared_ptr<TrayMove>> EmitMoveChain(
      const std::vector<tray_assignment::PlannedTrayMove>& moves, size_t job_index,
      std::span<const ScheduleEventSPtr> predecessors, ChainKind kind) {
    std::shared_ptr<TrayMove> last_move;
    for(const auto& planned_move : moves) {
      const auto tray_move = MakeTrayMove(job_index, planned_move.tray_id, planned_move.destination);
      const auto source_pose = state.working_state.GetTray(planned_move.tray_id).value().pose;
      if(const auto applied = ApplyToWorkingState(*tray_move, state.working_state); !applied) {
        return stdx::Unexpected(applied.error());
      }
      ctx.event_dag.AddEvent(tray_move);
      for(const auto& predecessor : predecessors) {
        ctx.event_dag.AddDependency(predecessor, tray_move);
      }
      if(last_move) {
        ctx.event_dag.AddDependency(last_move, tray_move);
      }
      ChainTrayEvent(ctx, state, planned_move.tray_id, tray_move);
      last_move = tray_move;

      // Excess edges are pruned later.
      const auto collision_id =
          tray_assignment::GetTrayCollisionId(services, state.working_state, planned_move.tray_id);
      for(const auto& pose : planned_move.occupied_poses) {
        if(const auto ordered = OrderAfterPriorOccupants(pose, collision_id, tray_move); !ordered) {
          return stdx::Unexpected(ordered.error());
        }
        if(const auto registered = state.occupancy_history.AddOccupant(pose, collision_id, tray_move, true);
            !registered) {
          return stdx::Unexpected(registered.error());
        }
      }
      if(kind == ChainKind::ROOT_PATH_CLEARING) {
        if(const auto ordered = OrderAfterPriorOccupants(planned_move.destination, collision_id, tray_move);
            !ordered) {
          return stdx::Unexpected(ordered.error());
        }
      }
      const auto source_collision_id =
          kind == ChainKind::ROOT_PATH_CLEARING ? common::EnumInteger(CollisionEntityId::TRAY) : collision_id;
      if(const auto registered =
              state.occupancy_history.AddOccupant(source_pose, source_collision_id, tray_move, true);
          !registered) {
        return stdx::Unexpected(registered.error());
      }
    }
    return last_move;
  }

  [[nodiscard]] stdx::Result CommitRootMove(const ScheduleEventSPtr& event, uint16_t tray_id,
      const std::optional<RootOccupancy>& occupancy, std::span<const ScheduleEventSPtr> predecessors) {
    if(occupancy.has_value()) {
      const auto& [source, destination, remaining_path, collision_id] = occupancy.value();
      const auto any_tray_id = common::EnumInteger(CollisionEntityId::TRAY);
      if(const auto ordered = OrderAfterPriorOccupants(destination, any_tray_id, event); !ordered) {
        return ordered;
      }
      // The source too: a move out of a bay waits for the bay's last transition.
      if(const auto ordered = OrderAfterPriorOccupants(source, any_tray_id, event); !ordered) {
        return ordered;
      }
      if(const auto registered = state.occupancy_history.AddOccupant(source, any_tray_id, event, true);
          !registered) {
        return registered;
      }
      for(const auto& step : remaining_path) {
        const auto pose = services.motion_graph.GetPoseFromVertex(step.vertex).value();
        if(const auto registered = state.occupancy_history.AddOccupant(pose, collision_id, event, true);
            !registered) {
          return registered;
        }
      }
    }

    if(const auto applied = ApplyToWorkingState(*event, state.working_state); !applied) {
      return applied;
    }
    for(const auto& predecessor : predecessors) {
      ctx.event_dag.AddDependency(predecessor, event);
    }
    ChainTrayEvent(ctx, state, tray_id, event);
    return {};
  }

  const GarageServices& services;
  const rclcpp::Logger& logger;
  PlanContext& ctx;
  TrayAssignmentState& state;
};

}  // namespace

stdx::Result Scheduler::AssignTrays(PlanContextSPtr ctx) const {
  TrayAssignmentState state {
      .working_state = ctx->initial_state, .occupancy_history = {collision_table_, motion_graph_}};

  const auto events = ctx->event_dag.GetEventsInTopologicalOrder();
  if(!events.has_value()) {
    return stdx::Unexpected("Failed to get total ordering");
  }

  for(const auto& event : *events) {
    if(event->GetType() == ScheduleEventType::AGV_MOVE) {
      ++state.pending_move_count_by_agv[dynamic_cast<const AgvMove&>(*event).GetAgvId()];
    }
  }

  for(const auto& event : *events) {
    switch(event->GetType()) {
    case ScheduleEventType::AGV_MOVE: {
      if(const auto applied = ApplyToWorkingState(*event, state.working_state); !applied) {
        return applied;
      }
      const auto agv_id = dynamic_cast<const AgvMove&>(*event).GetAgvId();
      if(--state.pending_move_count_by_agv.at(agv_id) == 0) {
        state.pending_move_count_by_agv.erase(agv_id);
      }
      continue;
    }
    case ScheduleEventType::BAY_TRANSITION:
    case ScheduleEventType::VECS_TRANSITION:
      if(const auto registered = RecordTransitionOccupancy(state, event); !registered) {
        return registered;
      }
      if(const auto applied = ApplyToWorkingState(*event, state.working_state); !applied) {
        return applied;
      }
      continue;
    case ScheduleEventType::VRC_TRANSITION:
      continue;
    case ScheduleEventType::TRAY_MOVE:
      break;
    }

    auto move = dynamic_cast<TrayMove*>(event.get());
    if(!move->GetTrayId()) {
      if(!move->GetDestination()) {
        return stdx::Unexpected("Can't resolve a tray move with no tray id or dest");
      }
      const auto choice_or =
          tray_assignment::ChooseEmptyTray(services_, state.working_state, move->GetDestination().value());
      if(!choice_or) {
        return stdx::Unexpected(choice_or.error());
      }
      move->SetTrayId(choice_or.value().tray_id);
      move->SetDestination(choice_or.value().destination);
    }

    if(!move->GetDestination()) {
      const auto dest_assignment = AssignDestinationAndUnblockingMoves(ctx, state, event);
      if(!dest_assignment) {
        return stdx::Unexpected(dest_assignment.error());
      }
      continue;
    }

    const uint16_t tray_id = move->GetTrayId().value();
    const auto root_tray_path_or = tray_assignment::PlanRootMove(
        services_, state.working_state, tray_id, move->GetDestination().value());
    if(!root_tray_path_or.has_value()) {
      return stdx::Unexpected(root_tray_path_or.error());
    }
    const auto& root_tray_path = root_tray_path_or.value();
    move->SetDestination(root_tray_path.destination);

    const auto clearing_or =
        tray_assignment::PlanRootPathClearing(services_, state.working_state, root_tray_path);
    if(!clearing_or.has_value()) {
      const auto& failure = clearing_or.error();
      if(!failure.cause.empty()) {
        LOG_ERROR(logger_, "{}: {}", failure.message, failure.cause);
      }
      return stdx::Unexpected(failure.message);
    }
    TrayDagWriter writer {.services = services_, .logger = logger_, .ctx = *ctx, .state = state};
    for(const auto& round : clearing_or.value().rounds) {
      const auto last_move_or =
          writer.EmitMoveChain(round, move->GetJobIndex(), {}, ChainKind::ROOT_PATH_CLEARING);
      if(!last_move_or.has_value()) {
        return stdx::Unexpected(last_move_or.error());
      }
      ctx->event_dag.AddDependency(last_move_or.value(), event);
    }

    const auto remaining_path =
        std::span(root_tray_path.steps).subspan(clearing_or.value().advanced_step_count);
    const RootOccupancy root_occupancy {
        .source = state.working_state.GetTray(tray_id).value().pose,
        .destination = move->GetDestination().value(),
        .remaining_path = remaining_path,
        .collision_id = root_tray_path.tray.collision_id,
    };
    if(const auto committed = writer.CommitRootMove(event, tray_id, root_occupancy, {}); !committed) {
      return committed;
    }
  }

  auto new_total_ordering_opt = ctx->event_dag.GetTopologicalOrdering();
  if(!new_total_ordering_opt.has_value()) {
    LOG_ERROR(logger_, "Failed to get new total ordering. Tray assignments introduced a loop!!!!");
    return stdx::Unexpected("Failed to get new total ordering");
  }

  return {};
}

stdx::Result Scheduler::RecordTransitionOccupancy(
    TrayAssignmentState& state, const std::shared_ptr<ScheduleEvent>& event) const {
  std::optional<interfaces::msg::GaragePose> transition_pose;
  if(const auto* bay_transition = dynamic_cast<const BayTransition*>(event.get())) {
    transition_pose = MakeBayInboundPose(*layout_, bay_transition->GetBayId());
  }
  else if(const auto* ev_charger_transition = dynamic_cast<const VecsTransition*>(event.get())) {
    transition_pose = MakeInboundPose(layout_->GetNodeById(ev_charger_transition->GetVecsId()).value());
  }
  if(!transition_pose.has_value()) {
    return stdx::Unexpected("Expected a bay or VECS transition, got {}", event->ToString());
  }
  // The TRAY id makes every later move into or out of the bay or VECS wait for this transition.
  return state.occupancy_history.AddOccupant(
      *transition_pose, common::EnumInteger(CollisionEntityId::TRAY), event);
}

stdx::Result Scheduler::AssignDestinationAndUnblockingMoves(
    PlanContextSPtr ctx, TrayAssignmentState& state, const std::shared_ptr<ScheduleEvent>& event) const {
  auto move = dynamic_cast<TrayMove*>(event.get());
  if(!move->GetTrayId()) {
    return stdx::Unexpected("Can't resolve a tray move with no tray id or dest");
  }
  const auto tray_id = move->GetTrayId().value();
  const auto tray_opt = state.working_state.GetTray(tray_id);
  if(!tray_opt.has_value()) {
    return stdx::Unexpected("TrayMove with TrayId={} does not exist in working_state", tray_id);
  }
  const auto payload_opt = state.working_state.GetPayload(tray_opt.value().payload_id);
  const size_t job_index = move->GetJobIndex();
  auto unevictable_agvs = CollectAgvsWithPendingMoves(state);
  unevictable_agvs.insert(ctx->unevictable_agvs.begin(), ctx->unevictable_agvs.end());
  const tray_assignment::ParkingRequest request {
      .tray_id = tray_id,
      .unevictable_agvs = std::move(unevictable_agvs),
      .is_retrieval_heading_enforced = payload_opt.has_value(),
  };
  const auto earlier_tray_events = CollectLastTrayEvents(state);
  const tray_assignment::ParkingHooks hooks {.free_chargers_fn =
                                                 [this, &ctx](const tray_assignment::ChargerQuery& query) {
                                                   return FindUnoccupiedChargersByTravelTime(services_, *ctx,
                                                       query.trial_state, query.agv,
                                                       query.excluded_charger_node_ids, logger_);
                                                 },
      .eviction_order_check_fn =
          [&] {
            return std::ranges::none_of(earlier_tray_events, [&](const ScheduleEventSPtr& earlier) {
              return ctx->event_dag.WouldCreateCycle(earlier, event);
            });
          },
      .logger = logger_};
  const auto plan_or = tray_assignment::ChooseTrayParkingPlan(services_, state.working_state, request, hooks);
  if(!plan_or.has_value()) {
    return stdx::Unexpected(plan_or.error());
  }
  const auto& plan = plan_or.value();
  std::vector<ScheduleEventSPtr> agv_moves;
  for(const auto& planned_agv_move : plan.agv_moves) {
    agv_moves.push_back(MakeAgvPoseMove(
        job_index, planned_agv_move.agv_id, planned_agv_move.source, planned_agv_move.destination));
  }

  for(const auto& agv_move : agv_moves) {
    if(const auto applied = ApplyToWorkingState(*agv_move, state.working_state); !applied) {
      return applied;
    }
    ctx->AddChainedEvent(agv_move);
    ctx->agv_evictions.insert(agv_move);
    for(const auto& earlier : earlier_tray_events) {
      ctx->event_dag.AddDependency(earlier, agv_move);
    }
  }

  move->SetDestination(plan.destination);

  TrayDagWriter writer {.services = services_, .logger = logger_, .ctx = *ctx, .state = state};
  const auto last_move_or =
      writer.EmitMoveChain(plan.tray_moves, job_index, agv_moves, ChainKind::PARKING_PLAN);
  if(!last_move_or.has_value()) {
    return stdx::Unexpected(last_move_or.error());
  }
  std::vector<ScheduleEventSPtr> predecessors = agv_moves;
  if(last_move_or.value()) {
    predecessors.push_back(last_move_or.value());
  }
  const auto root_tray_path_or =
      tray_assignment::PlanRootMove(services_, state.working_state, tray_id, plan.destination);
  if(!root_tray_path_or.has_value()) {
    return stdx::Unexpected(root_tray_path_or.error());
  }
  const auto& root_tray_path = root_tray_path_or.value();
  const RootOccupancy root_occupancy {
      .source = state.working_state.GetTray(tray_id).value().pose,
      .destination = root_tray_path.destination,
      .remaining_path = root_tray_path.steps,
      .collision_id = root_tray_path.tray.collision_id,
  };
  return writer.CommitRootMove(event, tray_id, root_occupancy, predecessors);
}

}  // namespace volley::scheduler
