**Keep the two decision seams now. Add a stage callable when the first alternate orchestrator lands.** PR 1 already defines the stage contract. PR 2 proves that scheduler-level substitution is useful and that returned plans need validation. Its virtual classes, factories, and ROS parameters buy little while `default` is the only selectable implementation.

### What would actually be reused?

I counted nonblank, non-comment lines in the spans below, excluding includes and namespace scaffolding. The strategy ranges include traversal, policy, and round-specific bookkeeping. The remaining lines cover state, event materialization, DAG dependencies, validation, and adapters. Mixed blocks are classified by their main purpose.

| Worktree file and counted span | Strategy | Mechanics | Strategy lines |
|---|---:|---:|---|
| [tray_assignment.cpp](/tmp/claude-1000/-home-jon-gonzales-volley/08e6f031-0105-481e-907f-77c5b893ba7f/scratchpad/wt_refactor/src/planner/scheduler/src/task_planning/tray_assignment/tray_assignment.cpp:50), 50–612 | 151 | 367 | 55, 120–184, 483–493, 495–577 |
| [agv_assignment.cpp](/tmp/claude-1000/-home-jon-gonzales-volley/08e6f031-0105-481e-907f-77c5b893ba7f/scratchpad/wt_refactor/src/planner/scheduler/src/task_planning/agv_assignment/agv_assignment.cpp:48), 48–704 | 294 | 299 | 87–104, 133–158, 165–168, 189–280, 312–359, 515–618, 653–676 |
| [matching.cpp](/tmp/claude-1000/-home-jon-gonzales-volley/08e6f031-0105-481e-907f-77c5b893ba7f/scratchpad/wt_refactor/src/planner/scheduler/src/task_planning/agv_assignment/matching.cpp:34), 34–192 | 126 | 19 | 34–118, 145–192 |
| [move_ordering.cpp](/tmp/claude-1000/-home-jon-gonzales-volley/08e6f031-0105-481e-907f-77c5b893ba7f/scratchpad/wt_refactor/src/planner/scheduler/src/task_planning/agv_assignment/move_ordering.cpp:32), 32–310 | 120 | 126 | 32–153, 265–280 |

Mechanics account for **71% of tray and 45% of AGV**. Even counting all matching and ordering-repair strategy lines as mechanics raises AGV to **70%**. The 80% duplication claim is unsupported. Some mechanics are coupled to today’s traversal. Backtracking needs reversible state, while a global AGV planner can emit dependencies directly and bypass the repair loop.

### Where the stage contract fits

| Alternate orchestration | Is the PR 1 signature sufficient? |
|---|---|
| Tray batch allocation across ready jobs, or backtracking over parking, empty trays, and event order | Yes, for choices still open in the input DAG. A candidate search can return one complete plan. |
| AGV global allocation and vehicle sequencing over the DAG, or windowed lookahead and commitment | Yes, when the implementation returns a complete plan. The residual matcher sees only the current ready set. |
| Rolling horizon across scheduler calls, for either stage | Needs a pipeline contract for committed prefixes, deferred jobs, and replanning state. |
| Joint tray+AGV planning | Needs a seam above both stages. AGV feasibility must be able to revise tray choices. |
| External optimiser | A synchronous adapter returning a complete stage plan fits. Asynchronous solves or partial results need a lifecycle contract. |

For the cases that fit, PR 2 adds scheduler injection, owned solver instances, and startup name selection. A callable can also own state through a capture. The PR 2 classes add the same `Solve` signature and leave the broader contracts above to the pipeline.

### Cost and disposition

| Option | Cost and trade-off |
|---|---|
| **A · Decisions only** | Roughly 40–90 production lines and 60–120 test lines. Two typed callbacks. Freezes the residual matching and parking result shapes locally. |
| **B · PR 2 stage interfaces** | Measured **+722/−28 across 25 files**, including 333 test additions. Two class hierarchies, factories, and ROS keys. Tests cover injection, nulls, and name parsing. Freezes two independently configured stages. |
| **C · Both layers** | B plus A. Default stages can consume decision functions, but exposing both levels creates compatibility rules and tests for which options each stage accepts. |
| **D · Stage callables plus decisions** | Beyond A, roughly 20–35 dispatch lines and 50–100 integration-test lines, plus any missing contract checks. Same stage replacement capability with two callable types. |
| **E · A now, D when needed** | Extract shared writers when an alternate shows which mechanics it can actually reuse. |

From PR 2, keep `validation.hpp/.cpp`, the `action_graph.cpp` job-index guard, the validation hunks in both assignment `.cpp` files, `agv_assignment_plan_tests.cpp`, and the validation-library move in `CMakeLists.txt`. Those are already on this stack. Reuse the failure and malformed-result cases from `planning_solvers_tests.cpp` when wiring D. Drop `planning_solvers.hpp/.cpp`, both `solver.hpp` and `solver_factory.hpp/.cpp` sets, `solver_names.hpp`, and their factory tests, ROS wiring, and launcher keys.

### Commit order on this stack

1. Inject residual matching, then parking, in separate commits. Keep the existing entry points as default wrappers. Validate matches through `AcceptBottleneckAssignment` and check parking IDs, poses, and eviction eligibility and ordering before DAG writing. For each seam, test a different valid choice, malformed output, and identical default events, assignments, and edges on existing fixtures.
2. With the first alternate stage, select its callable at `Scheduler` construction. Keep `StoreAssignedPlan` and final replay outside it. Check input precedence by reachability after AGV edge reduction. Test successful substitution, propagated failure, and malformed success. Add ROS selection at startup when operators need it, with unknown names and incompatible decision settings rejected there.

The strongest argument for D now is that scheduler-level injection enables end-to-end A/B comparisons and failure tests immediately. I’d still wait for an alternate. I’d keep prescribed routing fixed for the first change and revisit empty-tray choice if batch allocation needs it. Bay-fill expansion already calls `ChooseEmptyTray` before the stage, so a stage-only override would miss some choices. This was a read-only review. Tests were not run. [Bay-fill expansion](/tmp/claude-1000/-home-jon-gonzales-volley/08e6f031-0105-481e-907f-77c5b893ba7f/scratchpad/wt_refactor/src/planner/scheduler/src/task_planning/job_expansion/job_expansion.cpp:632)

```cpp
namespace agv_assignment {
using ResidualMatchFn = std::function<decltype(SolveBottleneckAssignment)>;
stdx::Expected<AssignedPlan> AssignAgvsWithMatching(
    const GarageServices&, const Input&, const rclcpp::Logger&, const ResidualMatchFn&);

// Add with an alternate stage.
using StageFn = std::function<decltype(AssignAgvs)>;
}

namespace tray_assignment {
using ParkingFn = std::function<decltype(ChooseTrayParkingPlan)>;
stdx::Expected<AssignedPlan> AssignTraysWithParking(
    const GarageServices&, const Input&, const rclcpp::Logger&, const ParkingFn&);

// Add with an alternate stage.
using StageFn = std::function<decltype(AssignTrays)>;
}
```