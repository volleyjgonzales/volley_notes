# SW2-1457 rotation results page

`rotation_results.html` is one self-contained page that shows every rotation the rotation-telemetry build
recorded on hito17 at Pecos node 8. It works from disk. It makes no network requests, and a
Content-Security-Policy tag in the page blocks them. Open it in any browser.

The page is built from the `.binpb` logs by `../scripts/build_results_page.py`. The design is in
`../results_page_design.md`.

## Building it

Run from the `volley_notes` repo root.

All runs listed in `runs.yaml`:

```bash
UV_OFFLINE=1 uv run tickets/SW2-1457_rotation_node_skew/scripts/build_results_page.py
```

Only some runs, as the design plan has it (a `.binpb` file or a folder holding one):

```bash
UV_OFFLINE=1 uv run tickets/SW2-1457_rotation_node_skew/scripts/build_results_page.py tickets/SW2-1457_rotation_node_skew/logs/telemetry/hito17_set1 tickets/SW2-1457_rotation_node_skew/logs/telemetry/hito17_set2 tickets/SW2-1457_rotation_node_skew/logs/telemetry/hito17_min_rate_3 -o tickets/SW2-1457_rotation_node_skew/results/rotation_results.html
```

- **Decoding.** Each log is decoded by the firmware repo's decoder,
  `~/repos/hito/fw-rotation-stop-fix-telemetry/tools/rotation_telemetry.py` (change it with `--decoder`).
  - The decoder runs into `results/.cache/<run>/`. That folder holds a link to the `.binpb` and the CSVs the
    decoder writes beside it.
  - The CAN table and the PNG plots are deleted, because the page does not use them.
  - A decode takes about 15 s per log. It is skipped when the cached CSVs are newer than both the `.binpb` and
    the decoder. `--redecode` forces a new decode.
  - A rebuild from the cache takes about 2 s. Deleting `results/.cache` is always safe: the next build decodes
    again.
  - The cache holds a `.gitignore` of its own (`*`).
- **`UV_OFFLINE=1`** keeps uv off the network. The decoder run inherits it. Leave it out only when uv needs to
  fetch a missing package.
- **Python 3.13 or later.** The script asks for this because `volley_notes` pins 3.12 in `.python-version`, and
  pandas was cached for 3.13 and later only. The script's only dependency is pandas. It reads YAML with PyYAML
  when that is installed. Otherwise it uses a small built-in reader, which gave the same result as PyYAML on
  `runs.yaml`, `parameters.yaml` and the Pecos layout.
- **The Pecos map** is read with
  `git -C ~/volley show main:src/config/site_config/layouts/5675_pecos_all.yaml`. Set `VOLLEY_WS` to use another
  checkout.
- **Page templates.** The page's HTML skeleton, JavaScript and CSS are in `../scripts/results_page/`. The
  parameter names and meanings shown on the page are in `../scripts/results_page/parameters.yaml`. The build
  inlines all of them, so the output is one file.

### Checking the page against the decoder

```bash
UV_OFFLINE=1 uv run tickets/SW2-1457_rotation_node_skew/scripts/check_results_page.py
```

The check script does three things:

1. It compares every rotation's overshoot, front and back coast, and the four phase durations embedded in the
   page with the decoder's `<stem>_rotations.csv` in the cache. The match must be exact.
2. It renders the Overview table in headless Chrome. Each turning time, overshoot and coast cell is compared with
   the CSV value formatted the same way.
3. It prints each run's ranges beside `telemetry_runbook.md` section 10.

It exits non-zero on any mismatch.

## Adding a run

1. Put the new log in its own folder, for example `logs/telemetry/hito17_fix1/rot_<date>_<time>.binpb`.
2. Add an entry to `runs.yaml`. The file header explains each key.
   - `folder`, `title`, `description`, `build` and `date` describe the run.
   - `rotations` is keyed by the decoder's `rotation_number`. For each rotation it can give the `agvctl`
     `command` that started it and a `note`. Give a command only when the run notes record it.
   - The page checks each command's heading against the order the firmware logged, and flags a mismatch with
     "command does not match the log".
3. Run the build with no arguments.

The order of `runs.yaml` is the order of the "Test run" combo box. `baseline` names the run that the other runs'
parameters are compared with.

A run can also be built without a `runs.yaml` entry by passing its folder. It then shows the folder name as its
title, and its rotations have no commands.

## What each view shows

The header has two combo boxes:
- **Test run** picks a log.
- **Rotation** picks one of the log's rotations. Each entry shows the number, the command, the kind, the
  direction, what came before it, and the overshoot.

The page's address remembers the tab, the run, the rotation and the time, so a link opens the same view.

### Overview

**Overshoot past the tape at standstill.** One dot per rotate action, grouped by run.
- The value is the decoder's `overshoot_angle_at_standstill`. It is positive when the body stopped past the tape
  in the direction it was turning.
- Circles are quarter-turns and squares are half-turns.
- The dashed line is the 0.5° goal.
- The missed rotation (Set 1 plus the missed rotation, rotation 8) is drawn as a red triangle with its estimate
  of about 29° past. The decoder's 0.00° for that rotation is not a measurement.

**Turning time.** One dot per rotate action. The time is the sum of the decoder's four phase durations. Colour
shows what came before the rotation:
- after a drive;
- after another rotation (it starts at the final rate, so it is slower);
- first in the log.

**Every rotation.** A table of all rotations with these columns:
- command, kind, direction and what came before;
- turning time, overshoot, and front and back coast (the decoder's values);
- encoder over-read and "reported minus body after" (see below);
- notes.

Click a row to open the rotation. Rotations that `hito17_after_set1` shares with `hito17_set1` are listed once,
under the earlier run.

### Rotation

**Left panel.** The run's summary (build, date, log file, rates, and the overshoot, coast and time ranges), then
the chosen rotation's facts and flags.
- Flags say when a decoder value is not what its name suggests. Examples: stopped off the tape; standstill read
  while driving; coast measured from a stop request during the turn; coast that includes the drive.

**Heading** (Volley degrees). These lines and bands are drawn:
- Volley's target (dashed black) and the firmware's target with its nudge (dashed blue).
- The heading the firmware reported from its wheel encoders (blue).
- The tape-corrected body heading (green).
- Background bands for the decoder's phases: rotating, creeping onto tape, settling on tape, settling past
  target.
- Vertical marks for the events: order accepted, wheels start turning, slowing to the final rate, tape search
  starts, the front and back sensors latching, the stop command, standstill, rotation code done, and where the
  decoder reads the final skew.

**Turn rate.** These lines are drawn, in the direction of the turn:
- the commanded rate;
- the rate measured from wheel speed feedback;
- the rate from encoder travel per tick.

Dashed lines mark `turn_max_rate` and `turn_min_rate`. The strip under the plot names the rate rule the
firmware was applying.

**Tape reading near the stop.** A zoomed view of the last seconds before the stop.
- It shows the front and back tape readings in mm, and the skew of the pair on a right axis in degrees,
  positive counter-clockwise.
- The grey band is the latch band (±`tape_centring_tolerance`). The green band is the 0.5° goal.
- A note gives how far past the tape centre the body stopped.

**Map of Pecos, floor 0**, drawn to scale.
- The AGV is drawn at the position the firmware reported. Its outline is solid green at the tape-corrected
  heading and dashed blue at the reported heading.
- The four tape sensors are drawn as bars, amber while on tape.
- The magnetic tape is drawn at node 8 and along the edge to node 31.
- To navigate: the wheel zooms, a drag pans, and the buttons fit node 8 and 31, the AGV, or the whole floor.
- **skew ×10** draws angles within 2° of a tape line ten times larger. One degree moves the ends of the body
  only by about 35 mm, so this makes the skew visible.

**Parameters of this run** (right panel, hideable). The config values the firmware recorded when it started.
- Rows that differ from the baseline run come first, showing the baseline value.
- Then come the stop and speed profile, the geometry and sensors, and everything else.
- The search box filters by name, key or meaning.

**Time bar.**
- A slider; to-start, one-tick-back, play, one-tick-forward and to-end buttons; and playback speed.
- Keys: space plays or pauses, left and right arrows change rotation, comma and full stop step one tick.
- Dragging in any time plot also moves the cursor. The wheel zooms time and a double click resets the zoom.

### Parameters

One table of every config value in every run. Rows that differ between runs come first. Cells that differ from
the baseline are highlighted. The search box filters the table.

## How the tape-corrected heading is computed

The firmware's reported heading comes from the wheel encoders, which over-read the turn by about 1% to 2%. The
tape is the only absolute reference: when both sensors of a pair are on the tape, their skew gives the body's
angle to a tape line. The page fits the encoder count to the tape at both ends of each rotation.

1. **Counted turn.** counted(t) is the running sum of `yaw_increment_angle`, over the ticks where
   `rotation_source` is not NONE.
2. **Start heading.** H0 = the reported start heading rounded to the nearest 90°, plus the skew at the last tick
   at or before the start when both sensors of a pair were on tape. The front and back pair is tried first, then
   left and right.
   - Skew = atan2(front + back, `mgs_distance_fb`), or atan2(left + right, `mgs_distance_lr`). It is positive
     counter-clockwise.
3. **End heading.** D is the counted turn up to the end of the decoder's window. The end axis is (H0 + D) rounded
   to the nearest 90°. H1 = end axis + the decoder's `skew_angle_at_standstill`.
4. **Scale.** k = (H1 − H0) / D. Encoder over-read = (1/k − 1) × 100 %.
   - This is used only when the decoder says both front and back sensors were on tape at standstill, and the turn
     was more than 5°.
   - Otherwise the run's median k is used, and the page says so. Pre-turns and the missed rotation fall in this
     case.
5. **Corrected heading.** Corrected heading = H0 + k × counted(t).
6. **Reported minus body after** = the reported heading at the end minus the corrected heading at the end,
   wrapped to ±180°. It is the heading error the firmware carries into the next move.

Headings on the page are Volley degrees, which are the firmware heading minus 90°. Volley 90° faces −x on the
map. The order's heading is ROTATE_REQUEST `node_theta` minus 90°.

The overshoot, coast, phase durations and standstill skew are never recomputed. They are the decoder's
`_rotations.csv` values, and `check_results_page.py` confirms they match.

## Things to know when reading the numbers

- **Coast** is the decoder's `front_turn_angle_after_zero_command` and `back_turn_angle_after_zero_command`,
  signed.
  - The front value has the sign of the turn direction, and the back value the opposite sign.
  - The run summary gives the range of either wheel's size.
- **`hito17_min_rate_3` rotation 11.** Its coast (about 68°) is measured from a stop request 10.6 s before the
  tape search, not from the final stop. It is flagged and left out of the coast range.
- **Pre-turns.**
  - The decoder's "standstill" values for pre-turns are read while the AGV is already driving.
  - A pre-turn's coast adds up the wheel travel of the drive after it.
  - Both are flagged. Their overshoot is shown muted and left out of every range.
- **Missed rotation.** For Set 1 plus the missed rotation, rotation 8, the decoder gives an overshoot of 0.00°
  because the sensors were off the tape. The page shows "off tape" and an estimate from the corrected heading
  instead.
- **"turn sum differs"** marks rotations where the heading increments the page sums differ from the decoder's
  `accumulated_turn_angle` by more than 0.05°. The largest difference is 0.08°.

## Viewing in the Claude desktop app's browser pane

The pane refuses `file://` pages over 2 MB, so the page was checked through a local server. The page itself
loads nothing from it.

```bash
python3 -I -m http.server 8457 --bind 127.0.0.1 --directory tickets/SW2-1457_rotation_node_skew/results
```

The screenshots in `screenshots/` were taken with headless Chrome at 1800 px wide.
