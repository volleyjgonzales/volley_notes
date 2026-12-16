#include <gtest/gtest.h>

#include <common_ros/pose_utils.hpp>
#include <cstdint>
#include <interfaces/msg/agv_disabledness_changed.hpp>
#include <interfaces/msg/agv_lift_changed.hpp>
#include <interfaces/msg/guid.hpp>
#include <memory>
#include <planner_core/event_dag.hpp>
#include <planner_core/schedule_events.hpp>
#include <rclcpp/logger.hpp>
#include <rclcpp/time.hpp>
#include <stdx/expected.hpp>
#include <string>
#include <string_view>
#include <utility>
#include <variant>

#include "scheduler/move_events.hpp"
#include "scheduler/plan_context.hpp"
#include "scheduler/task_planning/agv_assignment/agv_assignment.hpp"
#include "scheduler/test/initial_states.hpp"
#include "scheduler/test/task_planning/agv_assignment.hpp"
#include "scheduler/test/task_planning/garage.hpp"

namespace volley::scheduler::test {
namespace {

namespace agv_assignment = task_planning::agv_assignment;

constexpr uint16_t kAgv1 = 1;
constexpr uint16_t kAgv2 = 2;
constexpr uint16_t kAgv8 = 8;
constexpr uint16_t kTray1 = 1;
constexpr uint16_t kTray2 = 2;

const Garage& GetSunriseGarage() {
  static const Garage kGarage(initial_states::Load("275_sunrise_b/disabled_agv_in_bay").layout_path);
  return kGarage;
}

[[nodiscard]] PlanContext LoadContext(std::string_view state_name) {
  return {
      interfaces::msg::Guid {}, initial_states::Load(state_name).state, rclcpp::Time {0, 0, RCL_ROS_TIME}};
}

[[nodiscard]] stdx::Expected<agv_assignment::AssignedPlan> Assign(const PlanContext& ctx) {
  return agv_assignment::AssignAgvs(
      GetSunriseGarage().GetServices(), agv_assignment::MakeInput(ctx), rclcpp::get_logger("scheduler"));
}

[[nodiscard]] std::shared_ptr<TrayMove> AddTray1MoveToP2067(PlanContext& ctx) {
  const auto tray_move = MakeTrayMove(0, kTray1, ConstructGaragePose(2067, 90));
  ctx.event_dag.AddEvent(tray_move);
  ctx.first_event_by_tray[kTray1] = tray_move;
  return tray_move;
}

}  // namespace

TEST(AgvAssignmentPlan, AddsApproachLiftAndLower) {
  auto ctx = LoadContext("275_sunrise_b/disabled_agv_in_bay");
  const auto tray_move = MakeTrayMove(0, kTray1, ConstructGaragePose(2067, 90));
  ctx.event_dag.AddEvent(tray_move);

  const auto plan = Assign(ctx);

  ASSERT_TRUE(plan.has_value()) << plan.error();
  const auto& event_dag = plan.value().event_dag;
  ASSERT_EQ(event_dag.NumVertices(), 4u);
  const auto assigned_move = std::dynamic_pointer_cast<TrayMove>(event_dag.GetEvent(0));
  const auto approach = std::dynamic_pointer_cast<AgvMove>(event_dag.GetEvent(1));
  const auto raise = std::dynamic_pointer_cast<AgvMove>(event_dag.GetEvent(2));
  const auto lower = std::dynamic_pointer_cast<AgvMove>(event_dag.GetEvent(3));
  ASSERT_NE(assigned_move, nullptr);
  ASSERT_NE(approach, nullptr);
  ASSERT_NE(raise, nullptr);
  ASSERT_NE(lower, nullptr);

  ASSERT_TRUE(assigned_move->GetAgvId().has_value());
  EXPECT_EQ(assigned_move->GetAgvId().value(), kAgv1);
  EXPECT_EQ(approach->GetAgvId(), kAgv1);
  EXPECT_EQ(approach->GetSource(), ConstructGaragePose(2066, 90));
  EXPECT_EQ(approach->GetDestination(), ConstructGaragePose(2069, 90));
  const auto* raise_change = std::get_if<interfaces::msg::AgvLiftChanged>(&raise->GetStateChange());
  const auto* lower_change = std::get_if<interfaces::msg::AgvLiftChanged>(&lower->GetStateChange());
  ASSERT_NE(raise_change, nullptr);
  ASSERT_NE(lower_change, nullptr);
  EXPECT_EQ(raise_change->agv_id, kAgv1);
  EXPECT_TRUE(raise_change->raised);
  EXPECT_EQ(lower_change->agv_id, kAgv1);
  EXPECT_FALSE(lower_change->raised);

  EXPECT_TRUE(event_dag.HasDependency(approach, raise));
  EXPECT_TRUE(event_dag.HasDependency(raise, assigned_move));
  EXPECT_TRUE(event_dag.HasDependency(assigned_move, lower));
  EXPECT_EQ(event_dag.NumEdges(), 3u);
}

TEST(AgvAssignmentPlan, LeavesInputUntouchedOnSuccess) {
  auto ctx = LoadContext("275_sunrise_b/disabled_agv_in_bay");
  const auto tray_move = AddTray1MoveToP2067(ctx);
  const auto dag_before = SnapshotEventDag(ctx.event_dag);
  const auto first_event_by_tray_before = ctx.first_event_by_tray;
  const auto agv_evictions_before = ctx.agv_evictions;

  const auto plan = Assign(ctx);

  ASSERT_TRUE(plan.has_value()) << plan.error();
  EXPECT_TRUE(SnapshotEventDag(ctx.event_dag) == dag_before);
  EXPECT_EQ(ctx.first_event_by_tray, first_event_by_tray_before);
  EXPECT_EQ(ctx.agv_evictions, agv_evictions_before);
  EXPECT_FALSE(tray_move->GetAgvId().has_value());
}

TEST(AgvAssignmentPlan, LeavesInputUntouchedOnFailure) {
  auto ctx = LoadContext("275_sunrise_b/disabled_agv_on_w2069");
  const auto tray_move = AddTray1MoveToP2067(ctx);
  const auto dag_before = SnapshotEventDag(ctx.event_dag);
  const auto first_event_by_tray_before = ctx.first_event_by_tray;
  const auto agv_evictions_before = ctx.agv_evictions;

  const auto plan = Assign(ctx);

  ASSERT_FALSE(plan.has_value());
  EXPECT_TRUE(SnapshotEventDag(ctx.event_dag) == dag_before);
  EXPECT_EQ(ctx.first_event_by_tray, first_event_by_tray_before);
  EXPECT_EQ(ctx.agv_evictions, agv_evictions_before);
  EXPECT_FALSE(tray_move->GetAgvId().has_value());
}

TEST(AgvAssignmentPlan, CopiesFirstTrayEvents) {
  auto ctx = LoadContext("275_sunrise_b/disabled_agv_in_bay");
  const auto tray_move = AddTray1MoveToP2067(ctx);

  const auto plan = Assign(ctx);

  ASSERT_TRUE(plan.has_value()) << plan.error();
  const auto& first_event_by_tray = plan.value().first_event_by_tray;
  ASSERT_EQ(first_event_by_tray.size(), 1u);
  ASSERT_TRUE(first_event_by_tray.contains(kTray1));
  const auto first_move = std::dynamic_pointer_cast<TrayMove>(first_event_by_tray.at(kTray1));
  ASSERT_NE(first_move, nullptr);
  EXPECT_NE(first_move, tray_move);
  EXPECT_TRUE(plan.value().event_dag.Has(first_move));
  EXPECT_FALSE(plan.value().event_dag.Has(tray_move));
  ASSERT_TRUE(first_move->GetAgvId().has_value());
  EXPECT_EQ(first_move->GetAgvId().value(), kAgv1);
}

TEST(AgvAssignmentPlan, RebindsLastEventOnStore) {
  auto ctx = LoadContext("275_sunrise_b/disabled_agv_in_bay");
  const auto tray_move = MakeTrayMove(0, kTray1, ConstructGaragePose(2067, 90));
  ctx.AddChainedEvent(tray_move);

  auto plan_or = Assign(ctx);
  ASSERT_TRUE(plan_or.has_value()) << plan_or.error();
  const auto assigned_move = plan_or.value().event_dag.GetEvent(0);
  ASSERT_NE(assigned_move, tray_move);
  agv_assignment::StoreAssignedPlan(std::move(plan_or).value(), ctx);

  const auto next_move = MakeTrayMove(1, kTray1, ConstructGaragePose(2075, 90));
  ctx.AddChainedEvent(next_move);
  EXPECT_TRUE(ctx.event_dag.HasDependency(assigned_move, next_move));
}

TEST(AgvAssignmentPlan, RejectsMissingTrayDestination) {
  auto ctx = LoadContext("275_sunrise_b/disabled_agv_in_bay");
  const auto tray_move = std::make_shared<TrayMove>(0);
  tray_move->SetTrayId(kTray1);
  ctx.event_dag.AddEvent(tray_move);

  const auto plan_or = Assign(ctx);

  ASSERT_FALSE(plan_or.has_value());
  EXPECT_EQ(plan_or.error(), "Failed to assign AGVs: tray move has no destination");
}

TEST(AgvAssignmentPlan, CopiesEvictions) {
  auto ctx = LoadContext("275_sunrise_b/disabled_agv_in_bay");
  const auto eviction =
      MakeAgvPoseMove(0, kAgv1, ConstructGaragePose(2066, 90), ConstructGaragePose(2067, 90));
  ctx.event_dag.AddEvent(eviction);
  ctx.agv_evictions.insert(eviction);

  const auto plan = Assign(ctx);

  ASSERT_TRUE(plan.has_value()) << plan.error();
  const auto& agv_evictions = plan.value().agv_evictions;
  ASSERT_EQ(agv_evictions.size(), 1u);
  const auto& plan_eviction = *agv_evictions.begin();
  EXPECT_NE(plan_eviction, eviction);
  EXPECT_TRUE(plan.value().event_dag.Has(plan_eviction));
  EXPECT_FALSE(plan.value().event_dag.Has(eviction));
  EXPECT_EQ(plan_eviction->ToString(), eviction->ToString());
}

TEST(AgvAssignmentPlan, FailsWhenAllUnassignable) {
  auto ctx = LoadContext("275_sunrise_b/two_agvs_empty_tray_at_8");
  ctx.event_dag.AddEvent(MakeTrayMove(0, kTray2, ConstructGaragePose(2117, 90)));
  ctx.unassignable_agvs = {kAgv1, kAgv2};

  const auto plan = Assign(ctx);

  ASSERT_FALSE(plan.has_value());
  EXPECT_NE(plan.error().find("No available AGVs"), std::string::npos) << plan.error();
  EXPECT_NE(plan.error().find("unassignable: a1, a2; disabled: none"), std::string::npos) << plan.error();
}

TEST(AgvAssignmentPlan, FailsArrivingOnIdleOccupant) {
  auto ctx = LoadContext("275_sunrise_b/free_agv_disabled_other_in_bay");
  interfaces::msg::AgvDisablednessChanged enabling;
  enabling.agv_id = kAgv8;
  enabling.disable = false;
  const auto enabled = ctx.initial_state.ApplyEvent(enabling);
  ASSERT_TRUE(enabled.has_value()) << enabled.error();
  const auto tray_move = MakeTrayMove(0, kTray1, ConstructGaragePose(2068, 0));
  ctx.event_dag.AddEvent(tray_move);

  const auto plan = Assign(ctx);

  ASSERT_FALSE(plan.has_value());
  EXPECT_NE(plan.error().find("a8 cannot arrive at node 2068: a1 is idle there with no scheduled departure"),
      std::string::npos)
      << plan.error();
  EXPECT_FALSE(tray_move->GetAgvId().has_value());
}

TEST(AgvAssignmentPlan, OrdersArrivalAfterPriorOccupantsDeparture) {
  auto ctx = LoadContext("275_sunrise_b/two_agvs_empty_tray_at_8");
  const auto departure =
      MakeAgvPoseMove(0, kAgv1, ConstructGaragePose(2102, 90), ConstructGaragePose(2101, 90));
  const auto later_move =
      MakeAgvPoseMove(0, kAgv1, ConstructGaragePose(2101, 90), ConstructGaragePose(2100, 90));
  const auto tray_move = MakeTrayMove(0, kTray2, ConstructGaragePose(2134, 90));
  const auto arrival =
      MakeAgvPoseMove(0, kAgv2, ConstructGaragePose(2134, 90), ConstructGaragePose(2102, 90));
  ctx.event_dag.AddEvent(departure);
  ctx.event_dag.AddEvent(later_move);
  ctx.event_dag.AddEvent(tray_move);
  ctx.event_dag.AddEvent(arrival);
  ctx.event_dag.AddDependency(departure, later_move);
  ctx.event_dag.AddDependency(tray_move, arrival);

  const auto plan = Assign(ctx);

  ASSERT_TRUE(plan.has_value()) << plan.error();
  const auto& event_dag = plan.value().event_dag;
  const auto assigned_move = std::dynamic_pointer_cast<TrayMove>(event_dag.GetEvent(2));
  ASSERT_NE(assigned_move, nullptr);
  ASSERT_TRUE(assigned_move->GetAgvId().has_value());
  EXPECT_EQ(assigned_move->GetAgvId().value(), kAgv2);
  EXPECT_TRUE(event_dag.HasDependency(departure, arrival));
  EXPECT_FALSE(event_dag.HasDependency(later_move, arrival));
}

TEST(AgvAssignmentPlan, PlansPickupPastTrayFetchedFromNodeItsAgvLeft) {
  auto ctx = LoadContext("275_sunrise_b/agv_under_tray_at_p2143_agv_at_w2126_tray_at_p2140");
  const auto eviction =
      MakeAgvPoseMove(0, kAgv1, ConstructGaragePose(2143, 90), ConstructGaragePose(2144, 90));
  const auto fetch_tray_left_behind = MakeTrayMove(0, kTray1, ConstructGaragePose(2128, 90));
  const auto fetch_tray_past_it = MakeTrayMove(0, kTray2, ConstructGaragePose(2139, 90));
  const auto approach =
      MakeAgvPoseMove(0, kAgv2, ConstructGaragePose(2126, 90), ConstructGaragePose(2128, 90));
  ctx.event_dag.AddEvent(eviction);
  ctx.event_dag.AddEvent(fetch_tray_left_behind);
  ctx.event_dag.AddEvent(fetch_tray_past_it);
  ctx.event_dag.AddEvent(approach);
  ctx.agv_evictions.insert(eviction);
  ctx.first_event_by_tray[kTray1] = fetch_tray_left_behind;
  ctx.first_event_by_tray[kTray2] = fetch_tray_past_it;

  const auto plan = Assign(ctx);

  ASSERT_TRUE(plan.has_value()) << plan.error();
  const auto& event_dag = plan.value().event_dag;
  const auto plan_fetch_tray_left_behind = std::dynamic_pointer_cast<TrayMove>(event_dag.GetEvent(1));
  const auto plan_fetch_tray_past_it = std::dynamic_pointer_cast<TrayMove>(event_dag.GetEvent(2));
  ASSERT_NE(plan_fetch_tray_left_behind, nullptr);
  ASSERT_NE(plan_fetch_tray_past_it, nullptr);
  ASSERT_TRUE(plan_fetch_tray_left_behind->GetAgvId().has_value());
  ASSERT_TRUE(plan_fetch_tray_past_it->GetAgvId().has_value());
  EXPECT_EQ(plan_fetch_tray_left_behind->GetAgvId().value(), kAgv2);
  EXPECT_EQ(plan_fetch_tray_past_it->GetAgvId().value(), kAgv1);
}

}  // namespace volley::scheduler::test
