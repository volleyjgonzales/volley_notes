Title: [SW2-1310] Try another open space when a destination's blocking trays cannot move

# What

When the scheduler parks a tray with no given destination, the open-space search picks the cheapest space
and plans moves for the trays standing in the way. If none of those trays could be moved out of the way,
or moving them repeated an earlier arrangement, `ResolveBlockingTrays` returned no destination, although
other free spaces fitted the tray.

With this PR it excludes that space and searches again from the original state, with a budget of 100
destination-search attempts shared by the resolution and its recursive blocker resolutions. After
rejecting a destination, that resolution no longer permits its tray to be left temporarily on a waypoint
instead of a parking space.

### Scope

Scheduler: `ResolveBlockingTrays` and `FindDestinationForRootTray` in `tray_assignment.cpp`. Each
resolution keeps its own rejected destinations; these are not passed down as additional exclusions for
blocking trays. The budget bounds calls to the destination finder, not individual graph expansions.

Limitations: running out of the search budget is not distinguished from finding no space in the failure
text. A space given up because of how an earlier blocker was resolved stays excluded for that resolution.

# Why

In the Arkona fill at bay readiness ratio 0.5 (draft 203_arkona_court layout) the fill stopped at 89 of
123 inserts: "Failed to find open space for t311" with 7 free stalls that fit it. The cheapest one was
blocked by a tray whose own way out was blocked.

Disabling waypoint storage after a rejected destination preserves the existing rejection of a retrieve
that would strand its tray in an aisle. It is not a general ban on waypoint storage: recursive blocker
resolutions retain their existing rules.

# Testing

- [x] scheduler builds with 0 warnings; `prek` and `clang-tidy` pass
- [x] `SCHEDULER_CHECK_RECORDINGS=1`: 147 scheduler tests pass, no recorded plan changes. With the
  fallback alone, `RetrieveJob.RejectsRetrieveThatStrandsItsTray` turned into a stash on a waypoint; not
  stashing after a fallback keeps it rejected.
- [x] Arkona plan requests replayed on the scheduler alone (local replay): of 179 requests from the m10
  run, 173 are unchanged, three previously failing requests now plan (including t311’s), and three get
  through tray assignment but still fail pre-motion validation.
- [x] Arkona simulations (local): two local runs include this change, on different stacks. The fill at bay readiness ratio 0.5 (m12) completed 123/123 inserts on a seven-commit stack: #1084, SW2-1288, SW2-1290, SW2-1309, SW2-1310 and two test-only commits (a dispatch retry of failed rebalances, and a malloc setting since removed). The fill at ratio 1.0 (m16) completed 123/123 on the full stack, which adds SW2-1311, SW2-1312 and [SW2-1313](https://volleyautomation.atlassian.net/browse/SW2-1313). The 0.5 fill has not been rerun on the full stack. These runs do not isolate this change. In the 1.0 fill the fallback was used 35 times and found another space 12 times; in the 0.5 fill it was used 3 times and each ended without a space, so that run did not exercise a successful fallback.
- No scenario test for the success case: no checked-in layout reproduces it (175_e82nd, tiny_lot and
  5675_pecos_combined were swept with and without the change, no outcome differed). A small synthetic
  layout could cover it later: the first space fails and the second succeeds; every space fails; the
  state is restored after a failed attempt.

Refs: SW2-1310
