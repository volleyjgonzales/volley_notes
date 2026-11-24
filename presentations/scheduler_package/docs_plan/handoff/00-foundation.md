# Stage 1 hand-off: foundation

Done on 2026-11-24 against `main` at `0c91dfda0` (export in the session scratchpad, `MAIN_SHA` in it).
`npm run build`, `npm run check` and `npm run verify` pass; `node scripts/check-dist.mjs` on `dist/index.html`
reports 12 tab panels, 5 group labels, 604 unique ids, no dangling `#` links.

## What changed

**Snapshots (`sources/`).** All eleven `repomix-*.xml` regenerated from the export with the policy each one used
before (table below), by `docs_plan/tools/refresh_snapshots.sh <export>`; running it again reproduces the files
byte for byte. `5675_pecos_combined.yaml` replaced by the `main` copy (one difference: bay 7 gained
`prioritization_value: 1`, commit `6246531ca`, so the bay order is `[7, 21]`; the Layout file tab and
`fig_layout.py` still say Pecos sets no value and the order is `[21, 7]`).
Sizes before → after (bytes): scheduler 383,791 → 488,503 (new initial-state YAMLs under the same
`test/scenarios/initial_states/**` rule), motion-planner 252,346 → 151,912, interfaces 76,129 → 99,542
(`external_interfaces`, new on 2026-11-10, is inside `src/interfaces` and was packed by the same "whole folder"
rule), common-ros 379,557 → 348,838 (files removed on `main`), scenario 86,630 → 80,628, the others within a
few percent.

**Hover cards (`site/src/data/definitions.yaml`).** Every entry builds again; list below.
`docs_plan/tools/check_definitions.py` checks all entries against the snapshots in a second.

**Figure scripts (parser breakage only, no redesign).**
- `fig_jobs.py` (figures 37, 38): `ExpandCleanGarageJob` → `ExpandClearWaypointsJob` (commit `6e3cfa56d`),
  `FindAgvUnderTrayAssignment` → `FindAgvArrangementUnderTrays` in the method / call-column lists and the
  column legend of 37.
- `fig_code4.py` (34, 35): the coupling-matrix columns that matched removed functions now match
  `tray_path_search::FindPath|FindPathToOpenSpace|FindNearestEmptyTray` (column "Tray", was "SSS" =
  SingleSourceSearch), `BuildTraversabilityMasks?` ("Mask", was "Static" = BuildStaticObstacleFilter) and
  `FindKeepOutMask|keep_out_masks` ("mask", was "filt"); footnotes name `0c91dfda0`.
- `fig_sim2.py` (133): the third panel reads `5675_pecos_combined` / `5675_pecos_combined_full_start_in_auto`
  (the sandbox_combined layout and scenarios were removed in `a985c9376`).
- `viewer.py`: read the twelve new content files (it read the nine old ones at import time, which made every
  figure build fail after the move) and label the gallery groups with the new tab names.
- Rebuilt: 34, 35, 37, 133 (38 came out identical). Not rebuilt: `figures/viewer.html`.

**Content (`site/src/content/`).** Nine old files replaced by twelve, sections moved verbatim by
`docs_plan/tools/move_sections.py` exactly as PLAN.md section 4.1 lists them. Its check, printed at the time:
558 ids before and after, identical multiset; 141,107 words of content before, 141,901 after of which 794 are
the new intro and scope placeholders, so the moved content is 141,107 words (comments and `<h1>` excluded).
The script is a record: the old files are deleted, so it cannot run again (`content.orig` in the session
scratchpad holds the old files; `git show HEAD:…` also has them). Each new file has a header comment, `<h1>`,
placeholder `<p><em>` intro and placeholder `blockquote.scope`. Old preambles went to the file that got most of
the old file's sections (PLAN.md 10.2). The 24 `#doc-background` / `#doc-proposal` / `#doc-verification`
links were rewritten by `docs_plan/tools/retarget_doc_links.py`: href and link text only.
`#doc-background` went to the tab holding the sections the sentence cites: `11-refactor.html` (3 links to
garage-model, 2 to overview, 1 to plan-call) and `12-theory.html` (1 to garage-model).

**Site shell.**
- `docs.ts`: twelve entries, `DocNum` '01'–'12', `group` (five `GROUPS`), new prefixes and summaries, no `parts`
  (all old `first` ids moved to other tabs), `DOC_ALIASES` for the three old keys.
- `index.astro`: top bar in two rows (brand / search / theme, then the tab strip); the strip has five groups,
  each a small label over its tabs; kicker "Group · Tab NN of 12"; footer shows Previous / Next tab cards
  instead of all other tabs; aliases passed to the page as JSON; brand links to `#doc-overview`.
- `app.js`: old-key hash redirect (`replaceState`), open enclosing `<details>` before scrolling to a target
  (links, search results, hash on load, back/forward), scroll spy skips headings in a closed `<details>`, keys
  `1`–`9` / `0` / `[` `]`, the tab strip keeps the current tab in view and scrolls sideways on a vertical wheel.
- `site.css`: `--top` is now `--top-row` (56 px) + `--tabs-h` (46 px); styles for the strip and its groups
  (hairline between groups, label in mono caps, fades at the edges when it scrolls); the old nine-tab
  breakpoints replaced (numbers hidden below 1800 px, tighter labels below 1440 px, numbers only below 960 px;
  estimated from the font metrics, the full strip needs about 1,320 px with labels and fits at 1,280 px with the
  tighter style, so it scrolls only below about 1,240 px); `blockquote.scope`; `details.deep-dive`; right-aligned
  "Next" card. Only design tokens are used, so light and dark both follow; not looked at in a browser (brief).
- `render.ts`: problems are collected instead of thrown one at a time (`RenderIssue`, `renderIssues()`,
  `formatIssues()`); `renderAll({ throwOnIssues })` (default true, so `npm run build` fails with the full grouped
  list); a duplicate id is reported in both files; one bad `definitions.yaml` entry no longer stops the others;
  "doc 10–12" is caught too. Also fixed a type error `npm run check` reported in `linkCodeTypes`
  (`block as Root` → `block as unknown as Root`); it was in the code before this stage.
- `site/scripts/verify.mjs` (`npm run verify [-- <key>] [--full]`) and `site/scripts/check-dist.mjs`
  (`npm run check-dist [path]`); usage in PLAN.md 10.1. `verify` imports `render.ts` directly (Node 24 strips
  the types; a resolve hook adds the `.ts` extension), so it needs no build and writes nothing.
- `site/README.md`: the keys line and the `verify` command (the rest of that README is stage 3's).

## definitions.yaml: retargeted or removed

Retargeted (old spellings kept in `names`, so existing text still shows a card; title says "(was …)"):

| Entry (old) | Now | File |
|---|---|---|
| `ScheduleEventDag` | `class EventDag : public Dag<ScheduleEvent>` | `planner_core/event_dag.hpp` (PR #1056, `9c5c9c80b`) |
| `SchedulerComponent` (`class SchedulerComponent`, `ReadMotionCostParams`) | `using SchedulerComponent = rclcppx::Component<SchedulerRos>`; parameters are now read in `SchedulerRos::LoadParameters` (not given a card) | `src/scheduler_component.cpp` (`ca9765d8d`) |
| `ContinuousState` | `class GarageTimeline` | `garage_timeline.hpp` (`7d7da33eb`) |
| `TrajectoryMap` names (were on `ContinuousState`) | `using TrajectoryMap`, added to the `Trajectory` entry | `trajectory.hpp` |
| `IntervalSet` | `void SubtractInterval(...)` ("IntervalSet becomes a sorted vector carved in place", `9f6617647`) | `interval.hpp` |
| `Chugg` (`class Chugg`) | `PlanEventTrajectories` (+ name `EventTrajectoryPlanner`); names `SolveCbs`, `Chugg::SolveCbs`, `Chugg::Node` dropped (CBS deleted, `3f78b17b8`) | `event_trajectory_planner.hpp` (`7d7da33eb`, `9f6617647`) |
| `SippAgv` | `safe_interval_path_planning::AgvPlanner` | `safe_interval_agv_planner.hpp` |
| `SippEnvironment` | `class SafeIntervalEnvironment` | `src/safe_interval_path_planning.cpp` |
| `SippState`, `SippGoal` | `safe_interval_path_planning::State`, `::Goal` (bare `State` / `Goal` not added as names: too generic) | `safe_interval_path_planning.hpp` |
| `SearchEnvironment` | same class, new file | `best_first_search.hpp` |
| `SingleSourceSearch` | `BestFirstSearch`, `SearchResult`, `kMaxExpansions` (`a1547e14b`) | `best_first_search.hpp` |
| `BlockingTrayState` | `tray_path_search::PathStep`, `Path` | `tray_path_search.hpp` |
| `BlockingTraySearchEnvironment` | `tray_path_search::Inputs`, `FindPath` | `tray_path_search.hpp` |
| `OpenSpaceSearchEnvironment` | `OpenSpaceOptions`, `FindPathToOpenSpace` | `tray_path_search.hpp` |
| `EmptyTraySearchEnvironment` | `FindNearestEmptyTray` | `tray_path_search.hpp` |
| `FindAgvUnderTrayAssignment` (+ `AgvSearchEnvironment`) | `AgvArrangement`, `FindReachablePosesUnderTrays`, `FindAgvArrangementUnderTrays` | `agv_arrangement_under_trays.hpp` |
| `FindPosePath`, `ConvertPosePathToTrajectory` | `FindPosePath`, `ComputePathDuration` (replaces it per `a1547e14b`) | `static_path_planning.hpp` |
| `ComputeEdgeDurations`, `ComputeAllPairsShortestPathCosts` | `ComputeEdgeDurations`, `ComputeShortestDurations`; `ComputeEdgeMarginalDurations` names dropped (deleted, `3f78b17b8`) | `static_path_planning.hpp` |
| `GraphFilterProperties` | `TraversabilityMask`, `TraversabilityMasks` | `traversability_mask.hpp` (`94845ba6f`) |
| Static filters (`BuildStaticObstacleFilter(s)`, `BuildKeepOutFilters`) | `IgnoredObstacles`, `BuildTraversabilityMask(s)`, `BuildKeepOutMasks` | `traversability_mask.hpp` |
| `Trapezoid, TimeAtDistance` | `Trapezoid, TrapezoidDuration`; `TimeAtDistance` part and names dropped (lost its last caller, `a1547e14b`) | `cost_functions.hpp` |
| 12 proposed-code entries (`from: content`) | `file: 11-refactor.html` (was `07-issue-and-proposal.html`) | — |

Removed: `MotionHasher` (gone in `9f6617647`; motion hashing now lives in `action_graph.cpp`),
`CoalesceTrajectory` (deleted in `3f78b17b8`).
Added (new names with no old entry, so new text gets cards): `PlanningInputs` (+ `EdgeDurations`,
`ShortestDurations`), `FindSafeIntervalPath`.
Glossary `decl` values `ScheduleEventDag`, `Chugg`, `ContinuousState`, `SippAgv` still resolve through the
kept old names.

## Snapshot policy

Every snapshot is packed from inside its package folder (`cd src/<dir> && repomix … .`), so paths are relative
to the package. XML style, repomix defaults otherwise (`.gitignore` and default ignores respected). Exact
commands: `docs_plan/tools/refresh_snapshots.sh`.

| File | Package folder | Include | Ignore | Other |
|---|---|---|---|---|
| `repomix-scheduler.xml` | `planner/scheduler` | `include/**, src/**, test/src/**, test/include/**, test/CMakeLists.txt, test/scenarios/initial_states/**, test/scenarios/plan/retrieve_job/FromStall.yaml, CMakeLists.txt, package.xml, .clang-tidy` | | `--no-security-check` |
| `repomix-planner-core.xml` | `planner/planner_core` | `include/**, src/**, CMakeLists.txt, package.xml` | | `--no-security-check` |
| `repomix-motion-planner.xml` | `planner/motion_planner` | same as planner-core | | `--no-security-check` |
| `repomix-cost-functions.xml` | `planner/cost_functions` | all | `test/**` | |
| `repomix-common-ros.xml` | `common_ros` | all | `**test/**` | |
| `repomix-central.xml` | `central` | all | `test/**` | |
| `repomix-interfaces.xml` | `interfaces` (all five interface packages) | all | | |
| `repomix-launcher.xml` | `launcher` | all | | |
| `repomix-sim.xml` | `sim` | all | `test/**, 3d/**, python/**` | |
| `repomix-vis.xml` | `vis` | all | | |
| `repomix-scenario.xml` | `scenario` | `package.xml, setup.py, setup.cfg, scenario/**/*.py, batch_configs/**/*.yaml, scenarios/5675_pecos_sandbox_*.yaml, scenarios/5675_pecos_combined_*.yaml, scenarios/tiny_lot*.yaml` and nine named behaviour scenarios | `**/readme_*.md, scenarios/275_*` | `--remove-empty-lines` |

One policy change: `scenarios/5675_pecos_combined_*.yaml` was added to the scenario include list, because the
`5675_pecos_sandbox_combined_*` files it replaced (renamed in `a985c9376`) were in the old pack through the
`5675_pecos_sandbox_*` pattern. `move_each_node` and `multisize_inserts_and_retrieves.yaml` no longer exist on
`main`, so they dropped out.

## Open problems

1. **Figure 39 does not build** (`fig_trace.py`, both figures; used by tab 09). It looks functions up by
   names that are gone. A full `build.py` without arguments stops there, so stage 3's full figure build needs
   tab 09 to rewrite or remove them first.
2. **65 figures name removed symbols** (PLAN.md 10.5). Stage 2 owners fix them.
3. **Old preambles landed by the "most sections" rule**: old 01 Background's intro and its scope/evidence and
   figure-viewing boxes now open 04 Plan call; old 05 Action graph's intro opens 12 Theory; old 08
   Verification's intro opens 09. Each describes the old tab; the receiving agents should cut or move it.
4. **Section numbers.** Refs are recomputed, but a `class="ref bare"` ref drops the tab name, and its sentence
   often names the old tab ("sections 6 and 11–13 there", meaning the Background tab), which is now wrong. One
   plain-text number is left ("section 8" in 11-refactor).
5. **Rewritten tab links** say the new tab name but the sentence around them may still describe the old tab
   (for example the reading-plan table in 01 Overview lists "07 ·" and "08 ·" with the old descriptions).
6. **`verify --full`** shares `site/.astro/` with any other Astro build; harmless so far, but the plain
   `verify` is the one to use while several agents work.
7. **Not checked in a browser** (brief): the two-row tab bar, the scope box and deep dive styles in light and
   dark, and the deep-dive opening behaviour. The logic is small and the build checks pass, but stage 3 should
   look at it once at 1280 px, 1440 px and phone width, in both themes.
8. The `doc` field of `@figure(...)` in the figure modules still names old file names; nothing reads it.
9. `README.md` (package root) still describes nine tabs and the old snapshot commit; stage 3.
