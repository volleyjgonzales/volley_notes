# Comment for SW2-1222 (update)

Update on PR #1098 (SW2-1350), with its final cache file names.

`colcon test` step in CI, three recent runs of two other pull request branches against run 45298306505 of
PR #1098:

| Job | Before | Tables cached | Tables computed in the run |
|---|---|---|---|
| scheduler | 211 to 213 s | 16 s | 36 s |
| common_ros | 49 s | 29 s | 65 s |
| central | 44 s | 6 s | not read |
| motion_planner | 20 to 21 s | 7 s | not read |

The whole pull request run took 17.3 min against 19.8 to 22.5 min. The last column (run 45293902185) is
what runs on main and release branches will see, since they do not use the shared table cache.

These results come from the table change alone. The two proposals of this ticket are separate and still
open:

- Merging the 19 scheduler test binaries, or loading each table once per test process, would now save
  seconds, not minutes.
- Using the table cache on pushes to main would save about 20 s on the scheduler step and 35 s on
  common_ros.
