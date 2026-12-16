# SW2-1457: interactive results page, design plan

One self-contained HTML page that shows every rotation recorded with the rotation telemetry, built by one
Python script straight from the `.binpb` files.

## 1. What it is for

A reader picks a test run and a rotation, drags a time slider, and sees at the same instant:

- what the firmware wanted (target heading, commanded turn rate) against what the vehicle did;
- where the AGV was on the Pecos map and which way its body pointed;
- which parameters that run used, and which of them differ from the baseline.

It replaces the per-rotation PNGs the decoder writes and the tables in `telemetry_runbook.md` section 10 as
the thing to open after a test.

## 2. Command

```bash
uv run tickets/SW2-1457_rotation_node_skew/scripts/build_results_page.py \
    tickets/SW2-1457_rotation_node_skew/logs/telemetry/hito17_set1 \
    tickets/SW2-1457_rotation_node_skew/logs/telemetry/hito17_set2 \
    tickets/SW2-1457_rotation_node_skew/logs/telemetry/hito17_min_rate_3 \
    -o tickets/SW2-1457_rotation_node_skew/results/rotation_results.html
```

- Each argument is a `.binpb` file or a folder holding one. A new test is added by adding its path.
- With no arguments it takes every folder under `logs/telemetry/` listed in `results/runs.yaml`.
- The script decodes the `.binpb` itself by running the firmware repo's decoder
  (`~/repos/hito/fw-rotation-stop-fix-telemetry/tools/rotation_telemetry.py`, overridable with `--decoder`) into a
  cache folder, and skips the decode when the cached CSVs are newer than the `.binpb`.
- `results/runs.yaml` (optional, hand-edited) gives each run a title, a one-line description, the build and
  the `agvctl` command of each rotation. Without it the page falls back to the folder name and the firmware
  version from the log.
- Output: one `.html` file with data, script and styles inline. No network requests, no CDN, opens from disk.

## 3. Page layout

```
+--------------------------------------------------------------------------------------------+
| SW2-1457 rotation results   [Test run v] [Rotation v]   [Overview | Rotation | Parameters] |
+----------------------+---------------------------------------------+-----------------------+
| Run summary          | Heading: target, reported, tape-corrected   | Parameters            |
| (build, date, rate,  |---------------------------------------------| (name, value, unit,   |
|  overshoot stats)    | Turn rate: commanded against measured       |  meaning; changed     |
|                      |---------------------------------------------|  ones first)          |
| Rotation facts       | Tape reading near the stop (zoomed)         |                       |
| (command, direction, +---------------------------------------------+                       |
|  overshoot, coast,   | Map of Pecos, AGV under test rotating       |                       |
|  duration)           | [zoom + - fit node fit map] [skew x10]      |                       |
+----------------------+---------------------------------------------+-----------------------+
| |<  <  play  >  >|   ======o=====================   t = 12.84 s   tick 30953   speed 1x    |
+--------------------------------------------------------------------------------------------+
```

### Selectors

- **Test run** combo box: one entry per log, for example "set 2, 6°/s, with drives (v2.3.0+12a3352)".
- **Rotation** combo box: one entry per rotation in that run, for example
  "3: move 8@180, quarter, counter-clockwise, after a drive, +0.14°". Pre-turns before a drive are listed
  too, marked as such.
- Left and right arrow keys step through rotations; the selection is kept in the URL hash so a link opens
  the same rotation.

### Time plots (linked, shared time axis, one cursor)

1. **Heading.** Target heading as sent by Volley, the firmware's own target (with its 1° nudge), the
   firmware's reported heading, and the tape-corrected body heading. Shaded bands for the phases (rotating,
   creeping onto tape, settling). Markers for: slow-down start, tape search start, each wheel latched, stop
   command, standstill.
2. **Turn rate.** Commanded rate against the rate measured from the wheels. Horizontal lines for
   `turn_max_rate` and `turn_min_rate`. The speed regime (ramp up, cruise, ramp to minimum, hold) as a strip
   under the plot.
3. **Tape reading near the stop.** Front and back sensor readings in mm and the skew they give, for the last
   seconds only, with the ±5 mm latch band and the 0.5° goal band drawn. The final overshoot is labelled.

Hovering shows the values at that tick; dragging on a plot moves the time cursor; a double click resets
the zoom. Annotations are written out as text on the plot ("stop command, 0.19° before centre"), not only
as colours.

### Map (paired with the plots, driven by the same time cursor)

- Drawn from `5675_pecos_all.yaml` (floor 0) with the same look as the PR figures: grid lines, nodes with
  labels, edges, stalls. Everything is faded except the AGV under test, node 8, node 31 and the edge
  between them.
- The AGV is drawn to scale (157.5 in × 73.5 in) with its front marked. Two outlines:
  - solid: body heading corrected with the tape (the truth at the start and end of each rotation);
  - dashed: the heading the firmware reported. The gap between them is the heading error.
- The tape cross at the node and the four tape sensors are drawn; a sensor lights up while it is on tape.
- Controls: wheel zoom, drag to pan, `+` `-` buttons, "fit node", "fit map", and a "skew ×10" toggle. One
  degree at this scale is 35 mm at the ends of a 4 m vehicle, so without the toggle or a deep zoom the
  overshoot cannot be seen.
- For a drive between node 8 and node 31 the AGV moves along the edge using the travelled distance.

### Time control

Slider over the selected rotation (from 1 s before the start to 2 s after standstill), play and pause, step
one tick, playback speed (0.25×, 1×, 4×). Space toggles play.

### Parameters panel (right side, collapsible)

- One row per value: name, value, unit, meaning.
- Order: (1) values that differ from the baseline run, highlighted with both values shown; (2) rotation stop
  and speed profile (`turn_min_rate`, `turn_max_rate`, `turn_stop_region`, `pre_stop_angle`,
  `allow_turn_incream`, turn acceleration and deceleration, the new fix keys); (3) geometry and sensors;
  (4) everything else, alphabetical.
- A search box filters the list.
- Source: the config values the firmware recorded at start (`_config.csv`), so it shows what the firmware
  really used, not what the file said.

### Overview tab

- One table row per rotation across all runs: run, command, kind, direction, what came before it, duration,
  overshoot, coast, heading error after. Click a row to open it.
- One chart: overshoot of every rotation, grouped by run, with the 0.5° goal line.
- One chart: rotation duration, split by "after a drive" and "after a rotation".

## 4. Data

- Per rotation the page embeds the ticks from 1 s before to 2 s after, with about 25 channels, rounded to
  the resolution that matters (0.001° and 0.01 mm). Expected size: under 5 MB for 60 rotations.
- **Tape-corrected body heading** is the one derived quantity: the reported heading, rescaled so that it
  matches the tape skew before the rotation starts and after standstill. The page states this, and shows
  the scale factor used (the encoder over-read, 1.0% to 1.8% so far).
- Skew uses the calibrated convention: `(front + back) / 2454 mm`, positive counter-clockwise.
- Headings are shown in Volley's convention (firmware heading minus 90°), with the firmware value in the
  hover text.
- Rotations that did not end on tape (set 1 rotation 8) must display correctly and be flagged.

## 5. Checks before it is called done

- Every overshoot, coast and duration shown equals the decoder's `_rotations.csv` for that rotation.
- The numbers for the three finished runs match `telemetry_runbook.md` section 10.
- The page opens from disk with no console errors and makes no network request.
- Screenshots of the three tabs, of one quarter-turn, one half-turn and the missed rotation.
- The script runs end to end from `.binpb` only (cache deleted) in one command.

## 6. Out of scope for the first version

- Live data from the AGV.
- CAN frame level plots (the decoder's `_can.csv`); the stop table script covers those.
- Comparing two rotations side by side on one plot. Worth adding next if the first version is useful.
