# Exercise page: watch the event DAG get built (plan, 2026-12-06)

Shared brief for the agents that build `exercises/event_dag/`: a standalone, interactive page that replays how
`Scheduler::Plan()` builds the event DAG for one job, one node, one field and one arrow at a time. Read
`docs_plan/PLAN.md` sections 2 (reader), 3 (principles) and 6 (style) first; they apply to every sentence on
the page.

## 1. What the reader gets

The reader is the engineer the site is written for. They have read (or will read) tabs 04 and 05 and now want
to **see** the mechanism: press "next" and watch one thing happen, with the function that did it, the data it
read and the data it wrote. After the exercise they can say, for any node or arrow of a real plan, which
function created it and why.

Each step shows:

- the DAG so far, every node drawn as a card with **all** its fields, the new node, changed field or new arrow
  highlighted;
- where we are in the code (function and file) and a few verbatim lines of it;
- the input data that step read and what it wrote (node, arrow, field, side table);
- the garage as that stage's `working_state` sees it (a small map: stalls, trays, AGVs, the root path);
- the side tables that carry information between steps (`first_event_by_tray`, `last_event_by_agv`, ...).

## 2. The example, and why this one

The example is the scheduler's own stage test `TrayAssignment.ResolvesManyBlockersThenAssignsAgvs`
(`src/planner/scheduler/test/src/stages/tray_assignment_tests.cpp`), because the test records the DAG before
and after tray assignment and after AGV assignment, so every stage of the exercise can be compared with what
the code produced:

- `test/scenarios/task_planning/tray_assignment/ResolvesManyBlockersThenAssignsAgvs.yaml`
- `test/scenarios/task_planning/agv_assignment/ResolvesManyBlockersThenAssignsAgvs.yaml`
- `test/scenarios/initial_states/275_sunrise_b/two_agvs_eight_empty_trays_tray_13_at_p2150.yaml`
- layout `src/config/site_config/layouts/275_sunrise_b.yaml`

Garage: AGV 1 at P2134, AGV 2 at P2147 (both heading 90); empty trays 6, 7, 9, 10, 11, 12, 13, 14 at P2118,
P2148, P2133, P2119, P2135, P2134, P2150, P2149; bay B2068 ready to retrieve.

**The job.** The test builds its one event by hand. The exercise starts one step earlier, with the job that
produces exactly that event: `MOVE_TRAY`, `tray_id: 13`, `destination: {node_id: 2068, heading: 0}`,
`allow_reciprocal: false`. `ExpandReparkTrayJob` turns it into one `TrayMove` (job index 0, tray 13, dest
2068@0) and adds no arrow, which is the test's `input.dag`. The job-expansion steps are therefore derived from
the code only; say so on the page. A short aside may say what a `RETRIEVE` job adds on top (a `BayTransition`
with `PROCESS_RETRIEVE` after the tray move), clearly marked as not part of this example.

**Truthfulness rule.** Three kinds of statement, kept apart on the page:

1. *recorded*: in the scenario recordings (events, arrows, `first_event_by_tray` after each stage);
2. *from the code*: the order of the calls and what each call does;
3. *inferred*: depends on a search result the recordings do not show (a route, the order of an internal
   search). Mark every such step with the `inferred` field; never present it as recorded.

Nothing was run. Do not build or run volley.

## 3. Sources

- Code on `main` at `86310aafb` (the commit the site is checked against), exported to
  `/tmp/claude-1000/-home-jon-gonzales-repos-volley-notes/92377189-494e-47a1-93f2-2696ac12f68b/scratchpad/volley-main/src/`.
  Read code only from there (or `git -C ~/volley show 86310aafb:<path>`). `~/volley` is read-only and its
  working tree is on a feature branch that changes job expansion: never read code from the working tree.
- Files that matter: `planner/scheduler/src/scheduler.cpp` (`Plan`, `ExpandJob`),
  `src/job_expansion.cpp` (`ExpandReparkTrayJob`, `CheckReparkDestination`, `OrderAfterBayAndChargerEvents`),
  `include/scheduler/plan_context.hpp` (`AddChainedEvent`, `ChainAfterLastEntityEvent`,
  `OrderAfterJobLeafEvents`), `src/tray_assignment.cpp` (`AssignTrays`, `TrayDagWriter`, `ChainTrayEvent`),
  `src/task_planning/tray_assignment/root_path.cpp` (`PlanRootMove`, `PlanRootPathClearing`),
  `.../blocking_trays.cpp` (`FindTrayParkingPlan`), `src/agv_assignment.cpp` (everything),
  `src/move_events.cpp`, `planner/planner_core/include/planner_core/{schedule_events,event_dag}.hpp`,
  `common_ros/include/common_ros/garage_occupancy_checker.hpp`.
- The site's own text on the same code: `site/src/content/04-plan-call.html` ("How the DAG grows during
  Plan()") and `05-task-planning.html`. Use the same terms. The code wins.

## 4. The trace (verified against the recordings by the planner; the data agent re-derives it)

Nodes are named in creation order.

| Id | Event | Created by |
|---|---|---|
| E1 | `TRAY_MOVE` tray 13 -> 2068@0 | `ExpandReparkTrayJob` |
| E2 | `TRAY_MOVE` tray 10 -> 2087@90 | `TrayDagWriter::EmitMoveChain` |
| E3 | `TRAY_MOVE` tray 11 -> 2117@90 | `TrayDagWriter::EmitMoveChain` |
| E4 | `AGV_MOVE` a1 2134@90 -> 2119@90 | `ScheduleAgvMoveToPickup` |
| E5 | `AGV_MOVE` a1 raise lift | `ScheduleAgvLiftChange` |
| E6 | `AGV_MOVE` a1 lower lift | `ScheduleAgvLiftChange` |
| E7 | `AGV_MOVE` a1 2087@90 -> 2135@90 | `ScheduleAgvMoveToPickup` |
| E8 | `AGV_MOVE` a1 raise lift | `ScheduleAgvLiftChange` |
| E9 | `AGV_MOVE` a1 lower lift | `ScheduleAgvLiftChange` |
| E10 | `AGV_MOVE` a2 2147@90 -> 2150@90 | `ScheduleAgvMoveToPickup` |
| E11 | `AGV_MOVE` a2 raise lift | `ScheduleAgvLiftChange` |
| E12 | `AGV_MOVE` a2 lower lift | `ScheduleAgvLiftChange` |

**Stage 0, the request.** `Plan()` validates the base state, removes committed resources, creates the
`PlanContext` (initial state, empty `event_dag`, empty side tables), builds the keep-out masks.

**Stage 1, job expansion** (`ExpandJob` -> `ExpandReparkTrayJob`, job index 0 = `scheduled_jobs.size()`).

1. `working_state` = initial state with the events planned so far applied (none). Checks: tray 13 exists, is
   not disabled, is not on an EV charger; `allow_reciprocal` is false so the destination is used as given;
   the tray is not there already; `CheckReparkDestination` (the pose is in the graph, the keep-out mask allows
   it, the bay is not disabled).
2. `MakeTrayMove(0, 13, 2068@0)` creates E1 (`Agv ID` unassigned). `AddChainedEvent`: `event_dag.AddEvent`;
   the event's entity is tray 13; `last_event_by_entity` has no entry for it, so no arrow; the entry is set
   to E1.
3. `OrderAfterBayAndChargerEvents`: the destination is bay 2068, but no earlier event of that bay exists: no
   arrow. `OrderAfterJobLeafEvents`: the only leaf is E1 itself: no arrow. Back in `Plan()`,
   `AddScheduledJob`. The DAG equals the recorded `input.dag` of the tray stage.

**Stage 2, tray assignment** (`AssignTrays`).

4. `TrayAssignmentState`: `working_state` = initial state, `last_event_by_tray` and `occupancy_history`
   empty. Events in topological order: [E1]. No AGV moves to count. E1 is a `TRAY_MOVE` with tray and
   destination set, so it takes the root-move branch.
5. `PlanRootMove(13, 2068@0)`: destination heading kept (the pose is in the graph); path search for tray 13
   that ignores movable trays; the path starts 2150 -> 2135 -> 2119 -> 2103 (test description: "the critical
   path leaves along the south row (P2135, P2119, W2103)"); blocking trays in path order: 11 (at 2135), then
   10 (at 2119). `SetDestination` leaves 2068@0.
6. `PlanRootPathClearing`: takes the first blocker, tray 11, and calls `FindTrayParkingPlan` with tray 13
   immobile and the root path's poses (and the parked AGVs' poses) illegal. Tray 11 cannot leave while tray 10
   stands at 2119, so the plan first parks tray 10 (2087@90), then gives tray 11's destination (2117@90). The
   round is [tray 10 -> 2087@90, tray 11 -> 2117@90]; with both applied no tray blocks the root path, so there
   is one round and `advanced_step_count` is 0. *Recorded: the two destinations and the order. Inferred: the
   sequence inside the search.*
7. `EmitMoveChain`, move 1: `MakeTrayMove(0, 10, 2087@90)` creates E2; it is applied to `working_state`;
   `AddEvent`. No predecessors, no earlier move in the chain.
8. `ChainTrayEvent(10, E2)`: no earlier event of tray 10, so `first_event_by_tray[10] = E2`.
   Occupancy: for each pose the move occupies, `OrderAfterPriorOccupants` finds nothing (the history is
   empty) and `AddOccupant` registers E2; then the source 2119@90 is registered.
9. Move 2: `MakeTrayMove(0, 11, 2117@90)` creates E3; applied; `AddEvent`.
10. `AddDependency(last_move = E2, E3)`: arrow E2 -> E3 (the chain inside one round).
11. `ChainTrayEvent(11, E3)`: `first_event_by_tray[11] = E3`. Occupancy: tray 11's move is registered on the
    root path's poses; `OrderAfterPriorOccupants` finds E2 there (2119@90) and calls
    `AddDependency(E2, E3)`, which returns false because the arrow exists. Nothing changes.
12. Back in `AssignTrays`: `AddDependency(last move of the round = E3, E1)`: arrow E3 -> E1.
13. `CommitRootMove(E1, ...)`: `OrderAfterPriorOccupants` at the destination and at the source finds E3
    (registered on every root path pose) and the arrow exists already. E1 is registered at its source and on
    the remaining path, applied to `working_state` (tray 13 is now in the bay), and
    `ChainTrayEvent(13, E1)` sets `first_event_by_tray[13] = E1`.
14. `GetTopologicalOrdering` succeeds (no cycle). Recorded `output.dag`: three events, arrows E2 -> E3 and
    E3 -> E1, `first_event_by_tray` {10: E2, 11: E3, 13: E1}.

**Stage 3, AGV assignment** (`AssignAgvs`).

15. `AgvAssignmentState`: `working_state` = the initial state again (the trays are back on their stalls);
    available AGVs 1 and 2, busy duration zero; `last_agv_by_node` {2134: a1, 2147: a2}. `pending_events` is a
    copy of the DAG that shares the event objects.
16. Round 1. Root of `pending_events`: E2. `ApplyNonTrayRootEvents` finds nothing. Costs for (a1, E2) and
    (a2, E2); no AGV stands on tray 10's node, so `BottleneckAssignment` decides: a1 (recorded). The AGV order
    DAG has no arrow.
17. `AssignAgvToTrayMove(a1, E2)` -> `ScheduleAgvMoveToPickup`: creates E4 (a1 2134@90 -> 2119@90, pickup
    heading 90). `ChainAgvEvent`: a1 has no earlier event, no arrow. `OrderArrivalAfterPriorOccupant(2119)`:
    no AGV was there. `OrderAfterTraysOnPath`: the two equal-length routes pass 2135 (tray 11) or 2118
    (tray 6); tray 6 has no event, and tray 11's first event E3 comes after E2, so that arrow would close a
    cycle and is skipped. No arrow either way. *Inferred: which route.*
18. `ScheduleAgvLiftChange(raise)`: creates E5; `ChainAgvEvent`: arrow E4 -> E5.
19. `E2.SetAgvId(1)`: field `Agv ID` changes from Unassigned to 1. `ChainAgvEvent(a1, E2)`: arrow E5 -> E2.
    `OrderArrivalAfterPriorOccupant(2087)`: nobody. E2 is applied (tray 10 and a1 are at 2087).
20. `ScheduleAgvLiftChange(lower)`: creates E6; arrow E2 -> E6. E2 leaves `pending_events`; its duration is
    passed to its children as their earliest start; a1's busy duration grows.
21. Round 2. Root: E3. Matching: a1 (recorded).
22. `ScheduleAgvMoveToPickup`: creates E7 (a1 2087@90 -> 2135@90); `ChainAgvEvent`: arrow E6 -> E7.
23. `OrderAfterTraysOnPath`: the route 2087 -> 2103 -> 2119 -> 2135 crosses 2119, where tray 10 stood in the
    **initial** state; `first_event_by_tray[10]` is E2 and no cycle results: arrow E2 -> E7. *Inferred: the
    route (three collinear hops along the south row). The arrow is not in the recording because step 33
    removes it.*
24. Raise: creates E8; arrow E7 -> E8.
25. `E3.SetAgvId(1)`; arrow E8 -> E3; E3 applied.
26. Lower: creates E9; arrow E3 -> E9. E3 leaves `pending_events`.
27. Round 3. Root: E1. Matching: a2 (recorded).
28. Creates E10 (a2 2147@90 -> 2150@90); a2's first event, no arrow; the route 2147 -> 2148 -> 2149 -> 2150
    passes trays 7 and 14, which have no events: no arrow. *Inferred: the route.*
29. Raise: creates E11; arrow E10 -> E11.
30. `E1.SetAgvId(2)`; arrow E11 -> E1; `OrderArrivalAfterPriorOccupant(2068)`: nobody; E1 applied.
31. Lower: creates E12; arrow E1 -> E12. `pending_events` is empty; the loop ends.
32. `OrderAgvMovesAfterBlockingAgvs`: replays the events in topological order and, for each AGV pose move,
    asks whether another AGV's body blocks it. No arrow from this pass is in the recording.
33. `RemoveRedundantEdges`: removes E2 -> E3 (implied by E2 -> E6 -> E7 -> E8 -> E3) and E2 -> E7 (implied
    by E2 -> E6 -> E7). Eleven arrows remain.
34. `OrderAllTransitionsAroundAgvLifts`: there is no bay or charger transition, nothing to do. Recorded
    `output.dag`: twelve events and the eleven arrows E4->E5, E5->E2, E2->E6, E6->E7, E7->E8, E8->E3, E3->E9,
    E3->E1, E10->E11, E11->E1, E1->E12; `first_event_by_tray` unchanged.

**Stage 4, after the stages** (`Plan()`): the put-away check, `RemoveRedundantEdges` again (nothing left),
`ValidateEventSequence`; then `PlanMotions` gives every event its timing and `BuildActionGraph` builds the
action DAG, which is a different graph (tab 07). The exercise ends here.

Open points the data agent must settle from the code and report: whether a path's steps include the start
vertex (so that the root path's poses include 2150@90); which poses tray 10's parking move occupies; what
`ComputeAgvAssignmentCost` charges; anything in steps 16 to 32 that could add an arrow this trace misses
(an arrow that step 33 then removes would not show in the recording).

## 5. Files and owners

```text
presentations/scheduler_package/exercises/event_dag/
  index.html      page shell                     page agent
  exercise.css    styles, light and dark         page agent
  engine.js       the renderer and the stepper   page agent
  steps.js        all content and data           data agent
  README.md       what it is, how to change it   integration
```

No build step, no network, no library, no web font: the folder opens from `file://` and from any static
server. `index.html` loads `exercise.css`, `steps.js`, `engine.js` with relative paths. The engine knows
nothing about schedulers: every word and number on the page comes from `steps.js`.

## 6. The data contract (`steps.js`)

`steps.js` is one statement, `window.EXERCISE = { ... };`, JSON-compatible (no functions).

```js
window.EXERCISE = {
  meta: {
    title: "...", intro: "<p>...</p>",          // HTML: p, code, b, em, a, ul, li only
    checked: { sha: "86310aafb", date: "2026-12-03" },
    test: "TrayAssignment.ResolvesManyBlockersThenAssignsAgvs",
    legend: { tray: "...", "agv-chain": "...", "agv-route": "..." }   // arrow origins, see add_edges
  },
  job: [ ["type", "MOVE_TRAY"], ["tray_id", "13"], ... ],            // shown as a key-value card
  stages: [ { id: "request", title: "The request" }, { id: "expansion", ... },
            { id: "trays", ... }, { id: "agvs", ... }, { id: "after", ... } ],
  nodes: {                                       // every node that will ever exist
    E1: { kind: "TRAY_MOVE", grid: [2, 2],       // [column, row], zero-based, fixed for the whole exercise
          fields: [ ["Task ID", "0"], ["Tray ID", "13"], ["Dest", "2068@0"], ["Agv ID", "Unassigned"] ],
          to_string: "Task ID: {Task ID} TRAY_MOVE Tray ID: {Tray ID} Dest: {Dest} Agv ID: {Agv ID}" },
    ...
  },
  tables: [ { id: "ctx.first_event_by_tray", scope: "PlanContext", note: "..." },
            { id: "state.last_event_by_tray", scope: "tray assignment", note: "..." },
            { id: "tray.state.plan.first_event_by_tray", label: "state.plan.first_event_by_tray",
              scope: "tray assignment", note: "..." }, ... ],   // label: optional, shown instead of the id
  map: {
    nodes: [ { id: 2150, x: 79.943, y: 40.776, type: "Parking" }, ... ],   // layout coordinates, metres
    edges: [ [2150, 2135], ... ],
    offmap: [ { id: 2068, label: "B2068", type: "Bay" } ],                 // drawn as a box beside the block
    initial: { trays: { "13": 2150, ... }, agvs: { "1": 2134, "2": 2147 } }
  },
  steps: [ {
    stage: "trays",
    title: "...",                                // one line, what happens
    where: { fn: "TrayDagWriter::EmitMoveChain", file: "src/planner/scheduler/src/tray_assignment.cpp" },
    text: "<p>...</p>",                          // 90 words at most, same HTML subset
    code: "...",                                 // optional: at most 12 verbatim lines of that function
    reads:  [ ["label", "value"], ... ],         // input data this step read
    writes: [ ["label", "value"], ... ],         // what it wrote
    dag: {                                       // every key optional
      add_nodes: ["E2"],
      add_edges: [ { from: "E2", to: "E3", by: "EmitMoveChain", origin: "tray" } ],
      repeat_edges: [ { from: "E2", to: "E3", by: "OrderAfterPriorOccupants" } ],   // AddDependency returned false
      set_fields: [ { node: "E2", field: "Agv ID", value: "1" } ],
      mark_redundant: [ { from: "E2", to: "E3" } ],
      remove_edges: [ { from: "E2", to: "E3" } ],
      focus: ["E1"]                              // nodes the code is looking at
    },
    tables: [ { table: "ctx.first_event_by_tray", key: "10", value: "E2" },
              { table: "state.last_event_by_tray", key: "10", remove: true },
              { table: "state.last_event_by_tray", clear: true } ],
    map: { reset: true,                          // back to map.initial (a stage starts from the initial state)
           move: [ { tray: 10, to: 2087 }, { agv: 1, to: 2087 } ],
           lift: [ { agv: 1, raised: true } ],
           path: [2150, 2135, 2119, 2103],       // sticky until replaced; null clears it
           mark: [ { node: 2119, label: "blocker" } ] },                           // this step only
    inferred: "...",                             // optional: what in this step is inferred, in one sentence
    check: { name: "tray_assignment output.dag", events: ["..."], edges: [["...", "..."]],
             "ctx.first_event_by_tray": { "10": "..." } }                           // optional, see below
  } ]
};
```

Rules of the contract:

- The state at step *n* is the result of replaying steps 0 to *n* in order; the engine keeps no other state.
- `origin` is one of `tray` (written by tray assignment), `agv-chain` (`ChainAgvEvent`), `agv-route`
  (`OrderAfterTraysOnPath`). `by` is the function that made the call.
- Grid: three columns, one per tray move in execution order (tray 10, tray 11, tray 13), four rows (move to
  pickup, raise, tray move, lower). E4 E5 E2 E6 in column 0, E7 E8 E3 E9 in column 1, E10 E11 E1 E12 in
  column 2. The tray moves share row 2, so stages 1 and 2 read as one horizontal chain.
- `check`: `events` are the recording's strings without the trailing ` #n`; `edges` are pairs of those
  strings. Any other key of `check` is the exact id of a table to compare (here `ctx.first_event_by_tray`).
  The engine builds every visible node's string from `to_string` and its current fields, compares the
  two multisets (events, and edges as string pairs) and that table, and shows the result.
  The page proves its own end states.
- A table's id is unique; its optional `label` is the name the tables pane shows instead (two stages may hold a
  table of the same name, such as `state.plan.first_event_by_tray`).
- Text style: PLAN.md section 6. Plain words, full sentences, no line numbers, current names, no "simply".

**Added 2026-12-06: the map to scale.** `map.offmap` is gone: `map.nodes` holds every node of 275_sunrise_b in
x 41 to 83, y 21.5 to 42.5 (bay B2068 included) with `label`, `headings`, and for stalls and the bay `size`
(the parking window of `max_resource_size`, metres) and `door` (the bay); `show_label` labels a dot. New keys:
`map.view` (`x`, `y` ranges, `y_up: true`, `unit`, `tick`), `map.kinds` (per token kind: `role`, `size` in
metres from `kTrayLength` x `kTrayWidth` and `kAgvLength` x `kAgvWidth`, `prefix`, flags `carrier`, `vacated`,
`ordered`, `emphasis`), `map.legend` (`[style, text]` rows) and `map.caption`. A node of `nodes` may carry
`move: { token, id, from, to, heading, carrier_field }` (E1, E2, E3 tray moves; E4, E7, E10 AGV drives); the
engine draws, for every such node in the DAG, a curved arrow from start to goal, and marks start and goal at the
step that creates it. `map.path` may name nodes that are not neighbours: the engine draws the shortest walk
between them dotted (not recorded). The exercise's README lists every key; `check.js` validates them.

## 7. The page (`index.html`, `exercise.css`, `engine.js`)

- **Header:** title, intro, a scope line ("Checked against `main` at ... The steps come from reading the code;
  the DAG after each stage is compared with the scheduler's recorded test"), the job card.
- **Controls:** stage chips (jump to a stage's first step), previous and next, a step counter, a slider, play
  and pause. Keyboard: left and right arrows, Home, End. The URL hash holds the step (`#step-17`).
- **DAG pane:** cards on the fixed grid; arrows as SVG paths with arrowheads that never run under a card.
  New node: highlighted. Changed field: highlighted, old value struck through. New arrow: highlighted and
  labelled with `by`. `repeat_edges`: the existing arrow pulses, with a note "already there". Redundant:
  dashed. Removed: gone. Arrow colour by `origin`, with a legend. Hovering or focusing a node or an arrow says
  which step created it; clicking goes there.
- **Step pane** (sticky on wide screens): stage, title, `where`, text, reads, writes, code, the `inferred`
  note in its own style, the `check` result.
- **Map pane:** stalls at layout coordinates (north up as in the layout file: larger `y` is further south),
  node ids, trays (`t13`), AGVs (`a1`, with a mark when the lift is raised), the root path, this step's marks.
- **Tables pane:** grouped by scope; rows changed in this step highlighted; an empty table says "empty".
- **Layout:** two columns on wide screens, one column under about 1000 px; no horizontal page scroll at phone
  width (the DAG pane may scroll inside itself); works at 200% zoom.
- **Theme:** light and dark from `prefers-color-scheme`, with a toggle; colours as custom properties on
  `:root`; palette and feel taken from `site/src/styles/site.css` (copy values, do not link the file);
  system fonts. `body` has an explicit background.
- **Accessibility:** real buttons with labels, visible focus, the step text in an `aria-live` region, colour
  never the only signal (dashes, labels), `prefers-reduced-motion` honoured.

## 8. Stages

1. **In parallel:** the data agent writes `steps.js`; the page agent writes the other three files against
   section 6, with a small fixture of its own until `steps.js` exists.
2. **In parallel:** a reviewer re-derives the trace from the code without trusting section 4 and corrects
   `steps.js`; an integration agent makes the site serve and link the page, writes the README, and checks the
   page in the browser.
3. The planner checks the page in the browser.

## 8a. Outcome and corrections (2026-12-06)

The page is built and `exercises/event_dag/steps.js` is now the source; where it and section 4 disagree,
`steps.js` is right. The review corrected section 4 in these places:

- **Step 5, the root path.** It turns west at W2102 into P2086 (2150, 2135, 2119, 2103, 2102, 2086, ...).
  Otherwise P2086 would be a legal and cheaper stall for tray 11 than P2117, where the recording parks it.
- **Step 6, the blocker search.** Tray 11's first search ends at P2087 behind tray 10; tray 10's own search
  treats tray 11's path as illegal except its last pose and takes P2087; a second search then gives tray 11
  P2117.
- **Steps 7 to 13, `EmitMoveChain` and `CommitRootMove`.** A root-path-clearing move also checks its
  destination with `OrderAfterPriorOccupants`; `CommitRootMove` finds E3 at both the destination and the
  source, so `AddDependency(E3, E1)` returns false twice.
- **Step 17.** The cycle test in `OrderAfterTraysOnPath` is `WouldCreateCycle(first event of the tray, root
  event)`, here `(E3, E2)`.
- **Step 33.** The reduction is `Dag::RemoveRedundantEdges` in `planner_core/event_dag.hpp`.

Other differences from this plan: the file has 71 steps; the page switches to one column below 1240 px, not
1000 px, and the step pane takes a share of the width (it is not a fixed 400 px) with code lines that wrap; `check.js` (the replay check) and `steps.fixture.js` (the engine's test data) live in the folder;
`site/scripts/sync-exercises.mjs` copies the folder into the built site, and tabs 04 and 05 link to it.

## 8b. Update to `main` at `8fa0cf517` (2026-12-08)

The page now describes `8fa0cf517`; where sections 3 and 4 name `86310aafb`, its paths or `Scheduler::Expand*`
members, read the following. The test's two scenario recordings, its initial state and the layout are
unchanged, so the DAG, the map and the three checks stand; the test itself changed only in its motion-planning
call after the recorded stages (`PlanMotions` is a free function). Still 71 steps, still 13 arrows added and 2
removed. Changes in the steps:

- **Job expansion** lives in `src/task_planning/job_expansion/job_expansion.cpp`, namespace
  `volley::scheduler::task_planning`. `ExpandJob` takes the plan as const, expands the job into a copy through
  the file-local `ExpandJobInto` and returns the copy, which `Plan()` adopts (`expansion_ctx`, then the shared
  `ctx`); the copy-and-restore in `Plan()` is gone. A `MOVE_TRAY` job reaches `ExpandReparkTrayJob` as a
  `TrayMoveRequest`. After `OrderAfterBayAndChargerEvents`, a fill move (destination without a tray) has its
  own ordering; this move names a tray, so `OrderAfterJobLeafEvents` runs as before.
- **AGV assignment** (`ad15b7cb4`): `AssignAgvs` records `assignable_agv_ids` and also runs for a rebalance that
  opens a bay; a round matches only the root tray moves; `ApplyNonTrayRootEvents` can hold a bay's transition to
  insert while an AGV stands in that bay, and `ChainAgvEvent` releases it after that AGV's departure;
  `OrderAfterTraysOnPath` also skips the arrow when it would reach back to the drive itself. None of these adds
  an arrow here: no transition exists, and at step 17 of section 4 the first cycle test already skips, while at
  step 23 neither test finds a cycle (E7 has no arrow out yet).
- **Names:** `ComputeTravelDuration` is a free function taking the `GarageServices`;
  `CheckRetrievedTraysCanLeaveBays` is `CheckRetrievedTraysCanBeReparked`; `ValidateEventSequence` and
  `PlanMotions` are free functions.

## 8c. Update to `main` at `b9654263d` (2026-12-14)

The page now describes `b9654263d`; where sections 3, 4 and 8b name `src/agv_assignment.cpp`, `Scheduler::`
members of AGV assignment or their old names, read the following. The test's two scenario recordings, its
initial state and the layout are unchanged (`diff` of the two exports), so the twelve events, the 13 arrows
added and the 2 removed, the map and the three checks stand; the test now runs AGV assignment through the helper
`AssignAgvsAndStore`, so its AGV recording is the context after `StoreAssignedPlan`. The page has **74 steps**
(71 before): three are new, and the order in which arrows are added and removed is the code's, unchanged.

- **AGV assignment is a module** (`f34aff56f`, `898c0b1d3`, `c47648933`, `1da9adf7e`):
  `src/task_planning/agv_assignment/{agv_assignment,costs,matching,move_ordering,bottleneck_assignment}.cpp`,
  free functions in `volley::scheduler::task_planning::agv_assignment`. Every AGV step cites its new file and
  function, with re-copied excerpts. Renames the steps use: `ScheduleAgvMoveToPickup` to `AddAgvPickupMove`,
  `ScheduleAgvLiftChange` to `AddAgvLiftChange` (with `LiftDirection`), `OrderAfterTraysOnPath` to
  `OrderPickupAfterBlockingTrays` (in `move_ordering.cpp`, given the route), `ComputeAgvAssignmentEdgeCosts` to
  the file-local `ComputeAssignmentEdgeCosts`, `ComputeAgvPickupDuration` to `ComputeApproachAndLiftDuration`,
  `MatchAgvsToTrayMoves` to `MatchReadyTrayMoves` (with `MatchAgvsOnTrayNodes` and
  `SolveBottleneckAssignment`), `OrderAllTransitionsAroundAgvLifts` to `OrderTransitionsAroundAgvLifts`; the
  round is `AssignReadyTrayMoves` and `AssignMatchedTrayMoves`; the three closing passes run in
  `OrderAssignedEvents`. Side tables renamed: `last_agv_by_node` to `last_occupying_agv_by_node`,
  `last_move_to_tray_event_by_agv` to `last_pickup_move_by_agv`; `pending_events` is now the table id
  `state.pending_events`.
- **The stage works on a copy.** New step 33: `Plan()` passes `MakeInput(*ctx)`, const references, and
  `AssignAgvs` classifies the AGVs and decides to run. New step 34: `CopyInputPlan` copies the DAG into an
  `AssignedPlan` and replaces each tray move by a copy; from there the cards E1, E2, E3 stand for the copies,
  and a new table `state.plan.first_event_by_tray` shows the copy that `OrderPickupAfterBlockingTrays` reads.
  Step 35 (the AGVs' start, formerly part of step 33) is `MakeAgvAssignmentState`. New step 72:
  `StoreAssignedPlan` re-points `last_event_by_entity` and moves the plan's DAG, `first_event_by_tray` and
  evictions into the context; the AGV stage's `check` moved there from the transition pass (now step 71).
- **Timing fix** (`e7e220098`): the pickup drive is timed on the route to the pickup pose
  (`ComputePathDuration`), and the loaded drive to the pose the AGV ends in (`ComputeTrayCarryDuration`). Only
  durations change; the matching here is recorded.
- **Other commits.** `b8cc62244` adds `route` to `TrayParkingPlan` (step 18 re-copied); clearing the root path
  does not use it, and the occupancy it adds is recorded only when tray assignment chooses where a tray without
  a destination parks, which this job does not do: no arrow changes. `9169604f3` (`Dag` holds its graph behind a
  `unique_ptr`): the `RemoveRedundantEdges` excerpt reads `*graph_`. `a2f1fc4a8` (a lift ordering that would
  cycle fails) adds a clause to step 71; `7bb987146` (32-bit node ids, `FindBayAtNode`) changes no step here. `plan_context.hpp` did
  not change.

## 8d. Update to `main` at `067f83ae5` (2026-12-16)

The page now describes `067f83ae5`; where sections 3, 4, 8b and 8c name `src/tray_assignment.cpp` or
`Scheduler::AssignTrays`, read the following. The test's two scenario recordings, its initial state and the
layout are unchanged (`diff` of the two exports), so the twelve events, the 13 arrows added and the 2 removed,
the map and the three checks stand; the test now runs tray assignment through the helper `AssignTraysAndStore`
(`test/include/scheduler/test/task_planning/tray_assignment.hpp`), so its tray recording is the context after
the tray stage's `StoreAssignedPlan`. The page has **76 steps** (74 before): two are new, and the order in
which arrows are added and removed is the code's, unchanged.

- **Tray assignment is a module** (`0933348fe`, `ca33bb5ec`, `2af0f1fc9`):
  `src/task_planning/tray_assignment/tray_assignment.cpp`, free functions in
  `volley::scheduler::task_planning::tray_assignment`; `TrayAssignmentState`, `CopyInputPlan`, `TrayDagWriter`
  and `ChainTrayEvent` are local to the file. Every tray step that cited `src/tray_assignment.cpp` cites the new
  file, with re-copied excerpts (`state.plan.event_dag` where the old code wrote `ctx.event_dag`,
  `ChainTrayEvent(state, tray_id, event)`, no `occupancy.has_value()` in `CommitRootMove`).
- **The stage works on a copy, as the AGV stage does.** Step 12 (formerly 12, the stage's state) now starts
  from `MakeInput(*ctx)` and names the state's `plan`. New step 13: `CopyInputPlan` copies the DAG into an
  `AssignedPlan`, replaces E1 by a clone and resolves `first_event_by_tray`, the evictions and
  `last_event_by_entity` to the clones; from there the card E1 stands for the clone. `ChainTrayEvent` writes the
  plan's `first_event_by_tray`, shown in a new table `tray.state.plan.first_event_by_tray` (label
  `state.plan.first_event_by_tray`, scope tray assignment; tables may now carry `label`, shown instead of the
  id, because the AGV stage has a table of the same name). Step 33 (formerly 32) returns the plan; new step 34:
  `StoreAssignedPlan` checks it (`ValidateAssignedPlan`) and moves the plan's DAG, `first_event_by_tray`,
  evictions and `last_event_by_entity` into the context. The tray stage's `check` moved there, and the tray
  stage's tables are cleared there (no longer in the first AGV step).
- **The AGV stage's first steps** (35, 36, 49, 74, formerly 33, 34, 47, 72): the context now holds the tray
  stage's clones, so the AGV stage copies those, and its `StoreAssignedPlan` re-points tray 13's
  `last_event_by_entity` entry from the tray stage's clone, not from the original E1.
- **`1dc2d2f49`**: `OrderAfterPriorOccupants` takes a pose's prior occupants in the order of their vertices
  (`SortEventsByVertex`). In this example every call finds at most one occupant other than the move itself (E2
  for E3; E3 for E1), so the order of the arrows does not change; step 27 (formerly 26) says so and shows the new loop.
- `Plan()` calls `AssignTrays`, then `StoreAssignedPlan`, and fails all jobs with "Failed tray assignments: …"
  if either fails (step 11 re-copied). Job expansion and the AGV module did not change: every other excerpt is
  verbatim at `067f83ae5` (checked line by line with `grep -F`).
- **After review:** a `check` names the table it compares by its exact id (`"ctx.first_event_by_tray"`, read by
  `check.js` and the engine's `findTable`, which no longer matches an id by its ending: with two tables ending
  in `.first_event_by_tray`, the match depended on the order of the table list). The fixture's `?broken` line
  runs only in a browser, so `node check.js steps.fixture.js` replays the fixture (and reports its deliberate
  failures).

## 9. Rules for every agent

- Change files only under `presentations/scheduler_package/` and only the ones this plan gives you.
- Do not commit, stash, switch branch or otherwise change git state: the repository has unrelated uncommitted
  work in other folders, which must not be touched.
- To look at the page use the preview server `scheduler-exercises` (`.claude/launch.json`, port 8012, serves
  `presentations/scheduler_package/exercises/`), then `/event_dag/`. Close every browser tab you open.
- Do not stop to ask questions; make the call and record it in your hand-back.
- Hand back: what you built or changed, what you verified and how, what you could not verify, and every place
  where you disagree with this plan.
