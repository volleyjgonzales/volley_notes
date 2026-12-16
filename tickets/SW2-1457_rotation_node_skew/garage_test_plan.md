# SW2-1457 garage test plan: how far off is an AGV after it rotates in place?

Written 2026-12-14 for the Pecos combined garage ("comb"). Background and code analysis are in
[README.md](README.md); this file is the test only.

Every command below is marked **tested** (run on 2026-12-14 with the result shown or described) or
**not run** (taken from `volley_notes/garage/troubleshooting_reference.md` or the Volley repo, and not runnable
today because comb's application stack is down). Section 11 lists what is still unverified.

A Codex review of the first draft (`codex_test_plan_review.md`) changed the procedure and both scripts;
section 11 says how.

## 1. Why run this test

**The ticket.** SW2-1457 says an AGV whose order ends with a rotation can be left a few degrees off the tape.
The goal is that it stops within half a degree.

**What we believe today, and how thin the evidence is.** Reading the firmware, the Volley proxy, the
deployed config and one rosbag gave an explanation with two separate parts:

| Part | Claim | Evidence |
|---|---|---|
| The body | After a rotation the chassis stops about 0.8° past the tape, in the direction it was turning. The cause would be the speed of the last part of the turn: `turn_min_rate` is 6°/s on hito16 (2°/s in the firmware repo), and the firmware stops a wheel only once its tape sensor reads under 5 mm. | **One** tape-sensor sample: +0.80° after a half-turn on 2026-12-10. The 18 samples after ordinary moves in the same recording were all under 0.19°. Volley took the sample 0.1 s after the AGV's last reported movement. |
| The reported heading | The heading the firmware reports over-reads a rotation by about 1.4%, so it shows 2.1° of error after a quarter-turn and 3.4° after a half-turn, of which only about 0.8° is real. | **Two** rotations, one of them on a development firmware build. |

Volley accepts both: its heading check and its node accuracy check each allow 5°.

**Why that is not enough to act on.** Each proposed fix follows from one of these claims, and each claim
rests on one or two samples. A slower final speed is a config change on every AGV. A heading calibration is
a firmware change. A tighter node accuracy limit in Volley would start failing orders. Choosing between
them, or ruling one out, needs the numbers to be measured on purpose, several times, with the conditions
written down.

**What the test will tell us.** Five questions, each with a number as the answer:

1. Does the body stop off the tape after a rotation, by how much, and does it depend on the size or the
   direction of the turn?
2. How much of the heading error the AGV reports is real, and how much is the estimate? Is the estimate off
   by a fixed fraction of the turn?
3. Has the body finished moving when Volley takes its node accuracy sample, or is it still settling?
4. Does the error carry into the next move, or does the next move remove it?
5. Does a slower final speed bring the body inside 0.5°?

**How the answers will be used.**

| If the test shows | Then |
|---|---|
| Body yaw about 0.8° after every rotation, near 0 after moves | The overshoot is real and repeatable. The fix is in how the firmware ends a rotation (final speed first, then the stop condition). |
| Body yaw inside 0.5° at the slower speed | A config change is enough as a first mitigation; the firmware change becomes an improvement, not a blocker. |
| The reported turn is larger than the true turn by the same fraction on every rotation | The estimate has a scale error. That fraction is the calibration to give Hito. It also means Volley should judge a rotation by the tape sensors, not by the reported heading. |
| Body yaw near 0 after rotations | The single sample was not typical. Only the reported heading is wrong, and the ticket becomes a reporting problem. |
| Body yaw changes during the rest | Volley samples too early. Its node accuracy check needs to wait for the AGV to settle before it can be tightened. |

## 2. Strategy

**Measure the body and the estimate separately.** Two instruments look at the same stop:

- The four magnetic tape sensors say where the chassis is against the tape. This is the truth for "is the
  AGV straight". Volley turns them into a yaw angle (`magnetic_guide_sensor.hpp`). The readings come in whole
  millimetres, and 1 mm on one pair is about 0.02°; that is the step size, not the accuracy.
- The reported heading is the firmware's own estimate, integrated from the wheel encoders while it rotates.

Comparing them on every rotation splits the error into the two parts in section 1.

**Know what the sensors can and cannot say.**

- At node 8 the front and back sensors sit on one tape and the left and right sensors on the crossing tape.
  After a quarter-turn each pair is over the *other* tape. If the two tapes do not cross at exactly 90°, a
  quarter-turn shows that difference as yaw even when the AGV stopped perfectly. Half-turns come back to the
  same tape and do not have this problem. So the crossing is measured once before the test (section 7.8),
  the two pairs are reported separately, and half-turns are the cleanest cases.
- The firmware publishes each sensor's last good reading. A sensor that has lost its tape keeps showing an
  old value (`GalaxyBattleShip/project.cpp` 2075 to 2094). A reading that never changes through a rotation
  is suspect.
- A camera or ruler check at a few stops ties the sensor numbers, and their sign, to the floor.

**Make each rotation its own measurement.** The firmware sets its heading estimate from the path when it
starts a drive. So before every measured rotation the AGV drives into the node on a straight move and
rests. That gives a clean starting heading, and the arrival is also a control sample: same node, same
sensors, no rotation. The arrival does not make the body perfectly straight (it was at -0.12° before the one
rotation we have), so each rotation is judged from its own start and end readings.

**Separate direction, size and end heading.** Six cases: a quarter-turn each way ending at heading 0, a
quarter-turn each way ending at heading 180, and a half-turn ending at each of 90 and -90. The end heading
matters for two reasons: the crossing-angle point above, and the firmware nudging its rotation target by 1°
in a direction that depends on the target's sign (`project.cpp` 1490 to 1507). Three rounds, with the order
of the cases changed in the second round so that a case does not always follow the same neighbour.

**Rest after every stop.** Volley takes one node accuracy sample when the order completes; on 2026-12-10
that was 0.1 s after the last movement. A separate capture of the AGV's raw messages keeps recording the
sensors once a second through a 15 s rest, which shows whether the body was still settling.

**Then two variations.** Block B removes the rest before the rotation, which is what happens when one move
drives in and then rotates. Block E repeats the main block with `turn_min_rate: 3`, everything else the
same, and then puts the setting back and checks the result returns to the first numbers.

**What three rounds can and cannot show.** The 18 samples after ordinary moves on 2026-12-10 had a spread
(standard deviation) of about 0.11°. Three rounds give 12 quarter-turns and 6 half-turns, enough to tell
0.8° from 0.2° without doubt and to see a drop to about 0.4°. It is not enough to claim "every stop is
within 0.5°" if the results sit near 0.5°. The goal check in section 10 therefore looks at every stop, not
at an average, and says when to run more rounds.

**Nothing on the garage PC is changed to measure this.** The recording is already part of the stack, and the
raw capture is a read-only subscriber. The one change on a vehicle is the optional speed change in Block E.

## 3. What is recorded, and where it ends up

```text
AGV firmware ──MQTT──> broker (site_mosquitto on comb, port 1883)
                          │
                          ├──> tap B: mosquitto_sub inside the broker container ──ssh──> a file on the laptop
                          │
                          └──> hito proxy, inside the central container
                                   │  ROS topics /agv/a16/report, /agv/a16/node_accuracy, ...
                                   └──> rosbag recorder, inside the central container
                                            writes /artifacts/<deploy time>/central/*.mcap
                                            = /data/artifacts/ros/<deploy time>/central/ on comb (bind mount)
                                                 └──> tap A: rsync from the laptop
```

| Tap | What it gives | How to get it | Needs the container? |
|---|---|---|---|
| A. Rosbag | Every Move AGV request, the heading the AGV reports at 10 Hz, and Volley's one node accuracy sample per order | Copy the `.mcap` files from comb's disk | **No.** The folder is a bind mount, and `ops` can read it |
| B. Raw AGV messages | The four tape sensor offsets once a second, the reported heading five times a second, the orders Volley sent and any cancel | `mosquitto_sub` inside the broker container, output piped to the laptop | Yes, the broker's (port 1883 is not reachable from the laptop) |
| C. Proxy log, live | "has completed", cancels, node accuracy failures, as they happen | `docker logs -f` on the central container | No (`docker logs` runs on the host) |
| D. Live ROS commands | Dispatcher status, one topic on screen | `ros2` inside the `control` container | Yes |
| E. Firmware log | The firmware's own "Rotate action over, target, now" line | `ssh` to the AGV | Not on comb |
| F. Floor photo | Where the chassis sits against marks on the floor at the front and back, and the angle of the tape crossing | Camera and tape measure | |

**About the mount (checked 2026-12-14).** The app stack file on comb, `/data/swarm/stacks/app/main.yaml`,
gives the central service this volume and command argument:

```yaml
command:
  - artifacts_output_dir:=/artifacts/${DEPLOY_ISO_TIMESTAMP:?}
volumes:
  - type: bind
    source: ${DATA_ARTIFACTS_DIR:?}/ros
    target: /artifacts
```

The recorder is a node inside the central container (`/central/recorder`, started by `central.launch.py`
whenever central runs). It records every topic except those under `/bay/`. So it writes inside the
container to `/artifacts/<deploy time>/`, which is
`/data/artifacts/ros/<deploy time>/` on comb's own disk. Each `swarmctl deploy app` starts a new folder
named after the deploy time. Inside are `central/` (the one this test needs) and `b7/` (bay 7's own
recorder). Files are split every 10 minutes and are group-readable by `ops`:

```text
/data/artifacts/ros/20261211T175456Z/central/
  0_central_2026_12_11-17_55_06.mcap   20 MB
  1_central_2026_12_11-18_05_06.mcap   20 MB
  2_central_2026_12_11-18_15_06.mcap    5 MB
  metadata.yaml                        written when the recorder stops cleanly
```

Nothing cleans this folder up (301 recordings back to 25 September, `/data` 5% full), so there is no rush to
copy.

## 4. State of comb on 2026-12-14, about 16:00 UTC

Read-only checks from the laptop. These decide what has to happen before the test.

| Item | Found | Consequence |
|---|---|---|
| Application stack (`app-comb`) | **Not running.** Only `global`, `site` and `noc` stacks are up. Last recording folder is 2026-12-11 17:54Z | The stack has to be deployed before the NOC can move anything. That changes the garage, so it needs agreeing with whoever is using comb |
| `/data/swarm/.env.local` | Both `VOLLEY_*` override lines commented out; `BAY_IDS_OVERRIDE="7"` | A deploy now would run the release version, not a local build |
| a16 firmware | **Changed while I was checking.** The factsheet first said `v2.3.0+d138a92` (a development build; that commit is not in my copy of the firmware repo), then the AGV went `OFFLINE`, and about a quarter of an hour later it was `ONLINE` reporting `v2.3.0` | Someone is swapping firmware on a16 today. Read the factsheet again right before the test (7.2) and write down what it says; a result describes the build that was running |
| a16 activity | Someone is driving it directly with `agvctl` from 10.0.0.238 (four connections in the half hour before the check, a new order seen at 15:59Z). Over the last 72 hours the broker also logged `agvctl` clients from 10.0.2.79 and an MQTT Explorer from 10.0.3.162 | Find out who before the NOC moves a16. Two controllers on one AGV is unsafe and ruins the data |
| a20 | Factsheet `v2.3.0`, connection `ONLINE` | A candidate if a16 is in use. Its `iconfig.yaml` has not been read yet |
| a17, a19 | Connection `CONNECTIONBROKEN` (a17 `v2.3.0`, a19 `V2.2.4`) | Not available. **They can also block the test:** the dispatcher refuses to start until every AGV it knows about is active and reporting, and all four AGVs were in the proxy logs on 9 to 11 December |
| NOC | The classic NOC (port 8011) is part of the app stack, so it is down. A separate `noc` stack serves the new noc-ui on port **8012**, image `noc-ui:initial` from comb's local registry; I don't know who deployed it | Either works once the app stack is up. The new one talks to central's ports 8765 and 5000 |
| Broker | `site_mosquitto` (eclipse-mosquitto 2.0.22), port 1883 on comb, no login. `mosquitto_sub` is in the container | Tap B works today, without the app stack |

The plan uses a16 and node 8 in its examples. Replace `16` with the AGV you use.

## 5. The node and the moves

From the site layout (`src/config/site_config/layouts/5675_pecos_combined.yaml`) and the heading conversion
in `src/agvhito/include/agvhito/conversions.hpp`. The review checked these against the code.

- **Node 8** allows rotation, with headings 0, 90, 180 and -90 (the file lists 0 and 90; the reciprocals
  are added). The other rotation node is 22.
- **Heading 90 points west** (`GaragePose.msg`), and headings increase counter-clockwise. At heading 90 or
  -90 the AGV's long axis lies on the east-west tape through node 8.
- **Node 31** is 2.86 m west of node 8 on that tape, and allows headings 90 and -90 only. A move between
  31 and 8 at heading 90 or -90 is a straight drive along the AGV's long axis. At heading 90 the AGV faces
  node 31, so it backs into node 8; at -90 it drives in forwards.
- Nodes 4 and 13 are south and north of node 8 and also allow only 90 and -90, so reaching them from node 8
  is a sideways move (a strafe). Block D uses node 4 for that reason; the other blocks stay off it.

```text
                 13   (4.39 m north)
                  |
   31 ----------- 8 ----------------------- 9
 (2.86 m west)    |                   (6.30 m east)
                  4   (2.29 m south)
```

**How Volley turns a Move AGV into orders** (`src/agvhito/src/order_assembler.cpp`, `MergeRotationSegments`):

| Move AGV | Orders sent to the AGV |
|---|---|
| Same node, new heading | One order: the rotation |
| Drive to a node, then rotate there | **Two** orders: the drive, then the rotation, with no pause between |
| Rotate, then drive away | One order: the rotation is folded into the drive |

So a rotation that ends a move is always an order of its own. Volley publishes one node accuracy sample per
order, which is how the tables in section 9 are cut.

## 6. Before the day

1. **Agree a slot and an AGV** with whoever is using comb and a16 (section 4). Ask them to stop their
   `agvctl` session for the duration.
2. **Decide the firmware.** The useful baseline is released v2.3.0 with the config the AGV normally runs.
   If the AGV is on a development build, record that and treat the result as that build's.
3. **Get the app stack up** on comb with a known Volley build. This is a deploy, so ask in #software first;
   it is not known who took the stack down on 11 December. `.env.local` on comb is shared and changes
   often, so read it again right before deploying. For reference, the commands are in `volley_notes/garage/deploy_and_test.md` 3.4 and 3.6
   (`swarmctl deploy app`, and `swarmctl remove app` afterwards if it was down before). Note what was
   running first, so the garage can be left as found.
4. **For Block E only:** agree the `turn_min_rate` change with the AGV's owner, and have someone present
   who knows how to restart the firmware. I do not know that procedure.
5. **Bring:** a tape measure of at least 2 m, a steel rule, masking tape and a marker, a phone or camera
   with zoom, and a printed copy of the run sheet (section 8).

## 7. Setup on the day

All commands run on the laptop unless they say otherwise. Times on comb and in every file below are UTC.

### 7.1 A folder for this run

```bash
OUT=~/sw2-1457-test/$(date -u +%Y%m%dT%H%MZ); mkdir -p "$OUT/bag"; echo "export OUT=$OUT"
```

The capture and log commands run in their own terminals, and a new terminal does not have `OUT`. **Paste
the `export OUT=…` line this prints into each terminal first.** With `OUT` empty the commands try to write
to `/` and fail.

### 7.2 Preflight (read-only)

What is deployed, and on which build (**tested**):

```bash
ssh ops@central-comb-5675-pecos 'docker service ls --format "{{.Name}}  {{.Replicas}}  {{.Image}}"; cat /data/swarm/.env.local' | tee "$OUT/comb_services.txt"
```

Expect `app-comb_central`, `app-comb_control` and `app-comb_discovery-server` at `1/1`. The image tag of
`app-comb_central` is the Volley build under test.

Firmware and connection of every AGV, from the broker (**tested**; the last run printed
`a16 "firmwareVersion","value":"v2.3.0" "connectionState":"ONLINE"` and the same for a20):

```bash
ssh ops@central-comb-5675-pecos 'M=$(docker ps -qf name=site_mosquitto); for n in 16 17 19 20; do echo "a$n $(docker exec $M mosquitto_sub -h 127.0.0.1 -W 3 -C 1 -t vda5050/v2/HITO/$n/factsheet 2>/dev/null | grep -o "\"firmwareVersion\",\"value\":\"[^\"]*\"") $(docker exec $M mosquitto_sub -h 127.0.0.1 -W 3 -C 1 -t vda5050/v2/HITO/$n/connection 2>/dev/null | grep -o "\"connectionState\":\"[A-Z]*\"")"; done' | tee "$OUT/agv_firmware.txt"
```

Where the AGV is and how it is, so it can be handed back the same way (**tested**; printed
`"lastNodeId":"8" "operatingMode":"AUTOMATIC" "theta":0 "batteryCharge":71`). `theta` is in radians in the
AGV's frame; the Volley heading is `theta` in degrees minus 90, so 0 is heading -90:

```bash
ssh ops@central-comb-5675-pecos 'docker exec $(docker ps -qf name=site_mosquitto) mosquitto_sub -h 127.0.0.1 -W 4 -C 1 -t vda5050/v2/HITO/16/state' | grep -o '"lastNodeId":"[0-9]*"\|"theta":[-0-9.e]*\|"batteryCharge":[0-9.]*\|"operatingMode":"[A-Z]*"\|"errors":\[[^]]*\]' | tee "$OUT/agv_state_before.txt"
```

The AGV's rotation settings and firmware checksum. `ssh hito16` asks for the AGV's password, so run it in
your own terminal (the aliases `hito16`, `hito17`, `hito19`, `hito20` are in `~/.ssh/config`; plant network
only). **Tested on 2026-12-11**, not today:

```bash
ssh hito16 'md5sum /bin/main/GalaxyBattleShip_Qr; grep -n "turn_min_rate\|turn_max_rate\|turn_stop_region\|pre_stop_angle\|allow_turn_incream\|tape_width\|only_use_fb_mgs" /bin/main/config/iconfig.yaml' | tee "$OUT/agv_before.txt"
```

```bash
scp hito16:/bin/main/config/iconfig.yaml "$OUT/iconfig.before.yaml"
```

On 2026-12-11 hito16 had `turn_min_rate: 6`, `turn_stop_region: 20`, `pre_stop_angle: 2`, and the binary's
md5 was `36d774cf…` (the file named v2.3.0).

### 7.3 Only one controller

Looking at who connected to the broker in the past hour is not enough: an older client could still be
connected, and a new one could arrive mid-test.

1. **Agree it with people first.** The person who has been using `agvctl` on a16 confirms they have closed
   it for the duration.
2. **Watch for new clients during the test**, in its own terminal (**tested**). With the stack up, the
   proxy's own client is expected at the start; an `agvctl-…` or `mqtt-explorer` line during the test is a
   stop condition:

```bash
ssh -t ops@central-comb-5675-pecos 'docker logs -f --since 60m $(docker ps -qf name=site_mosquitto) 2>&1 | grep --line-buffered "New client connected" | grep --line-buffered -v 127.0.0.1'
```

**Use `ssh -t` for anything that follows a log.** Without `-t`, closing the terminal leaves the
`docker logs -f` running on comb (tested: it stayed until I killed it). With `-t`, Ctrl-C ends it there
too. To check nothing was left (no output means nothing is running):

```bash
ssh ops@central-comb-5675-pecos 'pgrep -af "[d]ocker logs -f"'
```

The raw capture (7.4) also records every order and instant action the AGV receives, so an order nobody
sent from the NOC shows up afterwards in the order table.

### 7.4 Start the raw capture (tap B), in its own terminal

**Tested**: 652 lines in 100 s (5 visualization and 1 commonMessage per second, 1 state every 2 s).

```bash
ssh ops@central-comb-5675-pecos 'docker exec $(docker ps -qf name=site_mosquitto) mosquitto_sub -h 127.0.0.1 -p 1883 -i sw2-1457-tap -W 7200 -t "vda5050/v2/HITO/16/#" -F "%U %t %p"' > "$OUT/mqtt_a16.txt"
```

- It only subscribes. `-F "%U %t %p"` writes the receive time, topic and message on one line.
- `-W 7200` makes it end by itself after two hours. **Keep it.** Closing the terminal or pressing Ctrl-C
  ends the `ssh` on the laptop but leaves the subscriber running inside the broker container (tested).
  `ssh -t` is not used here because it would add carriage returns to the saved file.
- **Do not wrap it in `timeout`.** In that container each `timeout` leaves a defunct process behind
  (section 11).
- Check it is filling, from another terminal. Run it twice; the count should rise by about 6.5 a second:

```bash
wc -l "$OUT/mqtt_a16.txt"
```

To stop it early (**tested**; it matches only this capture's client name):

```bash
ssh ops@central-comb-5675-pecos 'docker exec $(docker ps -qf name=site_mosquitto) pkill -f sw2-1457-tap'
```

### 7.5 Confirm the rosbag is recording (tap A)

**Tested** on the last recording; the folder will be new once the stack is deployed. Folder names are the
deploy time, so the last one by name is the current one:

```bash
BAG=$(ssh ops@central-comb-5675-pecos 'ls -1d /data/artifacts/ros/*/central | tail -1'); echo "export BAG=$BAG"
```

Then list it by time, newest first. Run this twice a minute apart: the folder should carry today's deploy
time and the top file should grow.

```bash
ssh ops@central-comb-5675-pecos "ls -lt --time-style=long-iso '$BAG' | head -4"
```

### 7.6 Follow the proxy log (tap C), in its own terminal

**Not run** today (no central container). `docker logs` works on central although the stack logs to
fluentd, per the troubleshooting notes. The proxy's lines look like
`[proxy_node-2] [INFO] [<time>] [hito_proxy.a16]: …`. The `tr` removes the carriage returns `ssh -t` adds:

```bash
ssh -t ops@central-comb-5675-pecos 'docker logs -f --since 1m $(docker ps -qf name=_central.) 2>&1 | grep --line-buffered "hito_proxy.a16"' | tr -d '\r' | tee "$OUT/proxy_a16_live.log"
```

Lines to watch for: `Order '…' has completed`, `Canceled previously active order`,
`NodeAccuracy not Acceptable`, `Waiting on a common message`.

The hourly files in `/data/logs/stack/` are not live: the file for 14:00 to 15:00 appeared at 15:01.

### 7.7 The dispatcher

In the NOC (classic: `http://central-comb-5675-pecos:8011/webviewer/`; new: port 8012):

1. Request Control, until it shows "Control: You".
2. With Dispatcher Status off, set Dispatcher Mode to **Manual**. After a deploy central starts stopped
   and already in Manual.
3. Turn Dispatcher Status on, and wait for Starting, then Running.
4. To move: in the classic NOC, right-click the AGV, choose Move, and enter a pose such as `8@90`. Move
   shows only in Manual while Running. If the AGV sits under a tray, untick "Trays" in the view options
   first, because trays take the click.

**If it will not start.** The proxy log or the NOC alert says why, for example `Attempting to start the
garage. Temporarily blocked because: Not all AGVs are active yet`. With a17 and a19 offline (section 4)
this is likely. Getting past it means bringing those AGVs online or removing them from the garage tracker,
and either is a decision for whoever owns comb that day, not a step of this plan.

To read the dispatcher from the command line (**not run** today; the form is from the troubleshooting
notes, section 13, the message type from the rosbag). `status: 2` is running and `mode: 2` is manual:

```bash
ssh ops@central-comb-5675-pecos 'docker exec $(docker ps -qf name=_control.) /opt/volley/entrypoint.sh ros2 topic echo /central/report interfaces/msg/DispatchReport --once' | grep -E '^(status|mode|consistent):'
```

Notes for any `ros2` command on comb:

- Use the `control` container, not `central`. It runs nothing, has the same build and DDS setup, and is
  there for this.
- Always go through `/opt/volley/entrypoint.sh`. `docker exec` does not source ROS by itself.
- Give the message type explicitly. Without it `ros2 topic echo` has given up with "Could not determine
  the type" before discovery finished. For graph commands add `--no-daemon --spin-time 8`; a new process
  needs a few seconds to see the graph through the discovery server.
- `ros2 service call` and `ros2 topic pub` act on the real garage.

To watch node accuracy arrive live (optional, **not run** today):

```bash
ssh -t ops@central-comb-5675-pecos 'docker exec -it $(docker ps -qf name=_control.) /opt/volley/entrypoint.sh ros2 topic echo /agv/a16/node_accuracy agv_interfaces/msg/NodeAccuracyStamped'
```

If the NOC cannot send a move, the same request from the command line is below (**not run**; it moves the
AGV). First make sure the NOC's attempt was not accepted: look for the job in the NOC or for a new order in
the proxy log. Sending it twice queues two moves.

```bash
ssh ops@central-comb-5675-pecos 'docker exec $(docker ps -qf name=_control.) /opt/volley/entrypoint.sh ros2 service call /central/move_agv interfaces/srv/MoveAgv "{agv_id: 16, pose: {node_id: 8, heading: 0}}"'
```

### 7.8 The vehicle and the floor

- AGV unloaded, lift down, battery well charged (a16 was at 71% during the checks).
- **Clear area:** the AGV's full turning circle at node 8, the lane to node 31, and for Block D the lane to
  node 4. One person holds a physical e-stop. Do not rely on the scanner's zones during a rotation; whether
  they act then is one of the unverified points from the code review.
- **Nobody goes near the AGV during a timed rest.** The rest exists to see whether it is still moving.
- **Check the tape crossing once, before the AGV is at node 8.** From the centre of the crossing, mark
  1200 mm along the centre line of one tape and 1600 mm along the other. The distance between the two marks
  should be 2000 mm. Each 1 mm off is 0.06° away from a right angle. Write the number on the run sheet.
- **For the floor check of the sensors:** put a strip of masking tape across each tape line where the front
  and back of the chassis will stop, for both orientations, and draw millimetre marks on it, so a photo
  taken from outside the area shows where a chassis reference mark sits. Mark a reference point at the
  front and back centre of the chassis.

## 8. Procedure

**For every move:** send it with the NOC's Move AGV, wait until the NOC shows the job complete, write the
UTC time (to the second) on the run sheet, then keep hands off for the rest time. The NOC offers only the
headings the layout allows at the node.

### Block A: rotation in place (the main result, about 40 minutes)

One cycle is three moves. Eighteen cycles: the six cases, three rounds.

| Step | Move AGV | What it is | Rest |
|---|---|---|---|
| 1 | `31@<start>` | Reset. Turns to the start heading first if needed, then drives out | none |
| 2 | `8@<start>` | Straight drive in. **Control sample, and the rotation's starting yaw** | 10 s |
| 3 | `8@<target>` | **The measured rotation** | 15 s |

| Case | Start | Target | Turn | Ends at |
|---|---|---|---|---|
| A1 | 90 | 0 | Quarter, clockwise | 0 |
| A2 | 90 | 180 | Quarter, counter-clockwise | 180 |
| A3 | -90 | 0 | Quarter, counter-clockwise | 0 |
| A4 | -90 | 180 | Quarter, clockwise | 180 |
| A5 | 90 | -90 | Half | -90 |
| A6 | -90 | 90 | Half | 90 |

| Round | Order of cases |
|---|---|
| 1 | A1, A2, A5, A3, A4, A6 |
| 2 | A2, A1, A5, A4, A3, A6 |
| 3 | A1, A2, A5, A3, A4, A6 |

- The directions in the table assume the firmware takes the short way. Which way a half-turn goes is the
  firmware's choice. From the code (README section 13, finding 2) A6 should go clockwise and A5
  counter-clockwise, as the 2026-12-10 half-turn did; A5 sits on a knife edge and could flip. The recording
  shows the direction of every turn (`turned`), and the results are grouped by what happened, not by what
  was expected.
- A5 is always followed by a case that starts at -90, and A6 by one that starts at 90. So the reset after
  each half-turn leaves at the heading the AGV already has, with no commanded rotation in between. Those
  six departures are where question 4 (does the error carry into the next move) is read.
- The start heading also decides whether the AGV backs into node 8 (start 90) or drives in forwards
  (start -90). The control sample of each cycle shows whether that changes the starting yaw.

**Floor check** at four stops in round 1: after A1, after A5, after A6 and after one control stop. Take the
photo from outside the area once the 15 s rest is over. If someone has to go to the AGV to read the marks,
do it only after the rest, with the dispatcher paused from the NOC and under the site's rule for
approaching an AGV, and resume once they are clear. For scale: 0.5° is 11 mm at each end of the chassis, in
opposite directions; 0.8° is 17 mm.

### Block B: no rest before the rotation (about 8 minutes)

One request drives into node 8 and rotates. Volley sends it as two orders back to back (section 5), so the
rotation starts as soon as the drive completes. Compare with the same turns in Block A, which had a 10 s
rest first. Two rounds, four requests.

| Case | Step 1 | Step 2 | Rest | Compare with |
|---|---|---|---|---|
| B1 | `31@90` | `8@0` | 15 s | A1 |
| B2 | `31@90` | `8@-90` | 15 s | A5 |

### Block C, optional: quarter-turns the same way, no reset (about 5 minutes)

Arrive with `31@90` then `8@90` (rest 10 s). Then `8@180`, `8@-90`, `8@0`, `8@90`, with a 15 s rest after
each. These are four counter-clockwise quarter-turns with no drive in between, so the heading estimate is
never reset. It shows whether the reported heading error adds up while the body yaw does not.

It also tests a prediction from the code (README section 13, finding 1): a rotation that follows another
with no drive between should run its whole angle at the final speed. On hito16 that is about 15 s of turning
for each of the second, third and fourth quarter-turns, against about 10.6 s for the first. Read it from
`dur_s` in Table 1. Allow for it when waiting: a slow turn here is expected, not a fault.

**If a move has not completed 60 s after the AGV stopped:** note the time, send nothing else, and get the
comb owner. Whether Volley completes a rotation once the reported heading has drifted is not settled (the
review found it can complete, because the proxy accepts the heading the first time it comes within 5°).
Stopping the dispatcher fails every job in the garage, so it is not a routine way out.

### Block D, optional: rotation after a sideways move (about 10 minutes)

After a strafe the firmware uses the left and right sensor pair for the next rotation
(`inav_mag_ds.cpp` 3097 to 3116). This block shows whether arriving sideways changes the result. It cannot
by itself say the sensor pair is the reason, because the approach lane changes at the same time.

| Step | Move AGV | What it is | Rest |
|---|---|---|---|
| 1 | `4@90` | Staging. Ends with a sideways move south | none |
| 2 | `8@90` | Sideways move in. Control sample | 10 s |
| 3 | `8@0` (cycles 1 and 3) or `8@-90` (cycles 2 and 4) | The measured rotation | 15 s |

Four cycles. Compare with A1 and A5.

### Block E: slower final speed (about 45 minutes plus the restarts)

This changes the vehicle. Only with the AGV owner's agreement and someone who can restart the firmware.

1. Keep `$OUT/iconfig.before.yaml` (section 7.2).
2. On the AGV, change one line in `/bin/main/config/iconfig.yaml`: `turn_min_rate: 6` to
   `turn_min_rate: 3`. Change nothing else.
3. Restart the firmware and confirm the AGV is back (`connectionState` `ONLINE`, section 7.2).
4. Run Block A again, all three rounds. Write "E" against these rows on the run sheet.
5. Put `turn_min_rate` back, restart, and confirm the file matches the saved copy:

```bash
ssh hito16 'cat /bin/main/config/iconfig.yaml' | diff - "$OUT/iconfig.before.yaml" && echo "config restored"
```

6. **Run A1 and A5 once more at the restored setting.** The first run at 6°/s and the run at 3°/s differ
   by a restart, by battery level and by half an hour of running, not only by the speed. If these two
   stops return to the first numbers, the difference was the speed.

Do not go below 3. At 2°/s the wheels move at about 31 mm/s, on the 30 mm/s limit under which the firmware
reports itself as not driving, and Volley can then mark the order complete and cancel the rotation.

### Run sheet

One line per move: block, round and case, the pose sent, UTC time sent, UTC time complete, photo number if
taken, and anything seen or heard (a second small correction, a jerk, an alert in the NOC). At the top: the
AGV, its firmware and `turn_min_rate`, the Volley build, the tape crossing measurement, and where the AGV
was before the test.

### Stop the test if

- the AGV reports a fault or loses the tape,
- a rotation runs visibly past its target without slowing,
- anyone enters the area,
- a new client appears on the broker (7.3), or
- the AGV moves without a request from you.

Dispatcher Status off in the NOC stops every AGV. The e-stop is the backstop. A stopped test still gets the
hand-back in section 12.

## 9. Afterwards: collect the data

### 9.1 Stop the capture

Use the stop command from 7.4, then check the file:

```bash
wc -l "$OUT/mqtt_a16.txt"; tail -c 300 "$OUT/mqtt_a16.txt"
```

### 9.2 Copy the rosbag

The recorder closes a file every 10 minutes, and writes the file's index when it closes it. Wait until a
newer file than the one covering your last rest has appeared (at most 10 minutes), or until the stack has
been stopped. **Do this before the stack is removed or redeployed** if you want to check coverage first:

```bash
ssh ops@central-comb-5675-pecos "ls -lt --time-style=long-iso '$BAG' | head -8"
```

Then copy the folder (**tested** with one 20 MB file, under a second). `$BAG` is from 7.5:

```bash
rsync -av -e ssh "ops@central-comb-5675-pecos:$BAG/" "$OUT/bag/"
```

The newest file may still be open. Whether a file copied while open can be read is not tested; the script
below skips a file it cannot open and says so.

### 9.3 Copy the proxy log for the test window

After the hour has ended (**tested** on the 11 December file). Set `HOUR` to the UTC hour, for example
`20261215T17`; repeat for each hour the test touched:

```bash
HOUR=20261215T17; ssh ops@central-comb-5675-pecos "cat /data/logs/stack/${HOUR}0000Z-app-comb_central.log" | sed 's/\x1b\[[0-9;]*m//g' | grep hito_proxy > "$OUT/proxy_$HOUR.log"
```

### 9.4 The firmware's own rotation lines

Same day: the AGV keeps only its last four starts, and Block E's restarts use two of them. Firmware log
times are UTC+8. In your own terminal:

```bash
ssh hito16 'grep -H -E "otate action|need_adj_steer|lost mage tape|OrderCancel|cancel order" /bin/main/logs/*.txt /bin/main/logs_[0-2]/*.txt' > "$OUT/fw_rotations.txt"
```

On v2.3.0 only some of these lines exist (the "Rotate action over" line was seen on a development build),
so an empty result on v2.3.0 is not a fault.

### 9.5 Make the tables

**Table 1, from the rosbag: one row per order, with Volley's node accuracy sample** (**tested** on the
2026-12-10 recording). It runs in the local Volley development image with no network; `~/volley` must be
built, and should be close to the deployed version so the message types match:

```bash
docker run --rm --network none -v ~/volley:/home/jon-gonzales/volley:ro -v ~/repos/volley_notes/tickets/SW2-1457_rotation_node_skew/scripts:/scripts:ro -v "$OUT/bag":/bag:ro volley:user-develop-local bash -lc 'source /opt/ros/lyrical/setup.bash; source /home/jon-gonzales/volley/install/setup.bash; python3 /scripts/rosbag_rotation_table.py 16 /bag/*.mcap' | tee "$OUT/rotation_table.txt"
```

What it printed for the existing recording: an arrival, the half-turn, and the move after it.

```text
order_start_utc_s request    goals             before   at_end   turned  hdg_err rate@tgt  dur_s  rest_s  flags
1796929724.16    8@90       STRAFE             +90.00   +90.00    +0.00   +0.00      n/a   17.6    20.2
    node accuracy 1796929742.22 (+0.5 s from the last movement): node 8  yaw -0.119 deg  x -4.0 mm  y -7.5 mm
1796929762.36    8@-90      ROTATE             +90.00   -86.64  +183.36   +3.36     +5.9   23.8    54.4
    node accuracy 1796929786.22 (+0.1 s from the last movement): node 8  yaw +0.801 deg  x +6.5 mm  y +12.5 mm
1796929841.36    5@-90      LOCOMOTE           -86.64   -90.00    -3.36   -0.00      n/a   15.3     0.6  short rest
    node accuracy 1796929857.22 (+0.6 s from the last movement): node 9  yaw -0.051 deg  x +5.0 mm  y -3.5 mm
```

| Column | Meaning |
|---|---|
| `request` | The latest Move AGV request before the order |
| `goals` | What the order did: `ROTATE`, `LOCOMOTE` (straight drive), `STRAFE`, `LIFT`, or a sequence such as `ROTATE+LOCOMOTE` for a reset |
| `before`, `at_end` | Reported heading just before the order, and in the last report before the next order |
| `turned` | Total rotation the AGV reported during the order, counter-clockwise positive, not wrapped |
| `hdg_err` | `at_end` minus the requested heading |
| `rate@tgt` | How fast the reported heading was changing when it first passed the target, in °/s. A check on the final speed in effect (5.9 here, with `turn_min_rate: 6`); the config file read in 7.2 is the record |
| `rest_s` | Time at rest before the next order. Under 5 s is flagged `short rest` |
| `node accuracy` line | **Volley's sample**: body yaw against the tape, degrees, counter-clockwise positive, and how long after the last movement it was taken |

The third row is the move after the rotation: the reported heading went from -86.64 back to -90.00 before
the AGV drove off. Whether the body turned during that, or only the estimate was reset, is what the raw
capture shows.

**Table 2, from the raw capture: one row per order, with the body yaw through the rest** (plain Python, no
ROS). **Tested** on a live capture of a16 at rest, and on a capture built from the 2026-12-10 recording
with made-up sensor values, because no real capture of a rotation exists yet. Treat its first real output
with care and compare it with Table 1.

```bash
python3 ~/repos/volley_notes/tickets/SW2-1457_rotation_node_skew/scripts/mqtt_tap_table.py "$OUT/mqtt_a16.txt" | tee "$OUT/order_table.txt"
```

| Column | Meaning |
|---|---|
| `node@target` | The order's last node and the heading it asked for |
| `before`, `at_rest`, `turned`, `hdg_err` | As in Table 1, from the firmware's own 5 Hz heading |
| `yaw_first` | Body yaw from the first sensor sample after the last movement, and how long after |
| `yaw_3s`, `yaw_last` | Body yaw 3 s after the stop, and in the last sample before the next order |
| `fb`, `lr` | `yaw_last` from the front and back pair alone, and from the left and right pair alone |
| `flags` | `short rest`, `gap in capture`, `pairs disagree` (over 0.3°), `no movement`, any instant action received (a cancel shows here) |

Add `--samples` to list every sensor sample of every rest with its own timestamp, and `--changes` for a
line per change, which shows what the sensors did while the next move started.

## 10. Reading the result

### The numbers to take per rotation

| Number | From | Notes |
|---|---|---|
| Start yaw | `yaw_last` of the arrival row (step 2) | The body's angle before the turn |
| End yaw | `yaw_last` of the rotation row; Volley's own value is the `node accuracy` line | **This is what the ticket's goal is about** |
| Settling | `yaw_first` against `yaw_last`, and Volley's sample against `yaw_last` | |
| Pair agreement | `fb` against `lr` | For quarter-turns, allow for the tape crossing angle measured in 7.8 |
| Reported turn | `turned` | Signed; its sign is the direction the AGV really went |
| True turn | The nominal turn (90 or 180, with the sign of `turned`) plus end yaw minus start yaw | For half-turns both yaws are against the same tape. For quarter-turns add the crossing-angle correction |
| Scale error of the estimate | `turned` divided by the true turn, minus 1 | One value per rotation. The 2026-12-10 half-turn gives 183.36 / (180 + 0.80 + 0.12) - 1 = 1.3% |
| Final speed | `rate@tgt` | |

Fill in one line per rotation, then summarise per group. Report every stop, not only the averages.

| Group | Stops | End yaw, each stop | Largest absolute end yaw | Scale error | `rate@tgt` |
|---|---|---|---|---|---|
| Controls (step 2 arrivals) | 18 | | | | |
| Quarter, clockwise (A1, A4) | 6 | | | | |
| Quarter, counter-clockwise (A2, A3) | 6 | | | | |
| Half (A5, A6), by direction seen | 6 | | | | |
| B1, B2 | 4 | | | | |
| E, same groups | 18 | | | | |
| E, back at 6°/s (A1, A5) | 2 | | | | |

Also split the quarter-turns by end heading (0 against 180). A difference between end headings that does not
follow the turn direction points at the tape crossing or at the firmware's 1° target nudge, not at the stop.

What to expect if the current explanation is right: controls under 0.2°; end yaw about 0.8° with the sign of
`turned` in every rotation group; scale error about 1.3 to 1.4% in every group; `rate@tgt` about 6; Block B
like Block A; Block E about half the end yaw of Block A, and the two stops back at 6°/s like Block A again.

### What each outcome means

| Result | Conclusion | Next |
|---|---|---|
| End yaw about 0.8° in every group, sign follows the turn; controls under 0.2° | The body overshoots by a fixed amount | Firmware: final speed and stop condition |
| Every Block E stop within 0.5°, and the two stops back at 6°/s return to Block A's numbers. A fixed delay between seeing the tape and stopping predicts about 0.3° at 3°/s (README section 13, finding 4) | The speed is the cause, and config alone can meet the goal | Propose `turn_min_rate: 3`, with the Volley hardening before going lower. Applies to this AGV and load until another is tested |
| Block E stops between about 0.35° and 0.5°, or one over | Not settled by three rounds | Run more rounds before claiming the goal |
| End yaw the same in Block E | The speed did not help here. It does not clear the speed as a contributor | Back to the stop condition in `runToAimAngle` |
| Scale error the same in every group and clearly above 0 | The estimate over-reads rotations | Give Hito the number; in Volley, judge rotations by the sensors |
| End yaw under 0.2° after rotations | The 2026-12-10 sample was not typical | Ask the ticket's reporter what they saw; look at Block D and at loaded AGVs |
| `yaw_first` or Volley's sample differs from `yaw_last` by more than 0.1° | The body was still moving when Volley sampled | Volley must wait for rest before its check. With sensors at 1 Hz, settling faster than a second cannot be seen either way |
| `fb` and `lr` disagree by more than the crossing angle explains, or a reading never changes | A sensor is off its tape or stale | Do not use that stop; check the floor photo |
| Floor photo disagrees with the sensor yaw in size or sign | The sensor geometry or sign in Volley is wrong | Fix that before trusting any other number |
| Block B differs from the same turns in Block A | Starting the rotation straight after a drive matters | Look at what the firmware does between the two orders |
| Reset after A5 or A6: sensor yaw goes to about 0 before the AGV drives | The next move straightens the body | The skew lasts only until the next move |
| Reset after A5 or A6: sensor yaw unchanged until the AGV drives | Only the estimate was reset | The body stays skewed into the drive |
| Block D clearly different from A1 and A5 | Arriving sideways changes the stop | Separate firmware finding; needs its own test to name the cause |
| A cancel in the proxy log, or an instant action flagged in Table 2, during a rotation | The early-completion path fired | The Volley hardening moves to the top |

**Goal check:** the ticket's goal is met for a configuration when every rotation stop in all three rounds
has an absolute end yaw of 0.5° or less, the floor photos agree with the sensors, and no stop was thrown out
for a stale or disagreeing sensor. If the largest stop is above about 0.35°, run more rounds before saying so.

## 11. What is not verified, and what I left behind

**Not verified**

- **Every command that needs the app stack** (7.6, 7.7) is untested today. The forms come from the
  troubleshooting notes, where they were used on comb in November.
- **Table 2 on a real rotation.** No raw capture of a rotation exists yet (see 9.5).
- **Reading a rosbag file that is still open.** Waiting for the split avoids the question.
- **How to restart the firmware** on an AGV, and whether `turn_min_rate` is read only at start.
- **The sign of the sensor yaw** rests on Volley's message definition, not on a measurement. The floor
  photos are there for this.
- **a20's rotation settings** have not been read. `rate@tgt` shows the speed in effect either way.
- **Whether a half-turn goes the same way each time**, and whether both directions will occur at all. The
  code says A5 goes counter-clockwise and A6 clockwise (README section 13, finding 2), but that is a reading
  of the code, and A5's direction depends on the stored heading being exactly 180. If only one direction
  occurs, the other stays untested.
- **Timing of Volley's sample to better than a second.** The proxy takes the first sensor message stamped
  after the completing state message. Table 1 gives when the sample was published; matching it to one exact
  sensor message needs the timestamps in `--samples`, and settling faster than 1 Hz cannot be resolved.

**The Codex review** (`codex_test_plan_review.md`, 20 findings, 2026-12-14). I checked its main code claims
myself before using them: that a trailing rotation is its own order, that the firmware keeps a sensor's
last good reading, and the 1° target nudge. What changed because of it: the six cases and varied order in
Block A; Block B described as "no rest before the rotation"; Block C as same-direction turns with a
corrected warning; the scale error computed from each rotation's own start and end yaw; the repeat check
after Block E; no one near the AGV during a rest; the tape crossing measurement; the live broker watch; the
`OUT` and `BAG` variables; the hand-back list; and both scripts rewritten to cut rows at orders. Not taken
up: matching each row to the AGV's order id inside the rosbag (the rows are cut at node accuracy samples
instead), and a balanced statistical design beyond three rounds.

**Left on comb by my testing**

- **13 defunct process entries in the broker container.** I first wrapped the capture command in `timeout`
  inside that container, and each run left a defunct `[timeout]` entry. They use no CPU or memory and
  disappear when the container is next restarted; I cannot remove them without restarting the broker,
  which I have not done. The command in 7.4 uses `mosquitto_sub`'s own `-W` limit and leaves nothing
  (tested).
- Nothing else. One `docker logs -f` that outlived its `ssh` was mine and I stopped it; a final check
  showed no subscriber and no log follower of mine running.

## 12. Leaving the garage as found

This applies after a normal finish and after a stopped test.

- Stop the capture (7.4) and end the log terminals with Ctrl-C. Check nothing is left:

```bash
ssh ops@central-comb-5675-pecos 'pgrep -af "[d]ocker logs -f"; docker exec $(docker ps -qf name=site_mosquitto) sh -c "ps -o args | grep [s]w2-1457"'
```

- **The AGV:** back at the node and heading in `agv_state_before.txt` (7.2), or where its owner asks, with
  no fault showing. If it is faulted, leave it stopped and tell its owner; do not try repair moves.
- **If Block E ran:** `turn_min_rate` restored and confirmed by the `diff` in section 8, the firmware
  restarted, and the factsheet and connection read again (7.2).
- **The NOC:** release control. Dispatcher back to the state it was in.
- **The app stack:** as it was before the test (running, or removed again), by whoever deployed it.
- **The floor:** masking tape and marks removed from the floor and the chassis.
- Tell the people from step 1 of section 6 that comb and the AGV are free.

## Files

| File | What |
|---|---|
| `scripts/rosbag_rotation_table.py` | Table 1: one row per order with Volley's node accuracy sample, from the rosbag |
| `scripts/mqtt_tap_table.py` | Table 2: one row per order with the body yaw through the rest, from the raw capture |
| `codex_test_plan_review.md`, `codex_test_plan_review_progress.md`, `test_plan_review_prompt.md` | The review of the first draft, its saved findings, and the brief |
| `scripts/rosbag_read_topics.py`, `scripts/rosbag_yaw_trace.py` | The readers used on 2026-12-11 |
| `rosbag/`, `deployed/hito16/` | The 2026-12-10 sample and hito16's config, for comparison |
