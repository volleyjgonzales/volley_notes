# Set 2 run sheet: drive in, then rotate (hito17, agvctl)

Written 2026-12-15 after the missed rotation (telemetry_runbook.md, section 8). It replaces the three-command
cycles in the runbook. Type one line at a time at the `a17>` prompt. `agvctl` has no wait command, so the
pauses are yours.

**Starting state:** hito17 on the tape at node 8, heading 90 (facing node 31), reported heading 90.00.
Checked 2026-12-16 00:02 UTC: tape yaw +0.05°, 17 mm sideways of the tape, firmware `v2.3.0+12a3352`.

**Keep the watcher running in a second laptop terminal** (read-only; it ends by itself after 2 hours):

```bash
ssh ops@central-comb-5675-pecos 'docker exec $(docker ps -qf name=site_mosquitto) mosquitto_sub -h 127.0.0.1 -i sw2-1457-watch -W 7200 -t vda5050/v2/HITO/17/state -t vda5050/v2/HITO/17/visualization -t vda5050/v2/HITO/17/commonMessage -F "%t %p"' | python3 ~/repos/volley_notes/tickets/SW2-1457_rotation_node_skew/scripts/agv_heading_watch.py
```

To stop it early (Ctrl-C alone leaves the subscriber running on the garage PC):

```bash
ssh ops@central-comb-5675-pecos 'docker exec $(docker ps -qf name=site_mosquitto) pkill -f sw2-1457-watch'
```

## Rules

- **After every `move` returns, wait 5 seconds.**
- **CHECK** means: read the watcher's last line before typing the next command.
  - Before a **measured** rotation it must say `OK` (lag 1° or less).
  - Before a **turn back** it may say `OK` or `OK ONLY TO TURN BACK` (lag 3° or less).
  - `STOP`, or the wrong limit for the step: send nothing and work out why.
- A quarter-turn case ends with a turn back to its start heading. A half-turn case does not: the next case
  starts from the heading it ended on. So there are never more than two rotations without a drive, and
  never two half-turns in a row.
- A quarter-turn takes about 11 s after a drive and about 16 s as a turn back. A half-turn takes about 20 s.
  **If a rotation runs visibly past its tape, type `stop`.**
- If `move` has not returned 30 s after the AGV stopped, do not send anything else.
- Stop also for an error, a lost tape, anyone in the area, or an order you did not send.

The two drives of the first cycle are also the first moves to node 31 with `agvctl`. Watch the first one:
it should be a straight drive 2.9 m west with no turn.


## Round 1: A1, A2, A5, A3, A4, A6

### 1. A1: 90 to 0, quarter, clockwise

| Type | What it does | Before you type it |
|---|---|---|
| `move 31@90` | Drives out to node 31 | Wait 5 s |
| `move 8@90` | Drives back in to node 8 | Wait 5 s |
| `move 8@0` | **Measured rotation** | Wait 5 s. **CHECK: `OK`** |
| `move 8@90` | Turns back | Wait 5 s. **CHECK: `OK` or `OK ONLY TO TURN BACK`** |

### 2. A2: 90 to 180, quarter, counter-clockwise

| Type | What it does | Before you type it |
|---|---|---|
| `move 31@90` | Drives out to node 31 | Wait 5 s |
| `move 8@90` | Drives back in to node 8 | Wait 5 s |
| `move 8@180` | **Measured rotation** | Wait 5 s. **CHECK: `OK`** |
| `move 8@90` | Turns back | Wait 5 s. **CHECK: `OK` or `OK ONLY TO TURN BACK`** |

### 3. A5: 90 to -90, half

| Type | What it does | Before you type it |
|---|---|---|
| `move 31@90` | Drives out to node 31 | Wait 5 s |
| `move 8@90` | Drives back in to node 8 | Wait 5 s |
| `move 8@-90` | **Measured rotation** | Wait 5 s. **CHECK: `OK`** |

### 4. A3: -90 to 0, quarter, counter-clockwise

| Type | What it does | Before you type it |
|---|---|---|
| `move 31@-90` | Drives out to node 31 | Wait 5 s |
| `move 8@-90` | Drives back in to node 8 | Wait 5 s |
| `move 8@0` | **Measured rotation** | Wait 5 s. **CHECK: `OK`** |
| `move 8@-90` | Turns back | Wait 5 s. **CHECK: `OK` or `OK ONLY TO TURN BACK`** |

### 5. A4: -90 to 180, quarter, clockwise

| Type | What it does | Before you type it |
|---|---|---|
| `move 31@-90` | Drives out to node 31 | Wait 5 s |
| `move 8@-90` | Drives back in to node 8 | Wait 5 s |
| `move 8@180` | **Measured rotation** | Wait 5 s. **CHECK: `OK`** |
| `move 8@-90` | Turns back | Wait 5 s. **CHECK: `OK` or `OK ONLY TO TURN BACK`** |

### 6. A6: -90 to 90, half

| Type | What it does | Before you type it |
|---|---|---|
| `move 31@-90` | Drives out to node 31 | Wait 5 s |
| `move 8@-90` | Drives back in to node 8 | Wait 5 s |
| `move 8@90` | **Measured rotation** | Wait 5 s. **CHECK: `OK`** |


## Round 2: A2, A1, A5, A4, A3, A6

### 7. A2: 90 to 180, quarter, counter-clockwise

| Type | What it does | Before you type it |
|---|---|---|
| `move 31@90` | Drives out to node 31 | Wait 5 s |
| `move 8@90` | Drives back in to node 8 | Wait 5 s |
| `move 8@180` | **Measured rotation** | Wait 5 s. **CHECK: `OK`** |
| `move 8@90` | Turns back | Wait 5 s. **CHECK: `OK` or `OK ONLY TO TURN BACK`** |

### 8. A1: 90 to 0, quarter, clockwise

| Type | What it does | Before you type it |
|---|---|---|
| `move 31@90` | Drives out to node 31 | Wait 5 s |
| `move 8@90` | Drives back in to node 8 | Wait 5 s |
| `move 8@0` | **Measured rotation** | Wait 5 s. **CHECK: `OK`** |
| `move 8@90` | Turns back | Wait 5 s. **CHECK: `OK` or `OK ONLY TO TURN BACK`** |

### 9. A5: 90 to -90, half

| Type | What it does | Before you type it |
|---|---|---|
| `move 31@90` | Drives out to node 31 | Wait 5 s |
| `move 8@90` | Drives back in to node 8 | Wait 5 s |
| `move 8@-90` | **Measured rotation** | Wait 5 s. **CHECK: `OK`** |

### 10. A4: -90 to 180, quarter, clockwise

| Type | What it does | Before you type it |
|---|---|---|
| `move 31@-90` | Drives out to node 31 | Wait 5 s |
| `move 8@-90` | Drives back in to node 8 | Wait 5 s |
| `move 8@180` | **Measured rotation** | Wait 5 s. **CHECK: `OK`** |
| `move 8@-90` | Turns back | Wait 5 s. **CHECK: `OK` or `OK ONLY TO TURN BACK`** |

### 11. A3: -90 to 0, quarter, counter-clockwise

| Type | What it does | Before you type it |
|---|---|---|
| `move 31@-90` | Drives out to node 31 | Wait 5 s |
| `move 8@-90` | Drives back in to node 8 | Wait 5 s |
| `move 8@0` | **Measured rotation** | Wait 5 s. **CHECK: `OK`** |
| `move 8@-90` | Turns back | Wait 5 s. **CHECK: `OK` or `OK ONLY TO TURN BACK`** |

### 12. A6: -90 to 90, half

| Type | What it does | Before you type it |
|---|---|---|
| `move 31@-90` | Drives out to node 31 | Wait 5 s |
| `move 8@-90` | Drives back in to node 8 | Wait 5 s |
| `move 8@90` | **Measured rotation** | Wait 5 s. **CHECK: `OK`** |


## Round 3: A1, A2, A5, A3, A4, A6

### 13. A1: 90 to 0, quarter, clockwise

| Type | What it does | Before you type it |
|---|---|---|
| `move 31@90` | Drives out to node 31 | Wait 5 s |
| `move 8@90` | Drives back in to node 8 | Wait 5 s |
| `move 8@0` | **Measured rotation** | Wait 5 s. **CHECK: `OK`** |
| `move 8@90` | Turns back | Wait 5 s. **CHECK: `OK` or `OK ONLY TO TURN BACK`** |

### 14. A2: 90 to 180, quarter, counter-clockwise

| Type | What it does | Before you type it |
|---|---|---|
| `move 31@90` | Drives out to node 31 | Wait 5 s |
| `move 8@90` | Drives back in to node 8 | Wait 5 s |
| `move 8@180` | **Measured rotation** | Wait 5 s. **CHECK: `OK`** |
| `move 8@90` | Turns back | Wait 5 s. **CHECK: `OK` or `OK ONLY TO TURN BACK`** |

### 15. A5: 90 to -90, half

| Type | What it does | Before you type it |
|---|---|---|
| `move 31@90` | Drives out to node 31 | Wait 5 s |
| `move 8@90` | Drives back in to node 8 | Wait 5 s |
| `move 8@-90` | **Measured rotation** | Wait 5 s. **CHECK: `OK`** |

### 16. A3: -90 to 0, quarter, counter-clockwise

| Type | What it does | Before you type it |
|---|---|---|
| `move 31@-90` | Drives out to node 31 | Wait 5 s |
| `move 8@-90` | Drives back in to node 8 | Wait 5 s |
| `move 8@0` | **Measured rotation** | Wait 5 s. **CHECK: `OK`** |
| `move 8@-90` | Turns back | Wait 5 s. **CHECK: `OK` or `OK ONLY TO TURN BACK`** |

### 17. A4: -90 to 180, quarter, clockwise

| Type | What it does | Before you type it |
|---|---|---|
| `move 31@-90` | Drives out to node 31 | Wait 5 s |
| `move 8@-90` | Drives back in to node 8 | Wait 5 s |
| `move 8@180` | **Measured rotation** | Wait 5 s. **CHECK: `OK`** |
| `move 8@-90` | Turns back | Wait 5 s. **CHECK: `OK` or `OK ONLY TO TURN BACK`** |

### 18. A6: -90 to 90, half

| Type | What it does | Before you type it |
|---|---|---|
| `move 31@-90` | Drives out to node 31 | Wait 5 s |
| `move 8@-90` | Drives back in to node 8 | Wait 5 s |
| `move 8@90` | **Measured rotation** | Wait 5 s. **CHECK: `OK`** |

## Finish

The AGV ends at node 8, heading 90. Wait 10 seconds, then copy the logs (telemetry_runbook.md, section 6)
with a new folder name, for example `hito17_set2`. Stop the watcher.

Counts: 18 measured rotations, 12 turns back, 36 drives. About 50 minutes.
