#include <gtest/gtest.h>

#include <algorithm>
#include <cstddef>
#include <cstdint>
#include <interfaces/msg/action_node.hpp>
#include <interfaces/msg/bay_command.hpp>
#include <interfaces/msg/garage_pose.hpp>
#include <interfaces/msg/scheduler_job.hpp>
#include <iterator>
#include <map>
#include <optional>
#include <set>
#include <vector>

#include "scheduler/scheduler.hpp"
#include "scheduler/test/agv_commands.hpp"
#include "scheduler/test/scenarios/plan.hpp"

namespace volley::scheduler::test {

namespace {

struct InsertExpectation {
  uint32_t bay;
  uint32_t agv;
  int16_t lift_heading;
};

void ExpectInsert(const scenarios::Run& run, const InsertExpectation& expected) {
  EXPECT_TRUE(run.response.success) << run.response.message;
  EXPECT_EQ(run.response.id, run.request.id);

  for(const auto& job : run.response.scheduled_jobs) {
    ASSERT_EQ(job.job.state, interfaces::msg::SchedulerJob::STATE_EXECUTING) << run.response.message;
  }

  const auto& schedule = run.response.schedule.nodes;
  bool has_lift = false;
  bool has_lower = false;

  for(const auto& node : schedule) {
    bool is_agv_command = node.type == interfaces::msg::ActionNode::TYPE_AGV_COMMAND;
    bool is_bay_command = node.type == interfaces::msg::ActionNode::TYPE_BAY_COMMAND;
    EXPECT_TRUE(is_agv_command || is_bay_command);

    if(is_agv_command) {
      // The AGV nearest the bay does the job.
      EXPECT_EQ(node.agv_id, expected.agv);

      bool is_lower = IsAgvLiftLowered(node.agv_command);
      bool is_lift = IsAgvLiftRaised(node.agv_command);

      if(is_lift && !has_lower) {
        // The AGV lifts the tray in the bay, aligned with the tray.
        EXPECT_EQ(node.agv_command.dst.pose.node_id, expected.bay);
        EXPECT_EQ(node.agv_command.dst.pose.heading, expected.lift_heading);
      }

      if(has_lift && is_lower) {
        // The AGV lowers the tray somewhere outside the bay.
        EXPECT_NE(node.agv_command.dst.pose.node_id, expected.bay);
      }
      has_lower = has_lower || is_lower;
      has_lift = has_lift || is_lift;
    }
  }

  EXPECT_TRUE(has_lift);
  EXPECT_TRUE(has_lower);
}

[[nodiscard]] bool IsLoweredOn(const std::vector<interfaces::msg::ActionNode>& nodes, uint32_t node_id) {
  return std::ranges::any_of(nodes, [node_id](const interfaces::msg::ActionNode& node) {
    return node.type == interfaces::msg::ActionNode::TYPE_AGV_COMMAND && IsAgvLiftLowered(node.agv_command) &&
           node.agv_command.dst.pose.node_id == node_id;
  });
}

[[nodiscard]] bool IsLoadedDeparture(const interfaces::msg::AgvCommand& command) {
  return command.src.lift && command.src.pose.node_id != command.dst.pose.node_id;
}

struct StashExpectation {
  uint32_t carrier_agv;
  uint32_t bay;
  uint32_t stash_node;
};

void ExpectStashWithoutEviction(const scenarios::Run& run, const StashExpectation& expected) {
  ExpectInsert(run, {.bay = expected.bay, .agv = expected.carrier_agv, .lift_heading = 90});
  for(const auto& node : run.response.schedule.nodes) {
    if(node.type == interfaces::msg::ActionNode::TYPE_AGV_COMMAND && IsAgvLiftLowered(node.agv_command)) {
      EXPECT_EQ(node.agv_command.dst.pose.node_id, expected.stash_node)
          << "the car was not stashed on node " << expected.stash_node;
    }
  }
}

[[nodiscard]] bool IsDependentOn(
    const std::vector<interfaces::msg::ActionNode>& nodes, size_t node_index, size_t ancestor_index) {
  std::vector<size_t> pending {node_index};
  std::set<size_t> visited;
  while(!pending.empty()) {
    const auto index = pending.back();
    pending.pop_back();
    if(!visited.insert(index).second) {
      continue;
    }
    for(const auto parent : nodes.at(index).parents) {
      if(parent == ancestor_index) {
        return true;
      }
      pending.push_back(parent);
    }
  }
  return false;
}

struct EvictionExpectation {
  uint32_t carrier_agv;
  std::vector<uint32_t> evicted_agvs;
  uint32_t stall;
  std::set<uint32_t> chargers;
};

void ExpectEviction(const scenarios::Run& run, const EvictionExpectation& expected) {
  EXPECT_TRUE(run.response.success) << run.response.message;
  ASSERT_EQ(run.response.scheduled_jobs.size(), 1u);
  const auto& job = run.response.scheduled_jobs.front().job;
  ASSERT_EQ(job.state, interfaces::msg::SchedulerJob::STATE_EXECUTING) << run.response.message;

  const auto& nodes = run.response.schedule.nodes;
  std::map<uint32_t, size_t> last_node_by_evicted_agv;
  std::optional<size_t> loaded_departure_index_opt;
  for(size_t index = 0; index < nodes.size(); ++index) {
    const auto& node = nodes[index];
    if(node.type != interfaces::msg::ActionNode::TYPE_AGV_COMMAND) {
      continue;
    }
    if(std::ranges::find(expected.evicted_agvs, node.agv_id) != expected.evicted_agvs.end()) {
      EXPECT_EQ(node.job_id, job.guid)
          << "the eviction of AGV " << node.agv_id << " is not part of the insert";
      last_node_by_evicted_agv[node.agv_id] = index;
      continue;
    }
    EXPECT_EQ(node.agv_id, expected.carrier_agv);
    if(!loaded_departure_index_opt && IsLoadedDeparture(node.agv_command)) {
      loaded_departure_index_opt = index;
    }
  }
  EXPECT_TRUE(IsLoweredOn(nodes, expected.stall)) << "the car was not parked on node " << expected.stall;
  ASSERT_TRUE(loaded_departure_index_opt.has_value()) << "the carrier never left the bay with the tray";

  std::set<uint32_t> chargers_taken;
  for(const auto evicted_agv : expected.evicted_agvs) {
    const auto last_it = last_node_by_evicted_agv.find(evicted_agv);
    ASSERT_NE(last_it, last_node_by_evicted_agv.end()) << "AGV " << evicted_agv << " was not moved";
    const auto charger = nodes[last_it->second].agv_command.dst.pose.node_id;
    EXPECT_TRUE(expected.chargers.contains(charger)) << "AGV " << evicted_agv << " ended on node " << charger;
    EXPECT_TRUE(chargers_taken.insert(charger).second) << "two AGVs were sent to charger " << charger;
    EXPECT_TRUE(IsDependentOn(nodes, loaded_departure_index_opt.value(), last_it->second))
        << "the tray leaves the bay without waiting for AGV " << evicted_agv;
  }
}

}  // namespace

TEST(InsertJob, WithClearWaypoints) {
  const auto run = scenarios::Plan();
  EXPECT_TRUE(run.response.success) << run.response.message;
  EXPECT_EQ(run.response.id, run.request.id);

  for(const auto& job : run.response.scheduled_jobs) {
    ASSERT_EQ(job.job.state, interfaces::msg::SchedulerJob::STATE_EXECUTING);
  }

  const auto& schedule = run.response.schedule.nodes;
  bool has_lift = false;
  bool has_lower = false;
  for(const auto& node : schedule) {
    bool is_agv_command = node.type == interfaces::msg::ActionNode::TYPE_AGV_COMMAND;
    bool is_bay_command = node.type == interfaces::msg::ActionNode::TYPE_BAY_COMMAND;
    EXPECT_TRUE(is_agv_command || is_bay_command);
    if(is_agv_command) {
      has_lower = has_lower || IsAgvLiftLowered(node.agv_command);
      has_lift = has_lift || IsAgvLiftRaised(node.agv_command);
    }
  }
  EXPECT_TRUE(has_lift);
  EXPECT_TRUE(has_lower);
}

TEST(InsertJob, FromBay7TrayHeading90) {
  ExpectInsert(scenarios::Plan(), {.bay = 7, .agv = 7, .lift_heading = 90});
}

TEST(InsertJob, FromBay7TrayReversed) {
  ExpectInsert(scenarios::Plan(), {.bay = 7, .agv = 7, .lift_heading = 90});
}

TEST(InsertJob, FromBay21TrayHeading90) {
  ExpectInsert(scenarios::Plan(), {.bay = 21, .agv = 10, .lift_heading = 90});
}

TEST(InsertJob, FromBay21TrayReversed) {
  ExpectInsert(scenarios::Plan(), {.bay = 21, .agv = 10, .lift_heading = 90});
}

TEST(InsertJob, FromBay7StallFree) {
  const auto run = scenarios::Plan();
  ExpectInsert(run, {.bay = 7, .agv = 2, .lift_heading = 90});
  EXPECT_TRUE(IsLoweredOn(run.response.schedule.nodes, 15u))
      << "the car was not parked on P15, the only free stall";
}

bool IsLoadedAgvMove(const interfaces::msg::ActionNode& node) {
  return node.type == interfaces::msg::ActionNode::TYPE_AGV_COMMAND && node.agv_command.src.lift &&
         node.agv_command.dst.lift;
}

std::set<size_t> CollectAncestors(const std::vector<interfaces::msg::ActionNode>& nodes, size_t index) {
  std::set<size_t> ancestors;
  std::vector<size_t> to_visit = {index};
  while(!to_visit.empty()) {
    const auto visiting = to_visit.back();
    to_visit.pop_back();
    for(const auto parent : nodes[visiting].parents) {
      if(ancestors.insert(parent).second) {
        to_visit.push_back(parent);
      }
    }
  }
  return ancestors;
}

void ExpectBayRefilledAfterItsTrayLeaves(uint32_t bay_id) {
  const auto run = scenarios::Plan();
  EXPECT_TRUE(run.response.success) << run.response.message;
  ASSERT_EQ(2u, run.response.scheduled_jobs.size());
  for(const auto& scheduled_job : run.response.scheduled_jobs) {
    EXPECT_EQ(interfaces::msg::SchedulerJob::STATE_EXECUTING, scheduled_job.job.state)
        << scheduled_job.job.note;
  }
  const auto& nodes = run.response.schedule.nodes;
  const auto leaving = std::ranges::find_if(nodes,
      [&](const auto& node) { return IsLoadedAgvMove(node) && node.agv_command.src.pose.node_id == bay_id; });
  const auto entering = std::ranges::find_if(nodes,
      [&](const auto& node) { return IsLoadedAgvMove(node) && node.agv_command.dst.pose.node_id == bay_id; });
  ASSERT_NE(leaving, nodes.end());
  ASSERT_NE(entering, nodes.end());
  const auto entering_ancestors = CollectAncestors(nodes, std::distance(nodes.begin(), entering));
  EXPECT_TRUE(entering_ancestors.contains(std::distance(nodes.begin(), leaving)))
      << "the refill of the bay does not wait for its tray to leave";
}

TEST(InsertJob, AfterStartupWithOneAgvAndRebalance) {
  ExpectBayRefilledAfterItsTrayLeaves(7);
}

void ExpectJobsExecuting(const scenarios::Run& run) {
  EXPECT_TRUE(run.response.success) << run.response.message;
  for(const auto& scheduled_job : run.response.scheduled_jobs) {
    EXPECT_EQ(interfaces::msg::SchedulerJob::STATE_EXECUTING, scheduled_job.job.state)
        << scheduled_job.job.note;
  }
}

bool IsTransitionToInsert(const interfaces::msg::ActionNode& node, uint32_t bay_id) {
  return node.type == interfaces::msg::ActionNode::TYPE_BAY_COMMAND && node.bay_id == bay_id &&
         node.bay_command.command_type == interfaces::msg::BayCommand::COMMAND_TYPE_TRANSITION_TO_INSERT;
}

bool IsDeparture(const interfaces::msg::ActionNode& node, uint32_t node_id) {
  return node.type == interfaces::msg::ActionNode::TYPE_AGV_COMMAND &&
         node.agv_command.src.pose.node_id == node_id && node.agv_command.dst.pose.node_id != node_id;
}

void ExpectBayOpensAfterAgvLeaves(const std::vector<interfaces::msg::ActionNode>& nodes, uint32_t bay_id) {
  const auto opening =
      std::ranges::find_if(nodes, [&](const auto& node) { return IsTransitionToInsert(node, bay_id); });
  const auto departure =
      std::ranges::find_if(nodes, [&](const auto& node) { return IsDeparture(node, bay_id); });
  ASSERT_NE(opening, nodes.end());
  ASSERT_NE(departure, nodes.end()) << "no AGV drives out of bay " << bay_id;
  const auto opening_ancestors = CollectAncestors(nodes, std::distance(nodes.begin(), opening));
  EXPECT_TRUE(opening_ancestors.contains(std::distance(nodes.begin(), departure)))
      << "bay " << bay_id << " opens before its AGV leaves";
}

void ExpectAssignableAgvOutsideBays(const scenarios::Run& run) {
  const std::set<uint32_t> bay_ids = {7, 21, 148};
  std::map<uint16_t, uint32_t> final_node_by_agv;
  for(const auto& agv : run.request.base_state.agvs) {
    final_node_by_agv[agv.id] = agv.pose.node_id;
  }
  for(const auto& node : run.response.schedule.nodes) {
    if(node.type == interfaces::msg::ActionNode::TYPE_AGV_COMMAND) {
      final_node_by_agv[node.agv_id] = node.agv_command.dst.pose.node_id;
    }
  }
  const auto& unassignable_agvs = run.request.unassignable_agvs;
  const bool is_assignable_agv_outside_bays = std::ranges::any_of(final_node_by_agv, [&](const auto& entry) {
    const bool is_assignable = std::ranges::find(unassignable_agvs, entry.first) == unassignable_agvs.end();
    return is_assignable && !bay_ids.contains(entry.second);
  });
  EXPECT_TRUE(is_assignable_agv_outside_bays) << "no assignable AGV ends outside the bays that open";
}

TEST(InsertJob, AfterRebalanceOfFilledBaysWithAgvInBay) {
  const auto rebalance = scenarios::Plan("rebalance");
  ExpectJobsExecuting(rebalance);
  ExpectBayOpensAfterAgvLeaves(rebalance.response.schedule.nodes, 148);
  ExpectAssignableAgvOutsideBays(rebalance);
  ExpectJobsExecuting(scenarios::Plan("insert"));
}

TEST(InsertJob, AfterRebalanceWithUnassignableAgvCharging) {
  const auto rebalance = scenarios::Plan("rebalance");
  ExpectJobsExecuting(rebalance);
  ExpectAssignableAgvOutsideBays(rebalance);
  ExpectJobsExecuting(scenarios::Plan("insert"));
}

TEST(InsertJob, AfterInsertWithPatronInOtherBayAndOneAgv) {
  const auto run = scenarios::Plan();
  ExpectJobsExecuting(run);
  ExpectAssignableAgvOutsideBays(run);
}

struct RouteStashExpectation {
  uint32_t car_stall;
  uint32_t stash_node;
};

void ExpectCarParkedBeforeStashOnItsRoute(const scenarios::Run& run, const RouteStashExpectation& expected) {
  ExpectJobsExecuting(run);
  const auto& nodes = run.response.schedule.nodes;
  const auto is_lowered_at = [&nodes](size_t index, uint32_t node_id) {
    const auto& node = nodes.at(index);
    return node.type == interfaces::msg::ActionNode::TYPE_AGV_COMMAND && IsAgvLiftLowered(node.agv_command) &&
           node.agv_command.dst.pose.node_id == node_id;
  };
  std::optional<size_t> car_lowering;
  std::vector<size_t> stash_lowerings;
  for(size_t index = 0; index < nodes.size(); ++index) {
    if(is_lowered_at(index, expected.car_stall)) {
      car_lowering = index;
    }
    if(is_lowered_at(index, expected.stash_node)) {
      stash_lowerings.push_back(index);
    }
  }
  ASSERT_TRUE(car_lowering.has_value()) << "no tray is lowered on P" << expected.car_stall;
  ASSERT_FALSE(stash_lowerings.empty()) << "no tray is stashed on W" << expected.stash_node;
  for(const auto stash_lowering : stash_lowerings) {
    EXPECT_TRUE(IsDependentOn(nodes, stash_lowering, car_lowering.value()))
        << "a tray is stashed on W" << expected.stash_node << " before the car is parked on P"
        << expected.car_stall;
  }
}

TEST(InsertJob, CarParkedBeforeRebalanceStashesTrayOnItsRoute) {
  ExpectCarParkedBeforeStashOnItsRoute(scenarios::Plan(), {.car_stall = 13, .stash_node = 11});
}

TEST(InsertJob, CarParkedBeforeRebalanceStashesTwoTraysOnItsRoute) {
  ExpectCarParkedBeforeStashOnItsRoute(scenarios::Plan(), {.car_stall = 13, .stash_node = 11});
}

void ExpectCarParkedPastAgvLeavingC14(const scenarios::Run& run) {
  ExpectJobsExecuting(run);
  const auto& nodes = run.response.schedule.nodes;
  EXPECT_TRUE(IsLoweredOn(nodes, 15u) || IsLoweredOn(nodes, 17u)) << "the car was not parked on P15 or P17";
  const auto eviction = std::ranges::find_if(nodes, [](const interfaces::msg::ActionNode& node) {
    return node.type == interfaces::msg::ActionNode::TYPE_AGV_COMMAND && node.agv_id == 1 &&
           node.agv_command.src.pose.node_id == 14 && node.agv_command.dst.pose.node_id != 14;
  });
  const auto loaded_departure = std::ranges::find_if(nodes, [](const interfaces::msg::ActionNode& node) {
    return node.type == interfaces::msg::ActionNode::TYPE_AGV_COMMAND && node.agv_command.src.lift &&
           node.agv_command.src.pose.node_id == 21 && node.agv_command.dst.pose.node_id != 21;
  });
  ASSERT_NE(eviction, nodes.end()) << "a1 stays on C14, under P15, the only way into P17";
  ASSERT_NE(loaded_departure, nodes.end()) << "the car does not leave B21";
  EXPECT_TRUE(IsDependentOn(nodes, static_cast<size_t>(std::distance(nodes.begin(), loaded_departure)),
      static_cast<size_t>(std::distance(nodes.begin(), eviction))))
      << "the car leaves B21 before a1 leaves C14";
}

TEST(InsertJob, StallReachedPastAgvOnCharger) {
  ExpectCarParkedPastAgvLeavingC14(scenarios::Plan());
}

TEST(InsertJob, StallReachedPastAgvOnChargerAfterBlockingTrayMove) {
  const auto run = scenarios::Plan();
  ExpectCarParkedPastAgvLeavingC14(run);
  EXPECT_TRUE(IsLoweredOn(run.response.schedule.nodes, 19u)) << "t504 was not moved from W22 to P19";
}

TEST(InsertJob, StallBlockedByAgvOnCharger) {
  ExpectEviction(
      scenarios::Plan(), {.carrier_agv = 2, .evicted_agvs = {1}, .stall = 15, .chargers = {10, 14, 16}});
}

TEST(InsertJob, StallBlockedByAgvEvictedAwayFromRoute) {
  const auto run = scenarios::Plan();
  ExpectEviction(run, {.carrier_agv = 2, .evicted_agvs = {1}, .stall = 5, .chargers = {10, 14, 16}});
  for(const auto& node : run.response.schedule.nodes) {
    if(node.type == interfaces::msg::ActionNode::TYPE_AGV_COMMAND && node.agv_id == 1u) {
      EXPECT_NE(node.agv_command.dst.pose.node_id, 10u) << "AGV 1 was sent to C10, which closes W9";
    }
  }
}

TEST(InsertJob, StallBlockedByAgvNoFreeCharger) {
  ExpectStashWithoutEviction(scenarios::Plan(), {.carrier_agv = 2, .bay = 7, .stash_node = 31});
}

TEST(InsertJob, StallBlockedByAgvChargersUnreachable) {
  ExpectStashWithoutEviction(scenarios::Plan(), {.carrier_agv = 2, .bay = 7, .stash_node = 31});
}

TEST(InsertJob, StallBlockedByDisabledAgvOnCharger) {
  ExpectStashWithoutEviction(scenarios::Plan(), {.carrier_agv = 2, .bay = 7, .stash_node = 31});
}

TEST(InsertJob, StallBlockedByUnassignableAgvOnCharger) {
  ExpectEviction(
      scenarios::Plan(), {.carrier_agv = 2, .evicted_agvs = {1}, .stall = 15, .chargers = {10, 14, 16}});
}

TEST(InsertJob, StallBlockedByUnevictableAgvOnCharger) {
  ExpectStashWithoutEviction(scenarios::Plan(), {.carrier_agv = 2, .bay = 7, .stash_node = 31});
}

TEST(InsertJob, StallBlockedByUnassignableAgvNoFreeCharger) {
  ExpectStashWithoutEviction(scenarios::Plan(), {.carrier_agv = 2, .bay = 7, .stash_node = 31});
}

TEST(InsertJob, StallBlockedByLoadedAgvOnCharger) {
  ExpectStashWithoutEviction(scenarios::Plan(), {.carrier_agv = 2, .bay = 7, .stash_node = 31});
}

TEST(InsertJob, StallBlockedByAgvParkedThereByEarlierMoves) {
  const auto run = scenarios::Plan();
  EXPECT_TRUE(run.response.success) << run.response.message;
  ASSERT_EQ(run.response.scheduled_jobs.size(), 3u);
  for(const auto& job : run.response.scheduled_jobs) {
    EXPECT_EQ(job.job.state, interfaces::msg::SchedulerJob::STATE_EXECUTING) << job.job.note;
  }
  const auto& second_move = run.response.scheduled_jobs[1].job;
  const auto& insert = run.response.scheduled_jobs[2].job;
  ASSERT_EQ(insert.type, interfaces::msg::SchedulerJob::TYPE_INSERT);

  const auto& nodes = run.response.schedule.nodes;
  std::optional<size_t> requested_move_end_opt;
  std::optional<size_t> eviction_end_opt;
  std::optional<size_t> loaded_departure_opt;
  for(size_t index = 0; index < nodes.size(); ++index) {
    const auto& node = nodes[index];
    if(node.type != interfaces::msg::ActionNode::TYPE_AGV_COMMAND) {
      continue;
    }
    if(node.agv_id == 1u) {
      if(node.job_id == second_move.guid) {
        requested_move_end_opt = index;
      }
      else if(node.job_id == insert.guid) {
        eviction_end_opt = index;
      }
      continue;
    }
    EXPECT_EQ(node.agv_id, 2u);
    if(!loaded_departure_opt && IsLoadedDeparture(node.agv_command)) {
      loaded_departure_opt = index;
    }
  }
  ASSERT_TRUE(requested_move_end_opt.has_value()) << "AGV 1 was not sent to C14";
  ASSERT_TRUE(eviction_end_opt.has_value()) << "AGV 1 was not evicted";
  ASSERT_TRUE(loaded_departure_opt.has_value()) << "the carrier never left the bay with the tray";
  EXPECT_EQ(nodes[requested_move_end_opt.value()].agv_command.dst.pose.node_id, 14u);
  EXPECT_EQ(nodes[eviction_end_opt.value()].agv_command.dst.pose.node_id, 16u);
  EXPECT_TRUE(IsDependentOn(nodes, eviction_end_opt.value(), requested_move_end_opt.value()))
      << "the eviction does not wait for AGV 1's requested moves";
  EXPECT_TRUE(IsDependentOn(nodes, loaded_departure_opt.value(), eviction_end_opt.value()))
      << "the tray leaves the bay without waiting for the eviction";
  EXPECT_TRUE(IsLoweredOn(nodes, 15u)) << "the car was not parked on P15";
}

TEST(InsertJob, StallBlockedByAgvWithLaterMove) {
  const auto run = scenarios::Plan();
  EXPECT_TRUE(run.response.success) << run.response.message;
  ASSERT_EQ(run.response.scheduled_jobs.size(), 2u);
  const auto& insert = run.response.scheduled_jobs[0].job;
  const auto& requested_move = run.response.scheduled_jobs[1].job;
  EXPECT_EQ(insert.state, interfaces::msg::SchedulerJob::STATE_EXECUTING) << insert.note;
  EXPECT_EQ(requested_move.state, interfaces::msg::SchedulerJob::STATE_EXECUTING) << requested_move.note;
  EXPECT_EQ(requested_move.destination.node_id, 16u);
  EXPECT_EQ(requested_move.destination.heading, -90);

  std::optional<interfaces::msg::GaragePose> agv_1_end_opt;
  for(const auto& node : run.response.schedule.nodes) {
    if(node.type != interfaces::msg::ActionNode::TYPE_AGV_COMMAND) {
      continue;
    }
    if(node.agv_id == 1u) {
      EXPECT_EQ(node.job_id, requested_move.guid) << "the insert moved AGV 1";
      agv_1_end_opt = node.agv_command.dst.pose;
      continue;
    }
    EXPECT_EQ(node.agv_id, 2u);
  }
  ASSERT_TRUE(agv_1_end_opt.has_value()) << "AGV 1 did not move";
  EXPECT_EQ(agv_1_end_opt.value().node_id, 16u);
  EXPECT_TRUE(IsLoweredOn(run.response.schedule.nodes, 31u)) << "the car was not stashed on W31";
}

TEST(InsertJob, StallBlockedByAgvRouteClearedByEarlierTrayMove) {
  const auto run = scenarios::Plan();
  EXPECT_TRUE(run.response.success) << run.response.message;
  ASSERT_EQ(run.response.scheduled_jobs.size(), 2u);
  for(const auto& job : run.response.scheduled_jobs) {
    EXPECT_EQ(job.job.state, interfaces::msg::SchedulerJob::STATE_EXECUTING) << job.job.note;
  }
  const auto& tray_move = run.response.scheduled_jobs[0].job;
  const auto& insert = run.response.scheduled_jobs[1].job;

  const auto& nodes = run.response.schedule.nodes;
  std::optional<size_t> clearing_departure_opt;
  std::optional<size_t> eviction_start_opt;
  std::optional<size_t> eviction_end_opt;
  std::optional<size_t> loaded_departure_opt;
  for(size_t index = 0; index < nodes.size(); ++index) {
    const auto& node = nodes[index];
    if(node.type != interfaces::msg::ActionNode::TYPE_AGV_COMMAND) {
      continue;
    }
    const auto& command = node.agv_command;
    if(node.job_id == tray_move.guid && IsLoadedDeparture(command) && command.src.pose.node_id == 8u) {
      clearing_departure_opt = index;
    }
    else if(node.job_id == insert.guid && !loaded_departure_opt && IsLoadedDeparture(command)) {
      loaded_departure_opt = index;
    }
    else if(node.job_id == insert.guid && node.agv_id == 1u && !eviction_end_opt) {
      eviction_start_opt = eviction_start_opt.value_or(index);
      if(command.dst.pose.node_id == 10u) {
        eviction_end_opt = index;
      }
    }
  }
  ASSERT_TRUE(clearing_departure_opt.has_value()) << "tray 30 never left W8";
  ASSERT_TRUE(eviction_end_opt.has_value()) << "AGV 1 was not sent to C10";
  ASSERT_TRUE(loaded_departure_opt.has_value()) << "the carrier never left the bay with the tray";
  EXPECT_TRUE(IsDependentOn(nodes, eviction_start_opt.value(), clearing_departure_opt.value()))
      << "the eviction does not wait for tray 30 to leave W8";
  EXPECT_TRUE(IsDependentOn(nodes, loaded_departure_opt.value(), eviction_end_opt.value()))
      << "the tray leaves the bay without waiting for the eviction";
  EXPECT_TRUE(IsLoweredOn(nodes, 4u)) << "tray 30 was not moved to W4";
  EXPECT_TRUE(IsLoweredOn(nodes, 15u)) << "the car was not parked on P15";
}

TEST(InsertJob, EvictionAfterCarryingEarlierTray) {
  const auto run = scenarios::Plan();
  ASSERT_TRUE(run.response.success) << run.response.message;
  ASSERT_EQ(run.response.scheduled_jobs.size(), 2u);
  for(const auto& job : run.response.scheduled_jobs) {
    ASSERT_EQ(job.job.state, interfaces::msg::SchedulerJob::STATE_EXECUTING) << job.job.note;
  }
  const auto& tray_job = run.response.scheduled_jobs[0].job;
  const auto& insert = run.response.scheduled_jobs[1].job;
  const auto& nodes = run.response.schedule.nodes;
  std::optional<size_t> tray_lower_opt;
  std::optional<size_t> eviction_start_opt;
  std::optional<size_t> eviction_end_opt;
  for(size_t index = 0; index < nodes.size(); ++index) {
    const auto& node = nodes[index];
    if(node.type != interfaces::msg::ActionNode::TYPE_AGV_COMMAND || node.agv_id != 1u) {
      continue;
    }
    if(node.job_id == tray_job.guid && IsAgvLiftLowered(node.agv_command) &&
        node.agv_command.dst.pose.node_id == 4u) {
      tray_lower_opt = index;
    }
    else if(node.job_id == insert.guid && !eviction_end_opt) {
      eviction_start_opt = eviction_start_opt.value_or(index);
      if(node.agv_command.dst.pose.node_id == 10u) {
        eviction_end_opt = index;
      }
    }
  }
  ASSERT_TRUE(tray_lower_opt.has_value()) << "AGV 1 did not carry tray 30 to W4";
  ASSERT_TRUE(eviction_start_opt.has_value()) << "AGV 1 did not relocate after carrying tray 30";
  ASSERT_TRUE(eviction_end_opt.has_value()) << "AGV 1 was not sent to C10";
  EXPECT_EQ(nodes[*eviction_start_opt].agv_command.src.pose, nodes[*tray_lower_opt].agv_command.dst.pose);
  EXPECT_TRUE(IsDependentOn(nodes, *eviction_start_opt, *tray_lower_opt));
  EXPECT_TRUE(IsLoweredOn(nodes, 15u)) << "the car was not parked on P15";
}

TEST(InsertJob, Deterministic) {
  scenarios::ExpectDeterministic();
}

}  // namespace volley::scheduler::test
