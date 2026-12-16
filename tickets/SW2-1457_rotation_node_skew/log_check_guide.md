# SW2-1457: checking the logs for rotation problems

How to pull the Volley proxy logs and the Hito firmware logs for a time window and read what a rotation did. Written
from the check run on 2026-12-11; section 6 has what that run found. Everything here is read-only.

Questions this answers:

- Did Volley cancel or e-stop an AGV in the middle of a rotation? (`README.md` section 2)
- Did the firmware finish the rotation by itself, and how far off was its heading estimate?
- Does `driving` flicker during a rotation?

## 1. Where the logs are

| Source | Where | Retention |
|---|---|---|
| Volley proxy (inside `central`) | Garage PC, `/data/logs/stack/<YYYYMMDDTHH0000Z>-app-comb_central.log`, one file per hour | Weeks. Kept even after the stack is taken down |
| Rosbags | Garage PC, `/data/artifacts/ros/<startTimestamp>/{central,b7}/*.mcap` | Per recording |
| Firmware | On each AGV, `/bin/main/logs/` (current start) and `/bin/main/logs_0/` to `logs_2/` (three previous starts) | **Per start, not per day.** Four starts back and it is gone |
| vdaAgent | On each AGV, `/root/vdaAgent/logs/` (daily, gzipped) | Not checked |

Access:

- Garage PC (Pecos combined): `ssh ops@central-comb-5675-pecos` over Tailscale, no password.
- AGVs: `ssh hito16` (a16) and `ssh hito17` (a17), aliases in `~/.ssh/config`. Password login, plant network only.
  Open one connection by hand first; the ControlMaster setting lets later commands reuse it. There are no aliases
  for a19 or a20.
- `docker logs` and `docker service logs` only work while the app stack is up. The files above always work.

Do not deploy, restart or edit anything on the garage PC or an AGV. Only read and copy.

## 2. Clocks and ids

| Log | Timestamp | Convert |
|---|---|---|
| Proxy | Unix seconds, `[1796845505.236177087]` | `date -u -d @1796845505` |
| Proxy file names | UTC hour | |
| Firmware | Local time on the AGV, **UTC+8**, in the line and in the file name | Subtract 8 hours for UTC |

```bash
date -u -d @1796845505
```

Match the two logs by **order id**, which both print, not by time alone. Order ids also say who sent the order:

| Order id looks like | Sent by |
|---|---|
| 32 hex characters, `59c5c7a9691e94d90924e167b4ce8c38` | The proxy (normal fleet path) |
| A GUID with dashes, `ebf561fb-65d3-47cd-96b6-5e6f93b4f922` | `agv_ctl` or another direct tool. The proxy's state machine was not involved |

## 3. Proxy log

Set the window once. This pattern is 2026-12-09 18:00Z to the end of 2026-12-11; edit the hours and dates.

```bash
WIN='^(20261209T(1[89]|2)|2026121[01])'
```

**Count the events that matter.**

```bash
ssh ops@central-comb-5675-pecos "cd /data/logs/stack && cat \$(ls | grep -E '$WIN' | grep app-comb_central) | sed 's/\x1b\[[0-9;]*m//g' | grep hito_proxy | grep -oE 'Canceled previously active order|has completed|Entered error state|NodeAccuracy not Acceptable' | sort | uniq -c"
```

| Line | Meaning |
|---|---|
| `Order '<id>' has completed` | Volley declared the order done |
| `Canceled previously active order` | Idle sent `cancelOrder`. During a rotation, this is the fault in `README.md` section 2 |
| `Entered error state via transition ... requesting Soft-EStop` | Volley stopped the AGV. The transition says why |
| `NodeAccuracy not Acceptable: ...` | The magnetic sensor check failed after an order |
| `A queued order is pending` | Another order followed straight away, so the proxy did not go to Idle |

**Copy the proxy's lines to a local file.** This keeps the multi-line blocks (pose samples, command lists).

```bash
ssh ops@central-comb-5675-pecos "cd /data/logs/stack && cat \$(ls | grep -E '$WIN' | grep app-comb_central) | sed 's/\x1b\[[0-9;]*m//g' | grep -E 'hito_proxy|proxy_node'" > proxy.log
```

**List the rotations the proxy executed.**

```bash
grep -E "^\[proxy_node-2\] 	- Rotate" proxy.log | sort | uniq -c
```

**Find the orders that ended on a rotation**, with their pose samples and what the proxy did next:

```bash
python3 scripts/orders_ending_on_rotation.py proxy.log
```

**Reported heading just after a rotation**, for rotations merged into the start of a move:

```bash
python3 scripts/heading_after_rotation.py proxy.log
```

How to read one order in the log:

```
AGV has published order '<id>' and is ready to rip on it!      order accepted by the AGV
Active Order Status / AgvCmdList:                               the commands in this order
	- Rotate to 90° @ N8
Waiting on order id '<id>' to complete...                       every 5 s:
Stop State: estop=NONE, paused=false, driving=true                <- the AGV's driving flag
Current Pose: last_node=8, x=..., y=..., heading=73°, ...         <- reported heading, whole degrees
Order '<id>' has completed
State machine 'root' transitioning 'executing-order' -> 'order-complete' -> 'idle'
```

The pose is only printed every 5 s and in whole degrees, so it shows the trend, not the moment of completion.

## 4. Firmware log

**What is there and how far back it goes.**

```bash
ssh hito16 'for d in /bin/main/logs /bin/main/logs_0 /bin/main/logs_1 /bin/main/logs_2; do echo "$d: $(ls $d | tr "\n" " ")"; done'
```

**Pull the rotation, cancel and driving lines from every retained start.**

```bash
ssh hito16 'grep -H -E "rotate action|Rotate action|setRotateAction|OrderCancel|cancel order|base_State:AgvDriving|API new order|New order error" /bin/main/logs/*.txt /bin/main/logs_[0-2]/*.txt' > hito16.txt
```

**Summarise them.**

```bash
sed -E 's/^[^:]*://' hito16.txt | grep -oE "Origin rotate action|Rotate action: |Rotate action over|OrderCancel: [a-z]+|cancel order|AgvDriving:(true|false)|API new order success|New order error[^,]*" | sort | uniq -c
```

**Show every rotation with its result.**

```bash
grep -E "otate action" hito16.txt | cut -c1-220
```

**Everything around one rotation.** Give the file and a time pattern (AGV local time):

```bash
ssh hito16 'awk "/04:49:5[0-9]|04:50:[0-4]/" /bin/main/logs_0/log_2026-12-12_03-59-08.txt | grep -v "Push state\|LastNodeSequenceId\|STATE: "'
```

| Line | Meaning |
|---|---|
| `API new order success, new orderId: <id>` | Order accepted |
| `Origin rotate action: 90` | An in-place rotation (single-node order) starts; the number is theta in degrees |
| `Rotate action: 180 270` | A rotation scheduled for the end of a move (multi-node order): theta, then the path direction |
| `setRotateAction` | The navigation module took the rotation. Wheels start steering to the tangent |
| `base_State:AgvDriving:true` / `false` | The `driving` flag changed |
| `Rotate action over, target: X, now: Y` | The firmware finished the rotation by itself. `X` is its internal target, `Y` its encoder heading at that moment |
| `API instantAction·OrderCancel: acting` | A cancel arrived during an action, which stops a rotation |
| `New order error: New orders cannot be processed during operation` | An order was refused because the AGV was busy |
| `Agv may lost mage tape for mileage!` | Tape lost while driving. The AGV leaves automatic running |

Reading `target: X, now: Y`:

- `X` is theta plus 1 for an in-place rotation, as a whole number. So `target: 91` means theta 90.
- `Y − theta` is how far the firmware's own heading estimate is from the commanded heading when it stopped. It is
  the encoder estimate, not a measurement of the body.

## 5. Verdicts

| What the logs show | Conclusion |
|---|---|
| Firmware: `Origin rotate action` then `OrderCancel: acting`, no `Rotate action over`. Proxy: `Canceled previously active order` for the same AGV | Volley cancelled the rotation |
| Proxy: `Entered error state` between a rotation order's completion and the firmware's `Rotate action over` | Volley e-stopped the rotation |
| Firmware: `Rotate action over` every time, no cancel | The firmware finished by itself. Any skew is the firmware's stop or its heading estimate |
| `AgvDriving` goes false then true again between `setRotateAction` and `Rotate action over` | The flag flickers mid-rotation, which is what the cancel path needs |
| `now` differs from theta by degrees | The reported heading is off. Whether the body is too needs the sensor offsets (`/node_accuracy` in the rosbag) or a measurement |

## 6. What the 2026-12-11 check found

Window: proxy logs 2026-12-09 18:00Z to 2026-12-11 18:00Z (14 hourly files; the stack was down in between).
Firmware logs on hito16 and hito17 reached back only to about 2026-12-10 19:30Z and 15:47Z.

**Proxy.**

- 300 orders completed. `Canceled previously active order`: **0**.
- 3 error states: two hardware e-stops on a20, one node accuracy failure on a16 (x offset 61 mm against a 20 mm limit).
- Of 267 orders with a command list, **one** ended on a rotation (a16, 2026-12-10 19:09Z, a 180 degree turn). It
  completed after 23.8 s and went to Idle with no cancel. Every other rotation was merged into the move after it.
- Reported heading at rest just after a rotation, before driving off: 93, 93, 93, 94 for a target of 90; −86, −86,
  −87 for a target of −90. Whole degrees, sampled every 5 s.

**Firmware.** Two rotations in the retained logs, both on hito16 on 2026-12-11, both from direct orders (GUID ids),
not the proxy:

| When (UTC) | Kind | Theta | Result line | Duration | `driving` |
|---|---|---|---|---|---|
| 20:50:05 | In place | 90 | `target: 91, now: 87.897` | 13.2 s | false for 2.1 s while steering, then true, false 0.17 s before "over" |
| 21:23:41 | After a move | 180 | `target: 180, now: 181.827` | 12.9 s | false for 2.2 s while steering, then true, false 0.15 s before "over" |

- Both finished by themselves. No cancel during either. `OrderCancel: acting` does not appear in any retained log.
- `driving` did **not** flicker. It was true for the whole turn.
- A 90 degree turn took about 11 s of rotation. The 2 degrees per second crawl over the last 35 degrees that the
  repository's `iconfig.yaml` implies would take over 17 s by itself, so the AGV's config is not the repository's.
- The encoder heading at the stop was 2.1 degrees short of theta in one case and 1.8 degrees past it in the other.
- 39 s after the first rotation, two edges into the next order, hito16 logged `Agv may lost mage tape for mileage!`
  and left automatic running. Not shown to be related.
- The deployed firmware is not the repository's `main`: its log lines carry different line numbers and messages that
  `main` does not have.

**What this says about the hypotheses in `README.md`.**

- The early-completion-then-cancel path (section 2) was not seen, and the condition it needs, `driving` sitting on
  its threshold through a long crawl, did not occur in the two rotations logged. On this AGV it now looks unlikely.
  The sample is small: one proxy-driven rotation-ending order and two direct ones.
- The heading estimate being off by 2 to 4 degrees after a rotation was seen on both sides. This is the best-supported
  explanation so far for "a few degrees off", and it may be in the reported heading only.
- Still open: whether the body is actually skewed when the estimate is. That needs the magnetic sensor offsets at
  the stop.

## 7. Not done yet

- `/node_accuracy` for the rotations, from the rosbags (`/data/artifacts/ros/20261210T185450Z/` covers the a16
  order). Needs an mcap reader, which was not installed on the laptop.
- The AGV's real `iconfig.yaml` (`/bin/main/config/` or beside the binary), to replace the repository's values.
- a19 and a20: no ssh aliases.
- The vdaAgent logs.
