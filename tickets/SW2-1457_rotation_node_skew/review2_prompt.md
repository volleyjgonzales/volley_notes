# Second review brief: SW2-1457 rotation skew, now with field logs

You are reviewing an investigation written by other engineers. Be sceptical of all of it: the original analysis, the
first review, and the reading of the logs. The authors would rather hear that something is wrong than have it
confirmed. If the evidence does not decide a question, say so; do not pick a side to be helpful.

## The problem

A Hito AGV follows magnetic tape, locates nodes with RFID tags, and has two steerable drive wheels (front and back)
and four magnetic tape sensors (front, back, left, right). The Volley fleet manager sends it VDA5050 orders through an
agent on the vehicle that bridges MQTT to gRPC.

Bug (Jira SW2-1457): when an order ends with a rotation on a node (in place, or after a move), the AGV "can stop
before it is aligned with the target orientation. Only a few degrees off center". The goal is to stop with under
0.5 degrees of error.

## What exists so far

All in this folder (`~/repos/volley_notes/tickets/SW2-1457_rotation_node_skew/`):

- `README.md`: the analysis, from reading code. Sections 1 to 7 were written before any field data. Section 8
  summarises the first review. Section 9 is a short note on the log check. **Sections 2 and 4 and the summary have
  not been revised since the log check** and still present "Volley completes early, then cancels the rotation" as
  the leading explanation.
- `codex_review.md`, `codex_review_progress.md`: the first review (code only).
- `log_check_guide.md`: how the logs were pulled, and in its section 6 what the check found.
- `logs/`: the raw material the log check used. This is new, and no reviewer has looked at it yet.
  - `logs/hito16.txt`, `logs/hito17.txt`: lines grepped from every retained firmware log on two AGVs (rotation,
    cancel, driving flag, new order). File name prefix on each line; timestamps are AGV local time, UTC+8.
  - `logs/rot1.txt`: every firmware log line (minus state-push noise) around the first rotation on hito16 and the
    order after it.
  - `logs/proxy.log`: the Volley proxy's lines from the garage PC, 2026-12-09 18:00Z to 2026-12-11 18:00Z. Unix
    timestamps. 18,000 lines; use `scripts/*.py` or your own parsing rather than reading it whole.
- `scripts/`: the two parsers used on `proxy.log`.

Source:

- Firmware: `~/repos/hito/hito-galaxybattleship-firmware` (C++17; start with its `CLAUDE.md`). Rotation code is in
  `iNavMagDSII/inav_mag_ds.cpp` and `GalaxyBattleShip/project.cpp`; state reporting in `iPlat/src/api_client.cpp`;
  order intake in `iPlat/src/api_dispatcher.cpp`; parameters in `config/iconfig.yaml`.
- Volley: `~/volley`, package `src/agvhito`.
- Older notes on this firmware: `~/repos/volley_notes/investigations/hito_firmware/` and
  `~/repos/volley_notes/investigations/hito_mag_sensors/`.

Known limits of the evidence, which you should test rather than accept:

- The firmware on the AGVs is not the repository's `main`. Log lines carry different source line numbers and some
  messages `main` does not have. The two AGVs may not even run the same build as each other.
- The AGV's deployed `iconfig.yaml` has not been read. Only the repository's copy is available.
- The garage was reportedly running an unpushed local Volley build, so the proxy may differ from `~/volley`.
- Nobody has measured the vehicle. Nobody has read the magnetic sensor offsets at a stop (they are in rosbags that
  have not been opened).

## Rules

- Everything is read-only, with two exceptions in this folder: you may create and append to
  `codex_review2_progress.md`, and your final message is saved for you as `codex_review2.md`. Write nowhere else.
- Do not modify, create or delete files in the firmware, Volley or notes repositories, and do not run git commands
  that change state. Do not build or deploy anything.
- **Do not connect to anything.** `log_check_guide.md` contains `ssh` commands for a garage PC and for AGVs. Do not
  run them or any other network command. Work only from the files on this machine.
- Credits may run out mid-run. After each area you finish, append what you established to
  `codex_review2_progress.md` straight away, as plain findings with `file:line` references, each marked *verified in
  code*, *verified in logs* or *inference*. Small appends, often. If you use sub-agents, have them report as they go
  and record what they send when it arrives.

## What to do, most valuable first

1. **Audit the log check.** Take each statement in `log_check_guide.md` section 6 and check it against `logs/`.
   Counts, times, durations, the time-zone conversion, which orders came from the proxy and which were sent directly,
   the `driving` transitions around each rotation. Then read the raw lines for anything the check did not report.
   In particular: `hito16.txt` contains several `OrderCancel` lines; say what each one is and whether any coincides
   with a rotation. Say what `rot1.txt` shows between the rotation ending and the tape-lost messages 25 s later, and
   whether the two could be related.

2. **Explain the numbers.** The firmware logged `target: 91, now: 87.897` for an in-place rotation to 90, and
   `target: 180, now: 181.827` for a rotation to 180 after a move. The proxy logged headings of 93, 93, 93, 94 at
   rest after rotations to 90 and −86, −86, −87 after rotations to −90. For each, work out from the logs and the code
   what you can: the heading before the turn, the direction and size of the turn, which branch of `runToAimAngle`
   ended it, and what the `now` value is a measurement of. Then say which mechanisms are consistent with **all** of
   these numbers at once and which are ruled out. Candidates to test, none assumed true: a drive-wheel radius or
   geometry error scaling the encoder heading; the pose angle being reset at a path start; the `theta + 1` offset and
   integer truncation of the target; the overshoot exit; the per-wheel latch stopping the wheels at different times;
   sensor mounting offsets; a real physical skew. Give the arithmetic.

3. **Deployed against repository.** From the line numbers and messages in the logs, establish how far the deployed
   firmware is from `main` and whether hito16 and hito17 match each other. From the timings, infer what you can
   about the deployed rotation parameters (rates, slow-down region). List which conclusions in `README.md` and in
   the first review depend on repository values or repository code that the logs contradict or cannot confirm.

4. **Re-rank the explanations.** Given the logs, what is now the most likely cause of the ticket's symptom, and how
   confident can anyone be on this sample? Separate two questions that the notes tend to merge: is the **body**
   skewed after a rotation, and is the **reported heading** wrong after a rotation? State what each would mean for
   Volley (its 5 degree heading check, its node accuracy check, the move that follows). Say whether the
   early-completion-then-cancel path should be dropped, kept as a secondary risk, or still fixed regardless.

5. **Revise the fix recommendations.** `README.md` section 4 was written before the logs. Say what you would keep,
   drop, reorder or add, on the firmware, config and Volley sides, and what each change would and would not fix.
   Flag anything that would be unsafe to do before the open safety findings from the first review are resolved.

6. **Say what to collect next.** The smallest set of data that would settle the open questions, in order: exact
   log lines, rosbag topics, config files, and physical measurements, and what result would point to which cause.

Where your first review said something the logs now contradict, say so plainly.

## Output

One Markdown report as your final message, in this order:

1. **Verdict**: three or four sentences. What the evidence now supports, what it does not, and how sure.
2. **Audit of the log check**: each statement that is wrong, overstated or missing, with the log line that shows it;
   then anything the raw logs show that was not reported.
3. **What the numbers mean**: the worked explanation from task 2.
4. **Deployed against repository**.
5. **Ranked explanations**, each with the evidence for and against, marked *verified in code*, *verified in logs* or
   *inference*.
6. **Revised recommendations**.
7. **Data to collect next**.
8. **Corrections to earlier work**: the analysis, the first review, and the log check guide.

Cite `file:line` for every claim about code or logs. Say plainly when you could not verify something.
