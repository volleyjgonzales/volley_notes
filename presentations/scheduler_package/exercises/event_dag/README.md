# Event DAG exercise

A standalone page that replays how `Scheduler::Plan()` builds the event DAG for one job, one step at a time. Each
step shows the DAG so far (every event as a card with all its fields), the function that acts and a few lines of
its code, what it reads and what it writes, the garage as that stage's `working_state` sees it, and the side
tables that carry information between steps (`first_event_by_tray`, `last_event_by_agv`, ...). The reader is
the engineer the Scheduler Engineering Guide is written for; the page goes with tab 04 ("How the DAG grows
during `Plan()`") and tab 05 (task planning), which link to it. It describes volley `main` at `067f83ae5`
(2026-12-16), the same commit as the guide.

The plan the page was built from, with the full trace and the full data contract, is
[`../../docs_plan/EXERCISE-EVENT-DAG.md`](../../docs_plan/EXERCISE-EVENT-DAG.md).

## The example

The example is the scheduler's stage test `TrayAssignment.ResolvesManyBlockersThenAssignsAgvs`
(`src/planner/scheduler/test/src/stages/tray_assignment_tests.cpp`) on the `275_sunrise_b` layout: two AGVs,
eight empty trays, and tray 13 at P2150 to be moved into bay B2068 while trays 11 and 10 stand on its way out.
It was chosen because the test records the DAG at three points (before tray assignment, after it, and after AGV
assignment), so the page can compare its own result with what the code produced at each of them.

The test builds its one event by hand. The page starts one step earlier, with the job that produces that event:
a MOVE_TRAY job for tray 13 to 2068 at heading 0, with `allow_reciprocal` false. The page then goes through five
stages: the request, job expansion, tray assignment (two blocker moves and the root move), AGV assignment (two
AGVs, nine AGV events, the redundant edges removed) and what `Plan()` does after the stages. Each of the two
assignment stages works on a copy of the DAG that `Plan()` then stores in its context. It ends before motion
planning, after 76 steps.

## What is recorded, read from the code, or inferred

Every statement on the page is one of three kinds, kept apart:

| Kind | What it covers | Where it comes from |
|---|---|---|
| Recorded | The events, the edges and `first_event_by_tray` after each stage | The test's scenario recordings (`test/scenarios/task_planning/tray_assignment/` and `.../agv_assignment/ResolvesManyBlockersThenAssignsAgvs.yaml`) |
| From the code | The order of the calls and what each call does | Reading the code at `067f83ae5` |
| Inferred | Anything that depends on a search result the recordings do not show, such as an AGV's route or the order inside the parking search | Reasoning from the code; every such step carries an `inferred` note, shown in its own style |

Job expansion is not recorded at all (the test starts after it), so its steps come from the code only, and the
page says so. Nothing was built or run: the page is a reading of the code, checked against the recordings.

The three steps that carry a `check` compare the replayed DAG and `first_event_by_tray` with the recording and
show the result on the page, so the page proves its own end states.

## Files and owners

| File | What it is |
|---|---|
| `index.html` | Page shell; loads `exercise.css`, then `steps.js` (or `steps.fixture.js`), then `engine.js`, by relative path. Holds the link back to the guide. |
| `exercise.css` | Styles, light and dark, palette copied from `site/src/styles/site.css` |
| `engine.js` | The renderer and the stepper. Generic: it knows nothing about schedulers, and every word and number on the page comes from the data file. |
| `steps.js` | All content and data: the job, the events, the map, the tables and every step |
| `steps.fixture.js` | A small data file of the engine's own, for working on the engine (`?fixture`) |
| `check.js` | Node script that replays `steps.js` and checks it (below) |

There is no build step, no library, no network access and no web font: the folder opens from `file://` and
from any static server. To change what the page says, change `steps.js`; change `engine.js` only to change how
every step is shown.

## The data contract in brief

`steps.js` is one statement, `window.EXERCISE = { ... };`, JSON-compatible. `meta` holds the title, the intro,
the commit and the test; `job` the job card; `stages` the five stages; `nodes` every event that will ever
exist, with its fixed grid position, its fields and the `to_string` pattern of the recording; `tables` the side
tables (`id`, `scope`, `note`, and an optional `label` shown instead of the id, for two tables of the same
name in different stages); `map` the garage to scale and the initial positions of its tokens (below). Each entry of `steps` names its stage, a title, the
function and file, up to 90 words of text, optional verbatim code (12 lines at most), what it reads and writes,
and what it changes: `dag` (nodes and edges added, fields set, edges marked redundant or removed, repeated
`AddDependency` calls), `tables`, `map`, an optional `inferred` sentence and an optional `check`. The state at a
step is the result of replaying every step up to it; the engine keeps no other state. The full contract is
section 6 of the plan.

### The map (`map`, and `move` on a node)

The map is drawn to scale, in metres, in the style of the ticket figures (for example
`tickets/SW2-1324_rebalance_fewer_agvs_than_bays/figures/03_route_eviction.svg`). Everything comes from the data:

| Key | What it holds |
|---|---|
| `map.nodes[]` | `id`, `x`, `y` (metres, from the layout file), `type`, `label` (`P2150`), `headings` (the first one is the node's drawing heading), and optionally `size` ([along the heading, across], metres: the parking window of the node's `max_resource_size`), `door` (a bay: its door is drawn on the side facing its neighbour), `show_label` (label a dot) |
| `map.edges[]` | `[a, b]` pairs between node ids: thin lines through the centres; an edge between two nodes without a footprint (or a door node) also gets an aisle band |
| `map.view` | `x` and `y` ranges in metres, `y_up` (true: larger y at the top, as in the plan viewer and the ticket figures), `unit`, `tick` (labelled grid step) |
| `map.kinds` | Per token kind (a key of `map.initial`): `role` (CSS class `role-<role>`, which picks the colours), `size` [length, width] in metres, `prefix` of the id pill (`t`, `a`), and the flags `carrier` (drawn over what it stands under, dashed under a load), `vacated` (show a dashed outline where one stood when the stage began), `ordered` (number its moves when the DAG orders them), `emphasis` (ids drawn bold) |
| `map.legend[]` | `[style, text]` rows; style is `type:<node type>`, `kind:<kind>`, `raised:<kind>`, `vacated:<kind>`, `path`, `move:<kind>`, `move:<kind>:carried`, `start` or `goal` |
| `map.caption` | One line under the legend: what is drawn, to what scale, from which file |
| `map.initial` | Where every token stands at a reset: `{ kind: { id: node } }` |
| `nodes.<id>.move` | Optional, on an event that moves a token: `{ token, id, from, to, heading, carrier_field }`. `token` names the kind (`"tray"` matches `trays`), `from` and `to` are map nodes, `heading` is the goal heading (default: the goal node's), and `carrier_field` names the field that says who carries it (`"Agv ID"`): while it holds its first value the move is drawn as a dashed planned move, after that as the solid "AGV carrying" arrow |

For every node in the DAG that has `move`, the map draws a curved arrow from the start to the goal, labelled with
the node id, cut where it enters the footprints at its ends so the tokens stay visible. The step that creates
the node marks the start (a ring round the token) and the goal (a dashed footprint with its front chevron); a
node's arrow is emphasised at the step that creates it, focuses on it or sets one of its fields, and faded
otherwise. Hovering a card shows its arrow, start and goal; hovering an arrow highlights its card; clicking
either goes to the step that created the node. A step's `map.path` is drawn along the graph; where two of its
nodes are not neighbours, the shortest walk between them is drawn dotted (the data does not say which way it
goes). Headings follow the layout: heading 0 faces +y and angles grow counter-clockwise, so 90 faces -x.

## Open it

- With the preview server `scheduler-exercises` (`.claude/launch.json`, port 8012, serves `exercises/`): open
  `http://localhost:8012/event_dag/`.
- Through the built site: `cd ../../site && npm run build` copies `exercises/` into `site/public/exercises`
  (`scripts/sync-exercises.mjs`, run by `predev` and `prebuild`) and so into `site/dist/exercises/`. Open the
  guide and follow the link in tab 04 or 05, or open `site/dist/exercises/event_dag/index.html` directly.
- From disk: open `index.html`.

A link back to the guide ("← Scheduler Engineering Guide") shows above the page only in the copy inside a
built site, where `../../index.html` is the guide. A few lines of script in `index.html` decide it from the
address: the path must end in `exercises/event_dag/` (or `.../index.html`), and the folder above `exercises/`
must be the server root over http(s) or a folder named `dist` from disk. Opened from this folder, from the
`scheduler-exercises` server, or from a site hosted under a sub-path, the link stays hidden rather than dead.

The URL hash holds the step (`#step-17`). `?fixture` loads `steps.fixture.js` instead of `steps.js`.

## Change or add a step

1. Edit `steps.js`. Keep the three kinds of statement apart: give a step an `inferred` sentence when it depends
   on a search result the recordings do not show. Keep the text within 90 words and in the guide's style
   (`docs_plan/PLAN.md` section 6). A new event goes into `nodes` with a free grid position.
2. Run the check from this folder or any other:

   ```bash
   node check.js                 # replays ./steps.js
   node check.js other-steps.js  # replays another data file
   ```

   It checks that every node, edge, field, table and map id exists when a step uses it, that the map is to
   scale (no `offmap`, every node inside `map.view`), that every `move` starts where its token stands and some
   step puts the token at its goal, that no edge is added twice, the word and code-line limits, that the edges the steps remove are exactly the transitive reduction
   of the edges they add, and that the DAG and `first_event_by_tray` at each `check` step equal the recording.
   It prints one line per check and ends with `ALL CHECKS PASSED` (exit code 0), or with `FAIL` and the list of
   problems (exit code 1). It reads nothing outside this folder.
3. Open the page and step through the change; the engine also reports a malformed data file in a banner at the
   top. Rebuild the site (`npm run build` in `site/`) to update its copy.

## When `main` moves

The page is checked against `067f83ae5` (2026-12-16; before that `b9654263d`, 2026-12-14, `8fa0cf517`,
2026-12-08, and `86310aafb`, 2026-12-03). After the guide moves to a newer commit, re-read the diff of these
sources and update the steps they affect, then `meta.checked` and the commit in `map.caption`:

- `planner/scheduler/src/scheduler.cpp` (`Plan`) and `src/task_planning/job_expansion/job_expansion.cpp`
  (`ExpandJob`, `ExpandJobInto`, `ExpandReparkTrayJob`, `CheckReparkDestination`,
  `OrderAfterBayAndChargerEvents`, `CheckRetrievedTraysCanBeReparked`), all free functions in
  `volley::scheduler::task_planning`;
- `include/scheduler/plan_context.hpp` (`AddChainedEvent`, `ChainAfterLastEntityEvent`,
  `OrderAfterJobLeafEvents`);
- `src/task_planning/tray_assignment/`, free functions in `volley::scheduler::task_planning::tray_assignment`:
  `tray_assignment.cpp` (`MakeInput`, `AssignTrays`, `StoreAssignedPlan`, and the file-local `CopyInputPlan`,
  `TrayAssignmentState`, `TrayDagWriter`, `ChainTrayEvent`, `SortEventsByVertex`, `ValidateAssignedPlan`),
  `root_path.cpp` (`PlanRootMove`, `FindRootTrayPath`, `PlanRootPathClearing`), `blocking_trays.cpp`
  (`FindTrayParkingPlan`), and the header `include/scheduler/task_planning/tray_assignment/tray_assignment.hpp`
  (`Input`, `AssignedPlan`);
- `src/task_planning/agv_assignment/`, all free functions in `volley::scheduler::task_planning::agv_assignment`:
  `agv_assignment.cpp` (`MakeInput`, `AssignAgvs`, `CopyInputPlan`, `MakeAgvAssignmentState`,
  `AssignReadyTrayMoves`, `AssignMatchedTrayMoves`, `AssignAgvToTrayMove`, `AddAgvPickupMove`,
  `AddAgvLiftChange`, `ChainAgvEvent`, `OrderArrivalAfterPriorOccupant`, `OrderAssignedEvents`,
  `StoreAssignedPlan`), `costs.cpp` (`ChoosePickupPose`, `ComputeAgvAssignmentCost`,
  `ComputeTrayCarryDuration`), `matching.cpp` (`MatchReadyTrayMoves`, `BuildAgvOrderDag`),
  `move_ordering.cpp` (`OrderPickupAfterBlockingTrays`, `OrderAgvMovesAfterBlockingAgvs`,
  `OrderTransitionsAroundAgvLifts`), `bottleneck_assignment.cpp` (`SolveBottleneckAssignment`), and the headers
  `include/scheduler/task_planning/agv_assignment/agv_assignment.hpp` (`Input`, `AssignedPlan`) and
  `assignment_state.hpp`;
- `src/move_events.cpp` and `src/travel_duration.cpp` (`ComputeTravelDuration`);
- `src/validation.cpp` (`ValidateEventSequence`) and `src/motion_planning.cpp` (`PlanMotions`), which the last
  step names;
- `planner/planner_core/include/planner_core/schedule_events.hpp` and `event_dag.hpp`;
- `common_ros/include/common_ros/garage_occupancy_checker.hpp`;
- the test, its two scenario recordings, its initial state
  (`test/scenarios/initial_states/275_sunrise_b/two_agvs_eight_empty_trays_tray_13_at_p2150.yaml`), the test
  helpers that run each assignment stage and store its plan (`test/include/scheduler/test/task_planning/`
  `tray_assignment.hpp` and `agv_assignment.hpp`: the recordings are the context after `StoreAssignedPlan`) and
  the layout `src/config/site_config/layouts/275_sunrise_b.yaml`.

If a recording changed, copy its events, edges and `first_event_by_tray` into the matching `check` and run
`node check.js`: a mismatch names the step and lists both sides. Code excerpts are verbatim, so re-copy any
whose function changed.
