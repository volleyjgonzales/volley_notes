# Stage 2 hand-off: 04 Plan call and data (`plan-call`)

Checked against `main` at `0c91dfda0` (export in the session scratchpad). `npm run verify -- plan-call`: no
problems in this tab and no shared-data problems.

## Summary of changes

Words of text (tags and comments stripped): **18,899 → 11,839** (`wc -w` on the file: 19,179 → 11,673).

- **Top of file:** the old Background intro, the "Scope and evidence" box and the "Viewing the figures" box are
  gone; replaced by this tab's intro and scope box.
- **Messages:** field tables taken from the `.msg`/`.srv` files (`PlanRequest` now has `unassignable_agvs`,
  `unevictable_agvs`; `SchedulerJob` fields grouped by writer); prose kept for what the `PlanRequest` fields say
  together. `ExpandJob` dispatch table updated (`ExpandClearWaypointsJob`).
- **New:** "The scheduler node" (`pc-the-scheduler-node`): rclcppx component, `SchedulerRos::LoadParameters`,
  required layout and motion-cost parameters, services and clients.
- **Spine:** `Plan()` step by step rewritten from `scheduler.cpp` on `main` as one 14-step list, each step naming
  its function, what it reads and writes, and linking to the stage tab. Includes the new
  `CheckRetrievedTraysCanLeaveBays` step and the AGV lists. The per-file function list table was deleted (tab 09's
  reading route covers it).
- **Base schedule:** concept, the invariant (no shared AGV, bay, VECS or AGV-command end node) and the keep-out
  masks kept in the open; "what closing a node does", "one flag, two meanings" and "where the flags are read"
  moved into one deep dive (`pc-deep-dive-reservation`); all rewritten for `TraversabilityMask` /
  `BuildKeepOutMasks` / `FindKeepOutMask`. The 2.8k-word section is now about 1.5k including the deep dive.
- **New section** "How a failure travels back to the caller" (`pc-how-a-failure-travels-back`): three levels
  (call, job, plan), `JobFailure` and `Fail`, `fail_all_jobs` with the stage prefixes, motion-planning failure
  reasons, exceptions, and what Dispatch does with each.
- **Events:** `ApplyTo` returns `stdx::Result`; `DiscreteGarageState::ApplyEvent` check-then-mutate replaces the
  `OnEvent` section (kept the id); the C++-feature table for `AgvMove::ApplyTo`, the hand-written equivalent and
  the "why structured this way" rationale deleted (one sentence + link to tab 12).
- **Event DAG:** graph theory replaced by one sentence and a link to `#ad-graphs-and-orders`; figure 04 dropped;
  operations table tightened (no hand counts of call sites); topological order corrected (ties by vertex).
- **PlanContext:** one table, one line per field, grouped (identity, fixed inputs, request policy, the plan,
  bookkeeping), from `plan_context.hpp` on `main`; short subsections kept for `scheduled_jobs`,
  `last_event_by_entity` and `first_event_by_tray` with their figures; life-cycle numbered list deleted (the spine
  covers it), figure kept.
- Added "What to remember" and "Where the tests are".
- `docs.ts`: summary mentions failure reporting. No `parts` added.

## Facts corrected

| Old claim | What the code says on `main` | Where |
|---|---|---|
| `ValidateBaseState` replays existence events "through `OnEvent`" | `DiscreteGarageState::Set` applies them with `ApplyEvent` | `utils.cpp`, `discrete_garage_state.cpp` |
| `ApplyTo` returns `BoolStringPair`; `OnEvent` handlers may change state before a later check fails (pose handler moves the tray first) | `ApplyTo` returns `[[nodiscard]] stdx::Result`; `ApplyEvent` checks everything first and leaves the state unchanged on failure ("State will not be mutated if the event cannot be applied"); `OnEvent` is gone | `schedule_events.hpp/.cpp`, `discrete_garage_state.hpp` |
| `ScheduleEventDag`, `GetDest`/`GetSrc`, `discrete_change_`, `GetDiscreteChange` | `EventDag`, `GetDestination`/`GetSource`, `state_change_`, `GetStateChange`; `AgvMove::SetSourcePose` added | `event_dag.hpp`, `schedule_events.hpp` |
| Topological order: ties within a job "left to the heap", not vertex order | Heap keyed on `(job index, vertex)`: ties go to the lower vertex (commit `429ec6615`) | `event_dag.cpp` |
| `PlanContext` has eight fields incl. `keep_out_filter_by_footprint` (`GraphFilterProperties`) | eleven fields: `keep_out_masks` (`TraversabilityMask`), plus `agv_evictions`, `unassignable_agvs`, `unevictable_agvs`; `FindKeepOutMask` | `plan_context.hpp` |
| `last_event_by_entity` is written only during job expansion | Tray assignment also writes it, through `AddChainedEvent` for AGV evictions | `tray_assignment.cpp` |
| `Plan()` has nine steps; no put-away check | `CheckRetrievedTraysCanLeaveBays` runs between `AssignAgvs` and `RemoveRedundantEdges` | `scheduler.cpp` |
| Motion-planning failure has no reason; CHUGG may throw | `PlanEventTrajectories` returns `stdx::Expected<GarageTimeline>` with a per-event reason; `Plan()` reports "Motion planning failed: …" in `message` and every job note; logic errors still throw | `event_trajectory_planner.cpp`, `scheduler.cpp` |
| `SchedulerComponent` class reads parameters, unset ones default | `rclcppx::Component<SchedulerRos>`; layout and every motion-cost parameter required, constructor throws | `scheduler_component.cpp`, `scheduler_ros.cpp` |
| Failed insert calls `clean_garage_request_fn_` | `clear_waypoints_request_fn_` (service still `/central/clean_garage`) | `scheduler.cpp`, `scheduler_ros.cpp` |
| Keep-out filters built by `BuildKeepOutFilters(motion_graph_, …)` from `static_graph_filtering.cpp` | `motion_planner::BuildKeepOutMasks(state, collision_table)` in `traversability_mask.cpp` | `scheduler.cpp` |
| Responses: `PlanRequest` has only the three job lists | Also `unassignable_agvs`, `unevictable_agvs` (Dispatch battery policy) | `PlanRequest.msg` |

## Not verified

- What the rclcppx service wrapper (`rclcppx::CreateService`) does with an exception thrown from `Plan()` (rclcppx is
  not in the export). The text says this was not checked.
- Whether anything other than this scheduler sends `AgvCommand`s that span several nodes (the reservation "gap").
- `retain_job` for a retrieve "when the payload sits on a VECS whose charging cannot be stopped first": read from
  `ExpandRetrieveJob`; the failure path of `AddChargingStopBeforeTrayMove` was not traced further.

## Removed or replaced ids

| Old id | Now |
|---|---|
| `bg-graph-theory-in-one-paragraph` | empty anchor at the top of `bg-directed-acyclic-graphs-then-scheduleeventdag`; theory is `#ad-graphs-and-orders` (tab 12) |
| `bg-why-apply-is-structured-this-way` | empty anchor after `bg-what-onevent-is` |
| `bg-the-four-groups` | empty anchor after the `PlanContext` field table (`bg-the-definition-annotated`) |
| `bg-the-three-helper-methods` | empty anchor inside `bg-schedulecontext-in-depth-job-indices-and-bookkeeping-maps` (now titled "Helper methods"); glossary retargeted |
| `bg-fig-04_dependencies` | removed (no inbound links) |

Retitled but same id: `bg-ros-messages-and-services` ("The `Plan` service and its messages"),
`bg-the-plan-call-at-a-glance`, `bg-the-base-schedule-reserved-assets-and-keep-out-filters` ("…keep-out masks"),
`bg-disabledness-filters-the-keep-out-map` (`keep_out_masks`), `bg-event-types-and-polymorphism` ("Events: the
units of a plan"), `bg-what-onevent-is` ("`ApplyEvent`: check, then mutate"),
`bg-directed-acyclic-graphs-then-scheduleeventdag` ("The event DAG: `EventDag`"),
`bg-what-a-topological-ordering-is-in-plain-words` ("How `EventDag` orders events"),
`bg-what-is-stored-vertices-edges-and-shared-events` ("Three names for one event"),
`bg-schedulecontext-in-depth-job-indices-and-bookkeeping-maps` ("Helper methods"),
`bg-the-definition-annotated` ("The fields"). `bg-what-closing-a-node-does`, `bg-one-flag-two-meanings`,
`bg-where-the-reservation-is-read` and `bg-fig-122_closing_a_node` are now inside a deep dive.

New ids: `pc-the-scheduler-node`, `pc-deep-dive-reservation`, `pc-how-a-failure-travels-back`, `pc-job-failures`,
`pc-plan-failures`, `pc-motion-failure-reasons`, `pc-what-dispatch-does-with-a-failure`, `pc-what-to-remember`,
`pc-where-the-tests-are`.

Glossary (`glossary.yaml`, small edits): `keep_out_filter_by_footprint` → term `keep_out_masks` (old names kept as
aliases); `OnEvent` → term `ApplyEvent` (old names kept); `ScheduleEventDag` → term `EventDag`, `decl: EventDag`
(old names kept); `ChainAfterLastEntityEvent` and `OrderAfterJobLeafEvents` retargeted to
`bg-schedulecontext-in-depth-job-indices-and-bookkeeping-maps`; `MakeFailedJob` (+ `JobFailure`, `fail_all_jobs`)
retargeted to `pc-job-failures`; DAG-operations and topological-order definitions updated.

## Requests for other tabs

- **12 Theory:** the cut material that tab 12 may want: the "why the code is structured this way" rationale
  (virtual `ApplyTo`, `std::visit`, overload resolution: rules in one place, one vocabulary for planned and
  reported changes, events stay data; cost: indirection) and the generic topological-ordering explanation. This tab
  links to `#ad-graphs-and-orders` and says the hierarchy rationale is in the Theory tab; please keep a short
  section on it there (any id; tell stage 3 so the sentence can link to it).
- **02 Garage model:** this tab links to `#bg-discretegaragestate-the-bridge-between-the-garage-and-the-planner`
  for the `ApplyEvent` handlers and says they check before they mutate; please describe them there.
- **06 Motion planning:** this tab says "The reasons are listed in the Motion planning tab"; a section id for the
  failure reasons (for example `mp-failure-reasons`) would let stage 3 make that a ref. Also the parameter values
  ("The values are in the Motion planning tab").
- **08 Dispatch:** links to `#ds-what-goes-into-a-planrequest` and `#ds-what-dispatch-does-with-the-response`;
  please keep those ids. The Dispatch side of failure handling (retain, requeue up to `kMaxRequeueRetries`,
  waiting for a charging AGV) is summarised here in four lines and belongs to you in full.
- **09 Build, test and debug:** this tab's file-by-file function list was deleted; the reading route by symbol is
  yours. `debug/printdags` is referenced by link to your tab.
- **01 Overview:** links into this tab to `#bg-fig-22_plan_control_flow`, `#bg-fig-116_…`, `#bg-fig-63_…`,
  `#bg-fig-68_…`, `#bg-fig-61_…`, `#bg-fig-118_…` all still resolve.

## Figures

Rebuilt (dark and light) after editing their scripts; no overlap warnings:

- `fig_context.py`: **61** (fields now match `main`: `keep_out_masks`, the two AGV sets, `agv_evictions`,
  `FindKeepOutMask`), **62** (ten columns incl. the put-away check, eleven rows), **69** (`EventDag`, no CHUGG).
  Figure 72 in the same file (tab 06) not touched.
- `fig_eventdag.py`: **63, 64, 65, 66, 68** (`ScheduleEventDag` → `EventDag`; CHUGG wording; 68's tie note now
  says ties go to the lower vertex; 64's footnote without file:line).
- `fig_reserve.py`: **116** (`BuildKeepOutMasks`, keep-out masks, motion planner), **117** (rewritten to
  `ApplyEvent`, `stdx::Result`, `state_change_`; checks shown before the change), **122** (`TraversabilityMask`,
  `BuildTraversabilityMask`; code panel names `traversability_mask.cpp`).
- `fig_code.py`: **21** (all current `PlanContext` fields), **22** (put-away step, `BuildKeepOutMasks`,
  `PlanEventTrajectories`, stage colours keyed to `AssignTrays`/`AssignAgvs`). Figure 24 in the same file (tab 05)
  not touched.
- `fig_uml.py`: **12** (`ApplyTo` → `stdx::Result`, `GetDestination`, `GetStateChange`, `GetSource`,
  `SetSourcePose`). Figures 11, 08, 09 and 13 in that file not touched.
- `fig_concepts.py`: **53** (tie note).

Not changed, possibly stale: **13** (ROS messages) does not draw `unassignable_agvs` / `unevictable_agvs`; the
caption says so. **63**'s subtitle says the scheduler uses "three" Dag element types (true: events, AGV ids, action
nodes); the caption says four DAG objects (also true). Removed from the tab: **04** (`04_dependencies`, owned by
`fig_flow.py`; still registered, not deleted).

## Site requests

None.
