# Scheduler Engineering Guide

A guide to the volley `scheduler` for an engineer who knows C++ and ROS 2, is new to the scheduler, and will change its code. It explains how one `Plan()` call turns a list of jobs into a timed, dependency-ordered schedule, how Dispatch uses that schedule, how to build, test, debug and simulate a change, and where the scheduler core refactor stands. Every tab describes volley `main` at `067f83ae5` (2026-12-16) and says so in its opening box.

| Group | Tab | Type | What it covers |
|---|---|---|---|
| Start here | [01 Overview](site/src/content/01-overview.html) | explanation | What the scheduler does, the five stages in one picture, the node and its interfaces, one job followed end to end, the package map, the glossary, known limitations and a reading guide by goal |
| Concepts and data | [02 Garage model](site/src/content/02-garage-model.html) | explanation | The physical garage and its frames; node, heading, pose, vertex; `Layout`, `PoseGraph`, `GarageGraph`, `CollisionTable`; `DiscreteGarageState` (check, then mutate); VRCs end to end |
| | [03 Layout file](site/src/content/03-layout-file.html) | reference | The site layout YAML block by block: key, type, meaning, reader, parser check; validation; the layouts on `main`; known issues |
| | [04 Plan call and data](site/src/content/04-plan-call.html) | explanation + reference | The `Plan` service and its messages, objects and ownership, `Plan()` step by step, the base-schedule reservation, how a failure travels back, events and `ApplyTo`, `EventDag`, `PlanContext` |
| The pipeline | [05 Task planning](site/src/content/05-task-planning.html) | explanation | Stages 1–3: job expansion (one template per job type), tray assignment, AGV assignment, the checks before motion planning, bays, VECS and VRC access order |
| | [06 Motion planning](site/src/content/06-motion-planning.html) | explanation | Stage 4: `PlanEventTrajectories`, `safe_interval_path_planning::AgvPlanner` and the safe-interval table, `GarageTimeline`, the cost model and its parameters, the static searches, failure reasons |
| | [07 Action graph](site/src/content/07-action-graph.html) | explanation | Stage 5: why a timed plan is not enough, how `BuildActionGraph` builds the action DAG, VRC commands and their order, what goes over the wire, persistent planning |
| | [08 Dispatch](site/src/content/08-dispatch.html) | explanation | The `central` package from the scheduler's side: job life cycle, when Dispatch plans, every response check, executing the schedule, VRC tracking and gate safety |
| Working on the code | [09 Build, test and debug](site/src/content/09-build-test-debug.html) | how-to | Build the planner packages, run the tests and the scenario-file tests, the plan viewer, what the tests cover, debug a failed plan, compare before and after, codebase idioms, a reading route |
| | [10 Simulation](site/src/content/10-simulation.html) | how-to + explanation | What runs in a simulation, the layouts it covers, scenario and events files, recipes, the system tests, checking a scheduler change in simulation |
| Change and background | [11 Refactor](site/src/content/11-refactor.html) | status and decisions | The scheduler core refactor (SW2-482): what has landed, what is in progress, what is proposed, the invariants, open decisions and live risks, remaining renames |
| | [12 Theory and design notes](site/src/content/12-theory.html) | optional reading | Graphs and partial orders, action dependency graphs from first principles, MAPF versus what the scheduler solves, an evaluation of the event-graph strategy, design notes |

**Read it as a website.** The tabs are HTML sources in `site/src/content/`, the single source of truth. `site/` builds them into one page: twelve tabs in five groups, a sticky contents sidebar that follows your position, search across all tabs (`Ctrl K`), figure pan and zoom, and links computed at build time for section and figure references and for keywords (`PlanContext`, `Vertex`, `first_event_by_tray`, ...), with hover cards that show the declaration from the snapshots. Section and figure numbers are computed too, so moving a section never leaves a stale reference. Build with `cd site && npm ci && npm run build`, then open `site/dist/index.html`; [`site/README.md`](site/README.md) has the editing conventions and the checks.

**Present it as slides.** [`deck/`](deck/README.md) is a reveal.js deck for stakeholders new to the scheduler, built from the same palette, fonts and figures. Build with `cd deck && npm ci && npm run build`, then open `deck/dist/index.html`. Its figures are its own (`deck/figures/`). `figures/58_tray_dataflow.svg` draws the same before-and-after comparison as the deck's `a07_tray_dataflow`; no tab and no slide uses it, and it stays in the figure viewer.

**Watch the event DAG get built.** [`exercises/event_dag/`](exercises/event_dag/README.md) is a standalone, step-by-step replay of how `Scheduler::Plan()` builds the event DAG for one MOVE_TRAY job (tray 13 behind two blocking trays, from the stage test `TrayAssignment.ResolvesManyBlockersThenAssignsAgvs`), checked against that test's recorded DAGs. Tabs 04 and 05 link to it; the site build copies it to `site/dist/exercises/`. Open `exercises/event_dag/index.html`, or the site; `node exercises/event_dag/check.js` replays and checks its data.

**How the site was reworked.** `docs_plan/PLAN.md` is the plan of the 2026-11 rework (twelve tabs, page pattern, level-of-detail rules). The delta update to `86310aafb` on 2026-12-03 followed `docs_plan/UPDATE-2026-12-03.md`, the one to `8fa0cf517` on 2026-12-08 (site, deck and exercise) followed `docs_plan/UPDATE-2026-12-08.md`, the one to `b9654263d` on 2026-12-14 followed `docs_plan/UPDATE-2026-12-14.md`, and the one to `067f83ae5` on 2026-12-16 followed `docs_plan/UPDATE-2026-12-16.md`. The per-agent hand-off and review notes of the first rework and the first update (`docs_plan/handoff/`, `docs_plan/review/`) and the Markdown copies of the old nine-tab site (`md/`) were removed on 2026-12-03; they are in git history, last present in `685cb80`.

![Planning pipeline](figures/01_pipeline.svg)

## Sources

The site's statements were checked against an export of volley `main` at `067f83ae5` (2026-12-16; first at `0c91dfda0`, 2026-11-24, then updated with the diff to `86310aafb`, 2026-12-03, from there to `8fa0cf517`, 2026-12-08, from there to `b9654263d`, 2026-12-14, and from there to `067f83ae5`). The hover cards and some figures read snapshots of that export in `sources/`, so rebuilding after a refresh updates them:

| Snapshot | Package | Holds |
|---|---|---|
| `repomix-scheduler.xml` | `planner/scheduler` | headers, sources, tests, the scenario initial states, one plan scenario as a format example, CMake, `package.xml` |
| `repomix-planner-core.xml` | `planner/planner_core` | events (`schedule_events`), `Dag` and `EventDag` |
| `repomix-motion-planner.xml` | `planner/motion_planner` | `event_trajectory_planner`, `safe_interval_agv_planner`, `safe_interval_path_planning`, `garage_timeline`, `trajectory`, `best_first_search`, `tray_path_search`, `agv_arrangement_under_trays`, `static_path_planning`, `traversability_mask`, `planning_inputs` |
| `repomix-cost-functions.xml` | `planner/cost_functions` | `Trapezoid`, `MotionCostModel`, motion runs (tests excluded) |
| `repomix-common-ros.xml` | `common_ros` | `DiscreteGarageState`, `Layout`, `PoseGraph`, `GarageGraph`, `CollisionTable`, the occupancy and safety checkers (tests excluded) |
| `repomix-central.xml` | `central` | Dispatch, the execution state, the garage tracker (tests excluded) |
| `repomix-interfaces.xml` | `interfaces` (all interface packages) | every `.msg` and `.srv` |
| `repomix-launcher.xml`, `repomix-sim.xml`, `repomix-vis.xml`, `repomix-scenario.xml` | `launcher`, `sim`, `vis`, `scenario` | launch and parameter files, the simulator, the visualiser, the scenario package (filtered) |
| `5675_pecos_combined.yaml` | `config/site_config/layouts` | the layout the map figures draw (28 nodes, 37 edges; bay order `[7, 21]`) |

Figures 34, 35, 37 and 38 are computed from `repomix-scheduler.xml`.

**Refreshing the snapshots** after `main` moves (read-only on the volley clone; the export is a plain copy):

```bash
mkdir -p /tmp/volley-main
git -C ~/volley archive origin/main src | tar -x -C /tmp/volley-main
git -C ~/volley rev-parse origin/main > /tmp/volley-main/MAIN_SHA
docs_plan/tools/refresh_snapshots.sh /tmp/volley-main          # rewrites sources/repomix-*.xml (needs repomix)
cp /tmp/volley-main/src/config/site_config/layouts/5675_pecos_combined.yaml sources/
python3 docs_plan/tools/check_definitions.py                    # every hover-card extract still found
python3 scripts/diagrams/build.py 34 35 37 38                   # figures computed from the snapshot
```

The per-file include and ignore policy is in `docs_plan/SNAPSHOT_POLICY.md`. Then re-check the tabs against the new commit and update the "Checked against" line of each.

## Conventions

Math is TeX inside `<span class="math">` (inline) or `<div class="math">` (display), rendered to MathML at build time; *italic lowercase* symbols are scalars, **bold lowercase** symbols are vectors, and **bold uppercase** symbols are matrices. Each new quantity is defined in the surrounding text or symbol table. Code identifiers are kept in code font because they are literal C++ names. Code is cited by file and symbol, never by line number; an old name appears once, as "renamed from". Units are shown for geometry and time. Figure axes and scales are marked illustrative unless grounded in layout source data.

## Figures

All figures are generated by one script and share one visual system:

```bash
pip install fonttools brotli pyyaml
python3 scripts/diagrams/build.py          # every figure, figures/light/, the theme map and CSS, figures/viewer.html
python3 scripts/diagrams/build.py 13 15_   # only figures whose file name starts with these
```

- **Hand-authored SVG, measured text.** Labels are measured with the real font metrics and the canvas is sized from what was drawn, so nothing is clipped or runs past the border. The build prints a warning if any two labels overlap.
- **Fonts embedded.** The used glyphs of JetBrains Mono (code) and IBM Plex Sans (prose) are subset and embedded as WOFF2, so a figure looks the same everywhere. Licences: `scripts/diagrams/fonts/`.
- **Light and dark.** Figures are drawn in the dark palette; `scripts/diagrams/lightmode.py` derives the light theme (`figures/light/*.svg`, `figures/theme-map.json` and the page CSS `site/src/styles/figures-light.css`), so the site, the gallery and the deck switch figures and animations with their theme toggle. A partial build rewrites the light copies of the figures it built and the shared map and CSS; only a full build rewrites `figures/viewer.html`.
- **Animation.** Elements drawn inside `with d.at(first, last):` show only for those steps and `d.step(caption)` adds a step; the website inlines such figures with play / step / reset controls, zoom and pan in place and a full-screen mode (a standalone SVG steps with the arrow keys; the gallery shows the last step).
- **Pan / zoom.** The website opens any figure full screen with pan and zoom. [`figures/viewer.html`](figures/viewer.html) is an offline gallery of every registered figure with scroll and pinch zoom, drag to pan and arrow-key navigation, grouped by the tab that shows it.
- **Theme.** Palette from the ui-ux-pro-max-skill *Developer Tool / IDE* colour set (dark slate surfaces, green accent) with sky / violet / amber / teal / pink as categorical colours; typography from its *Developer Mono* pairing. Tokens live in `scripts/diagrams/theme.py`.
- **Status badges.** Every figure says what it is: `AS-BUILT`, `IN PROGRESS · ON A BRANCH, NOT ON MAIN`, `PROPOSED · NOT IMPLEMENTED`, `ILLUSTRATIVE`, `SCHEMATIC`, `CONCEPTUAL`, `ANALYSIS`, or one of the Pecos YAML badges (`components.BADGES`).
- **Pecos maps** read `sources/5675_pecos_combined.yaml` directly. Stalls are drawn with the layout's XL parking window; AGVs, trays and payloads are always hypothetical.
- **Only used figures are registered.** A figure no tab shows is either deleted (when it is stale) or kept as a function with its `@figure(...)` decorator commented out (when it is still true), so the gallery shows what the site uses. The unregistered ones are `04_dependencies` (`fig_flow.py`), `15_facility_scenario` and `15_agv_approach_and_pickup` (`fig_facility.py`), `54_partial_order_parallel` (`fig_concepts.py`) and `81_boost_pose_graph` (`fig_garagemodel.py`); `grep -n '# @figure' scripts/diagrams/fig_*.py` lists them.

| Module | Draws | Tabs |
|---|---|---|
| `fig_flow.py` | 01 `Scheduler::Plan` pipeline | 01 |
| `fig_misc.py` | 03 schematic garage: sequential tray moves | 11 |
| `fig_uml.py` | 12 `ScheduleEvent` hierarchy, 13 ROS service and message composition | 04 |
| `fig_facility.py` | 15 Pecos facility graph, 15 blocking tray example, 16 `DiscreteGarageState` bridge | 02, 05 |
| `fig_code.py` | 20 the scheduler node and its interfaces, 21 runtime objects and lifetimes, 22 `Plan()` control flow, 24 events per job type | 01, 04, 05 |
| `fig_code2.py` | 23 `working_state` replay, 25 how job expansion adds DAG edges, 26 one RETRIEVE job through every stage | 01, 05 |
| `fig_code3.py` | 27 `AssignTrays` decision flow, 28 occupancy becomes dependencies, 29 matching AGVs to tray moves, 30 what one AGV assignment adds, 31 `OrderAgvMovesAfterBlockingAgvs` | 05 |
| `fig_code4.py` | 32 trajectories to `ActionNode[]`, 33 bay states and rebalancing, 34 coupling matrix and 35 test entry points (both parsed from the snapshot) | 05, 07, 09, 11 |
| `fig_jobs.py` | 36 the expansion loop, 37 job building blocks and 38 job-function data flow (parsed from the snapshot), 40–50 one 2D scenario per job type | 05 |
| `fig_concepts.py` | 51 `Layout` vs `GarageGraph`, 52 `CollisionTable`, 53 topological ordering | 02, 04 |
| `fig_trayassign.py` | 55 `ChooseEmptyTray`, 56 `AssignDestinationAndUnblockingMoves` | 05 |
| `fig_proposal.py` | 58 tray-assignment data flow (deck only), 60 the `tray_assignment` module of SW2-1203 (on `main`), 99 swappable motion planners | 11, deck |
| `fig_context.py` | 61 `PlanContext` anatomy, 62 its life cycle, 69 `scheduled_jobs`, 70 `last_event_by_entity`, 71 `first_event_by_tray`, 73 `ScheduledJobData` UML, 74 `ScheduledJobData` on a 2D example | 04 |
| `fig_eventdag.py` | 63 `EventDag` and the `Dag` family, 64 storage and event identity, 65 operations, 66 the work queue, 67 `TrayMove::ApplyTo`, 68 how `EventDag` orders events | 04 |
| `fig_garagemodel.py` | 75 the four garage-model classes, 76 a `GarageGraph` `Vertex`, 77 `CollisionTable` storage, 78 headings, 79 node, pose, vertex, 80 asset types | 02 |
| `fig_posegraph.py` | 148 how vertices and edges are built from the layout | 02 |
| `fig_frames.py` | 115 AGV and garage coordinate systems | 02 |
| `fig_layout.py`, `fig_layout2.py` | 105 who reads the layout file, 106 the Pecos YAML and its map; 109 resource windows, 110 edge classification, 111 layout validation | 03 |
| `fig_reserve.py` | 116 reserving what the running schedule uses, 117 replaying one `AgvMove` to `ApplyEvent`, 122 what closing a node does | 04 |
| `fig_messages.py` | 118 a `PlanRequest` on the time line, 119 `base_state` records, 120 `SchedulerJob` fields by writer, 121 `ActionNode` and `AgvCommand` | 04 |
| `fig_motion.py` | 91 the pipeline order, 92 a `GarageTimeline`, 93 `PlanEventTrajectories` step by step, 94 trapezoid timing, 97 prioritized planning with safe intervals, 98 conflict-based search on the same example (theory) | 06, 12 |
| `fig_mpcode.py` | 100 the event trajectory planner and its collaborators, 101 `BestFirstSearch` and its environments, 102 `GarageTimeline`, `Trajectory` and `Motion` (UML) | 06 |
| `fig_searches.py` | 142 `BuildTraversabilityMask`, 143 `tray_path_search`, 144 `FindAgvArrangementUnderTrays` | 06 |
| `fig_adg.py` | 84 why a timed plan needs an ADG, 85–86 and 88–90 ADG theory, 87 the action DAG the scheduler builds, 187 VRC commands in the action DAG | 07, 12 |
| `fig_actiondag.py` | 126 building the action DAG, motion by motion | 07 |
| `fig_dispatch.py` | 123 central components, 124 one plan call seen from Dispatch, 175 dispatcher status, 176 a job's life cycle, 177 response checks, 178 from a ready node to a command | 08 |
| `fig_sim.py`, `fig_sim2.py`, `fig_sim3.py` | 127–129, 131 and 133–139: on site and in simulation, one scenario run, collision volumes, files to processes, the Pecos sandboxes, site kinds, event feeds, scenario families, the workflow, parking a car | 10 |
| `fig_formulation.py` | 125 four kinds of edge in the event DAG | 12 |
| `fig_deck.py`, `fig_deck_arch.py`, `docstyle.py` | the deck's own figures (`deck/figures/`): the running example `d01`–`d07` and the architecture figures `a01`–`a13` in the card style of `docstyle.py`; not registered for the site | deck |
| `svgkit.py`, `components.py`, `facility.py`, `theme.py`, `icons.py`, `snapshot.py` | SVG engine, shared components (UML boxes, event boxes, code panels, legends, badges), YAML map renderer, colour tokens, icons, snapshot parser | |
| `registry.py`, `build.py`, `viewer.py`, `lightmode.py` | figure registry, build entry point, offline gallery (figure order and numbers are read from `site/src/content/*.html`), light theme | |

All modules are in `scripts/diagrams/`. File-name numbers are stable ids, not the figure numbers in the tabs; each tab numbers its own figures in reading order.

The Matplotlib scripts from earlier versions are kept in `scripts/legacy/` for reference only; they are superseded and refer to Markdown documents that no longer exist, so do not run them.
