**Summary**

The `unit-tests / scheduler` job became the longest-running unit-test job in CI when [PR#1007: [SW2-1126] Record the scheduler planning tests as scenario files](https://github.com/VolleyAutomation/volley/pull/1007) merged on 2026-10-29.

- Of the 235 pull request CI runs since that merge, the scheduler job was the longest unit-test job in 223 (95%). In the 280 runs analysed before the merge, it was the longest in 12 (4%).
- Its `colcon test` step increased from 35–60 s to approximately 170 s on pull request runs, and to 250–490 s on pushes to main.
- The job now runs approximately 2 minutes longer than the next longest unit-test job and takes about as long as the system tests, so it determines the duration of the CI run.
- The increase occurred in a single step and has remained stable since. The duration is not increasing with each pull request.

**Analysis**

- Approximately 94% of the test step is spent loading data rather than executing tests. Each of the 19 test binaries, and each distinct `SchedulerParams` value in `scheduler_state_tests`, constructs a `Scheduler`, which loads the `275_sunrise_b` collision table. The table is a 294 MB JSON file that takes approximately 5.4 s to parse on a development machine and approximately 10 s on CI. A single run loads it about 15 times. The test logic itself accounts for 10–16 s per run.
- The slow tests are the first test of each binary (9–11 s each) and the four `SchedulerState` tests (10–15 s each). The second test in each binary typically takes 0–1 s.
- Pushes to main take approximately 1.5 minutes longer. `ci.yml` disables the collision-table cache for pushes, so `TrayAssignment.FillsBlankDestination` builds the table from scratch (median 97 s on main compared with 10 s on pull requests).
- Approximately one third of runs are scheduled on a slower runner. In 32% of pull request runs and 48% of main runs, every scheduler binary runs about 1.75 times slower (pull request median 281 s compared with 166 s). Other jobs in the same run are largely unaffected, which indicates a runner characteristic rather than a code issue.
- Each test process reaches a peak memory use of 3.4 GB while loading the table.

**Proposed work**

- Load each collision table once per test process. Share one `CollisionTable` per layout among the `Scheduler` instances created by the tests, and consolidate the 19 test binaries into one or a few. This reduces the number of loads from about 15 to between 1 and 3, saves 120–140 s, and brings the test step to approximately 30–50 s.
- Enable the collision-table cache download on pushes to main while keeping the upload disabled. This saves approximately 1.5 minutes per main run. The reason downloads were disabled should be confirmed with the workflow owner first.
- Raise the slow `arc-test-runners` pods with infrastructure: CPU requests and limits, node instance types, and the memory limit relative to the 3.4 GB peak.
- Out of scope for this ticket, for later consideration: a binary format for the cached table (which would also shorten scheduler node startup), running the test binaries in parallel once loading is cheaper, and smaller layouts for scenarios that do not require the full site.

With the first two items complete, the scheduler job is expected to fall below `common_ros`, and the unit-test matrix would no longer determine the duration of the CI run.

**Methodology**

- Data source: the GitHub Actions API for every `ci.yml` run, covering 279 pushes to main from 2026-04-02 and 623 pull request runs from 2026-09-01, with job and `colcon test` step durations. Data was collected on 2026-11-11.
- Per-test durations were extracted from the job logs, from the ctest lines (`Test #N: … Passed X sec`) and the gtest lines (`[ OK ] Name (N ms)`). Job logs are retained for about 14 days, so per-test data begins on 2026-10-29 (31 main runs and 228 pull request runs), which includes the merge of PR#1007.
- Step-level durations are available only from late September. The April-to-November trend therefore uses whole-job duration, which includes approximately 2 minutes of fixed overhead (container start, artifact download, coverage).
- A run is classified as a slow-runner run when `move_job_tests` takes more than 26 s (fast runners 19–22 s, slow runners 34–40 s, with no values in between).
- A test of 5 s or more is counted as a table load unless it is the cold build. On pull request runs with the cache downloaded, the first test of each binary and the 9–10 s tests correspond one to one.
- Not investigated: why `scheduler-advanced-tests` decreased from about 10 minutes to about 2 minutes, and why no CI runs are recorded for main between 2026-10-02 and 2026-10-21.

The commands below reproduce the measurements. They require `gh` authenticated against the VolleyAutomation organisation.

List the CI runs for pushes to main (use `event=pull_request` without `branch` for pull request runs):

```
gh api --paginate -X GET \
  repos/VolleyAutomation/volley/actions/workflows/ci.yml/runs \
  -f branch=main -f event=push -F per_page=100 \
  --jq '.workflow_runs[] | [.id, .created_at, .head_sha] | @tsv'
```

For one run, print each unit-test job with its job ID, runner, job duration and `colcon test` step duration in seconds (replace RUN_ID):

```
gh api -X GET repos/VolleyAutomation/volley/actions/runs/RUN_ID/jobs \
  -F per_page=100 \
  --jq '.jobs[]
    | select(.name | startswith("unit-tests / all"))
    | [.name, .id, .runner_name,
       ((.completed_at | fromdate) - (.started_at | fromdate)),
       (.steps[] | select(.name == "colcon test")
         | ((.completed_at | fromdate) - (.started_at | fromdate)))]
    | @tsv'
```

For one job, print the duration of every test binary and test case from its log (replace JOB_ID with the scheduler job's ID from the previous command):

```
gh api repos/VolleyAutomation/volley/actions/jobs/JOB_ID/logs \
  | grep -E "Test +#[0-9]+:|\[ +OK +\]"
```

Measure the collision-table load time in the devcontainer, from the workspace root:

```
poe build --packages-up-to scheduler
cd build/scheduler
SCHEDULER_TEST_LOG=1 ./tray_assignment_tests \
  --gtest_filter=TrayAssignment.MovesOneBlocker 2>&1 \
  | grep -E "ollision table|OK"
ls -la ~/.cache/volley/
```
