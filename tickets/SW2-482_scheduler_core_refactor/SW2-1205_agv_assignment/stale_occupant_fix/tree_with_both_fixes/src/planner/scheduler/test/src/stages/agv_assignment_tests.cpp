#include <gtest/gtest.h>

#include <boost/range/iterator_range.hpp>
#include <interfaces/msg/agv_lift_changed.hpp>
#include <interfaces/msg/bay_command.hpp>
#include <interfaces/msg/bay_report.hpp>
#include <interfaces/msg/discrete_bay_state.hpp>
#include <interfaces/msg/garage_pose.hpp>
#include <interfaces/msg/guid.hpp>
#include <memory>
#include <rclcpp/time.hpp>
#include <string>

#include "scheduler/scheduler.hpp"
#include "scheduler/test/scenarios/shared_scheduler.hpp"
#include "scheduler/test/scenarios/stage.hpp"
#include "scheduler/test/task_planning/agv_assignment.hpp"

namespace volley::scheduler::test {

TEST(AgvAssignment, SkipsDisabledAgv) {
  const auto garage = scenarios::Stage("agv_assignment").initial;

  const auto scheduler = scenarios::SharedScheduler(garage.layout_path, SchedulerParams {});
  interfaces::msg::Guid request_id = MakeGuid(0, 0xDEADBEEF);
  const auto ctx = std::make_shared<PlanContext>(request_id, garage.state, scenarios::kNow);

  {
    const auto tray_move = std::make_shared<TrayMove>(0u);
    tray_move->SetTrayId(1);
    interfaces::msg::GaragePose end_pose;
    end_pose.node_id = 2067;
    end_pose.heading = 90;
    tray_move->SetDestination(end_pose);
    ctx->event_dag.AddEvent(tray_move);

    const auto dag_before_agv = scenarios::Dag(*ctx);
    const auto run = AssignAgvsAndStore(scheduler->GetServices(), *ctx);
    scenarios::ExpectStage("agv_assignment", dag_before_agv, *ctx);
    EXPECT_TRUE(run.result) << run.result.error();
    EXPECT_TRUE(run.PlanEvent(tray_move)->GetAgvId().has_value());
    EXPECT_EQ(run.PlanEvent(tray_move)->GetAgvId().value(), 1);
  }
}

TEST(AgvAssignment, SkipsUnassignableAgv) {
  const auto garage = scenarios::Stage("agv_assignment").initial;

  const auto scheduler = scenarios::SharedScheduler(garage.layout_path, SchedulerParams {});
  interfaces::msg::Guid request_id = MakeGuid(0, 0xDEADBEEF);

  auto make_ctx = [&]() {
    auto ctx = std::make_shared<PlanContext>(request_id, garage.state, scenarios::kNow);
    auto tray_move = std::make_shared<TrayMove>(0u);
    tray_move->SetTrayId(2);
    interfaces::msg::GaragePose end_pose;
    end_pose.node_id = 2117;
    end_pose.heading = 90;
    tray_move->SetDestination(end_pose);
    ctx->event_dag.AddEvent(tray_move);
    return std::make_pair(ctx, tray_move);
  };

  // Control: with nothing excluded, either AGV can take the move; note which one the stage picks.
  uint16_t picked_agv = 0;
  {
    auto [ctx, tray_move] = make_ctx();
    const auto run = AssignAgvsAndStore(scheduler->GetServices(), *ctx);
    ASSERT_TRUE(run.result) << run.result.error();
    ASSERT_TRUE(run.PlanEvent(tray_move)->GetAgvId().has_value());
    picked_agv = run.PlanEvent(tray_move)->GetAgvId().value();
  }
  const uint16_t other_agv = picked_agv == 1 ? 2 : 1;

  {
    auto [ctx, tray_move] = make_ctx();
    ctx->unassignable_agvs = {picked_agv};
    const auto dag_before_agv = scenarios::Dag(*ctx);
    const auto run = AssignAgvsAndStore(scheduler->GetServices(), *ctx);
    scenarios::ExpectStage("agv_assignment", dag_before_agv, *ctx);
    EXPECT_TRUE(run.result) << run.result.error();
    ASSERT_TRUE(run.PlanEvent(tray_move)->GetAgvId().has_value());
    EXPECT_EQ(run.PlanEvent(tray_move)->GetAgvId().value(), other_agv);
  }

  // With both AGVs unassignable there is no AGV left, and the failure names them
  {
    auto [ctx, tray_move] = make_ctx();
    ctx->unassignable_agvs = {1, 2};
    const auto run = AssignAgvsAndStore(scheduler->GetServices(), *ctx);
    ASSERT_FALSE(run.result);
    EXPECT_NE(run.result.error().find("unassignable: a1, a2; disabled: none"), std::string::npos)
        << run.result.error();
    EXPECT_FALSE(run.PlanEvent(tray_move)->GetAgvId().has_value());
  }
}

TEST(AgvAssignment, FailsWhenDisabledAgvBlocksPath) {
  const auto garage = scenarios::Stage("agv_assignment").initial;

  const auto scheduler = scenarios::SharedScheduler(garage.layout_path, SchedulerParams {});
  interfaces::msg::Guid request_id = MakeGuid(0, 0xDEADBEEF);
  const auto ctx = std::make_shared<PlanContext>(request_id, garage.state, scenarios::kNow);

  {
    const auto tray_move = std::make_shared<TrayMove>(0u);
    tray_move->SetTrayId(1);
    interfaces::msg::GaragePose end_pose;
    end_pose.node_id = 2067;
    end_pose.heading = 90;
    tray_move->SetDestination(end_pose);
    ctx->event_dag.AddEvent(tray_move);

    const auto dag_before_agv = scenarios::Dag(*ctx);
    const auto run = AssignAgvsAndStore(scheduler->GetServices(), *ctx);
    scenarios::ExpectStage("agv_assignment", dag_before_agv, *ctx);
    EXPECT_FALSE(run.result);
    EXPECT_FALSE(run.PlanEvent(tray_move)->GetAgvId().has_value());
  }
}

TEST(AgvAssignment, ChainsThreeMovesAcrossTwoAgvs) {
  const auto garage = scenarios::Stage("agv_assignment").initial;

  const auto scheduler = scenarios::SharedScheduler(garage.layout_path, SchedulerParams {});
  interfaces::msg::Guid request_id = MakeGuid(0, 0xDEADBEEF);
  const auto ctx = std::make_shared<PlanContext>(request_id, garage.state, scenarios::kNow);

  const auto tray_move_1 = std::make_shared<TrayMove>(0u);
  tray_move_1->SetTrayId(2);
  interfaces::msg::GaragePose end_pose;
  end_pose.node_id = 2064;
  end_pose.heading = 90;
  tray_move_1->SetDestination(end_pose);
  ctx->event_dag.AddEvent(tray_move_1);

  const auto tray_move_2 = std::make_shared<TrayMove>(1u);
  tray_move_2->SetTrayId(1);
  end_pose.node_id = 2067;
  end_pose.heading = 90;
  tray_move_2->SetDestination(end_pose);
  ctx->event_dag.AddEvent(tray_move_2);
  ctx->event_dag.AddDependency(tray_move_1, tray_move_2);

  const auto tray_move_3 = std::make_shared<TrayMove>(2u);
  tray_move_3->SetTrayId(2);
  end_pose.node_id = 2068;
  end_pose.heading = 0;
  tray_move_3->SetDestination(end_pose);
  ctx->event_dag.AddEvent(tray_move_3);
  ctx->event_dag.AddDependency(tray_move_2, tray_move_3);

  const auto dag_before_agv = scenarios::Dag(*ctx);
  const auto run = AssignAgvsAndStore(scheduler->GetServices(), *ctx);
  scenarios::ExpectStage("agv_assignment", dag_before_agv, *ctx);
  EXPECT_TRUE(run.result) << run.result.error();

  EXPECT_TRUE(run.PlanEvent(tray_move_1)->GetAgvId().has_value());
  EXPECT_TRUE(run.PlanEvent(tray_move_2)->GetAgvId().has_value());
  EXPECT_TRUE(run.PlanEvent(tray_move_3)->GetAgvId().has_value());

  EXPECT_EQ(run.PlanEvent(tray_move_1)->GetAgvId().value(), 1);
  EXPECT_EQ(run.PlanEvent(tray_move_2)->GetAgvId().value(), 1);
  EXPECT_EQ(run.PlanEvent(tray_move_3)->GetAgvId().value(), 8);

  // The transitive reduction at the end of AssignAgvs drops the edge between AGV 1's two moves, which
  // its chain already orders; AGV 8 only waits for AGV 1 to leave W2064, so the input edge into its move
  // stays (the apply loop below checks the order).
  EXPECT_FALSE(ctx->event_dag.HasDependency(run.PlanEvent(tray_move_1), run.PlanEvent(tray_move_2)));
  EXPECT_TRUE(ctx->event_dag.HasDependency(run.PlanEvent(tray_move_2), run.PlanEvent(tray_move_3)));

  // Apply the events and check where everything ends up.
  const auto new_total_ordering_or = ctx->event_dag.GetTopologicalOrdering();
  ASSERT_TRUE(new_total_ordering_or.has_value());
  for(const auto& event_vert : new_total_ordering_or.value()) {
    const auto event = ctx->event_dag.GetEvent(event_vert);
    EXPECT_TRUE(event->ApplyTo(ctx->initial_state).has_value());
  }
  const auto tray_1 = ctx->initial_state.GetTray(1);
  const auto tray_2 = ctx->initial_state.GetTray(2);
  ASSERT_TRUE(tray_1.has_value() && tray_2.has_value());
  EXPECT_EQ(tray_move_2->GetDestination(), tray_1->pose);
  EXPECT_EQ(tray_move_3->GetDestination(), tray_2->pose);
}

TEST(AgvAssignment, FailsWithNoAvailableAgv) {
  const auto garage = scenarios::Stage("agv_assignment").initial;

  const auto scheduler = scenarios::SharedScheduler(garage.layout_path, SchedulerParams {});
  interfaces::msg::Guid request_id = MakeGuid(0, 0xDEADBEEF);
  const auto ctx = std::make_shared<PlanContext>(request_id, garage.state, scenarios::kNow);

  const auto tray_move_1 = std::make_shared<TrayMove>(0u);
  tray_move_1->SetTrayId(1);
  interfaces::msg::GaragePose end_pose;
  end_pose.node_id = 2077;
  end_pose.heading = 0;
  tray_move_1->SetDestination(end_pose);
  ctx->event_dag.AddEvent(tray_move_1);

  const auto tray_move_2 = std::make_shared<TrayMove>(1u);
  tray_move_2->SetTrayId(2);
  end_pose.node_id = 2067;
  end_pose.heading = 90;
  tray_move_2->SetDestination(end_pose);
  ctx->event_dag.AddEvent(tray_move_2);

  const auto dag_before_agv = scenarios::Dag(*ctx);
  const auto run = AssignAgvsAndStore(scheduler->GetServices(), *ctx);
  scenarios::ExpectStage("agv_assignment", dag_before_agv, *ctx);
  EXPECT_FALSE(run.result);

  EXPECT_FALSE(run.PlanEvent(tray_move_1)->GetAgvId().has_value());
  EXPECT_FALSE(run.PlanEvent(tray_move_2)->GetAgvId().has_value());
  EXPECT_FALSE(ctx->event_dag.HasDependency(run.PlanEvent(tray_move_1), run.PlanEvent(tray_move_2)));
  EXPECT_EQ(ctx->event_dag.NumVertices(), 2);
}

TEST(AgvAssignment, FailsWhenBayTransitionTrapsAgv) {
  const auto garage = scenarios::Stage("agv_assignment").initial;

  const auto scheduler = scenarios::SharedScheduler(garage.layout_path, SchedulerParams {});
  interfaces::msg::Guid request_id = MakeGuid(0, 0xDEADBEEF);
  const auto ctx = std::make_shared<PlanContext>(request_id, garage.state, scenarios::kNow);

  interfaces::msg::DiscreteBayState bay {};
  bay.id = 2068u;
  bay.state = 2;
  interfaces::msg::BayCommand cmd {};
  cmd.command_type = 1;  // Transition to insert
  const auto bay_transition = std::make_shared<BayTransition>(0u, bay, cmd);
  ctx->event_dag.AddEvent(bay_transition);

  const auto tray_move_1 = std::make_shared<TrayMove>(0u);
  tray_move_1->SetTrayId(1);
  interfaces::msg::GaragePose end_pose;
  end_pose.node_id = 2064;
  end_pose.heading = 90;
  tray_move_1->SetDestination(end_pose);
  ctx->event_dag.AddEvent(tray_move_1);
  ctx->event_dag.AddDependency(bay_transition, tray_move_1);

  const auto dag_before_agv = scenarios::Dag(*ctx);
  const auto run = AssignAgvsAndStore(scheduler->GetServices(), *ctx);
  scenarios::ExpectStage("agv_assignment", dag_before_agv, *ctx);
  EXPECT_FALSE(run.result);

  EXPECT_FALSE(run.PlanEvent(tray_move_1)->GetAgvId().has_value());
  EXPECT_TRUE(ctx->event_dag.HasDependency(run.PlanEvent(bay_transition), run.PlanEvent(tray_move_1)));
  EXPECT_EQ(ctx->event_dag.NumVertices(), 2);
}

TEST(AgvAssignment, UsesAgvFreedByBayTransition) {
  const auto garage = scenarios::Stage("agv_assignment").initial;

  const auto scheduler = scenarios::SharedScheduler(garage.layout_path, SchedulerParams {});
  interfaces::msg::Guid request_id = MakeGuid(0, 0xDEADBEEF);
  const auto ctx = std::make_shared<PlanContext>(request_id, garage.state, scenarios::kNow);

  interfaces::msg::DiscreteBayState bay {};
  bay.id = 2068u;
  bay.state = 3;
  interfaces::msg::BayCommand cmd {};
  cmd.command_type = 3;  // Transition to retrieve
  const auto bay_transition = std::make_shared<BayTransition>(0u, bay, cmd);
  ctx->event_dag.AddEvent(bay_transition);

  const auto tray_move_1 = std::make_shared<TrayMove>(0u);
  tray_move_1->SetTrayId(1);
  interfaces::msg::GaragePose end_pose;
  end_pose.node_id = 2064;
  end_pose.heading = 90;
  tray_move_1->SetDestination(end_pose);
  ctx->event_dag.AddEvent(tray_move_1);
  ctx->event_dag.AddDependency(bay_transition, tray_move_1);

  const auto dag_before_agv = scenarios::Dag(*ctx);
  const auto run = AssignAgvsAndStore(scheduler->GetServices(), *ctx);
  scenarios::ExpectStage("agv_assignment", dag_before_agv, *ctx);
  EXPECT_TRUE(run.result) << run.result.error();

  EXPECT_TRUE(run.PlanEvent(tray_move_1)->GetAgvId().has_value());
  EXPECT_EQ(run.PlanEvent(tray_move_1)->GetAgvId().value(), 1);
  EXPECT_TRUE(ctx->event_dag.HasDependency(run.PlanEvent(bay_transition), run.PlanEvent(tray_move_1)));

  // Apply the events and check where everything ends up.
  const auto new_total_ordering_or = ctx->event_dag.GetTopologicalOrdering();
  ASSERT_TRUE(new_total_ordering_or.has_value());
  for(const auto& event_vert : new_total_ordering_or.value()) {
    const auto event = ctx->event_dag.GetEvent(event_vert);
    EXPECT_TRUE(event->ApplyTo(ctx->initial_state).has_value());
  }
  const auto tray_1 = ctx->initial_state.GetTray(1);
  ASSERT_TRUE(tray_1.has_value());
  EXPECT_EQ(tray_move_1->GetDestination(), tray_1->pose);
}

TEST(AgvAssignment, OrdersLiftsAroundBayTransitions) {
  const auto garage = scenarios::Stage("agv_assignment").initial;

  SchedulerParams params {.target_insert_ready_bay_fraction = 0.5};
  const auto scheduler = scenarios::SharedScheduler(garage.layout_path, params);
  interfaces::msg::Guid request_id = MakeGuid(0, 0xDEADBEEF);
  const auto ctx = std::make_shared<PlanContext>(request_id, garage.state, scenarios::kNow);
  const auto tray_move1 = std::make_shared<TrayMove>(0u);
  tray_move1->SetTrayId(1);
  tray_move1->SetDestination(ConstructGaragePose(2068, 0));
  ctx->event_dag.AddEvent(tray_move1);
  interfaces::msg::DiscreteBayState src_bay_state;
  src_bay_state.id = 2068;
  src_bay_state.state = 2;  // Ready to Retrieve
  interfaces::msg::BayCommand cmd {};
  cmd.command_type = 2;  // processing retrieve
  const auto bay_transition = std::make_shared<BayTransition>(1u, src_bay_state, cmd);
  ctx->event_dag.AddEvent(bay_transition);
  ctx->event_dag.AddDependency(tray_move1, bay_transition);

  // Transition the bay back to ready to retrieve
  cmd.command_type = 3;     // transition to retrieve
  src_bay_state.state = 3;  // Ready For Insert
  const auto bay_transition2 = std::make_shared<BayTransition>(2u, src_bay_state, cmd);

  ctx->event_dag.AddEvent(bay_transition2);
  ctx->event_dag.AddDependency(bay_transition, bay_transition2);

  const auto tray_move2 = std::make_shared<TrayMove>(2u);
  tray_move2->SetTrayId(1);
  tray_move2->SetDestination(ConstructGaragePose(2066, 90));
  ctx->event_dag.AddEvent(tray_move2);
  ctx->event_dag.AddDependency(bay_transition2, tray_move2);

  const auto dag_before_agv = scenarios::Dag(*ctx);
  const auto run = AssignAgvsAndStore(scheduler->GetServices(), *ctx);
  scenarios::ExpectStage("agv_assignment", dag_before_agv, *ctx);
  EXPECT_TRUE(run.result) << run.result.error();
  // Verify the dependencies between the AGV lift and the bay transition
  const auto topo_ordering = ctx->event_dag.GetTopologicalOrdering();
  ASSERT_TRUE(topo_ordering.has_value());
  // The lift that starts the second move must follow the bay transition.
  bool is_agv_move_lift_found = false;
  for(const auto& event_vert : topo_ordering.value()) {
    const auto event = ctx->event_dag.GetEvent(event_vert);
    if(event->GetType() == ScheduleEventType::BAY_TRANSITION) {
      for(const auto& out_event : ctx->event_dag.GetChildren(event_vert)) {
        if(out_event->GetType() == ScheduleEventType::AGV_MOVE) {
          const auto agv_move = dynamic_cast<AgvMove*>(out_event.get());
          ASSERT_NE(agv_move, nullptr);
          const auto* lift = std::get_if<interfaces::msg::AgvLiftChanged>(&agv_move->GetStateChange());
          if(lift != nullptr && lift->raised) {
            is_agv_move_lift_found = true;
          }
        }
      }
    }
  }
  ASSERT_TRUE(is_agv_move_lift_found)
      << "Bay transition event does not have the AGV move (lift) as an out edge";
}

TEST(AgvAssignment, HeldBayTransitionDoesNotWaitOnItself) {
  const auto garage = scenarios::Stage("agv_assignment").initial;
  const auto scheduler = scenarios::SharedScheduler(garage.layout_path, SchedulerParams {});
  const auto ctx = std::make_shared<PlanContext>(MakeGuid(0, 0xDEADBEEF), garage.state, scenarios::kNow);

  interfaces::msg::DiscreteBayState b7;
  b7.id = 7;
  b7.state = interfaces::msg::BayReport::STATE_READY_TO_RETRIEVE;
  interfaces::msg::BayCommand to_insert {};
  to_insert.command_type = interfaces::msg::BayCommand::COMMAND_TYPE_TRANSITION_TO_INSERT;
  const auto b7_opens = std::make_shared<BayTransition>(0u, b7, to_insert);
  ctx->event_dag.AddEvent(b7_opens);

  const auto w8_tray_leaves = std::make_shared<TrayMove>(0u);
  w8_tray_leaves->SetTrayId(8);
  w8_tray_leaves->SetDestination(ConstructGaragePose(2, 90));
  ctx->event_dag.AddEvent(w8_tray_leaves);
  ctx->event_dag.AddDependency(b7_opens, w8_tray_leaves);
  ctx->first_event_by_tray[8] = w8_tray_leaves;

  const auto b21_fill = std::make_shared<TrayMove>(0u);
  b21_fill->SetTrayId(23);
  b21_fill->SetDestination(ConstructGaragePose(21, 90));
  ctx->event_dag.AddEvent(b21_fill);

  const auto dag_before_agv = scenarios::Dag(*ctx);
  const auto run = AssignAgvsAndStore(scheduler->GetServices(), *ctx);
  scenarios::ExpectStage("agv_assignment", dag_before_agv, *ctx);
  ASSERT_TRUE(run.result) << run.result.error();
  EXPECT_TRUE(ctx->event_dag.GetTopologicalOrdering().has_value());
  ASSERT_TRUE(run.PlanEvent(b21_fill)->GetAgvId().has_value());
  EXPECT_EQ(run.PlanEvent(b21_fill)->GetAgvId().value(), 1);
  ASSERT_TRUE(run.PlanEvent(w8_tray_leaves)->GetAgvId().has_value());
  EXPECT_EQ(run.PlanEvent(w8_tray_leaves)->GetAgvId().value(), 1);
}

}  // namespace volley::scheduler::test
