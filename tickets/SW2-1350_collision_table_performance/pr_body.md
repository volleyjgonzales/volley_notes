# What

The scheduler and central each load a collision table at start-up: which poses and edges of the garage graph an AGV, tray or payload would collide with. This PR keeps the table's answers and changes how it is stored, cached and generated.

**Results**

- **Start-up:** loading the 275_sunrise_b table takes 0.09 s and 31 MB at peak, where it took 4.9 s and 3.4 GB.
- **CI test time:** the scheduler's `colcon test` step takes 16 s, where it took 211 to 213 s.
- **CI run:** the whole pull request run took 17.3 min, against 19.8 to 22.5 min.

**Changes**

- **Storage:** one packed array stores collision indices in graph order within each list, and an offset array marks where each list starts and ends. Lookups read them in place.
- **Cache:** a small binary file, `<layout>_collision_table_<identity>.bin`, replaces the JSON file. The identity hashes every pose, edge and placed footprint with the format, rules and Boost versions, so a change to AGV, tray or payload dimensions gives a new file. A missing, damaged or foreign file only means that the table is built.
- **Generator:** each footprint is placed once, and only locations that can collide are compared.
- **Tests:** the table is compared with a brute-force reference table; the cache has its own tests.
- **System tests, two separate fixes that faster start-up exposed:**
  - The test helper sent its first request before the simulator offered its service, and ignored the lost request. It now waits for the service and checks its requests.
  - `system_start_with_lift_up` read lift positions from the garage snapshot, which never carries them, so it checked nothing. It now reads the AGV reports.

<details>
<summary>CI timings</summary>

Three recent runs from two other PR branches ([1](https://github.com/VolleyAutomation/volley/actions/runs/45269037760), [2](https://github.com/VolleyAutomation/volley/actions/runs/45254232263), [3](https://github.com/VolleyAutomation/volley/actions/runs/45251610380)) against run [45298306505](https://github.com/VolleyAutomation/volley/actions/runs/45298306505) of this branch, with the tables already in the shared cache:

| | Before | This PR |
|---|---|---|
| `colcon test`, scheduler | 211 to 213 s | 16 s |
| `colcon test`, common_ros | 49 s | 29 s |
| `colcon test`, central | 44 s | 6 s |
| `colcon test`, motion_planner | 20 to 21 s | 7 s |
| All unit-test steps together | 422 to 429 s | 165 s |
| Longest unit-test job | 366 to 371 s | 219 s |
| All unit-test jobs, runner time | 2,738 to 2,775 s | 2,469 s |
| All system-test groups, runner time | 4,100 to 4,206 s | 3,905 s |
| Longest system-test group | 452 to 530 s | 454 s |
| Whole run, start to last job | 19.8 to 22.5 min | 17.3 min |

- Runs that first compiled this PR's header change had a 425 s build job (96 compiler-cache misses against 0 to 3) and took 22.7 min, as in run [45288189845](https://github.com/VolleyAutomation/volley/actions/runs/45288189845). Static analysis takes about 365 s on this PR against 126 to 169 s, since it lints the changed lines; it runs in parallel.
- Runs on `main` and release branches do not use the shared table cache, and a PR run builds its tables after the identity changes. Run [45293902185](https://github.com/VolleyAutomation/volley/actions/runs/45293902185), which built them, took 65 s for common_ros (35.7 s of it one 576_eccles test) and 36 s for the scheduler.

</details>

<details>
<summary>Start-up and memory (local)</summary>

Load is the constructor with a cached file, which still places the footprints to compute the identity; build is generating and saving the table.

| | Before | After |
|---|---|---|
| 275_sunrise_b: cache file | 294 MB | 12 MB |
| 275_sunrise_b: load / peak memory / memory kept | 4.9 s / 3.4 GB / 326 MB | 0.09 s / 31 MB / 12 MB |
| 275_sunrise_b: build the table without a cached file | not measured | 6.7 s |
| Archived `203_arkona_court` (510 poses, 1,336 edges): cache file | 651 MB | 27 MB |
| Same layout: load / peak / kept | 11.5 s / 7.7 GB / 763 MB | 0.18 s / 46 MB / 26 MB |
| Same layout: build the table without a cached file | 100 s, 13 GB | 9.5 s, 0.3 GB |

</details>

### Behaviour changes

- List queries return `CollisionLocations` (two views) in graph order; they used to return copies of hash sets.
- JSON tables are no longer read, so the first start with this change builds each table. Old `.json` files stay until deleted, and CI syncs only `.bin` files.
- The file is written under a temporary name and renamed. Keeping a layout's five newest files and removing temporary files older than an hour is best effort.
- The table holds at most 256 resources, 65,536 poses, 65,536 edges and 2^28 list offsets, and fails with a message above that.
- API: static `GetCacheFilePath(name, md5)` became static `GetCacheDirectory()` and member `GetCacheFilePath()`; the constructor takes an optional cache directory; `CheckSize` is new.
- The collision test binaries time out after 300 s; the limit was 3,000 s.
- The generator's progress and debug log lines are gone.

Unchanged on purpose: which pairs collide, including the edge pairs stored with their footprints' edges exchanged.

### Notes for reviewers

- **File format.** Written by hand, without a serialisation library: a versioned 56-byte header, two integer arrays and a trailing checksum. Only this code reads it, and the checks that matter (right table, undamaged, safe to index) are specific to this table whatever library frames the bytes. It adds no dependency; `common_ros` loses nlohmann_json.
- **Rules version.** Raise `kCollisionRulesVersion` in `collision_table.cpp` when a collision rule or the shape code changes. The identity cannot see such a change.
- **Commits.** Five, each for one concern: the cache file, the table, its tests, the simulator-service wait, the lift-up test.
- **Scope.** Long route searches (SW2-1317, SW2-1318) do not read the table and are unaffected. #1073 edits lines next to ones removed in `collision_geometry.hpp`.

# Why

On the larger layouts the table was the main cost of starting the scheduler and central and of the scheduler tests: each scheduler test binary spent about 5 s and 3.4 GB parsing the 275_sunrise_b JSON (SW2-1222). The cache key was the layout file's checksum only, so a change to the footprint dimensions kept loading old tables (SW2-1351).

# Testing

Local, at the head:

- [x] `prek`, `clang-tidy` and Pylint pass
- [x] `common_ros` 264, `motion_planner` 89, `scheduler` 149, `scheduler_advanced_tests` 7, `central` 222 tests pass with `SCHEDULER_CHECK_RECORDINGS=1`; no recording changes
- [x] The table matches the reference table on every layout in `site_config` (CI covers three)
- [x] Cache tests: damaged, foreign and oversized files, other formats, invalid lists behind a valid checksum, a pipe at the file's path, a blocked directory, a failed save, pruning, readers racing writers

CI:

- [x] Run [45298306505](https://github.com/VolleyAutomation/volley/actions/runs/45298306505) on `c0f816785` passed, system tests and static analysis included, with the tables already cached
- [ ] A run on the current head, which adds the review changes and is rebased on `main`

Refs: SW2-1350
