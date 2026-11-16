# Scheduler CI test time: is it growing, and why?

Investigated 2026-11-11 by Jon (with Claude), after a teammate noticed that the scheduler part of the CI test
pipeline "has been taking longer and longer".

## Short answer

- **It went up in one step on 2026-10-29 and has held there since; it is not creeping up.** The `unit-tests / all
  (scheduler)` job stayed flat at about 3.5 min (whole job) from April to late October. The day PR #1007 (SW2-1126,
  the scheduler scenario-file tests) merged, its `colcon test` step went from **35–60 s** to **~170 s** on PR runs
  and **250–490 s** on pushes to main. Nothing after that has made it worse (figure 1).
- **About 94% of that time is not testing anything.** Each of the 19 test binaries, and each new `SchedulerParams`
  value in `SchedulerState`, builds a `Scheduler`, and that loads the `275_sunrise_b` collision table: a **294 MB
  JSON file**, ~5.4 s to parse on a dev machine and ~10 s on CI (up to 19 s on a slow runner). A run loads it about
  15 times. The test logic itself takes about 10–16 s per run.
- **Pushes to main pay ~1.5 min more**, because `ci.yml` turns the collision-table S3 cache off for pushes, so
  `TrayAssignment.FillsBlankDestination` (the first test of the first binary) builds the table from scratch (median
  97 s on main vs 10 s on PRs).
- **About a third of the time it lands on a slow runner, which multiplies all of the above by ~1.75.** In 32% of PR
  runs and 48% of main runs, every scheduler binary runs ~1.75x slower (PR median 281 s vs 166 s). This hits the
  scheduler job far harder than any other job in the same run. That spread is why it *feels* like it keeps getting
  slower.
- **Why it matters:** since #1007 the scheduler job is the slowest unit-test job in 95% of PR runs (223 of 235),
  about 2 min ahead of the next one, and it finishes level with the system tests. Before #1007 that happened in 12
  of 280 runs.

## Figures

![Job duration history](figures/01_job_duration_history.png)

**Figure 1.** Whole-job minutes per run since April (pushes to main darker, PR runs faint), with the weekly median
as a line. `scheduler` (indigo) stays flat until the dashed line (PR #1007), then the median steps up and the spread
widens to 4–11 min. `scheduler-advanced-tests` (amber) went *down*: from ~10 min to ~5 min across September and to
~2 min in November. So the two scheduler jobs together take less time than in the summer. The growth is the
`scheduler` package alone. Main has no CI runs on record between 2026-10-02 and 10-21 (24 merges, `total_count`
0 from the API), so PR runs fill that gap.

![Main runs decomposed](figures/02_main_runs_decomposed.png)

**Figure 2.** Every push to main since #1007, split into collision-table loads (indigo), the cold
`275_sunrise_b` build (amber) and all other test work (emerald, a sliver). "slow" marks slow-runner runs. The four or
five runs with almost no amber landed on a runner whose `~/.cache/volley` already held the table.

![PR runs by runner speed](figures/03_pr_runs_runner_speed.png)

**Figure 3.** The `colcon test` step on 228 PR runs since #1007: two clean modes, 166 s and 281 s. The slow mode
is the same code on a slower runner. Every binary's time scales by the same ~1.75 factor.

![Slowest tests](figures/04_slowest_tests.png)

**Figure 4.** The 18 slowest tests. Apart from the cold build, every one is the *first* test in its binary, or a
`SchedulerState` test with its own `SchedulerParams`. They are slow because they construct the `Scheduler`, not
because of what they test. The second test in each binary typically takes 0–1 s.

## Traces to tests

| Test (binary) | Median main / PR | Why it is slow |
|---|---|---|
| `TrayAssignment.FillsBlankDestination` (`tray_assignment_tests`, ctest #1) | 96.8 s / 9.9 s | First test in the run that needs `275_sunrise_b`. On main the cache is off, so it builds the 294 MB table (~87 s), writes it to `~/.cache/volley`, and every later binary loads it. On PRs it only loads. |
| `SchedulerState.*`, 4 tests (`scheduler_state_tests`) | 10–15 s each | Each test passes different `SchedulerParams`, so `SharedScheduler` (key: layout, `target_insert_ready_bay_fraction`, `is_cost_audit_enabled`) builds a new `Scheduler`, and that reloads the table. Four loads in one binary. |
| First test of each of the other 14 binaries (`AgvAssignment.SkipsDisabledAgv`, `AssignmentCost.JustMoving`, `MoveJob.AgvToBay`, `BayJob.ReadyForRetrieve`, `InsertJob.WithCleanGarage`, `RetrieveJob.FromStall`, `ReparkTrayJob.ToBay`, `CleanGarageJob.AgvInTheWay`, …) | 9–11 s each | One `Scheduler` per process: `Scheduler` owns its `CollisionTable` by value (`scheduler.hpp:351`), and its constructor calls `CollisionTable::LoadTable()` (`common_ros/src/collision_geometry.cpp:253`), which parses the whole JSON. |
| `TrayAssignment.KeepsDestinationsOffParkedAgvs`, `SanityCheck.RejectsDisabledDestination` | 4–5 s / 0.7 s | Smaller layouts built cold on main only. |

Measured in the devcontainer (24 cores, warm cache):
`tray_assignment_tests --gtest_filter=TrayAssignment.MovesOneBlocker` takes 6.07 s, of which 5.39 s falls between
"Loading collision table for layout 275_sunrise_b" and "Successfully loaded collision table" (run with
`SCHEDULER_TEST_LOG=1`). Peak memory of that process is **3.4 GB**. Table sizes in `~/.cache/volley`:
`275_sunrise_b` 294 MB, `5675_pecos_combined` 22 MB, `38_gramercy` 12 MB. 31 of the 75 scenario files start from a
`275_sunrise_b` initial state.

Per-test medians for every test are in [`data/per_test_medians.csv`](data/per_test_medians.csv). The per-run
split is in [`data/main_runs_decomposed.csv`](data/main_runs_decomposed.csv), and weekly medians are in
[`data/weekly_job_minutes.csv`](data/weekly_job_minutes.csv).

## Recommendations

Ordered by payoff for effort. Savings are for the PR `colcon test` step on a fast runner (166 s today) unless stated.

1. **Load each collision table once per test process.** Have the test support hand one `CollisionTable` per layout
   to every `Scheduler` it builds (a `Scheduler` constructor that takes a shared or const-reference table, or a
   static per-layout cache inside `SharedScheduler`). That alone removes the three extra loads in
   `scheduler_state_tests` (~30 s). Going further, **fold the 19 test binaries into one or a few** (one gtest
   executable with all the sources, or one per layout). The loads then drop from ~15 to 1–3, saving **~120–140 s**
   and taking the step to roughly 30–50 s. The cost is coarser ctest reporting and a shared timeout (today 240 s
   per binary), so raise the timeout or split by layout.
2. **Make the table cheaper to load.** The cache is JSON written with nlohmann's `dump()`. nlohmann can also read and
   write CBOR, MessagePack and BSON, which are binary formats it supports out of the box. A binary format, or a
   smaller table for `275_sunrise_b`, would cut every load: in tests, and in the scheduler node's own startup on a
   site with that layout. Measure before committing to it. This is the fix that also helps production.
3. **Download the collision-table cache on pushes to main.** `ci.yml` passes
   `cache_collision_table: ${{ github.event_name != 'push' }}` to both `unit-tests` and `system-tests`, which turns
   off the download as well as the upload. Keeping the upload off for pushes but allowing the download would save
   ~1.5 min per main run (the amber in figure 2). The system tests may benefit the same way. This is a small CI
   change, but check with whoever owns the workflow why downloads were turned off.
4. **Ask infra about the slow runners.** A third to a half of scheduler jobs land on an `arc-test-runners` pod
   that is ~1.75x slower. Other jobs in the same run barely change (`common_ros` 320 s vs 374 s). That points to the
   pod's placement, CPU limit or node type rather than to the code. Check the runner pods' CPU requests and limits and the node instance types.
   A 3.4 GB peak per test process is also worth checking against the pod's memory limit.
5. **After 1 or 2, consider `ctest -j`.** The binaries run one after another today. Running them in parallel would
   help, but not before the loads shrink: each process peaks at 3.4 GB.
6. **Where a scenario doesn't need the full site, use a smaller layout.** 31 scenarios use `275_sunrise_b`, which
   has a 13x bigger table than `5675_pecos_combined`. That's a judgment per scenario, so it's lower priority than 1–3.

With 1 and 3 done, the scheduler job would drop below `common_ros`, and the unit-test matrix would stop gating the
run ahead of the system tests.

## Method and limits

- Data: GitHub Actions API for every `ci.yml` run (279 pushes to main from 2026-04-02; 623 PR runs from
  2026-09-01), with job and `colcon test` step times. Job logs were parsed for each ctest binary
  (`Test #N: … Passed X sec`) and each gtest case (`[ OK ] Name (N ms)`).
- Step-level times exist only from late September (older jobs have no step data). The long view in figure 1 uses
  whole-job time, which carries ~2 min of fixed overhead (container start, artifact download, coverage).
- Job logs are only kept ~14 days, so per-test data starts 2026-10-29 (31 main runs, 228 PR runs). That still
  covers the #1007 merge (61e7b0d7) itself.
- "Slow runner" = `move_job_tests` above 26 s (fast runners 19–22 s, slow 34–40 s; nothing in between).
- A test of 5 s or more is counted as a table load unless it is the cold build. On PR runs with the cache
  downloaded, the first test of each binary and the 9–10 s tests line up one-to-one.
- Not investigated: why `scheduler-advanced-tests` fell from ~10 to ~2 min (September, then November), and why
  main's CI runs from 2026-10-02 to 10-21 are missing.

## Reproduce

Needs `gh` logged in to the VolleyAutomation org, Python 3.12+ and `uv`. The figure script also needs Google Chrome,
which kaleido uses for the PNG export. The download scripts use only the standard library. The figure script
declares its own dependencies (plotly, kaleido) inline, so `uv run` installs them; the repo's `pyproject.toml` is not
involved.

Raw API data and job logs go in `investigations/scheduler_ci_test_time/raw/` (~60 MB, gitignored).
`fetch_logs.py` caches logs under `logs/` in the current directory, so run the downloads from inside `raw/`.
Job logs expire after ~14 days, so a rerun covers a later window than this write-up does.

From the volley_notes repo root (`cd ~/repos/volley_notes`):

```bash
mkdir -p investigations/scheduler_ci_test_time/raw
```

```bash
cd investigations/scheduler_ci_test_time/raw
```

```bash
python3 -I ../scripts/collect_jobs.py "branch=main&event=push" jobs_main.json
```

```bash
python3 -I ../scripts/collect_jobs.py "event=pull_request&created=>=2026-09-01" jobs_pr.json
```

```bash
python3 -I ../scripts/fetch_logs.py jobs_main.json logs_main.json scheduler,scheduler-core,scheduler-advanced,scheduler-advanced-tests
```

```bash
python3 -I -c "import json;json.dump([x for x in json.load(open('jobs_pr.json')) if x.get('job')=='scheduler' and x['created']>='2026-10-29' and x['job_conclusion']=='success'],open('jobs_pr_sched.json','w'))"
```

```bash
python3 -I ../scripts/fetch_logs.py jobs_pr_sched.json logs_pr.json scheduler
```

Then, back at the volley_notes repo root, rebuild the figures and CSVs:

```bash
cd ~/repos/volley_notes
```

```bash
uv run investigations/scheduler_ci_test_time/scripts/make_figures.py investigations/scheduler_ci_test_time/raw investigations/scheduler_ci_test_time
```

The table-load timing comes from the devcontainer, from the volley workspace root, after
`poe build --packages-up-to scheduler`:

```bash
cd build/scheduler
SCHEDULER_TEST_LOG=1 ./tray_assignment_tests --gtest_filter=TrayAssignment.MovesOneBlocker 2>&1 \
  | grep -E "ollision table|OK"
ls -la ~/.cache/volley/
```

## Jira

SW2-1222 "Cut the scheduler unit-test job time in CI: load each collision table once" created 2026-11-13 (Task, parent
SW2-1067, relates to SW2-1126), after Paula raised the job time in review of PR #1066. Body = `ticket.md` here.

## Runner hosting (AWS CLI check, 2026-11-13)

Runners are pods on EKS `github-arc-cluster-A` (us-west-2), on Karpenter-launched spot instances in nodepools
`build`, `test`, `system-test`. The `test` pool mixes instance generations (c3.4xlarge and c4.4xlarge next to c7i,
c8i, m8i 4xlarge), which is a candidate explanation for the fast/slow runner modes (about 1.75x) found above; not
yet verified per job. Spot reclaims (CloudTrail `BidEvictedEvent`) explain at least one of the cancelled jobs seen
on 2026-11-13.

## Runner shutdowns explained (2026-11-13)

Every "The runner has received a shutdown signal" cancellation checked (three on PR #1066 on 11-13, main on 11-10
and 11-06) lines up to the second with a Karpenter `spot_interrupted` node deletion in the cluster's CloudWatch logs
(`/aws/containerinsights/github-arc-cluster-A/application`). Karpenter logged 78 spot interruptions from 11-06 to
11-13: test pool 56, build pool 18, system-test pool 4. Config: `VolleyAutomation/github-arc-eks-configuration`
(`cloud_runners/karpenter-*-nodes.tf`); build and system-test are spot only, test is "on-demand or spot". Not yet
raised with the cluster owners (Juan Pablo Samper, Justin Abel).
