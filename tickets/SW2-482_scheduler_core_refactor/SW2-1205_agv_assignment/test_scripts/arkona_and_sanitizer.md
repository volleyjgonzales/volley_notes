# SW2-1205: Arkona at ratios 0 / 0.5 / 1.0, and sanitizer runs of planner_core + scheduler

Researched 2026-12-08 for branch `jmg/SW2-1205/agv-assignment-module` (`ba2eb7b82`, 7 commits on main
`eac0d4c4b`). Nothing built or run for this note. Labels: **[src]** checked in git/source/files today,
**[notes]** from ticket notes (not rechecked live), **[inferred]** my reading.

## Q1. Arkona (203_arkona_court) fill and drain at 0 / 0.5 / 1.0

### What exists where
- **Nothing Arkona is on main** **[src]**: `git ls-tree -r main --name-only | rg -i arkona` is empty; no system
  test, scenario, layout, floor spec or params for it. No local test branch adds them either (`git ls-tree -r
  test/arkona-* | rg -i arkona` empty). Main's own scenarios set the ratio the same way (e.g.
  `175_e82nd_empty_start_in_auto.yaml` event `set_bay_readiness_ratio`); default `bay_readiness_ratio: 0.5` in
  `src/launcher/params/params.yaml:96`.
- **The Arkona inputs are staged files in `install/` (gitignored), from Jon L's SW2-1284 repro package** **[src]**.
  All 13 present today and byte-identical to the backup `~/volley/artifacts/sw2_arkona_test/staged_backup/install/`:
  - `install/site_config/share/site_config/layouts/203_arkona_court.yaml`
  - `install/site_config/share/site_config/floor_specs/203_arkona_court_blift.yaml`
  - `install/launcher/share/launcher/params/params_203_arkona_court.yaml` (only `bay.floor_spec:
    203_arkona_court_blift`; `launcher/utils.py:72` loads `params_<layout>.yaml` automatically)
  - `install/scenario/share/scenario/scenarios/`: `203_arkona_court_full_trays_ratio{00,05,10}_start_in_auto.yaml`
    (fill: 123 empty trays, 5 AGVs), `203_arkona_court_115_loaded_ratio{00,05,10}_start_in_auto.yaml` (drain),
    `203_arkona_court_events_fill_from_empty.yaml` (123 patron arrivals), `203_arkona_court_events_drain_115.yaml`
    (115 retrieves), plus experiment copies `..._full_trays_ratio10_exits_clear_...` and `..._events_fill_116`.
- **Where the ratio is set** **[src]**: in each staged scenario, event `set_bay_readiness_ratio` at t=0.5 s
  (`bay_readiness_ratio: 0.0 / 0.5 / 1.0`; the ratio05 and ratio10 fill files differ only on that line). Not via
  launch args.
- **Harness** **[src]**: `~/volley/artifacts/sw2_arkona_test/` (`run_matrix.sh`, `run_one.sh`, `record_plans.sh`,
  `grade.py`, `snapshot.sh`, `built_head`). `run_one.sh` refuses to run unless the branch equals `EXPECT_BRANCH`
  (default `test/arkona-base`; a detached HEAD never matches), the tree is clean, and `built_head` equals HEAD.
  It launches `ros2 launch launcher sim.launch.py scenario:=<scen> real_time_factor:=15` (ROS_DOMAIN_ID=85,
  localhost discovery, `ulimit -v 48000000`), records `/scheduler/plan` to `plans_bag`, runs
  `ros2 run scenario exercise_sim_events -l 203_arkona_court -e <events> -o events.csv`, and stops on: events done,
  cap, < 8 GB available twice, or 20 min without a bay transition. It then kills every sim process in the container
  (`component_container`, `install/(sim|vrc|vis|bay|central|scheduler)/`, rviz2): run nothing else in the container
  meanwhile.

### Pass criterion used before **[src + notes]**
`grade.py` (appended to `run.log` as `grade: ... PASS`): every expected job in `events.csv` is a unique SUCCESS
(fill 123 `patron_arrival`, drain 115 retrieves), none failed, and the inventory of the last recorded plan state is
right (fill: 123 cars, 0 in bays; drain: 0 cars). Known grader gap: if the last plan request is the final retrieve
itself, the inventory check sees that car and says FAIL (m19); m19 was regraded PASS offline from `sim.log`
(115 `remove_payload_from_bay response: success=true`, 115 `bay_cleared`). Also watched (not part of the grade):
`Failed job`, `sanity check failed`, `topological`, `not retained`, `process has died`, `terminate called`; the two
`[ERROR]` lines for rviz2 (exit -11) and rest_api (exit 1) are known noise. For this branch add: zero
`would create a cycle` (commit 7's pass condition in SW2-482_notes).

### Status per ratio (what the notes record) **[notes]**
- **Main itself was never run on Arkona after #1084** (SW2-1324 notes: "no main baseline; only
  test/arkona-lift-chain filled"; "Arkona at 1.0 (never filled on main)"). Pre-#1084 main (Jon L's repro): fill
  stalled (BLift idle-AGV deadlock), drain 28/115 then errors.
- On `test/arkona-base` (#1084 + SW2-1288 + SW2-1290 on main 5511e291b, 2026-11-18), i.e. closer to passing than
  main: fill 0.5 FAIL (m1 67 at cap; m6 75 then stalled on dropped REBALANCE), drain 0.5 FAIL (m2 28/115, OOM
  guard), fill 0 never starts (m3), drain 0 FAIL (m4 39/115, memory guard), drain 1.0 FAIL (m5 31/115, both lifts
  held, pre-motion validation). Fill 1.0 known to stall (SW2-1288 design.md).
- **Ratio 0 fill cannot pass by design**: `patron_arrival_event.py` waits for a bay in READY_TO_INSERT; at ratio 0
  rebalance keeps bays ready to retrieve and AUTO refuses a manual transition. Blocked on SW2-1319 (a decision, not
  a planner fix). Drain at ratio 0 was never run on the passing stack (best 39/115).
- Passes, all on main bases from before 2026-11-20 (before #1080 tuned costs, #1108 SW2-1324, #1130 SW2-1353):
  m12 fill 0.5 PASS (`test/arkona-m12-fill05`), m16 fill 1.0 PASS (`test/arkona-fixes` d659ebcae, no chain),
  m18 drain 1.0 PASS, m19 drain 0.5 PASS (offline regrade), m20 fill 0.5 PASS (all three `test/arkona-lift-chain`
  4ab565b98). m17 (drain 1.0 without the chain) FAIL at 55/115 (SIPP 5M-expansion limit, memory guard).
- The test branches were rebased since (today: all 0 behind main `eac0d4c4b`) but **never built or run live on the
  new base**; SW2-482 notes: lift-chain and stash-stopgap were hand-ported after #1130, compile-checked only.
  Every run is ~100 min; scheduler RSS ~13-15 GB; first run after a layout or table change regenerates the
  ~650 MB collision table (container `~/.cache/volley/203_arkona_court_collision_table_*.json`).

### Branches **[src]** (`git rev-list --left-right --count main...<b>` = behind / ahead)

| branch | tip | vs main | content |
| --- | --- | --- | --- |
| test/arkona-base | 046586011 | 0 / 2 | SW2-1288 (held-in-bay AGVs as obstacles) + SW2-1290 (order after open-space departure) |
| test/arkona-m12-fill05 | c47caff00 | 0 / 6 | base + MALLOC_ARENA_MAX=2 + rebalance requeue + SW2-1309 flat SIPP step cost + SW2-1310 open-space fallback |
| test/arkona-fixes | 6299596a6 | 0 / 12 | m12 + arena revert + SW2-1311 + SW2-1312 + SW2-1313 (one fix/revert pair nets to nothing) |
| test/arkona-lift-chain | 0e142e04a | 0 / 13 | fixes + per-lift chain probe in `validation.cpp` (test-only, not mergeable) |
| test/arkona-stash-stopgap | 801b7930c | 0 / 15 | lift-chain + SW2-1287 + DIAG logging (not for review) |

None of SW2-1287/1288/1290/1309-1313 is on main (each `jmg/SW2-*` branch is 0 / 1). The rebalance requeue
(`1ec81b62d`, central) exists only on the test branches.

### Can it run on main + this branch as is?
- **It can launch** (staged files present; harness works on any named branch) **[src]**, but **no pass is
  expected at any ratio** **[inferred from notes]**: main lacks every fix that made Arkona pass, and the branch is a
  refactor (plus the three behaviour fixes: 32-bit ids, leg timing to end poses, lift-cycle failure). A run on the
  branch alone means something only beside a **main `eac0d4c4b` baseline at the same ratio**, compared on: jobs done
  before the first stall, failure classes and their counts, `would create a cycle` count, memory.
- **Getting passes needs the unmerged stack** on top of the branch: SW2-1288, SW2-1290, SW2-1309, SW2-1310,
  SW2-1311, SW2-1312, SW2-1313, the rebalance requeue `1ec81b62d`, and for drains the lift-chain probe `0e142e04a`.
  Four of them (`6825ac692` SW2-1288, `17dde3359` SW2-1311, `42b04d605` SW2-1312, `6299596a6` SW2-1313; plus the
  `3ff90c835`/`3dddf4c65` pair) edit `src/agv_assignment.cpp` and `scheduler.hpp`, which this branch deletes and
  splits into `src/task_planning/agv_assignment/*`: **they need a hand port**, not a cherry-pick. The others touch
  files the branch does not (`tray_assignment.cpp`, `blocking_trays.cpp`, `safe_interval_path_planning.cpp`,
  `validation.cpp`, `dispatch.cpp`) **[src: file lists]**. Ratio 0 fill stays blocked (SW2-1319) either way.
- So the meaningful matrix is two-sided: (A) `main` vs branch, as is, comparing failure profiles; (B) optionally
  `test/arkona-lift-chain` vs that stack ported onto the branch, expecting fill 0.5/1.0 and drain 0.5/1.0 to pass
  on both. (B) first needs a live rerun of `test/arkona-lift-chain` on today's base, since nothing passed on it yet.

### Commands (inside the devcontainer, `cd ~/volley`)
Per code under test (one sim at a time, nothing else using the checkout or container):

```bash
# 1. on a named branch (EXPECT_BRANCH must match; for the baseline use the local branch main = eac0d4c4b)
git switch main                       # or jmg/SW2-1205/agv-assignment-module
git status --short                    # must be empty
rm -rf build/scenario build/launcher  # stale python build dirs after a switch
poe build --packages-up-to launcher scenario

# 2. staged Arkona files still in place? restore from the backup if not
B=artifacts/sw2_arkona_test/staged_backup
(cd $B && find . -type f) | while read f; do cmp -s "$B/$f" "$f" || echo "restore $f"; done
cp -r $B/install/. install/           # only if something was reported

# 3. stamp the build
git rev-parse HEAD > artifacts/sw2_arkona_test/built_head

# 4. run: label:fill|drain:ratio(00|05|10):cap_minutes
EXPECT_BRANCH=$(git branch --show-current) bash artifacts/sw2_arkona_test/run_matrix.sh \
  main_fill05:fill:05:150 main_drain05:drain:05:150 main_fill10:fill:10:150 \
  main_drain10:drain:10:150 main_drain00:drain:00:150
# fill:00 starts no insert by design (SW2-1319); run it only to confirm 0/123

# 5. results
tail -3 artifacts/sw2_arkona_test/main_fill05/run.log           # "done (...)" and "grade: ..."
grep -c "would create a cycle" artifacts/sw2_arkona_test/main_fill05/sim.log
grep -c "Failed job" artifacts/sw2_arkona_test/main_fill05/sim.log
```

Host form of step 4 (personal wrapper): `volley-in-container sh 'cd ~/volley && EXPECT_BRANCH=main bash
artifacts/sw2_arkona_test/run_matrix.sh main_fill05:fill:05:150'`. A host launch without the container fails
("setsid: failed to execute ros2"). Matrix wall time: ~100 min per run, so 5 runs x 2 sides ~ 17 h.

## Q2. planner_core and scheduler gtests under ASan / UBSan

### What exists **[src]**
- `volley_add_gtest(... ASAN)` (`src/infrastructure/volley_cmake/cmake/volley_add_gtest.cmake:86-89`) adds
  `-fsanitize=address` to that one test target's compile and link options only. Libraries the test links
  (`libscheduler.so`, the static `scheduler_*` module libs, `libplanner_core.so`) are not instrumented. Used per
  test in motion_planner and common_ros; **no planner_core or scheduler test uses it**. No UBSan anywhere.
- **No global switch in the repo**: no cmake cache option for sanitizers in volley_cmake, no poe task (`build` is
  plain `colcon build`), no CI sanitizer job. CI only exports `ASAN_OPTIONS=new_delete_type_mismatch=0` before
  `colcon test` (`.github/workflows/.call-unit-tests.yml:92`) for the per-test ASAN targets.
- `docs/tips-and-tricks/colcon.md` says `poe build --mixin asan`, but **no mixin named `asan` exists**
  (`colcon mixin show asan`: "has no mixins"). The upstream one in the container is `asan-gcc`:
  `-DCMAKE_C_FLAGS=-fsanitize=address -DCMAKE_CXX_FLAGS=-fsanitize=address` (no UBSan, no frame pointers). Workspace
  mixins (`.colcon/mixin/`) define only `rel-with-deb-info-assert`. Defaults (`.colcon/defaults.yaml`):
  build-testing-on, compile-commands, mold, ninja, rel-with-deb-info-assert, sccache, symlink-install; none sets
  `CMAKE_CXX_FLAGS`, so passing it does not clobber anything. CMake puts `CMAKE_CXX_FLAGS` on link lines too, so
  executables and shared libs link the runtimes without `CMAKE_*_LINKER_FLAGS` (setting
  `CMAKE_EXE_LINKER_FLAGS` would override mold's `-fuse-ld=mold`).
- `volley_package.cmake:51`: `option(WARNINGS_AS_ERRORS ... ON)` sets `CMAKE_COMPILE_WARNING_AS_ERROR`; pass
  `-DWARNINGS_AS_ERRORS=OFF` (motion_planner already needs `-Wno-error=uninitialized` for a GCC false positive in
  Boost.Graph under coverage plus ASan; the sanitizers at -O2 add more such GCC warnings) **[inferred for the rest]**.
- Library shapes on the branch: `planner_core` SHARED; `scheduler` SHARED, linking STATIC (PIC)
  `scheduler_utils`, `_tray_assignment`, `_job_expansion`, `_agv_assignment`; tests link those or
  `scheduler_test_support`. A whole-package flag instruments all of them. scheduler depends on `motion_planner`
  (SIPP, tray search): include it in the build to instrument that code too.

### Smallest command-line way: separate build/install/log bases (no CMakeLists edit)
Use bases outside the workspace (container `/tmp`), so the normal `build/`/`install/` and the other process's build
stay untouched and git sees no new untracked directories (`build_asan/` would not be gitignored).

```bash
# inside the devcontainer
cd ~/volley
source install/setup.bash                      # underlay: normal build of every other package
A=/tmp/volley_asan
SAN="-fsanitize=address,undefined -fno-omit-frame-pointer"
colcon --log-base $A/log build \
  --packages-select planner_core motion_planner scheduler \
  --build-base $A/build --install-base $A/install \
  --cmake-args "-DCMAKE_C_FLAGS=$SAN" "-DCMAKE_CXX_FLAGS=$SAN" -DWARNINGS_AS_ERRORS=OFF

source $A/install/setup.bash                   # overlay: sanitized planner_core/motion_planner/scheduler first
export ASAN_OPTIONS=new_delete_type_mismatch=0:detect_leaks=1:halt_on_error=1
export UBSAN_OPTIONS=print_stacktrace=1:halt_on_error=1
export ROS_AUTOMATIC_DISCOVERY_RANGE=LOCALHOST
colcon --log-base $A/log test --packages-select planner_core scheduler \
  --build-base $A/build --install-base $A/install
colcon test-result --test-result-base $A/build --verbose

# one binary directly (no ctest timeout), e.g.
$A/build/scheduler/agv_move_ordering_tests --gtest_filter='*'
$A/build/planner_core/event_dag_tests

rm -rf $A                                      # cleanup
```

ASan-only variant: `SAN="-fsanitize=address -fno-omit-frame-pointer"`. Add `SCHEDULER_CHECK_RECORDINGS=1` to the test
step to also compare recordings.

### Caveats
- **Timeouts** **[src + inferred]**: scheduler tests have `TIMEOUT 240` (ctest property; `ctest --timeout` does not
  override it). Sanitized tests run ~2-4x slower; a test that times out should be rerun directly from
  `$A/build/scheduler/<binary>`.
- **Leaks from ROS** **[inferred]**: only `scheduler_ros_tests` touches rclcpp; un-instrumented ROS/DDS libraries
  can still show LeakSanitizer reports at exit. Triage before calling them ours; set `detect_leaks=0` for that
  binary or add `LSAN_OPTIONS=suppressions=<file>`. Un-instrumented ROS shared libs are otherwise fine (the test
  executables load libasan first).
- **Mixed install** **[inferred]**: the overlay puts sanitized `libplanner_core.so` / `libmotion_planner.so` in
  front of the normal ones; only processes started from this shell see them. Never launch sims from it.
- **ASLR entropy** **[inferred]**: the Dockerfile sets `vm.mmap_rnd_bits=28` at image build, which does not
  persist (host kernel setting; unreadable without root here). If a sanitized binary loops on
  `AddressSanitizer:DEADLYSIGNAL`, rerun it as `setarch -R <binary>`.
- **Build time** **[inferred]**: sccache misses on new flags, so all three packages compile from scratch. Past
  scheduler builds in the wrapper logs take ~1.5 min typical, up to ~7 min; expect ~2x that per package with
  ASan + UBSan (roughly 5-15 min for the three), plus motion_planner's own tests. Memory per test rises with
  ASan's shadow and quarantine; scheduler tests that load layouts' collision tables need more RAM than usual.
- The CI and docs mismatch (`--mixin asan`) is worth a one-line docs fix; out of scope here.

## Not determined
- Exact original commands as typed: the transcripts that ran the Arkona harness (2026-11-18..20) are gone; the
  command forms above are rebuilt from `run_matrix.sh`/`run_one.sh` and the notes.
- Whether today's test stacks still pass Arkona (never run on the new base), and whether main `eac0d4c4b` behaves
  like the 2026-11-18 base runs.
- Real sanitizer build and test times, and whether the code has findings (nothing built).
