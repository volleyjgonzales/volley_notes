# Greptile review 2 of PR #1099: assessment (2026-11-24)

Greptile reviewed `f042cf756` (check passed 23:03 UTC; summary "Reviews (2)", confidence 4/5). It acknowledged reply 3
(eviction test) and left threads 1 and 2 unanswered. Three new P2 findings, checked against the code. Nothing posted.

| # | Greptile says | Verdict | Recommendation |
|---|---|---|---|
| A | `headings.cpp:64` "Bay headings can change": `IsParkingNode` reads only the layout, while the old `IsParkingWithoutBayOrCharger` also rejected a node where the garage state lists a bay or VECS; `ValidateBaseState` does not check that the two agree | **True, but only for a malformed request; deliberate.** Bays and VECS are their own node types; no layout in site_config has a bay or VECS record on a parking node (checked for the API cleanup, item 4); commit 1's message records the change. `ValidateBaseState` checks payload sizes and AGV/tray poses only | Reply, no code change in this PR. If the mismatch is worth guarding, the place is `ValidateBaseState` (reject a bay or VECS whose id is not a bay or VECS node), as a follow-up ticket: it rejects requests main accepted, so it is a behaviour change outside this PR |
| B | `root_path.hpp:37` "API comments lack brief tags": Greptile's custom rule keeps `@brief` when a doc adds detail beyond the name; asks for it on `PlanRootMove`, `ChooseTrayParkingPlan`, `CollectTraysHeldInBays` | **Style call; the repo does not follow the rule.** The scheduler's headers have 26 `///` docs and none uses `@brief`; one `@brief` exists in motion_planner/common_ros. `review_rules.md` section 2 (from PR #1007): `///` used the same way throughout a file, `@brief` omitted when the name says it. Adding it to three lines would mix styles in the module | Recommended: reply declining with the repo's convention, which also teaches Greptile's memory. Alternative: add `@brief` to the three one-line docs (cheap, commit 1 / 4 / 5) |
| C | `job_expansion.cpp:842` (outside the diff): both VECS failure texts still name `ResolveBlockingTrays` | **Right.** Kept earlier for neutrality, but neither text is in any recording (checked), so changing them leaves every recording identical. `clear_waypoints_job_tests.cpp:27` has the same stale name in a comment | Fix in commit 3, where the call became `FindTrayParkingPlan`: "No parking destination found at a VECS for t{}: {}" (with the search's reason) and "The parking destination {} for t{} is not a VECS"; the test comment says `FindTrayParkingPlan`. Add to the PR body's "Text that changes" |

## Draft replies (for Jon; not posted)

- A: "Intended: bays and VECS are their own node types, and no layout has a bay or VECS record on a parking node,
  so only a malformed request could differ. The right guard for that is `ValidateBaseState`; tracked as a
  follow-up rather than changed here, since it would reject requests main accepts."
- B: "This package's headers use one-line `///` docs without `@brief` throughout (none of the 26 use it), so
  these follow the file's existing style."
- C (if fixed): "Updated both texts to name the parking search and the VECS mismatch, and the stale test comment."

## Revision 2 (same day): Codex's check

Codex: fix A before merging (it is the one finding that can change a plan), fix C as diagnostics, and add the
`@brief` tags. Earlier threads verified resolved at `f042cf756`; CI was still running.

Reconsidered A: this PR's claim is that it does not change what tray assignment decides, and dropping the
working-state check does change it for a request whose bay or VECS records disagree with the layout. Restoring
the guard keeps the PR behaviour-neutral without relying on site_config staying consistent. B: both reviewers
read the team's Greptile rule the same way; the tag goes where the doc adds detail beyond the name.

### Plan (supersedes the table above)

| # | Change | Commit |
|---|---|---|
| A | `ResolveTrayParkingPose(services, state, tray, dest)` (4 arguments): heading and payload come from the tray and state, and the pose is kept unchanged when the state lists a bay or VECS at the destination node, as `IsParkingWithoutBayOrCharger` did. Callers `ExpandReparkTrayJob` and `ChooseTrayParkingPlan` pass the working state and tray they already hold. Tests in `tray_headings_tests`: a bay record and a VECS record on the seeded parking node each keep a heading the helper would otherwise change | 1 (helper, repark caller, tests); 5 (`ChooseTrayParkingPlan` caller) |
| B | `/// @brief` on `PlanRootMove` ("the heading reverses only when the requested pose is missing from the graph"), `ChooseTrayParkingPlan`, `CollectTraysHeldInBays` | 5, 5, 1 |
| C | `ExpandChargePayloadJob`: "No parking destination found at a VECS for t{}: {}" with `parking_plan_or.error()`, and "The parking destination {} for t{} is not a VECS" with the chosen pose; `clear_waypoints_job_tests.cpp` comment names `FindTrayParkingPlan`. Texts in no recording | 3 |

Replies after the push: A "Restored: the helper keeps the pose when the state lists a bay or VECS there, with a
test for each"; B "Added"; C "Updated both texts: the search's reason in the first, the chosen pose in the second".

## Revision 3 (same day): Codex reproduced A

Codex: with a bay or a VECS record at parking node 2066 (both requests pass `ValidateBaseState`), the helper turns
the requested heading from -90 to 90 at `f042cf756`; the PR base keeps -90. Both scratch regression tests fail at
the heading assertion on `f042cf756`. 29 targeted tests pass with the recording check. Corrections:

- A: in commit 1 the helper has two callers, `ExpandReparkTrayJob` and `AssignDestinationAndUnblockingMoves`
  (`tray_assignment.cpp`, checked at `81bc2f4eb`); both take the new signature there, and the second call carries
  through commits 2-4 until it moves into `ChooseTrayParkingPlan` in commit 5.
- C texts: "Failed to find a parking destination for charging t{}: {}" and "Parking destination {} for t{} has no
  VECS in the garage state" (the second branch checks the state record, so "is not a VECS" overstates it).
- C also names `ResolveBlockingTrays` in `src/system_tests/tests/system_clean_garage_unstashes_waypoint.py`
  (docstring, SW2-378 regression test). Outside `src/planner`, which Jon asked this PR to stay within: ask.
- B: placement 5, 5, 1 confirmed; Codex notes the scheduler has no established `@brief` use, so it is a selective
  style cleanup, not a package-wide rule.

## Done (2026-11-24, on Jon's word: "Apply, skip docstring"; "rename to message, then fold"; "force push ... and post")

A: `ResolveTrayParkingPose(services, state, tray, dest)` keeps the pose when the state lists a bay or VECS at the
node; callers `ExpandReparkTrayJob` and `AssignDestinationAndUnblockingMoves` (commits 1-4) / `ChooseTrayParkingPlan`
(commit 5); tests `BayRecordKeepsRequestedHeading`, `VecsRecordKeepsRequestedHeading` fail with the guard forced
off. B: `@brief` on the three. C: "Failed to find a parking destination for charging t{}: {}" and "Parking
destination {} for t{} has no VECS in the garage state"; test comment fixed; system-test docstring left (outside
src/planner, Jon's call). `ClearingFailure::summary` renamed `message` (repo convention: every error struct uses
`message`). Folded on `238804cc2`: `17b6fb01b`, `97e5df1a6`, `22a590ad7`, `3ee0b1766`, `c947826c7`, `c1b08e2cc`;
scheduler 172, 177, 186, 191, 203, 205 and advanced 7 with the recording check on each, no recording change;
planner_core 24, tidy 0; tip equals the tested tree. Force-pushed with lease on Jon's word (`f042cf756` →
`c1b08e2cc`); temp branch deleted. Replies posted on Jon's word: `4688209229` (A), `4688209693` (B), PR comment
`7147880502` (C).
