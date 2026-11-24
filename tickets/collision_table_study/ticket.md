# SW2-1350 (created 2026-11-23, description updated 2026-11-23): collision table performance

- **Project / type:** SW2 / Task · **Parent:** SW2-1067 · **Assignee:** Jon Gonzales
- **Links:** relates to SW2-1351, SW2-1222, SW2-17, SW2-1255
- **PR:** #1098 (draft)

## Summary

Collision table: compact in-memory format and binary cache file

## Description

**Background**

The scheduler and central each load a collision table at start-up. It lists, for every position and move
in the garage, which other positions and moves an AGV, tray or vehicle would collide with. It is computed
once per layout and cached on disk.

**Issue**

The table was stored inefficiently, on disk (JSON) and in memory (nested hash maps). Measured for the
Arkona layout:

| | Before |
|---|---|
| Cache file | 651 MB |
| Load time at start-up | 11.5 s per process |
| Peak memory while loading | 7.7 GB |
| Memory kept afterwards | 763 MB per process, about 1.5 GB for scheduler + central |
| Rebuild when the cache is missing | 100 s, 13 GB peak |
| One lookup | about 1 µs, because each lookup copied a list before searching it |

Smaller layouts scale down (275_sunrise_b: 294 MB, 4.9 s). Every scheduler test binary also paid the
Sunrise load, about 5 s each (see SW2-1222).

**What was done** (PR #1098, draft)

The table's answers are unchanged; its storage, cache and generation are new.

1. One packed array stores the collision lists, and an offset array marks where each list starts and ends.
   Lookups read them in place.
2. The cache is a small binary file named `<layout>_collision_table_<identity>.bin`. The identity is a
   hash of every position, move and object outline the table is computed from, plus the format, rules and
   Boost versions. A change to the AGV, tray or payload dimensions therefore produces a new file. A start
   with a cached file still places the outlines to compute the identity (0.09 s in all for 275_sunrise_b).
3. Start-up never depends on the cache: a missing, damaged or foreign file, something that is not a
   regular file, or an unusable cache folder, only means that the table is computed. A file is checked in
   full before any of it is used. Files are written under a temporary name and renamed. Keeping only a
   layout's five newest files is best effort.
4. Each shape is computed once when building the table, and only places that can collide are compared.
5. The table is checked against a slow reference computation on every layout.
6. Two system-test defects that faster start-up exposed are fixed (see Acceptance).

The first start after this change computes each table once, since JSON files are no longer read.

**Results**

| | Before | After |
|---|---|---|
| Arkona: memory kept per process | 763 MB | 26 MB |
| Arkona: cache file | 651 MB | 27 MB |
| Arkona: load time / peak memory | 11.5 s / 7.7 GB | 0.18 s / 46 MB |
| Arkona: rebuild / peak memory | 100 s / 13 GB | 9.5 s / 0.3 GB |
| 275_sunrise_b: load time / peak memory | 4.9 s / 3.4 GB | 0.09 s / 31 MB |
| CI, scheduler test step | 211 to 213 s | 16 s |
| CI, central test step | 44 s | 6 s |
| CI, motion_planner test step | 20 to 21 s | 7 s |
| CI, common_ros test step | 49 s | 29 s |
| CI, whole pull request run | 19.8 to 22.5 min | 17.3 min |
| Local run of the five affected test packages | 2 min 55 s | about 30 s |

The CI figures are from run 45298306505 of PR #1098 with the tables already in the shared cache, against
three recent runs of two other pull request branches. A run that has to compute its tables first took
65 s for common_ros and 36 s for the scheduler; runs on main and release branches are of that kind, since
they do not use the shared cache. Arkona was measured on an archived copy of its layout (203_arkona_court),
since the layout is not on main. This does not address the long route searches on Arkona (SW2-1317,
SW2-1318), which do not read the table while searching.

**Acceptance**

- Done: the table matches the reference computation for every pair of entries on every layout.
- Done: a table written to the cache and read back equals the computed one; damaged and foreign files are
  rejected and rebuilt.
- Done: scheduler tests pass with `SCHEDULER_CHECK_RECORDINGS=1` and no recording changes.
- Done: load time, memory and rebuild time measured for 275_sunrise_b and the archived Arkona layout.
- Done: with the tables in the shared cache, every CI test step is below its previous time, and the whole
  run is shorter (table above).
- Done: two system-test defects found and fixed in the same PR, confirmed by CI run 45298306505.
  (1) The test helper sent a request to the simulator before the simulator was ready and ignored the lost
  request; the slow table load used to hide this. (2) `system_start_with_lift_up` read lift positions from
  a message that never carries them, so it passed without checking anything; it now reads the AGV reports.

**Scope changes since this ticket was written**

- Invalidating the cache when AGV or tray dimensions change was listed as out of scope. The new file's
  identity covers it, so SW2-1351 only matters for the JSON format on main until this merges.
- The format version is in the file's header and the identity is the only key in its name; the ticket
  first said the name would carry a format version.
- The system-test helper fix was added, because faster start-up exposed a timing dependency in it.

**Out of scope**

- Any change to which pairs count as colliding.
- Search latency on Arkona (SW2-1317, SW2-1318).
