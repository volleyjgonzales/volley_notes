# Stage 2 hand-off: 08 Dispatch

Done 2026-11-24 against `main` at `0c91dfda0` (export in the session scratchpad). `npm run verify -- dispatch`
and `npm run verify` (all tabs) pass; `docs_plan/tools/check_definitions.py` reports 0 problems.

## Summary of changes

- **Words:** 1,711 before (outline, placeholders included) → 5,700 after (comments excluded). About 15% over the
  5k target; every section is mechanism the scheduler engineer needs.
- **Kept ids, rewritten sections:** `ds-the-central-package-at-a-glance` (component table now includes the JSON
  conversion and `central_api`; new subsections on the classes inside the dispatcher and on the scheduler's callbacks
  into central), `ds-jobs-in-dispatch` (sources table, registration rules, what the response does to a job,
  completion), `ds-what-goes-into-a-planrequest` (when Dispatch plans, field table with what `Scheduler::Plan` does
  with each field, request strategy, latest and future state, battery rules), `ds-what-dispatch-does-with-the-response`
  (all 14 checks in code order with location and reason, check 10 history), `ds-executing-the-schedule` (node to
  command, motion batches, event matching table, failures and stops), `ds-interface-notes` (the contract: what the
  scheduler may assume, what Dispatch assumes and whether it checks, scheduler changes and their effect, known gaps).
- **New sections:** `ds-dispatcher-status`, `ds-vrcs-in-dispatch`, `ds-what-to-remember`, `ds-where-the-tests-are`,
  plus h3s `ds-inside-the-dispatcher`, `ds-the-scheduler-calls-back`, `ds-where-jobs-come-from`,
  `ds-what-the-response-does-to-a-job`, `ds-when-dispatch-plans`, `ds-the-request-field-by-field`,
  `ds-latest-and-future-state`, `ds-battery-rules`, `ds-from-node-to-command`, `ds-how-events-complete-actions`,
  `ds-failures-and-stops`, `ds-what-the-scheduler-may-assume`, `ds-what-dispatch-assumes`, `ds-changes-that-matter`,
  `ds-known-gaps`.
- **Removed:** "To expand" (`ds-to-expand`), the old preamble that pointed at the Background tab and the proposal.
- Shared data: `glossary.yaml` gained `ExecutionState` (with `decl`), `command send horizon`, `motion batch`, all
  targeting this tab. `definitions.yaml` gained a `central` block: `ExecutionState`, `ExecutionGarageState`,
  `Schedule` (`only_prefix: "ds-"`, since "Schedule" is a common word elsewhere), `LastPlanCallData`,
  `PlanRequestStrategy`.

## Facts corrected

| Old claim | What the code says | Where |
|---|---|---|
| "AGV command source and destination fields are rewritten from Dispatch's future state" | No longer: since `a33903b3e` (PR #1094) the commands are kept as sent and the plan is rejected when `src.pose`/`src.lift` differ from the AGV in the future state | `CreateExecutionStatePtr` (`execution_state.cpp`) |
| Five response checks | Eight in `PlanClientCallback` (adds unknown job ids, `17d6d0f27`) plus per-node checks in `CreateExecutionStatePtr` and `Schedule::Append`, plus the `node_indices` range check | `dispatch.cpp`, `execution_state.cpp`, `schedule.cpp` |
| Stop conditions: stale reports, fault, inconsistency | Adds a VRC report older than 10 s (`117b68828`); a stale VECS is computed but not a stop condition | `Dispatch::MainTimerCallback` |
| Start conditions (implicit) | STARTING also waits for every VRC to report within 10 s and be IDLE | `Dispatch::ActOnStarting` |
| `PlanRequest` fields: five | Also `unassignable_agvs`, `unevictable_agvs` (`7f4842b23`) | `GetPlannerServiceRequest`, `PlanRequest.msg` |
| ERROR on a non-retrieve: completed | INSERT is requeued too while an AGV is unassignable; requeue not counted while every AGV is unassignable | `PlanClientCallback` |
| "Consecutive AGV moves are chained into one command list" | Motion batches from `CoalesceMotionBatches`; the whole batch is sent once its first node passes the checks; the VRC gate check runs on every node of it, the occupancy check on the first only | `execution_state.cpp`, `send_ready_agv_adaptor.cpp` |
| "CHUGG" in figure 124 | "plan motions" | `fig_dispatch.py` |
| Future state for VRC moves (implicit) | `CarryVrcRiders` now moves AGVs and trays on the carriage to the new floor's node (`78f88f00c`) | `ExecutionGarageState::Apply` |
| VRC completion (implicit) | Tracker emits `VrcStateChanged` for every state and gate change (`a9822f808`); CLOSING/MOVING/OPENING are progress, ERROR diverges; latest state applies the event to keep gates | `garage_tracker.cpp`, `execution_state.cpp`, `execution_state_util.cpp` |

## Not verified

- Behaviour read from the code but not observed in a run (stated as such in the tab):
  - divergence of Dispatch's own garage state while jobs are active completes the active jobs as SUCCESS
    (`DiscreteGarageEventCallback` resets `exec_state_`; the stop check only tests a diverged execution state;
    `CompleteJobs` treats missing nodes as completed). The author's notes call this R3.
  - a disabledness change while RUNNING (for example from `agv_monitor_node`) reaches `UpdateInternal` as an unexpected
    event type and stops Dispatch.
  - a lost plan response blocks planning until restart: nothing but `PlanClientCallback` clears `plan_call_data_`.
    What the 5 s `lifespan` QoS on the plan client does to a late service response was not checked.
  - the scheduler's `transition_bay_to_insert` callback (`reset_bay_state_request_fn_`) is refused by
    `CanAcceptManualJob` in AUTO mode.
- The scheduler never sets `needs_bay_in_retrieve` (grep over `src/` on `main`); kept as fact.
- `central_api` was read only far enough to see that it confirms inserts through the bay, calls `retrieve`, and reads
  the dispatcher's report (`parking_controller.py`, `parking_gateways.py`). The tab says no more than that.
- The figure-123 claim that `central_api` is a job source is at the same level.

## Removed or replaced ids

- `ds-to-expand`: removed; nothing linked to it.
- All five ids linked from other tabs or data are kept: `ds-the-central-package-at-a-glance` (glossary),
  `ds-what-goes-into-a-planrequest` (04, 10), `ds-jobs-in-dispatch` (10), `ds-what-dispatch-does-with-the-response`
  (07), `ds-interface-notes` (12). Their section numbers changed (now 1, 4, 3, 5, 8); the refs are recomputed, but the
  inbound sentences should be checked: 04 line ~102 says "the Dispatch tab gives the wider context" (fine);
  07 says Dispatch "rebuilds its schedule from the response alone" (still true); 10 says Dispatch "may also queue a
  clean and a rebalance job of its own" in automatic mode (true); 12 says Dispatch "plans only when the fleet is idle"
  (more precisely: only when no job is active).

## Requests for other tabs

- **04 Plan call:** the `PlanRequest` field reference should list `unassignable_agvs` and `unevictable_agvs`
  (added by `7f4842b23`), and say that `planned_jobs` and `active_jobs` are not read by `Scheduler::Plan`. The
  response section can link `ds-what-dispatch-does-with-the-response` for what the client checks, and
  `ds-what-dispatch-assumes` for the contract.
- **07 Action graph:** the "what goes over the wire" section can link `ds-from-node-to-command` (motion batches;
  `Schedule::Append` overwrites command ids with the node guid; each machine's commands must chain through parent
  edges) and `ds-vrcs-in-dispatch` (gate check; AGV moves onto a VRC should depend on the VRC move).
- **05 Task planning / 01 Overview:** the scheduler calls back `/central/clean_garage` (failed INSERT expansion),
  `/central/rebalance_garage` (bay readiness ratio change) and `/central/transition_bay_to_insert` (after
  `ExpandInsertJob`); `ds-the-scheduler-calls-back` describes how Dispatch receives them. The last one is refused in
  AUTO mode.
- **09 Build, test and debug:** the debugging section can mention the dispatcher's `stop_auto_planner`,
  `start_auto_planner`, `trigger_plan_call` and `debug/printdags` services, and that a rejected plan is logged as a
  warning by `RejectPlanResponse` (the replanning loop of a rejected plan looks like a hang).
- **11 Refactor:** "invariants a refactor must keep" can cite `ds-what-dispatch-assumes` (topological order, chained
  same-machine commands, AGV source equals previous destination, `node_indices` coverage, `success=false` only for an
  unreadable request). Overlapping planning needs the scheduler to return base-schedule nodes unchanged.
- **12 Theory:** the "Fast enough … Not lifelong yet" row links `ds-interface-notes`; still correct.

## Figures

- Changed: `123_central_components` (central_api as a job source, a dashed arrow for the scheduler's three callbacks,
  legend glyphs now `assoc`/`dep`), `124_plan_call_sequence` (CHUGG removed; unassignable AGVs; job-id check; AGV
  source check instead of rewriting; INSERT requeue; VRC gates). Both rebuilt with light copies.
- Added in `fig_dispatch.py`, all `AS-BUILT`: `175_dispatch_status` (status state machine and stop conditions),
  `176_dispatch_job_lifecycle` (job states), `177_dispatch_response_checks` (decision list of the 14 checks),
  `178_dispatch_command_gates` (decision list for sending one node). Built with light copies; no text overlaps
  reported. Rendered and looked at in headless Chrome (dark only).
- File-name numbers 175–178 were picked to avoid collisions with other agents (I saw a `187_vrc_commands_in_action_dag`
  rendering in the shared scratchpad, so someone else uses 187). Stage 3: check for duplicates in 175–178.
- `fig_dispatch.py`'s `DOC` now says `08-dispatch.html`. The module is not in `README.md`'s Figures table (it never
  was); stage 3 should add a row: "`fig_dispatch.py` | 123 central components, 124 plan call sequence, 175 dispatcher
  status, 176 job life cycle, 177 response checks, 178 sending a command (Dispatch)".
- Small existing flaw left: in 123 the "state + events" label pill overlaps the left edge of the dispatcher box (the
  gap between the boxes is narrower than the label).

## Site requests

None.
