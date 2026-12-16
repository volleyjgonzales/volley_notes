# Task: prototype the ordering fix for the two drain requests (and see how far it gets on the fill one)

Context: your earlier analysis in this directory's history (brief and answer are at
`/home/jon-gonzales/repos/volley_notes/tickets/SW2-482_scheduler_core_refactor/arkona_d13_codex/`). The owner
chose to prototype the ordering fix first. I (another agent) build and test in a container you cannot reach;
you write the code, I run it and send you the results.

## What to change
You may edit files in this worktree (branch `test/arkona-lift-chain`, detached). Do not commit, do not touch
anything outside it. Keep the change as small as it can be while being correct.

Goal: a bare AGV trip must not be searched while an AGV that will leave anyway is still parked on its short
route. Today `FindBlockingAgvDeparture` in
`src/planner/scheduler/src/task_planning/agv_assignment/move_ordering.cpp` adds "departure before trip" only
when the trip has NO static path with the other AGVs in place; a long detour counts as feasible, and the
motion planner then exhausts its 5M-expansion budget on it (plans 40 and 145 in
`/home/jon-gonzales/volley/artifacts/sw2_arkona_test/d13_replay/req_drain10/`).

Wanted behaviour: when the path with the other AGVs in place is much more expensive than the path with one
other AGV absent, and that AGV has a later departure from its node in the plan, order the trip after that
departure, provided this creates no cycle. Pick and justify the threshold (a named constant; say why that
value). Use the same cost model the function already uses.

Plan 145 has a second obstacle: the stopgap commit at HEAD (`validation.cpp`, "lift chain") orders
AGV 1's trip [16] BEFORE AGV 5's tray move [8] that vacates node 327, so the departure edge would be a cycle.
Decide how the two orderings should interact (for example: add the departure edges first and let the lift
chain skip an edge that would cycle or contradict them, or chain lifts in an order that respects them) and
implement the smallest version. Say what you chose and why.

Plan 226 (`req_fill05/`): state whether your change affects it and how; do not stretch the change to cover it.

## Constraints
- House style: follow `.clang-tidy` naming; booleans `is_`/`has_`; functions start with a verb; no bool
  function arguments (use a small input struct); `std::format` for whole strings; `.value()` not `*opt`;
  comments only where the code cannot say it, one short line, no ticket or review history.
- Existing unit tests live in `src/planner/scheduler/test/src/stages/agv_assignment_tests.cpp` and
  `sanity_check_tests.cpp`. Add one focused test per new behaviour if it fits the existing fixtures; say so
  if it does not.
- Recorded scenario outputs (`src/planner/scheduler/test/**/recordings/*.yaml`) may change, as long as each
  scenario still plans with about the same number of moves or total duration. Keep the change from firing
  where the detour is only slightly longer.

## Deliver
1. The edits in the worktree (uncommitted).
2. A report under 500 words: what you changed (file:line), the threshold and why, how the lift chain
   interacts, what you expect for plans 40, 145 and 226, what could regress, and the exact checks you want me
   to run (I can run: build, scheduler unit tests with and without the recordings check, replays of any of the
   recorded requests with the scheduler log, and add temporary log lines you ask for).
