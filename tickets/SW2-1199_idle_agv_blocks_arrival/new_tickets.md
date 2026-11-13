# Follow-up tickets (drafts, not created)

Suggested parent and label as for SW2-1215: parent SW2-1067, label Scheduler_and_Dispatcher. Each "relates to"
SW2-1199.

## 1. Dispatcher: space out requeue retries of a failed retrieve (Task)

**Issue.** A retrieve that fails to plan is requeued at once. Its 10 requeues (`kMaxRequeueRetries`,
`src/central/src/dispatch.cpp`) are used up in about half a second, then the job is dropped and the patron has to
ask again. On Nov 10 (Pecos Showcase nightly) this took 0.46 s.

**Proposal.** Do not offer a requeued job to the planner again until a short delay has passed (about 1 s), or
replace the count with a time budget. Decide which with the team.

**Limits.** It helps only when the blocker clears by itself. It does not help SW2-1215's lone-retrieve rejection
or SW2-1210, where the same failure repeats until something else changes.

Also relates to SW2-1210 and SW2-1215.

## 2. Scheduler: plan a move for an idle AGV that blocks another AGV's arrival (Bug)

**Issue.** When an AGV with no planned move stands on a node another AGV has to reach, AGV assignment fails the
plan: "aN cannot arrive at node M: aK is idle there with no scheduled departure"
(`Scheduler::OrderArrivalAfterPriorOccupant`). SW2-1199's fix covers the case where the idle AGV stands under
the tray being moved. Any other idle AGV in the way still fails the plan. The fill phase of the Showcase nightly
hits this 9 to 20 times a night and recovers only because the dispatcher retries with a smaller request.

**Proposal.** Plan an AGV move for the occupant (to a free node or a charger) and order the arrival after it.
#1036's eviction-to-charger planning is the starting point.

Shares its core with SW2-1210 (there the AGV is also behind a closed ODP).

## 3. Scheduler: AGV matching returns any matching under the bottleneck, not the cheapest (Task, tech debt)

**Issue.** `BottleneckAssignment` (`task_planner/assignment.hpp`) minimises only the largest cost and returns any
matching under that threshold. SW2-1199 works around one consequence. The function also carries a comment about
a suspected bug in its search, prints to `std::cout`, hard-codes the default hash (three `std::hash`
specialisations exist only for that) and has few unit tests.

**Proposal.** Break ties by total cost, take a hasher parameter, add unit tests. With that, SW2-1199's
pre-assignment becomes mostly redundant and can be reviewed for removal.

Candidate for the SW2-482 refactor epic.

## 4. Large retrieve requests fail "Cannot find path" for a tray destination: check against SW2-1215 first

Not a new ticket yet. Two requests from the Nov 10 Showcase drain (17 and 21 queued retrieves plus rebalance)
fail "Pre-motion planning sanity check failed: Invalid destination for TRAY_MOVE ... Cannot find path", with or
without SW2-1199's fix. The SW2-1215 analysis names the same class (a tray destination chosen in tray assignment)
and plans a waypoint-stash fallback. Add the two scenarios (`repro/scenarios/` in the SW2-1199 notes) to
SW2-1215's follow-up; open a ticket only if that fallback does not cover them.
