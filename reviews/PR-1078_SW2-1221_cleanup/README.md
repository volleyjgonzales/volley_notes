# Review: PR #1078 — [SW2-1221] Clean up docs, tools, scripts, and other deprecated files

- PR: https://github.com/VolleyAutomation/volley/pull/1078 (`volleypvancamp`, `pvc/SW2-1221/clean-up-docs-and-demos` → `main`)
- Reviewed head: `9c9b3a462` (10 commits, 167 files: 133 D, 32 M, 2 A), base `48b1856b5`
- Jira SW2-1221 "Delete legacy demo scripts and deprecated docs" (In Review)
- Reviewed 2026-11-17, read-only (refs fetched as `refs/remotes/review/pr1078`)

## Verdict

**Approve with comments.** Nothing in the scheduler/planner area that is still in use is removed: the plan viewer,
`view_scheduler_tests`, scheduler scenario files, recordings and the collision-table cache are untouched, and no
deleted layout, header, symbol or Python helper is referenced anywhere on the PR head. The only scheduler-side cost
is a one-line rebase conflict with #1076 (and a `git rm` on the SW2-1251 stack). The docs part is still being
revised after volleydambrosio's comments, so the overview/deployment pages may change before merge.

## Findings (most important first)

### 1. Rebase conflict with #1076 and the SW2-1251 stack — coordination, not a blocker

#1078 removes `#include "common_ros/geometry_visualization.hpp"` from
`src/planner/motion_planner/test/static_graph_filtering_tests.cpp:9`. #1076 renames that file to
`traversability_mask_tests.cpp` and changes the next include line, so the hunks touch.

```bash
git fetch origin pull/1078/head:refs/remotes/review/pr1078
git diff --name-status -M origin/main...jmg/SW2-1250/motion-planner-renames | grep static_graph_filtering_tests
git merge-tree --write-tree --name-only review/pr1078 jmg/SW2-1250/motion-planner-renames      # CONFLICT (content)
git merge-tree --write-tree --name-only review/pr1078 jmg/SW2-1251/traversability-mask-builder # CONFLICT (modify/delete)
```

| Branch | Overlap with #1078 |
|---|---|
| #1076 `jmg/SW2-1250/motion-planner-renames` | content conflict in renamed `traversability_mask_tests.cpp` (include block) |
| `jmg/SW2-1251/traversability-mask-builder`, `SW2-1252/best-first-search`, `SW2-1171/motion-failure-reasons` | modify/delete: the stack deletes the test file; resolve with `git rm` |
| #1077 `jmg/SW2-1274/keep-manual-move-heading` | none (merges clean) |
| #1074 `SW2-1172/scheduler-rclcppx` | already merged 2026-11-17 |

No branch adds a new use of anything #1078 deletes (checked the added lines of every branch diff).

Resolution either way: keep `#include "motion_planner/traversability_mask.hpp"`, drop the
`geometry_visualization.hpp` include. Dropping the include in #1076 ahead of time does **not** avoid the conflict
(simulated with `commit-tree` + `merge-tree`: hunks are adjacent).

Merge order: both orders cost one trivial resolution. Slightly cheaper for Jon: **#1076 first** — Pete then
resolves the one include line while he is already revising docs, and Jon's stack only needs the `git rm` at the
SW2-1251 commit (needed in either order). If #1078 lands first, Jon resolves the include line at
`2f24bc88e` and the `git rm` when rebasing the stack.

### 2. Gnuplot collision-table query viewer removed — question for Jon

`src/common_ros/src/geometry_visualization_tool.cpp` (interactive: asks for a layout and resources, calls
`DrawQuery`, writes a gnuplot script/PDF of a `CollisionTable` query), `geometry_visualization.{hpp,cpp}`, and
the `CollisionTable.MinDraw` test are deleted. It is the only in-tree way to draw a collision-table query. No
references remain; Jon's own collision-table workflow (cached JSON under `~/.cache/volley/`) does not use it.
Also removed: `PoseGraph::GetOverlappingSizedPoses` + `CalcOverlappingSizedPoses` (`polygon_utils`) — unused
outside its own test on main and on all scheduler branches.

```bash
git show origin/main:src/common_ros/src/geometry_visualization_tool.cpp | sed -n 14,95p
git grep -nE 'geometry_visualization|DrawQuery|GetOverlappingSizedPoses|polygon_utils' review/pr1078   # no hits
```

Recoverable from history if ever needed. If Jon is fine losing it, an explicit OK on the PR is useful.

### 3. Scheduler row in the new overview will drift — nit (builds on existing threads)

`docs/architecture/overview.md:86`: `volley::SchedulerComponent` … "motion planning (SIPP / CHUGG)". Greptile
already flagged the class name (real plugin: `volley::scheduler::SchedulerComponent`,
`src/planner/scheduler/CMakeLists.txt:26`). Additionally, #1076 renames `chugg` → `event_trajectory_planner` and
`sipp_agv` → `safe_interval_agv_planner` and moves motion_planner into `volley::motion_planner`, so the algorithm
names go stale on its merge. Fits volleydambrosio's "no source specifics" comment: describe the role, point to
`src/planner/`.

### 4. `docs/deprecated/scheduler.md` kept with dangling links — question

`docs/deprecated/` now holds only `aws.md`, `central.md`, `scheduler.md`. `scheduler.md:419,452,453,456` link to the
deleted `tech-debt.md`, `ros-nodes.md` and `overview.md` (the new overview is `architecture/overview.md`); its
`agv.md` link was already broken on main (also `central.md:807,840,844`, `aws.md:644,737`). The file is a
2026-01-26 "Draft" that names pre-#1076 files (`chugg_cbs.cpp`, `sipp_agv.hpp`, `continuous_state.cpp`). `deprecated/` is in
`exclude_docs`, so the docs build is not affected. Ticket says each deprecated doc needs an update-or-delete
decision. Scheduler section of the deleted `tech-debt.md` was a line-numbered TODO inventory of `scheduler.cpp`
(stale; the TODOs live in code), so nothing scheduler-side needs migrating to Jira.

```bash
git ls-tree --name-only review/pr1078 docs/deprecated/
git grep -n 'tech-debt.md\|ros-nodes.md' review/pr1078
git show origin/main:docs/deprecated/tech-debt.md | sed -n 30,80p
```

Jon could offer to own `scheduler.md` (rewrite or delete) in the SW2-482 refactor follow-up.

### 5. Docs build is not checked on PRs — question / nit

`publish-pages` (`uv run mkdocs build`) needs `coverage` and was **skipped** on the previous PR run
(`gh run view 44172791596 --json jobs`); `mkdocs.yml` has no `strict`. Broken links in the two new pages will not
fail CI. Greptile's link comment: the overview link is fixed on head (`../architecture/overview.md`), the
`../../tools/local-runtime-deploy` link (`docs/guides/deployment.md:107`) still points outside the docs tree.
Worth a local `uv run mkdocs build` after the docs revision.

### 6. Scope beyond the ticket and live infra — question for the author

SW2-1221 covers demo scripts and deprecated docs; the PR also removes C++ helpers (common, common_ros, structures),
Python helpers (common_py, gitpython), old layouts/scenarios/installation params and the `central_api` demo +
proxy terraform. Commits are well separated, so reviewing is fine. Question: are the resources those terraform
roots managed (proxy ingress/deployment, demo statefulset; `volleyautomation.tfvars`, `-dev.tfvars`) already
destroyed? Deleting the config of live infra leaves it unmanaged. No in-repo reference remains
(`git grep -nE 'central_api_demo|central_api/proxy|rest_api_mock' review/pr1078` → none).

## Checked and fine

- No remaining references on the PR head to any deleted layout, scenario, installation params, tool script,
  header, CMake target or Python helper (basename + symbol `git grep` over the whole tree, workflows, docs, mkdocs).
- Scheduler tools (`plan_viewer`, `view_scheduler_tests`), scheduler scenario files and recordings: not touched,
  import nothing removed (`get_scenario_base_from_discrete_garage_state` etc. have no users).
- Deleted layouts: only mentioned in prose in `src/planner/scheduler/test/scenarios/README.md:91` ("defunct").
- `src/structures/CMakeLists.txt`: now `volley_add_library(structures INTERFACE)`; nobody linked `structures_lib`.
- `src/bay/include/bay/vehicle_estimator_ros.hpp`: drops the unused `multichannel_read.hpp` include — correct.
- `common_ros/package.xml` drops `std_srvs`, `common_py/package.xml` drops `rclpy`: no remaining uses.
- `pyproject.toml` / `uv.lock`: gitpython removed; no `import git` left.
- `src/launcher/test/test_launcher_utils.py`: switched to `5675_pecos_combined`; its params have
  `master1.devices_in_ports[0] == 11` vs base `0`, so the test still proves the override.
- Greptile's P1 (`minimum_spaced_node_maze.yaml` deleted → AGV simple tests fail) was real on `6dbde08`
  (run 44172791596 failed "AGV simple tests"); the layout is kept on the current head and that job passes.
- `mkdocs.yml` nav additions point at the two new files.

## CI (run 44180153842 on `9c9b3a462`)

Build, static analysis, all unit-test groups and all system tests pass except "Patron insert tests", still in
progress when checked. Docs build not run on PRs (see 5).

## Existing threads (do not repeat)

- volleydambrosio: trim source-specific detail from `overview.md` (author agreed); `deployment.md` duplicates
  swarm-deploy (author asked whether to drop it and expand the release guide — open); "related repos" not used
  (author will remove).
- Greptile: deployment links (overview part fixed), runtime names (`component_container_mt`, scheduler class).
- No approvals yet; requested reviewer `volleyjabel`.

## Not checked

- Nothing built or run locally; relied on CI for build/tests.
- Docs site not built locally.
- Whether the terraform-managed infrastructure still exists (no cloud access used).
- Non-scheduler deletions read at the reference level, not line by line (e.g. CAN ids, devices_agv).

## Draft comments for Jon to post

**Overall review:**

> Nice cleanup — good to see this much dead code go. From the scheduler/planner side everything removed here is
> unused: the plan viewer, scheduler scenarios/recordings and collision-table tooling aren't touched, and I
> couldn't find any remaining reference to the deleted layouts, headers or helpers. A few small notes inline. One
> heads-up: #1076 renames `static_graph_filtering_tests.cpp`, so whichever of the two lands second has a one-line
> include conflict to resolve.

**`docs/deprecated/scheduler.md`:**

> `scheduler.md` stays in `deprecated/`, and its links to `tech-debt.md`, `ros-nodes.md` and `overview.md` now
> point to deleted files. It also names files and line numbers that the planner renames in #1076 change. The
> scheduler part of `tech-debt.md` was a list of TODOs that are still in the code, so nothing there needs to
> move to Jira.

**`src/central_api/proxy/terraform/main.tf` (deleted):**

> Quick check: are the proxy and demo resources these terraform roots manage already torn down? If anything is
> still running, deleting the config leaves it unmanaged.

**`docs/guides/deployment.md`** (optional, only if it survives the revision):

> Small thing: `publish-pages` is skipped on PRs and mkdocs isn't strict, so CI won't catch broken links here.
> Might be worth a quick local `uv run mkdocs build` after the doc changes.

## Posted

2026-11-17: posted by Claude at Jon's request as review 5947376427 (COMMENT) on head `07d3bc1c0`:
https://github.com/VolleyAutomation/volley/pull/1078#pullrequestreview-5947376427. Body = overall summary +
`scheduler.md` note (file not in the diff, so no inline). Inline: `proxy/terraform/main.tf`. The deployment.md
comment was dropped: the author removed `docs/guides/deployment.md` in the rebase to `07d3bc1c0` (code commits
unchanged; only docs changed).
