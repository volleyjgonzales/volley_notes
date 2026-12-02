# Greptile review 3 of PR #1099: assessment (2026-11-24)

Greptile reviewed `c1b08e2cc`: confidence **5/5** ("Reviews (3)"); the heading, `@brief` and VECS findings are
addressed. One new P2, thread `4688282980` on `tray_root_path_tests.cpp:191`: "Test skips path clearing".
Latest scheduler and tray-move CI checks passed (run 45513465396). Nothing posted.

## The finding

`BlockersIncludeRotationSweep` checks `TraysBlockingPath` alone. Commit 6 changes two call sites inside
`PlanRootPathClearing` that no test covers with a sweep-only blocker:

1. the rescan after each round (`blocking_trays = TraysBlockingPath(..., remaining path)`), which replaces the
   list, so a pose-only rescan drops a sweep-only blocker the search had listed;
2. the advance check (`TraysBlockingPath(..., std::span(root_tray_it, 2))`), where a pose-only check lets the
   root tray step into a turn whose sweep is blocked.

**Verdict: right** (Codex agrees). Codex tried the existing `xl_car_at_w2048_midsize_car_at_w2055` state through
clearing: it fails with "no open space for t2" both with the current and the old check, so it cannot tell them
apart. No recorded scenario reaches either case (established for commit 6).

## Plan

1. **Find a state** with a scratch probe (scratchpad, not committed) on 275_sunrise_b, built on the
   rotation-sweep state (XL t1 at W2048 sweeps midsize t2 at W2055; W2064 sweeps W2060 is the other known pair):
   - case 1 (rescan): a root move for t1 whose path meets a pose blocker first and the sweep-only blocker t2 later,
     with room for both blockers; with the pose-only rescan the clearing returns rounds that leave t2 in the sweep;
   - case 2 (advance), if case 1 is not found: the first blocker has no room off the path and the root tray's
     next step is the turn that sweeps t2.
   The probe places one or two extra trays on candidate nodes and checks each candidate with the module
   functions, both ways (sweep-aware and pose-only, the latter as a local copy of the old scan in the probe).
2. **Save it** as `initial_states/275_sunrise_b/<what stands where>.yaml`, named for its contents, not the test.
3. **Test** `TrayRootPath.ClearingMovesSweepBlocker` (or `...KeepsRootBeforeSweptTurn` for case 2): plan with
   `PlanRootMove` and `PlanRootPathClearing`, replay the rounds with `ApplyTrayMove`, and assert t2 is moved
   before the root tray turns and that `TraysBlockingPath` on the remaining path is empty. Show it fails with the
   pose-only scan (force the old scan locally, as for the guard), then restore.
4. **Fold into commit 6** (the fix's commit; the test is its missing coverage), rerun every commit's checks
   (only commit 6 changes), push on Jon's word, reply on the thread.

Risk: no such state may exist on 275_sunrise_b with room for both blockers. Fallbacks, in order: the other sweep
pair (W2064/W2060); `tiny_lot` if it has a rotation with a sweep-only overlap; otherwise reply that no layout
state reaches it and that the two call sites are each one line passing the same span to `TraysBlockingPath`
(covered by `BlockersIncludeRotationSweep`), and track a clearing-level test in SW2-1355.

## Draft reply (after the test lands; not posted)

"Added `TrayRootPath.<name>` on a new 275_sunrise_b state where the root tray's turn sweeps a tray its end poses
miss: clearing moves that tray before the root tray turns, and the test fails with the pose-only scan."

## Probe result (2026-11-24, scratch test, reverted; tree clean)

- 275_sunrise_b, every payload size pair (collision ids 8-11 loaded; the empty tray has none): sweep-only overlaps
  exist only where a turn at W2048 sweeps W2055 and a turn at W2064 sweeps W2060, 32 turn/pose pairs per size pair
  (8 size pairs, 256 total, matching Codex's earlier count). W2055 and W2060 are dead-end waypoints (one neighbour
  each). A loaded tray there reaches none of the 190 stall poses, even with the root tray free to move
  (`movable=0` for all 8 size pairs); an empty tray can leave, but an empty tray is never swept-only.
- 175_e82nd, 38_gramercy, 5675_pecos_all/_combined/_showcase: no sweep-only overlap (XL/midsize pair checked here;
  every footprint pair in Codex's review-2 search). tiny_lot: covered by Codex's search (none).
- So no layout state has a sweep-only blocker that clearing can move: clearing fails ("no open space for t2")
  with either scan, and a clearing-level test cannot tell the two apart. Covering it needs a synthetic layout,
  which the test conventions avoid.

Recommendation: no test; reply with this evidence, and add "a clearing-level test with a movable sweep-only
blocker (needs a layout where one exists)" to SW2-1355's Tests section, which already owns the root-path fallback.

Draft reply: "Agreed it's untested at the clearing level, but no layout can reach it today: on every layout with
recorded states, a turn's sweep hits a tray its end poses miss only at W2048/W2055 and W2064/W2060 on
275_sunrise_b, and a loaded tray at W2055 or W2060 can reach no stall, so clearing fails the same way with either
scan. The fix is covered by `BlockersIncludeRotationSweep` at the scan, the one function both call sites use; a
clearing-level test is added to SW2-1355, which owns the root-path fallback."
- Reply posted on Jon's word (thread 4688282980 → reply id in the conversation); SW2-1355 Tests section gains the clearing-level test (read back), 2026-11-24.
