# Review brief: SW2-1457 rotation skew analysis

You are reviewing an analysis written by another engineer. Be sceptical of it. The analysis may be wrong, and its
author would rather hear that than have it confirmed.

## The problem

A Hito AGV follows magnetic tape, locates nodes with RFID tags, and has two steerable drive wheels (front and back)
and four magnetic tape sensors (front, back, left, right). The Volley fleet manager sends it VDA5050 orders through an
agent on the vehicle that bridges MQTT to gRPC.

Bug: when an order ends with a rotation on a node (in place, or after a move), the AGV can finish a few degrees off the
target orientation. The goal is to stop with under 0.5 degrees of error.

## What to read

- The analysis: `README.md` in this folder (`~/repos/volley_notes/tickets/SW2-1457_rotation_node_skew/`).
- Firmware source: `~/repos/hito/hito-galaxybattleship-firmware` (C++17; start with its `CLAUDE.md`). The rotation
  code is in `iNavMagDSII/inav_mag_ds.cpp` and `GalaxyBattleShip/project.cpp`; state reporting is in
  `iPlat/src/api_client.cpp`; order intake is in `iPlat/src/api_dispatcher.cpp`; parameters are in
  `config/iconfig.yaml`.
- Volley source: `~/volley`, package `src/agvhito` (order assembly, completion logic, node accuracy check).
- Earlier notes on this firmware, written against an older version:
  `~/repos/volley_notes/investigations/hito_firmware/` and `~/repos/volley_notes/investigations/hito_mag_sensors/`.

Everything is read-only. Do not modify, create or delete files in any repository, and do not run git commands that
change state. Do not build or deploy anything.

## What to do

1. **Check the analysis against the code.** For each factual claim in `README.md` that matters to the conclusion, open
   the cited code and say whether it holds. Pay particular attention to: the three regions of `runToAimAngle`, the
   sign conventions and which sensor gates which wheel, the claim that the "stopped" test passes at creep speed, the
   static ready flag, how `nodeStates` and `driving` behave for a single-node order, and whether a new order can
   interrupt a rotation.
2. **Find what it missed.** Look for other mechanisms that could leave the AGV a few degrees off after a rotation, or
   that could stop a rotation early. Examples worth checking, without assuming any of them is real: what happens to
   the rotate action on pause, cancel, e-stop, obstacle detection or a mode change; the `preAdjSteer` and wheel
   geometry (`manual_tau: -85`, `quadrant_13`); the encoder integration and its sign; the angle wrap at 0/360 with the
   `theta + 1` offset; the order-update path; anything in Volley's error handling that commands a stop.
3. **Judge the proposed fix.** Is a closed-loop final alignment on the sensor pair the right approach for this
   vehicle? What would make it unstable or unsafe (sensor lag from the median filter, one wheel stopped while the
   other drives, tape crossings at a node, lost tape)? Is there a smaller change that would reach 0.5 degrees?
4. **Offer alternatives**, on either side (firmware, config, Volley), with their trade-offs.
5. **Say what data would settle it** if the code cannot.

## Output

Write one Markdown report, in this order:

1. **Verdict**: two or three sentences on whether the analysis's main conclusions hold.
2. **Corrections**: each claim that is wrong or overstated, with the file and line that shows it.
3. **Additional findings**: mechanisms the analysis missed, most likely first, each marked *verified in code* or
   *inference*.
4. **On the proposed fix**: risks, and what you would change.
5. **Alternatives**.
6. **Open questions and the data that would answer them**.

Cite `file:line` for every claim about the code. Say plainly when you could not verify something.
