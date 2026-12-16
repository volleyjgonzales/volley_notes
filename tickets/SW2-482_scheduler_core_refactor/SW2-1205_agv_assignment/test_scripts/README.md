# Local system-test runners (sim-in-cloud fills, nightly scenario tests)

Rebuilt 2026-12-08 after container `/tmp` was wiped. Run inside the devcontainer against an `install/` built by
`poe build`. Nothing is written into the workspace or `install/`.

## Run

```bash
# host: copy into the container's /tmp (the notes folder is not mounted there)
T=/home/jon-gonzales/repos/volley_notes/tickets/SW2-482_scheduler_core_refactor/SW2-1205_agv_assignment/test_scripts
B64=$(tar -C $T -cz run_fill.sh run_all_sims.sh run_nightly.sh nightly_tests.txt | base64 -w0)
cd /home/jon-gonzales/volley && volley-in-container sh "mkdir -p /tmp/sw2_1205_sys/bin && echo $B64 | base64 -d | tar -C /tmp/sw2_1205_sys/bin -xz"

# container, detached (each takes hours)
volley-in-container sh 'cd /tmp/sw2_1205_sys && nohup setsid bin/run_all_sims.sh pr1205 > sims.out 2>&1 < /dev/null &'
volley-in-container sh 'cd /tmp/sw2_1205_sys && nohup setsid bin/run_nightly.sh bin/nightly_tests.txt > nightly.out 2>&1 < /dev/null &'
volley-in-container sh 'cat /tmp/sw2_1205_sys/sim/summary.txt /tmp/sw2_1205_sys/nightly/summary.txt'
```

Run the two suites one after the other, not together: both kill every `ros-args` process between runs.
One fill alone: `bin/run_fill.sh 34 1 try_34t_1a`. The first fill downloads its scenario and events YAML from S3
(`aws s3 cp`, about 3 KB each) into `$SIM_DIR`; later runs reuse them.

Environment (defaults): `WS=/home/jon-gonzales/volley`, `WORK=/tmp/sw2_1205_sys`, `SIM_DIR=$WORK/sim`,
`OUT=$WORK/nightly`, `LAYOUT=5675_pecos_all`, `S3_URI=s3://volley-sim-in-cloud/$LAYOUT/v1`,
`SIM_WALL_LIMIT_S=3600`, `SIM_RTF=10.0`, `SIM_ROS_DOMAIN_ID=75`, `SIM_IDLE_LIMIT_MIN=10`,
`SIM_CASES="34:3 34:1 34:2 35:1 35:2 36:1 36:2"` (trays:agvs, in the order used for `pr1353_`/`rev1353_`).

## Outputs

`$SIM_DIR/out_<label>/{sim.log,events.log,events.csv}`, one line per fill in `$SIM_DIR/summary.txt`:

| Column | Meaning |
|---|---|
| label | `<prefix>_<trays>t_<agvs>a` |
| PASS/FAIL | PASS = every column below is clean |
| rc | exit code of `exercise_sim_events` (0 = all events handled and no job ended in error; 124 = wall limit) |
| wall | wall minutes for the whole fill |
| sim_fill | sim seconds from the first insert request to the last job end, from `events.csv`; `NA` if no CSV |
| inserts | `SUCCESS` rows in `events.csv` / `patron_arrival` events in the events YAML |
| failed_jobs | `Failed job` lines in `sim.log` (scheduler WARN, includes jobs later retried) |
| nocost | `no AGV has a cost` lines in `sim.log` |
| blocked | `command blocked` lines in `sim.log` (refused VRC commands and AGV lift commands) |
| watchdog | 1 if the idle watchdog stopped the run |

`events.csv` is written only when `exercise_sim_events` finishes on its own, so a run stopped by the watchdog or
the wall limit shows `inserts=0/N sim_fill=NA`; count its started events with `grep -c '^Starting event' events.log`.

`$OUT/<idx>_<test>_<layout>_<agvs>.log`, JUnit XML in `$OUT/results/`, ROS logs in `$OUT/roslog/`, and in
`$OUT/summary.txt` one line per test: time finished, name, `rc` of `launch_test` (124 = hit the limit), wall
minutes, the limit used. The workflow's `timeout_minutes` covers both tests of a group together; here each test
gets the whole limit.

## Provenance

Sources: session `28a22274-c650-4155-97d5-07ef9d8cd370` (2026-12-05) printed the container scripts with `cat`;
the full output is in `~/.cache/volley-in-container/logs/20261204-191038-sh.log` (`run_fill.sh`, `run_all.sh`)
and `20261204-190147-sh.log` (`run.sh`, its `tests.txt`). `run_all_rev.sh` was made in the same session as
`sed 's/name=full_/name=pr1353_/' run_all.sh`, then `sed 's/name=pr1353_/name=rev1353_/'`: it differed from
`run_all.sh` only in the label prefix, so the fill order is `run_all.sh`'s. The session that first wrote these
scripts (2026-12-01) is not on disk.

### run_fill.sh

- Verbatim (variables substituted for the hard-coded `/tmp/sw2_1324_sim`, `5675_pecos_all`, 75, 10.0,
  install path): the prefix overlay (`mkdir` of `ament_index/.../packages` and `share/scenario/scenarios`,
  `touch .../packages/scenario`, `ln -sfn install/scenario/lib prefix/lib`, `cp` of the events YAML), `source
  install/setup.bash`, the `export` of `ROS_DOMAIN_ID`, `ROS_AUTOMATIC_DISCOVERY_RANGE`,
  `FASTDDS_DEFAULT_PROFILES_FILE`, the `ros2 launch launcher sim.launch.py` line with its flags, the
  `exercise_sim_events` line with the `AMENT_PREFIX_PATH` overlay, `echo "events exit: ..."`, and
  `kill -INT $sim_pid; sleep 10; pkill -f "ros2 launch launcher sim.launch.py"; wait`.
- Changed: arguments are `<trays> <agvs> <label>` (were `<scenario_name> <events_name> <wall_timeout_s>`; the
  names are built as `run_all.sh` built them, the timeout moved to `SIM_WALL_LIMIT_S`, same 3600 default);
  results go straight to `out_<label>` (was `out/`, renamed by `run_all.sh`), and an existing `out_<label>`
  stops the run.
- New: `set -u` (with `set +u` around `source setup.bash`, which reads unset variables); the `aws s3 cp` of
  missing inputs (the old script expected them already in `/tmp/sw2_1324_sim`; how they got there is not
  recorded, the S3 paths are the ones `run_batch_job.sh` uses); the trailing `pkill` of `ros-args` (copied
  from `run.sh`); the summary line, PASS/FAIL rule, `sim_fill`, `inserts`, generic `command blocked` and
  `watchdog` counts (the old line was written by `run_all.sh`, see below).

### run_all_sims.sh

- Verbatim: the case loop and its order `34:3 34:1 34:2 35:1 35:2 36:1 36:2`, `name=<prefix>_${t}t_${a}a`, skip
  if `out_<name>` exists, the 60 s poll, the 10-minute idle watchdog with its `pkill` sequence and message,
  `wait $runner; sleep 10`, `ALL_DONE`.
- Changed: the prefix is an argument (was `full_`, then `pr1353_`, `rev1353_` by `sed`); calls `run_fill.sh`
  next to itself with trays/agvs/label and watches `out_<name>/events.log` (was `out/events.log`); the `mv out
  out_<name>` and the summary line moved into `run_fill.sh`. The old line was
  `<name> events=<Starting event count> success=<SUCCESS in events.csv> failed_jobs=<Failed job> nocost=<no AGV
  has a cost> blift_blocked=<"VRC r2 command blocked"> <"events exit" and watchdog lines>`; the new one counts
  every `command blocked`, adds the expected insert count, wall and sim time, and a verdict.
- New: `set -u`, the `start` line with the workspace head, env overrides.

### run_nightly.sh

- Verbatim: everything from `/tmp/sw2_1324_nightly/run.sh` (environment, test-name scheme, per-test
  `ROS_LOG_DIR` and `ROS_DOMAIN_ID=idx%102`, `timeout --signal=INT --kill-after=60 <min>m launch_test
  --junit-xml`, summary line, `pkill -INT/-KILL -f "[r]os-args"`, `DONE`).
- Changed: `WS` and the default `OUT` (`$WORK/nightly`) are overridable; the list path is resolved before the
  `cd`.
- New: `set -u` with `set +u` around `source`, the `start` line, `#` comment lines skipped.

### nightly_tests.txt

Reconstructed from `.github/workflows/.call-site-scenario-tests.yml` on `main` (`eac0d4c4b`, file last changed
`c55877fd5`): its 16 tests in workflow order, minutes = the group's `timeout_minutes` (default 20). Same as the
old `run.sh` list without its two extra `5675_pecos_all` fills (n_agvs 1 and 2, 60 min). The SW2-1353 reverse
list (`full_reverse_sw2_1353.sh`) had these 16 plus `60|system_fill_garage layout:=5675_pecos_all n_agvs:=2`; its
1-AGV fill ran separately as a 12-hour copy of the test.

### Not verified

- `SIM_RTF=10.0` and `enable_dispatch_charging_mode:=false` are what the old script used; the notes say batch
  flags came from S3 `batch_configs/<n>_trays/5675_pecos_all_<n>_trays_fill_<a>_agvs.yaml`, not read here.
- The 34-tray / 3-AGV scenario is on S3 under the same name pattern (2679 B, 2026-11-19); the notes' placement
  (a1 C10, a2 C12, a3 C14@-90) is assumed to be that file's, not checked.
