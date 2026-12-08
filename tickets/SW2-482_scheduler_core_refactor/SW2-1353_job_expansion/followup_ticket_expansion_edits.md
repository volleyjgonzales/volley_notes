# Draft Jira ticket (not created): return job expansion's edits instead of writing the plan

Drafted 2026-12-04 from Jon's question on SW2-1353, Codex's review and an independent Opus sizing
(`plan.md` sections 15-16 and the entries after them). Task under epic SW2-482, label
`Scheduler_and_Dispatcher`. Suggested links: relates to SW2-1353, SW2-484.

**Summary:** Spike: job expansion returns its edits to the plan instead of writing a context

## Objective

After SW2-1353, `ExpandJob` reads the current plan and returns a draft copy that `Plan()` adopts on success.
Inside the module the per-job-type functions still write a `PlanContext` and return `Expected<void, JobFailure>`.
Find out whether they can take a `const` plan and return the events, dependencies and index updates they
propose, with one function applying them, and whether that makes composite jobs easier to follow or measurably
cuts planning work. This is a spike: the outcome is a recommendation with code for three job types, not the full
conversion.

## Scope

- An edits type and one `Apply` for AGV move (one event), insert (a later step reads a pending bay transition
  and its tray departure joins the bay's chain) and a rebalance with parallel bay fill (best effort, resolves
  tentative tray moves). In that order.
- The edits are an ordered log of the primitive writes (`AddEvent`, `AddDependency`, last event of an entity,
  the parallel-fill flag), since a tentative tray move gets its entity only after it is added.
- A read view of "plan plus pending edits" for: state after the planned events, last event of an entity, this
  job's leaf events, `FindBayDeparture`, and the order of pending events.
- A decision, with a test, on a bay that fails inside a successful rebalance: keep that bay's staged edits (as
  today, so failures return edits too) or drop them (changes recorded plans).
- A measurement on a multi-job request: context copies and DAG replays before and after.

## Known facts to build on (checked in the code on 2026-12-04)

- 29 write sites and 13 replays of the whole DAG in `job_expansion.cpp`; 9 of 11 job types read their own
  pending writes, nested up to three levels (rebalance → ready for insert → charge payload → repark).
- Every dependency expansion adds has an event of the current job as its child, and no event of an earlier job
  is changed. With the topological sort's (job index, vertex) priority, the order is the old order followed by
  the current job's events, so the state after the earlier jobs can be replayed once per job.
- The one place an edge between two events of the same job can point backwards is the bay-fill assignment
  chaining a deferred fill move after a later tray move.

## Definition of Done

- The three job types expand through returned edits on a branch, with the recorded scenarios identical
  (`SCHEDULER_CHECK_RECORDINGS=1`).
- A short write-up: the edits type and view that were needed, the size of converting the remaining job types,
  the measurement, and a recommendation to convert, to convert in part, or to stop.

## Out of scope

- Converting every job type. Changing what any job expands to.
- Tray assignment (SW2-484) and AGV assignment (SW2-1205).

## Smaller step that could be taken on its own

Replay the state after the earlier jobs once per job and reuse it in the sub-expansions, and assert the
"child is an event of the current job" rule in the writers in debug builds. About 50 lines, no recording change.
