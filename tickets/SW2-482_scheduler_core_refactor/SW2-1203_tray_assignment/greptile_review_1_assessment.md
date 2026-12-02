# Greptile review 1 of PR #1099: assessment (2026-11-24)

Greptile reviewed `55dc2deb0` (the scheduler tree is identical at the current head `e9b580dcb`): confidence 4/5,
three P2 comments, no replies posted. Each was checked against the code.

| # | Greptile says | Verdict | Recommendation |
|---|---|---|---|
| 1 | The moved `TODO(any)` in `root_path.cpp:169` and `blocking_trays.cpp:244` lack ticket keys | **Right by the house rule** (Greptile's custom context; `review_rules.md` section 2). Both moved unchanged from main, where `TODO(any)` is common (31 uses); the one keyed precedent is `TODO(SW2-306)` | Key both: `blocking_trays.cpp` "apply the preferred retrieval heading to this destination" is SW2-1354 (heading and stash rules for blockers) → `TODO(SW2-1354)`. `root_path.cpp` "park only past this blocker, keep advancing" is a backtracking limit → `TODO(SW2-1355)`, with one line added to SW2-1355's description (Jon edits Jira), or a new ticket if you prefer it separate. Folds into commit 3 and commit 5 |
| 2 | Clearing hides the final error: `PlanRootPathClearing` drops `FindTrayParkingPlan`'s reason | **Right, and this PR caused it.** On main `ResolveBlockingTrays` logged every failure (`LOG_ERROR`), including the arrangement cycle; this PR removed that logging, so `RetrieveJob.ReturnsWhenBlockingTraysCycle` now fails with no trace of the cycle anywhere | Keep the last reason in `resolve_blocking_tray` and end the final error with it: "Failed to find open space for blocking tray t11: Blocking trays of t11 cycle: ...". That text is in the recording `plan/retrieve_job/ReturnsWhenBlockingTraysCycle.yaml` (response message and three job notes), so it is a reviewed re-record of one file, text only, listed in the PR's "Text that changes". Alternative without a recording change: none clean (the module has no logger here; a logger parameter undoes the parameter cleanup). Folds into commit 5 |
| 3 | Eviction test skips AGV routes: `CheckPlanExecutes` replays AGV moves as state changes, and the test's charger callback offers unreachable chargers | **True as stated, by design.** The module's contract leaves charger reachability to the callback (production's `FindUnoccupiedChargersByTravelTime` ranks by travel time over the AGV's routes); the helper's doc line already says it does not check AGV routes (Codex asked for that wording) | No code change. Reply with the contract. Optional, cheap: have `MakeFreeChargersFn` keep only chargers with a path for the AGV (`FindPosePath` with the AGV's mask), so the fake honours the same contract as production |

## Draft replies (for Jon to post; not posted)

1. "Keyed: SW2-1354 for the blocker heading, SW2-1355 for the root-path fallback (added to its description)."
2. "Fixed: the final error now ends with the last parking-search reason (for example the arrangement cycle).
   On main that reason was logged; the module no longer logs. One recording's message changes, text only."
3. "Intended: reachability is the charger callback's contract (production ranks chargers by AGV travel time),
   and the helper's comment says it replays AGV moves as state changes only. [If taken: the test's callback now
   offers only reachable chargers.]"

## Revision 2 (same day): Codex's check

Codex confirmed `e9b580dcb`'s `src/planner` equals `55dc2deb0` and traced the cycle scenario with the recording
check on: the final retry's reason is "Blocking trays of t11 cycle: moving t10 to 3@180 repeats an earlier
arrangement", and clearing discards it. In a scratch probe both chargers the eviction fixture offers (10, 16) were
reachable with the trial-state AGV mask; the test picks 10 and still passes with unreachable chargers filtered.

### Plan (supersedes the table above where they differ)

| # | Change | Commit |
|---|---|---|
| 1a | `blocking_trays.cpp`: `// TODO(SW2-1354): Apply the retrieval-heading policy during the destination search, not after it.` (changing the heading after the search can invalidate the route) | 3 |
| 1b | `root_path.cpp`: `// TODO(SW2-1355): Keep advancing while the next step is clear, and allow parking only past this blocker.`; SW2-1355's scope gains both parts of the root-path fallback (Jon edits Jira; text below) | 5 |
| 2 | Recommended: **structured error, recordings unchanged.** `resolve_blocking_tray` returns `stdx::Expected<GaragePose>`; `PlanRootPathClearing` returns `stdx::Expected<RootPathClearing, ClearingFailure>` with `ClearingFailure { std::string summary; std::string cause; }`; `AssignTrays` logs `"{}: {}"` once with its logger and returns the summary, so the response and job notes keep today's text and the cycle is logged as on main. Alternative: append the cause to the error text and re-record `ReturnsWhenBlockingTraysCycle.yaml` (response message and three notes) | 5 |
| 3 | No behaviour change. `FreeChargersCallback`'s doc line states the contract: `/// Reachable, eligible chargers for the query's AGV, nearest by travel time first.` Optional test-only: `MovesAgvOffStall` asserts the chosen charger is reachable for the AGV in the trial state | 4 |

SW2-1355 scope addition (draft for Jon): "Also the root-path fallback in `root_path.cpp` (`PlanRootPathClearing`):
it advances the root tray at most one step, and once that fails lets a blocker park anywhere on the root path.
Keep advancing while the next step is clear, and allow parking only on the part of the path past the blocker."

### Draft replies (future tense until the changes land; not posted)

1. "Will key both: SW2-1354 for the blocker heading, applied during the destination search; SW2-1355 for the
   root-path fallback, whose scope will name both parts."
2. "Will keep it: clearing will return the last parking-search reason (here the arrangement cycle) with its
   summary, and AssignTrays will log it once, as main did; the plan response text stays as it is."
3. "The fixture's chargers (10 and 16) are both reachable from the trial state, and the test passes with
   unreachable ones filtered out. Reachability is the callback's contract (production ranks by AGV travel time);
   its declaration will say so."

## Done (2026-11-24, on Jon's word: "Yes, with assertion")

Applied 1a, 1b, 2 (structured `ClearingFailure`, logged once in `AssignTrays`; recordings unchanged) and 3 with the
route assertion in `MovesAgvOffStall`. The cycle scenario now logs "Failed to find open space for blocking tray
t11: Blocking trays of t11 cycle: moving t10 to 3@180 repeats an earlier arrangement". Folded on local
`jmg/SW2-1203/six-commits` onto `099a9a67b`: `d801acac8`, `02aefd01e`, `020722e66`, `69134735e`, `8329458f3`,
`879b20616`. Each built with 0 warnings and passed scheduler (170, 175, 184, 189, 201, 203) and advanced (7) with the
recording check, no recording change; planner_core 24 and tidy 0 at the tip; tip tree equals the tested `W5`. Commit
5's message gains one sentence on the logged cause. Pushed by Jon 2026-11-24: origin at `879b20616`. Still Jon's: SW2-1355
scope edit in Jira, the three replies (past-tense versions drafted in the conversation).
- Jon rebased onto main `238804cc2` (head `f042cf756`, `src/planner` identical to `879b20616`). Temp branch
  `jmg/SW2-1203/six-commits` deleted on his word. The three past-tense replies posted on his word 2026-11-24 as
  thread replies (`4687686493`, `4687686751`, `4687687054`); reply 1 makes no claim about SW2-1355's Jira scope,
  which is still Jon's edit.
- SW2-1355 description updated 2026-11-24 on Jon's word: Issue gains the root-path fallback paragraph (advance at most one step, then park anywhere on the root path; should keep advancing while clear and park only past the blocker), Proposed fix and Scope add `root_path.cpp`. Read back.
