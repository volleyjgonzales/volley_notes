# Codex review 2 of SW2-1203: assessment (2026-11-23)

Codex reran the full scheduler suite with the recording check at `d4c12e079`, `245dc8666` and `7ef2599b1`:
all green. It confirmed commit 7 on a scratch rotation layout, through `AssignTrays` as well.

| # | Codex says | Verdict | Action |
|---|---|---|---|
| 1 | `RescanFindsSearchBlockers` passes with the old pose-only code; add a regression that fails before commit 7 | **Right.** Searched every edge of every layout with recorded states for a sweep-only blocker, over every footprint pair: none with the empty-tray footprint anywhere; **256 on 275_sunrise_b with loaded footprints** (MIDSIZE and larger): rotating at W2048 sweeps W2055, rotating at W2064 sweeps W2060, while neither end pose collides. So the bug can show in production with loaded trays; no recording reaches it | New initial state `275_sunrise_b/xl_car_at_w2048_midsize_car_at_w2055` and test `BlockersIncludeRotationSweep`: asserts both end poses clear and the sweep colliding, then expects `{tray 2}` from `TraysBlockingPath`. To confirm against the old scan before folding |
| 2 | Repark destinations may sit in the remaining root path's swept edges (blocker moved twice) | Real, inherited constraint gap; changes plans | Follow-up ticket (reserve the root path's edges as well as its poses) |
| 3 | A path with a missing edge silently falls back to pose-only | Agreed | `TraysBlockingPath` now requires an edge between consecutive steps (`.value()`); doc comment states it |
| - | Empty tray already at the requested pose fails "moving in-place" (confirmed through `AssignTrays`) | Real, inherited | Follow-up ticket |
| - | Loaded-tray mask (#1084) still pending | As planned | Port on rebase |
| - | SW2-484: cover both occupancy cases (filled destination, recursive blocker moves) | Agreed | Add to SW2-484's DoD |

Plan for this PR: fold the test, the fixture and the contiguity check into commit 7 (fixup + autosquash),
then Jon force-pushes with lease.

## Done (2026-11-23, on Jon's word)

- Built; `BlockersIncludeRotationSweep` fails with the swept-edge query switched off (`blockers` is `{}`)
  and passes with it; `tray_root_path_tests` 9/9; scheduler 185 tests plain and with the recording check,
  no recording change; advanced 7, planner_core 24; tidy 0.
- Amended into commit 7 (the tip) with a corrected message: `7aee35a37`. Commits 1-6 unchanged. Jon
  force-pushed; origin matches `7aee35a37`.
- PR text: "Follow-up tickets" section with placeholders `SW2-TBD-1` .. `SW2-TBD-7` (plus SW2-484 and
  #1084), and an unchecked Testing box to create and link them before merging.
