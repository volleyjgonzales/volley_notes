# SW2-1457 rotation telemetry runbook

Written 2026-12-15. The commands used to build, install, run and read the rotation telemetry test
builds. The design of the telemetry is in [rotation_telemetry_plan.md](rotation_telemetry_plan.md); the
full NOC-driven measurement is in [garage_test_plan.md](garage_test_plan.md). This file is the short
version for a test driven with `agvctl`.

Examples use hito17 (AGV 17). Replace `17` and `hito17` for another AGV.

Each command is marked **tested** (I ran it and saw the result) or **not run by me**.

## 1. Where things are

| Thing | Place |
|---|---|
| Baseline build source (`main` plus telemetry) | `~/repos/hito/fw-telemetry-main`, branch `jmg/SW2-1457/rotation-telemetry-test` |
| Refactor and fix build source (refactor, stop fixes, telemetry on top) | `~/repos/hito/fw-rotation-stop-fix-telemetry`, branch `jmg/SW2-1457/rotation-stop-fix-telemetry-test` |
| Built binaries | `build/bin/` in each of the two folders |
| Decoder | `tools/rotation_telemetry.py` (same file in both folders) |
| Replay tool | `tools/rotation_replay.py` (refactor folder only) |
| Stop table script | `scripts/telemetry_stop_table.py` in this ticket folder |
| Logs copied from AGVs | `logs/telemetry/<agv>_<label>/` in this ticket folder |
| On the AGV: installed firmware | `/bin/main/GalaxyBattleShip_Qr` (`main` is a link to it) |
| On the AGV: test binaries, releases | `/bin/main/test-builds/`, `/bin/main/releases/` |
| On the AGV: logs of the current start | `/bin/main/logs/log_<date>_<time>.txt` and `rot_<date>_<time>.binpb` |
| On the AGV: logs of the three starts before | `/bin/main/logs_0`, `logs_1`, `logs_2` (oldest is deleted at each start) |

Both branches are local only. They are test instrumentation: committed, never merged, not pushed.

Each branch has one commit after the one its binary was built from: `1bfdf55` (baseline) and `a2e1735`
(refactor), "fix(tools): compute tape skew from the sum of a sensor pair". It changes only the decoder
and the synthetic log generator, so the binaries on the AGV (`12a3352`, `de915b8`) are still the firmware
of these branches. Logs decoded before that commit have a wrong `skew_angle_at_standstill`; decode them
again.

## 2. Build (tested)

Run from the worktree folder. The `GIT_*` variables are needed because the builder image cannot follow a
worktree's link to the main repository.

Baseline:

```bash
cd ~/repos/hito/fw-telemetry-main
```

```bash
docker run --rm --network none -v "${PWD}:${PWD}" -v ~/repos/hito/hito-galaxybattleship-firmware/.git:/g:ro -e GIT_DIR=/g/worktrees/fw-telemetry-main -e GIT_COMMON_DIR=/g -e GIT_WORK_TREE="${PWD}" -w "${PWD}" hito-galaxybattleship-firmware:user-develop-local ./dev make
```

Refactor with the stop fixes: the same from `~/repos/hito/fw-rotation-stop-fix-telemetry`, with `GIT_DIR=/g/worktrees/fw-rotation-stop-fix-telemetry`.

The output is `build/bin/GalaxyBattleShip_Qr-<version>`. The version is the last tag plus the commit, for
example `v2.3.0+12a3352`. A commit that changes only `tools/` still changes that name on the next build;
the firmware inside is the same.

Add keywords to the name so the file says what it is:

```bash
mv build/bin/GalaxyBattleShip_Qr-v2.3.0+12a3352 build/bin/GalaxyBattleShip_Qr-v2.3.0+12a3352-baseline-rotation-telemetry
```

Binaries in use on 2026-12-15:

| File | md5 |
|---|---|
| `GalaxyBattleShip_Qr-v2.3.0+12a3352-baseline-rotation-telemetry` | `6fb960cdc19070af7fc2ea94bda37776` |
| `GalaxyBattleShip_Qr-v2.3.0+de915b8-refactor-rotation-telemetry` | `da5e9389c70c6bfa7d57373b9960bed7` |
| Released `GalaxyBattleShip_Qr-v2.3.0` (for putting back) | `36d774cf80239861e4086015d40392f4` |

## 3. Install on the AGV

Installing stops the firmware, so the AGV's owner has to agree. `ssh hito17` asks for the AGV password
unless a connection is already open. The steps are run by a person, not by Claude.

Copy the binaries (**run by Jon**, 2026-12-15):

```bash
rsync -av ~/repos/hito/fw-telemetry-main/build/bin/GalaxyBattleShip_Qr-v2.3.0+12a3352-baseline-rotation-telemetry hito17:/bin/main/test-builds/
```

Check the copy (**tested**): the md5 must match the table above.

```bash
ssh hito17 'md5sum /bin/main/GalaxyBattleShip_Qr /bin/main/test-builds/*'
```

Stop the firmware and install the baseline build (**run by Jon**):

```bash
ssh hito17 'killall -9 main; cd /bin/main && cp -p test-builds/GalaxyBattleShip_Qr-v2.3.0+12a3352-baseline-rotation-telemetry GalaxyBattleShip_Qr.new && mv -f GalaxyBattleShip_Qr.new GalaxyBattleShip_Qr'
```

Start it. Nothing restarts the firmware by itself after a kill; it is this command or a reboot:

```bash
ssh hito17 'cd /bin/main && nohup ./main > /dev/null 2>&1 < /dev/null &'
```

Confirm (**tested**). Expect a process id, a new `rot_….binpb` beside the text log, and the version line:

```bash
ssh hito17 'pidof main; ls -la /bin/main/logs/; grep -h "software version" /bin/main/logs/*.txt'
```

**Put v2.3.0 back when the day's testing is over.** The telemetry file grows about 42 KB/s, also when the
AGV is idle (about 3.6 GB a day; hito17 had 12 GB free).

```bash
ssh hito17 'killall -9 main; cd /bin/main && cp -p releases/GalaxyBattleShip_Qr-v2.3.0 GalaxyBattleShip_Qr.new && mv -f GalaxyBattleShip_Qr.new GalaxyBattleShip_Qr'
```

```bash
ssh hito17 'cd /bin/main && nohup ./main > /dev/null 2>&1 < /dev/null &'
```

Copy the logs off before the fourth restart after a test: the AGV keeps only the last four starts.

## 4. Drive the AGV with agvctl

`agvctl` sends VDA5050 orders straight to one AGV over the garage broker. It does not go through the
Volley proxy. Only one controller should command an AGV at a time; see section 7.3 of the garage test plan.

Open the devcontainer (**run by Jon**):

```bash
cd ~/volley
```

```bash
devc attach
```

The shell inside is zsh and `.envrc` has already loaded the workspace. No build is needed. To check
(**tested**), this lists `agvctl` and `listener`:

```bash
ros2 pkg executables agvhito_tools
```

Make a config that points at the garage PC's plant address (**run by Jon**). The default file points at
`127.0.0.1`. The garage PC's Tailscale name does not work here: ports 1883 and 5050 are open only on the
plant network.

```bash
cp src/agvhito_tools/config/agvctl.yaml /tmp/agvctl_garage.yaml
```

```bash
sed -i 's/^mqtt-host: .*/mqtt-host: 10.0.1.173/; s/^map-host: .*/map-host: 10.0.1.173/' /tmp/agvctl_garage.yaml
```

Production strafes at 0.4 m/s unloaded; the tool's default is 0.6. Match production:

```bash
sed -i '/strafe:/,/loaded_speed/ s/speed: 0.6/speed: 0.4/' /tmp/agvctl_garage.yaml
```

The `rotate` speed in this file does not change how the AGV turns: the firmware on `main` does not read
that field of the order. Rotation speed comes from `turn_max_rate` and `turn_min_rate` in the AGV's own
`iconfig.yaml`.

Start the tool (**run by Jon**):

```bash
ros2 run agvhito_tools agvctl --serial-number 17 --config /tmp/agvctl_garage.yaml
```

Commands at the `a17>` prompt:

| Command | What it does |
|---|---|
| `state` | Prints the AGV's last state message. Check `lastNodeId`, `agvPosition.theta`, `driving`, `errors` |
| `move <node>@<heading>` | Plans a route and sends it. Returns when the AGV has arrived |
| `cancel` | Cancels the current order |
| `stop` / `release-stop` | Software e-stop on and off |
| `pause` / `release-pause` | Pause and resume |
| `clear` | Clears errors |
| `exit` | Leaves the tool. The AGV keeps its state |

Headings are Volley's: the firmware's heading in degrees minus 90. Firmware `theta` 0 is `@-90`. Headings
increase counter-clockwise; heading 90 points west. Node 8 allows 0, 90, 180 and -90. Node 31 allows 90
and -90.

To watch what the Volley proxy does with the AGV during the test, in a second terminal on the laptop
(**not run by me**; the form is from the garage test plan):

```bash
ssh -t ops@central-comb-5675-pecos 'docker logs -f --since 1m $(docker ps -qf name=_central.) 2>&1 | grep --line-buffered "hito_proxy.a17"' | tr -d '\r'
```

## 5. The test

Wait 5 seconds after every `move` returns before sending the next one. Write down the time of anything
odd. One person holds a physical e-stop; the turning circle at node 8 and the lane to node 31 are clear.

### Rule: check the heading before every rotation

Learned on hito17 on 2026-12-16 (section 8). The firmware's heading over-reads every rotation by about
1.4%, and nothing corrects it until the AGV drives or its pose is re-initialised. The firmware looks for
the tape only in the last 2° of the turn it has computed. If its heading lags the body by more than about
3° in the direction of the next turn, the tape passes before it starts looking, and the AGV turns about
25° further and stops off the tape, with no error.

- Run `state` before any `move` that rotates. `agvPosition.theta` must be within 2° (0.035 rad) of the
  heading the body is on: 0, ±1.571 or ±3.142.
- If it is further off, do not rotate. Drive first (a move to node 31 and back), or stop and ask.
- Never run more than two rotations in a row without a drive between them.

### Set 1: in place, 6 rotations, about 5 minutes

**Do not repeat this set as written.** Its seven back-to-back rotations left the reported heading 3.8°
behind the body, and the next rotation missed the tape (section 8). The data it gave is valid.

No driving. It shows whether the overshoot repeats, in both directions, for quarter- and half-turns. Start
from `8@0`.

| # | Command | Turn |
|---|---|---|
| 1 | `move 8@-90` | Quarter, clockwise |
| 2 | `move 8@0` | Quarter, counter-clockwise (repeat of the first recorded rotation) |
| 3 | `move 8@90` | Quarter, counter-clockwise |
| 4 | `move 8@0` | Quarter, clockwise |
| 5 | `move 8@180` | Half |
| 6 | `move 8@0` | Half |

Expect these to be slow. A rotation that follows another with no drive between is predicted to run its
whole angle at the final speed (6°/s on hito17): about 15 s for a quarter-turn and 30 s for a half-turn,
against 11 s for the first one. That prediction comes from reading the code and this set checks it.

### Set 2: drive in, then rotate, 18 rotations, about 40 minutes

**Use [set2_run_sheet.md](set2_run_sheet.md).** It has every command in order with the checks, and it
supersedes the three-command cycles below: each quarter-turn case now ends with a turn back, as its own
command, so no move to node 31 has to rotate first.

This is Block A of the garage test plan, and the case production runs: the AGV drives into the node, then
rotates. One cycle is three commands; only the third is the measured rotation.

| Case | Commands, in order | Measured turn |
|---|---|---|
| A1 | `move 31@90`, `move 8@90`, `move 8@0` | Quarter, clockwise, ends at 0 |
| A2 | `move 31@90`, `move 8@90`, `move 8@180` | Quarter, counter-clockwise, ends at 180 |
| A3 | `move 31@-90`, `move 8@-90`, `move 8@0` | Quarter, counter-clockwise, ends at 0 |
| A4 | `move 31@-90`, `move 8@-90`, `move 8@180` | Quarter, clockwise, ends at 180 |
| A5 | `move 31@90`, `move 8@90`, `move 8@-90` | Half, ends at -90 |
| A6 | `move 31@-90`, `move 8@-90`, `move 8@90` | Half, ends at 90 |

| Round | Order |
|---|---|
| 1 | A1, A2, A5, A3, A4, A6 |
| 2 | A2, A1, A5, A4, A3, A6 |
| 3 | A1, A2, A5, A3, A4, A6 |

The first command of a cycle turns the AGV to the start heading and drives out to node 31. **Not
verified:** how `agvctl` sends that (one order or two), or that it routes node 8 to node 31. No move to
node 31 has been sent yet. It prints the plan when the move returns, not before.

Every transition between cases in the three rounds is either no turn or a turn back the way the measured
rotation came, after one rotation's worth of heading error (1.3° for a quarter-turn, 2.5° for a
half-turn). On paper that leaves the tape search 3° or more of margin. It depends on the drive resetting
the heading, which rests on one earlier recording and has **not been verified** with telemetry. So on the
first cycle, run `state` after `move 31@<start>` and after `move 8@<start>` and check `theta` is back on
the exact heading. If it is not, stop.

Before starting, the AGV must be on the tape at node 8 with the reported heading matching the body.

### Set 3: the refactor build, 6 rotations

Install `…+de915b8-refactor-rotation-telemetry` (section 3) and run round 1 of set 2. The refactor is
meant to behave the same as `main`, so the numbers should fall inside the spread of set 2.

### Later, with the AGV owner's agreement: slower final speed

Block E of the garage test plan: `turn_min_rate: 3` in the AGV's `iconfig.yaml`, restart, set 2 again,
then put it back. It is the candidate config mitigation.

### Stop if

- the AGV reports an error or loses the tape,
- a rotation runs past its target without slowing,
- anyone enters the area,
- the proxy log shows a cancel or an order you did not send.

`stop` at the prompt is the software e-stop. The physical e-stop is the backstop.

## 6. Read the result

Copy the logs of the current start to a new folder (**tested**):

```bash
D=~/repos/volley_notes/tickets/SW2-1457_rotation_node_skew/logs/telemetry/hito17_set1; mkdir -p "$D"
```

```bash
rsync -az 'hito17:/bin/main/logs/rot_*.binpb' 'hito17:/bin/main/logs/log_*.txt' "$D/"
```

The file is still being written while the firmware runs. A copy taken a few seconds after the last
rotation is complete up to that moment and decodes.

The firmware's own one-line result per rotation (**tested**):

```bash
grep -h -E "otate action|new order|lost mage|\[error\]" "$D"/log_*.txt
```

Decode (**tested**). It prints a summary per rotation and writes the CSV files and one plot per rotation
beside the log:

```bash
cd ~/repos/hito/fw-telemetry-main && uv run tools/rotation_telemetry.py "$D"/rot_*.binpb
```

| Output | Content |
|---|---|
| `<stem>_rotations.csv` | One row per rotation: the numbers in the table below |
| `<stem>_ticks.csv` | One row per control tick (about 21 ms): phases, commands, wheel feedback, tape sensors |
| `<stem>_events.csv` | Rotate requests, phase changes, wheel latches, pose writes, rejected encoder readings |
| `<stem>_can.csv` | Every CAN frame sent and received |
| `<stem>_config.csv`, `<stem>_iconfig.yaml` | The parameters the firmware ran with |
| `<stem>_columns.csv` | What every column means, with units |
| `<stem>_rotation<N>.png` | Plot of rotation N |

The last part of each rotation, tick by tick (**tested**):

```bash
python3 ~/repos/volley_notes/tickets/SW2-1457_rotation_node_skew/scripts/telemetry_stop_table.py "$D"/rot_*_ticks.csv
```

Replay the logged ticks through the refactor's pure functions (**tested**). It exits 0 and prints
`replay mismatches: 0` when the refactor would have made the same decision on every tick:

```bash
cd ~/repos/hito/fw-rotation-stop-fix-telemetry && uv run tools/rotation_replay.py "$D"/rot_*_ticks.csv
```

Read-only checks of the AGV (**tested**):

```bash
ssh hito17 'cd /bin/main; pidof main; ls -la /proc/$(pidof main)/exe; ls -la logs/; df -h /bin/main | tail -1'
```

## 7. What to look for

Per rotation, from `<stem>_rotations.csv` (the decoder also prints these):

| Column | Meaning | First hito17 rotation (0 to 90, counter-clockwise) |
|---|---|---|
| `skew_angle_at_standstill` | Body angle against the tape once stopped, from the sensor pair the firmware used. Positive is counter-clockwise. **The ticket's goal is 0.5° or less, either sign** | +1.07° |
| `overshoot_angle_at_standstill` | The same angle, positive when the body stopped past the tape in the direction it was turning | +1.07° |
| `other_pair_skew_angle_at_standstill` | The same from the other sensor pair. Should agree within a few tenths of a degree | +1.11° |
| `skew_angle_at_latch` | Body angle when the firmware decided to stop | -0.16° |
| `front_turn_angle_after_zero_command`, `back_…` | How far the body turned after the stop command (the coast) | 1.25°, 1.16° |
| `accumulated_turn_angle` | The turn the encoders counted. Compare with the true turn (nominal turn plus end skew minus start skew) for the encoder's scale error | 92.78° for about 91.1° true: about 2% over |
| `rotating_duration`, `creeping_onto_tape_duration`, `settling_on_tape_duration` | Time in each phase, ms | 10116, 405, 469 |
| `carried_is_ramp_to_min_latched` | True when the rotation started already limited to the final speed (the back-to-back case in set 1) | False |
| `end_reason` | Why the rotation ended. `SETTLED_ON_TAPE` is the normal one | `SETTLED_ON_TAPE` |
| `drive_travel_rejected_count`, `max_tick_period` | Health of the data: 0 rejected, tick period near 21 ms | 0, 23.6 ms |

The questions the sets answer:

1. **Is the overshoot repeatable?** If `overshoot_angle_at_standstill` is about +1° on every rotation, the
   cause is systematic and a fix can be designed against it. If it scatters between rotations, look at
   what differs (start skew, wheel speed at the tape).
2. **Does it depend on direction, size or end heading?** Group set 2 by case. Overshoot that follows the
   turn direction with the same size is the stop coasting. A difference by end heading that does not
   follow direction points at the tape crossing angle or the firmware's 1° target nudge.
3. **Where does the coast come from?** In the stop table, three stretches after the stop command: until
   the next CAN send (commands go out every 53 ms), until the wheel speed starts to fall, and the braking.
   On the first rotation they were about 0.25°, 0.55° and 0.4°.
4. **Does a drive straighten the body?** In set 2, look at the tape sensors at the start of the first
   command of the next cycle, before and after the pre-turn.
5. **Is back-to-back rotation slower?** Set 1: `carried_is_ramp_to_min_latched` True and a long
   `rotating_duration` on rotations 2 to 6.
6. **Does the wheel speed bump before the tape repeat?** On the first rotation the wheels ran at about
   150 mm/s for a second just before the tape while the command was 92 mm/s. Cause unknown.
7. **Does the refactor decide the same?** `replay mismatches: 0` on every log, and set 3 inside the spread
   of set 2.

Sign of the tape sensors, established on 2026-12-16 (AGV time) from the first rotation and equal to Volley's
`magnetic_guide_sensor.hpp`: the two sensors of a pair read with the same sign when the body rotates and
with opposite signs when it shifts sideways. Skew is `(front + back) / 2454 mm` or
`(left + right) / 1494 mm`; sideways offset is half the difference.

## 8. What happened on hito17 on 2026-12-16 (AGV time)

Logs: `logs/telemetry/hito17_rot1/`, `hito17_set1/`, `hito17_after_set1/`.

**Rotations 1 to 7 (07:20 to 07:33), all in place at node 8.** Every one stopped 0.91° to 1.07° past the
tape in the direction of the turn (mean 0.99°). The stop command came about 0.2° before tape centre and
the body coasted 1.05° to 1.2° after it. The encoder over-read each turn by 1.0% to 1.7% (1.4% on both
half-turns). Rotations 2 to 7 ran entirely at 6°/s because no drive came between them.

**Rotation 8 (07:34:41), `move 8@90`, an eighth in-place rotation sent while preparing for set 2** (order
`9de8d419…`). It missed the tape. `agvctl` did not return until 07:35:57, when the proxy's enable-map
snapped the reported heading onto the target (below).

| | |
|---|---|
| Reported heading before | 85.26° (firmware frame). The body was at about 89.1° |
| Target | 181°, so the firmware computed a turn of 95.74° |
| Tape search starts | When 2° remain: after 93.74° by encoder |
| Tape actually passed | At about 92° by encoder, 1.7° before the search started |
| What the firmware did | Kept turning at 6°/s for the 25° that `allow_turn_incream` allows, then stopped |
| Result | 121.9° turned by encoder, about 120° true. Body about 29° past the tape, all four sensors off tape |
| Reported | `Rotate action over, target: 181, now: 207.09`, end reason `SETTLED_PAST_TARGET`, no error |

The 3.8° heading lag came from the net 270° of clockwise rotation in rotations 1 to 7.

**The Volley proxy re-initialised the AGV three times** (07:18:19, 07:32:28, 07:35:55): release e-stop,
clear exceptions, stop pause, enable map. Each enable-map made the firmware re-initialise its pose and
snap its heading to a cardinal value: 90.48° to 90.00° the second time, 207.09° to 180.00° the third. After
the third the firmware reports heading 180° while the body is about 29° off it. At that restart the proxy
also logged that the AGV reports a protective field violation. Why the proxy restarted is not known.

Not verified: that a drive resets the heading estimate; how the AGV is moved by hand back onto the tape.

## 9. Slower final speed test (`turn_min_rate: 3`)

Changes the vehicle's config, so the AGV's owner has to agree. Run by a person. The AGV keeps the baseline
telemetry build. The saved copy of hito17's config has md5 `0edc46dcb9ce65ac8a5b36b1cccbc5d4` and one
`turn_min_rate` line, `  turn_min_rate: 6`.

**Copy the logs of the current start before any restart**, with the commands in section 6. Each restart
moves `logs` to `logs_0` and deletes the oldest of the four.

Check the config is the known one, and back it up on the AGV:

```bash
ssh hito17 'md5sum /bin/main/config/iconfig.yaml'
```

```bash
ssh hito17 'cp -p /bin/main/config/iconfig.yaml /bin/main/config/iconfig.yaml.before-turn-min-rate-test'
```

Change the one line and check it:

```bash
ssh hito17 "sed -i 's/^  turn_min_rate: 6$/  turn_min_rate: 3/' /bin/main/config/iconfig.yaml"
```

```bash
ssh hito17 'diff /bin/main/config/iconfig.yaml.before-turn-min-rate-test /bin/main/config/iconfig.yaml'
```

The diff must show exactly one changed line. Then restart the firmware:

```bash
ssh hito17 'killall -9 main'
```

```bash
ssh hito17 'cd /bin/main && nohup ./main > /dev/null 2>&1 < /dev/null &'
```

```bash
ssh hito17 'pidof main; ls -la /bin/main/logs/; grep -h "software version" /bin/main/logs/*.txt'
```

Start `agvctl` again if it lost the AGV, run `state`, and start the watcher (`set2_run_sheet.md`). The
watcher must say `OK` before the first command. Then run round 1 of the run sheet. Turn-backs take about
30 s at this speed and a half-turn about 23 s.

The decoder shows the value the firmware really used: `turn_min_rate` in `<stem>_config.csv` must be 3.0.

Afterwards copy the logs (section 6, folder `hito17_min_rate_3`), then put the config back and restart:

```bash
ssh hito17 "sed -i 's/^  turn_min_rate: 3$/  turn_min_rate: 6/' /bin/main/config/iconfig.yaml && md5sum /bin/main/config/iconfig.yaml"
```

The md5 must be the one above. (On 2026-12-16 the backup file was not made on hito17, so the restore
reverses the edit instead of copying the backup. The laptop copy `deployed/hito17/iconfig.yaml` differs
from the edited file by that one line only; checked at 00:24 UTC.) Restart with the same two commands. Do not go below 3: at 2°/s the wheels
run at about 31 mm/s, on the limit under which the firmware reports itself as not driving.

## 10. Results so far on hito17 (baseline build `v2.3.0+12a3352`)

| Run | Folder | Rotations | Overshoot past the tape | Coast after stop command, either wheel |
|---|---|---|---|---|
| `turn_min_rate: 6`, in place | `hito17_set1` | 7 | 0.91° to 1.07° | 0.93° to 1.25° |
| `turn_min_rate: 6`, with drives | `hito17_set2` | 8 | 0.93° to 1.07° | 0.89° to 1.25° |
| `turn_min_rate: 3`, with drives | `hito17_min_rate_3` | 10 | 0.14° to 0.33° (mean 0.23°) | 0.22° to 0.40° |

- At 3°/s the wheels arrive at about 46 mm/s instead of 92, and the coast is about 28% of what it was.
- The stop command still comes about 0.2° before tape centre at both speeds.
- Time cost of 3°/s: a quarter-turn after a drive 14.2 s against 11.1 s; a half-turn 23.7 s against 20.5 s.
  A rotation with no drive before it runs entirely at the final speed: 31 s per quarter-turn and 61.5 s for a
  half-turn at 3°/s (16 s and 30 s at 6°/s). That is the firmware's behaviour, not part of the test.
- The encoder over-read is unchanged: 1.0% to 1.8%.
- A drive resets the reported heading to the path heading. If the estimate is more than about 2° to 3° off,
  the firmware first turns the body by the estimated error: after a half-turn it moved the body from +1.00°
  to -1.75° (6°/s run) and from +0.23° to -0.54° (3°/s run) before driving.
- Replay through the refactor's pure functions: 0 mismatches on every log (about 30,000 rotation ticks).
- `hito17_min_rate_3`, rotation 11 (08:33:37 AGV time): a stop was requested for 0.36 s at 23° into the turn
  and then released. The telemetry does not record where a stop request comes from.

## 11. Refactor build with the stop fixes (`v2.3.0+f2953e6`)

Built by the prototype session from local branch `jmg/SW2-1457/rotation-stop-fix-telemetry-test` (worktree
`~/repos/hito/fw-rotation-stop-fix-telemetry`), rebased onto `main` 43a3818 on 2026-12-16: the refactor, the telemetry, the latch fix (always on), and two tape approach
fixes that are off unless a key under `INavMagDS:` turns them on. Details in `stop_fix_prototype.md`. Never run on a vehicle before.

| | |
|---|---|
| Binary | `~/repos/hito/fw-rotation-stop-fix-telemetry/build/bin/GalaxyBattleShip_Qr-v2.3.0+f2953e6` |
| md5 | `d136a8ba7feec05a13dc0b610b33ec3f` |
| Name on the AGV | `test-builds/GalaxyBattleShip_Qr-v2.3.0+f2953e6-refactor-rotation-stop-fix` |

| Key | Off | On | What it does |
|---|---|---|---|
| `turn_creep_ramp_distance`, `turn_creep_floor_rate` | absent or 0 | 40, 2 | Slows down as the tape reading approaches centre |
| `tape_search_window_angle` | absent or 0 | 10 | Looks for the tape from 10° before the planned end, not 2° |

The latch fix has no key: a rotation that follows a rotation now speeds up like one after a drive.

Checked on the laptop: replay 0 mismatches on all four log folders with the keys off (32,000 ticks); a
missing key reads as off and is not written back to the file. Not covered by the replay: the few lines in
`runToAimAngle` and `processRotateAction` that call the new functions; those were read, not executed.

State of hito17 before this test (checked 2026-12-16 09:00 AGV time): released v2.3.0 running, config md5
`0edc46dcb9ce65ac8a5b36b1cccbc5d4`, no telemetry file, 12 GB free.

Copy the binary and check its md5:

```bash
rsync -av ~/repos/hito/fw-rotation-stop-fix-telemetry/build/bin/GalaxyBattleShip_Qr-v2.3.0+f2953e6 hito17:/bin/main/test-builds/GalaxyBattleShip_Qr-v2.3.0+f2953e6-refactor-rotation-stop-fix
```

```bash
ssh hito17 'md5sum /bin/main/test-builds/*f2953e6*; md5sum /bin/main/config/iconfig.yaml'
```

Install and start (config unchanged):

```bash
ssh hito17 'killall -9 main'
```

```bash
ssh hito17 'cd /bin/main && cp -p test-builds/GalaxyBattleShip_Qr-v2.3.0+f2953e6-refactor-rotation-stop-fix GalaxyBattleShip_Qr.new && mv -f GalaxyBattleShip_Qr.new GalaxyBattleShip_Qr'
```

```bash
ssh hito17 'cd /bin/main && nohup ./main > /dev/null 2>&1 < /dev/null &'
```

```bash
ssh hito17 'pidof main; ls /bin/main/logs/; grep -h "software version" /bin/main/logs/*.txt'
```

**Run A, no keys (the refactor plus the latch fix, on the new `main`).** Steps 1 to 4 of round 1 in
`set2_run_sheet.md`. This is the new baseline: `main` now runs the control tick at 20 ms instead of the
21.3 ms measured on v2.3.0. Estimate: about 1.0° past the tape (within 0.05° of before). Turn-backs should
now take about 11 s, not 16 s; that is the latch fix. Copy the log (section 6, folder `hito17_stopfix_a`)
before the restart below.

**Run B, `turn_min_rate: 3` and `turn_stop_region: 10`.** Back up, edit, check that exactly two lines
differ (404 and 408):

```bash
ssh hito17 'cp -p /bin/main/config/iconfig.yaml /bin/main/config/iconfig.yaml.before-stop-fix-test && ls -la /bin/main/config/'
```

```bash
ssh hito17 "sed -i 's/^  turn_min_rate: 6$/  turn_min_rate: 3/; s/^  turn_stop_region: 20$/  turn_stop_region: 10/' /bin/main/config/iconfig.yaml"
```

```bash
ssh hito17 'diff /bin/main/config/iconfig.yaml.before-stop-fix-test /bin/main/config/iconfig.yaml'
```

Restart (the `killall`, `nohup` and check commands above), then all 22 steps of round 1. Expect 0.2° to
0.3° past the tape and every quarter-turn about 12 s, turn-backs included (simulator: 11.9 s; it was 14 s
with the stop region at 20). The decoder's `_config.csv` must
show `turn_min_rate,3.0`. Log folder `hito17_stopfix_b`.

**Run C, not planned for 2026-12-16: add the tape approach fixes.** The simpler fix under review removes
these keys, so this run is only useful if that proposal is dropped.

```bash
ssh hito17 "sed -i 's/^  turn_min_rate: 3$/  turn_min_rate: 3\n  turn_creep_ramp_distance: 40\n  turn_creep_floor_rate: 2\n  tape_search_window_angle: 10/' /bin/main/config/iconfig.yaml"
```

Restart, round 1 again. Predicted about 0.05° (0.14° to 0.23° with the pessimistic drive model). Log folder
`hito17_stopfix_c`.

**Afterwards.** Put the config back from the backup, check the md5 is `0edc46dcb9ce65ac8a5b36b1cccbc5d4`,
then put v2.3.0 back (section 3):

```bash
ssh hito17 'cp -p /bin/main/config/iconfig.yaml.before-stop-fix-test /bin/main/config/iconfig.yaml && md5sum /bin/main/config/iconfig.yaml'
```

### Branch stack since 2026-12-16 (telemetry always on top, all on `main` 43a3818)

| Order | Branch | Tip | Worktree |
|---|---|---|---|
| 1 | `jmg/SW2-1457/rotate-in-place-functional-core` | `0670292` | main checkout |
| 2 | `jmg/SW2-1457/rotation-stop-fix` (production code only) | `b406f49` | `~/repos/hito/fw-rotation-stop-fix-stack` |
| 3 | `jmg/SW2-1457/rotation-stop-fix-telemetry-test` (test only, never merged) | `f2953e6` | `~/repos/hito/fw-rotation-stop-fix-telemetry` |

Other branch still kept: `jmg/SW2-1457/rotation-telemetry-test` (`main` + telemetry, tip `c764dc8`, worktree
`~/repos/hito/fw-telemetry-main`, build `v2.3.0+c764dc8`, md5 `5d7021320bd34e50b838a490f04e5316`). The logs so
far were recorded with its earlier build `v2.3.0+12a3352`.

Deleted on 2026-12-16 with their worktrees, at the user's request: `jmg/SW2-1457/rotation-telemetry-refactor-test`
(refactor + telemetry, `de10387`) and `jmg/SW2-1457/rotation-stop-fix-prototype` (first prototype in the old
order, `937339f`). Both are saved in `~/repos/hito/sw2-1457-archive/deprecated-branches-2026-12-16.bundle`
(restore with `git fetch <bundle> <branch>:<branch>`), next to the one binary of theirs that is on hito17
(`GalaxyBattleShip_Qr-v2.3.0+de915b8-refactor-rotation-telemetry`, installed there but never run). The build
`v2.3.0+8300d36` was never copied to the AGV and is gone. All local; nothing pushed.

## 12. Interactive results page

`results/rotation_results.html` shows every recorded rotation: heading and turn rate against their targets
with a time slider, the AGV on the Pecos map, and the parameters of each run. `results/README.md` explains
each view. Rebuild after adding a run folder to `results/runs.yaml` (run from the `volley_notes` root):

```bash
UV_OFFLINE=1 uv run tickets/SW2-1457_rotation_node_skew/scripts/build_results_page.py
```

```bash
xdg-open tickets/SW2-1457_rotation_node_skew/results/rotation_results.html
```
