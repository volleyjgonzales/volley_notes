# Snapshot policy

What each `sources/repomix-*.xml` snapshot includes and ignores. Moved here from the foundation hand-off note of the
2026-11 rework when the hand-off notes were removed (they remain in git history, last present in `685cb80`).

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
