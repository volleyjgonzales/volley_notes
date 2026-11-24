# Stage 2 hand-off: 12 Theory and design notes

Checked against `main` at `0c91dfda0` (export in the session scratchpad). `npm run verify -- theory`: no problems
in `12-theory.html`.

## Summary of changes

- Words (tags and comments stripped, code included): 14,335 before, 13,640 after. Of the after figure, about
  1,250 words are code (pseudo-code, the C++ excerpt and its output, the last two inside a deep dive), so the
  prose is about 12.4k. Cuts came from overlaps, not from the theory.
- New intro, scope box and a first section `th-reading-guide` ("Who should read which section"): one row per
  section with its question and who should read it, plus one notation table for the whole tab (the ADG, timing,
  parallelism and MAPF symbols). Latest finish renamed `L(v)` → `LF(v)` so it no longer clashes with the span `L`.
- Order is now: reading guide; graphs and orders; timed plan to ADG; executing an ADG; beyond the basic ADG;
  MAPF and what the scheduler solves; evaluating the event-graph strategy; design notes; review questions;
  references (review questions and references moved to the end).
- Removed the old Action graph tab's intro (it described Part I/II/III of a tab that no longer exists).
- Merged the duplicate "a DAG and its topological order allow parallel commands" note (design notes) into
  `ad-topological-orders-and-parallelism`; figure 54 dropped from this tab (it said the same as figure 90).
- Wire-format detail (`Schedule.nodes`, parents point back, `BuildScheduledActionsArray`) cut to two sentences
  with a link to the Action graph tab.
- The C++ listing and its output went into `<details class="deep-dive" id="th-deep-dive-adg-cpp">`, pointing at
  `examples/adg/space_time_to_adg.cpp` and `expected_output.txt`. The listing matches the file exactly apart from
  the parts it says it leaves out (`AddVertices`, `Name`, the print helpers and `main`); the printed output in the
  page is byte-identical to `expected_output.txt`. I could not compile the example here (Boost headers are not
  installed), so the output was not re-run.
- "How this maps to the scheduler" rewritten as a table checked against `action_graph.cpp`, linking to
  `#ad-how-the-action-dag-is-built` and `#ad-our-edges-versus-type-1-and-type-2` rather than re-describing them.
- MAPF section (`mp-solver-inputs-and-outputs`) rewritten for the current names and says plainly that the code is
  prioritized, event-by-event planning with safe intervals and has no CBS; CBS is theory and a possible direction.
  Added a "renamed from" line (CHUGG, SIPP/`SippAgv`, `ContinuousState`). The solver-direction table's last column
  is now "what on `main` it could build on" (no CBS hooks exist any more).
- Evaluation and design notes updated to `main` names (`ApplyTo` for `OnEvent`, masks for static filters), the
  hand count of `AddDependency` calls replaced by the list of helpers, dead section-number references to old tabs
  replaced by tab links.
- `docs.ts`: summary of the `theory` entry extended (no `parts`).
- Review questions: added question 7 (why prioritized planning can fail when a plan exists).

## Facts corrected

| Old claim | What the code says | Where |
|---|---|---|
| `Dag::RemoveRedundantEdges()` "called `Reduce()` before PR #1018" | History; dropped | `planner_core/event_dag.hpp` |
| `ScheduleEventDag` overrides the order with Kahn's algorithm | `EventDag::GetTopologicalOrdering`, Kahn, lowest job index then lowest vertex | `planner_core/src/event_dag.cpp` |
| `Dag` "in `planner_core`" (file unnamed) | `Dag` is in `planner_core/event_dag.hpp` | |
| CHUGG's seven-argument constructor; `SolveSequential`; `SippAgv::AddEventGoal` | `PlanEventTrajectories(inputs, event_dag, initial_timeline, logger, audit)`, `EventTrajectoryPlanner::PlanEvents`, `AgvPlanner::AddEventGoal` | `event_trajectory_planner.*`, `safe_interval_agv_planner.hpp` |
| `SippAgv` accepts CBS landmark and avoid constraints used by the unfinished `SolveCbs`; `Chugg::Node`, `AddLandmarkGoal` hooks | CBS deleted (`3f78b17b8`); no landmark goals; `AgvPlanner::AvoidMotion` and `also_avoid` take motions to avoid | `safe_interval_agv_planner.hpp` |
| Code comments ask for "Simplify inputs with schedule context object" and "a simpler AgvEvents struct" | Neither comment exists on `main`; inputs are now `PlanningInputs` | `planning_inputs.hpp` |
| SIPP heuristic sums all-pairs travel times along the remaining goals | One goal per search; `h` = shortest duration to the goal's target (`ComputeShortestDurations`, Floyd–Warshall) | `safe_interval_path_planning.cpp` (`GetHeuristic`) |
| Move cost `τ(e) + τ_turn + 3n` | Run-aware edge duration + wheel turn + `kStepCost` (3 s) × predecessor count | same file |
| CHUGG ends with `CheckCollisions` | `FindCollisions` | `garage_timeline.cpp`, `EventTrajectoryPlanner::Plan` |
| Start state "disabled and unused entities become static obstacles" | Entities that do not move are obstacles in `TraversabilityMasks` (`BuildMasksAroundMovingEntities`) | `event_trajectory_planner.cpp` |
| (not stated) | `VrcTransition` events are rejected by the motion planner ("not supported"); VRC commands are added in stage 5 | `EventTrajectoryPlanner::PlanEvent` |
| "a 90° turn takes as long as 9 m of driving" | Not checked against the current cost model; dropped | |
| `AddDependency` "appears 15 times in the three stage files, in eleven functions" | More calls now; replaced by the list of helpers (no hand count) | stage files |
| "Dispatch is not in the snapshot, so when it replans cannot be shown" | `central` is in the export: `kPlannerPeriod` = 850 ms; with `enable_overlapping_planning_` false (default) Dispatch does not plan while jobs are active | `central_timing.hpp`, `dispatch.cpp` |
| `Plan()` "marks base_schedule AGVs, nodes, bays and VECS disabled" | `ExcludeCommittedResources(...)` on the base state; text now says "excludes the resources they use" | `scheduler.cpp` |
| Test `SchedulerState.ContinuousStateToSchedule` | `SchedulerState.GarageTimelineToSchedule`; the sentence citing it was cut | `scheduler_state_tests.cpp` |
| Discrete replay "through `OnEvent`" | `ScheduleEvent::ApplyTo` (check, then mutate) | `planner_core` |
| REBALANCE_GARAGE runs bays one after another because they share a job index | Not re-checked; dropped | |
| Berndt et al. receding-horizon paper: authors and venue unstated | Berndt, van Duijkeren, Palmieri, Kleiner, Keviczky, arXiv:2312.04190 (2023; a T-RO preprint per arXiv, so no journal given) | references |
| Berndt et al. 2020 venue unstated | ICAPS 2020 workshop paper (DMAP), arXiv:2010.05254 | references |

Citations were checked against what I know with confidence; the four arXiv entries and the Open-RMF
`DependsOnCheckpoint` doc comment were checked on the web. Added: Kahn (1962), Szpilrajn (1930), Dilworth
(1950), Phillips and Likhachev (SIPP, ICRA 2011), and the full author lists of the MAPF papers that were cited
in the text only by first author.

## Not verified

- The C++ example was not compiled or run here (no Boost); the output in the page equals `expected_output.txt`.
- Figure 86's numbers (makespan 10, slack 1) and review question 2's answer were taken as consistent with the
  figure, not recomputed from the figure script.
- Open-RMF `schedule::Writer` method list (`set`, `extend`, `delay`, `reached`, `clear`) and the
  `CentralizedNegotiation` link: kept from the old text, not re-fetched.
- `PDDL 2.1` and "OR-Tools CP-SAT" are named without citations.
- The claim that `DiscreteGarageState` is hashable rests on a hasher existing in `common_ros`
  (`discrete_garage_state.cpp`); I did not read it in full.

## Removed or replaced ids

None removed. `bg-does-a-dag-and-its-topological-order-force-one-command-at-a-time` and
`bg-fig-54_partial_order_parallel` are now empty anchors (`<span id>`) at the start of
`ad-topological-orders-and-parallelism`; nothing linked to them. New ids: `th-reading-guide`,
`th-deep-dive-adg-cpp`. Headings retitled (ids kept): `mp-solver-inputs-and-outputs` ("Multi-agent path finding,
and what the scheduler solves instead"), `mp-the-standard-mapf-problem`, `mp-what-chugg-receives`,
`mp-chuggs-problem-in-symbols`, `mp-can-chugg-take-a-cbs-style-input`, `mp-from-chugg-to-standard-solvers`,
`ad-graphs-and-orders`, `ad-check-your-understanding` ("Review questions").

## Requests for other tabs

- 06 Motion planning: this tab links to the tab (not to section ids) for the prioritized-planning figure,
  the safe-interval search and failure reasons. The old figure caption of 98 pointed at `mp-fig-97_prioritized_planning`;
  now it names "the prioritized-planning example of the Motion planning tab" in words. If 06 keeps figure 97, stage 3
  may turn that into a `ref`.
- 07 Action graph: I link to `ad-how-the-action-dag-is-built`, `ad-our-edges-versus-type-1-and-type-2`,
  `ad-persistent-planning-base-schedule-and-the-split` and `ad-two-dags-two-jobs`; please keep those ids. 07 should
  say that `ActionNode` carries no edge type, so Dispatch can only apply the single "all parents completed" rule
  (stated here in the dispatch-rule section).
- 08 Dispatch: this tab says Dispatch's loop runs every 850 ms and does not plan while jobs are active unless
  overlapping planning is enabled (off by default); 08 owns the detail.
- 11 Refactor: the old text pointed to `pr-swappable-motion-planners` for the solver interface; it now links to the
  tab. The edge-kind and objective recommendations here are opinion and may be referenced from 11's future work.
- `glossary.yaml`: the `ChainAfterLastEntityEvent` / `OrderAfterJobLeafEvents` problems that `verify` reports point
  at 04's `bg-the-three-helper-methods`; not mine.

## Figures

- `98_cbs_example` (`fig_motion.py`, used only by this tab): footnote no longer names `SolveCbs` /
  `SolveSequential` / CHUGG; it says the figure is theory and the scheduler's planner (`PlanEventTrajectories`)
  is prioritized planning with no CBS. Badge stays "illustrative". Rebuilt (dark and light).
- `125_event_dag_edge_kinds` (`fig_formulation.py`): "CHUGG" → "the motion planner" / "motion planning" in the
  description and the step-5 label. Rebuilt (dark and light).
- `54_partial_order_parallel` is no longer used by this tab (check whether any tab still uses it; if not, stage 3
  can drop it from the registry).
- Figures 85, 86, 88, 89, 90 are theory with "illustrative" badges and no stale names; unchanged.
- The `doc` argument of the `@figure(...)` calls still names old files; left as is.

## Site requests

None. The reading-guide table uses `<a class="ref">` in its first column, which renders as "section N"; a
heading-title variant of `ref` would read better there.
