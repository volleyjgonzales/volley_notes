# Jira ticket SW2-1439 (created 2026-12-08): remove the scheduler's requests to dispatch

Drafted 2026-12-08 from volleyjabel's review comment on PR #1130 (`scheduler.hpp:47`, comment 4847382900).
Task under epic SW2-482, label `Scheduler_and_Dispatcher`. Suggested links: relates to SW2-1353, SW2-1314.

**Summary:** Scheduler: stop sending bay-to-insert and clean-garage requests to dispatch

## Objective

While planning, the scheduler sends two service requests back to dispatch. Both date from before dispatch
managed bays and clean-up itself. Remove them so the scheduler only answers plan requests, and dispatch owns
the decision to clean the garage.

## Background (checked in the code on 2026-12-08, branch of SW2-1353)

- **Bay to insert.** After each insert job expands, `Plan()` calls `bay_to_insert_request_fn`, which sends
  `/central/transition_bay_to_insert`. `Dispatch::TransitionBayToInsertSrvCallback` rejects it unless dispatch
  is in MANUAL mode (`CanAcceptManualJob`), so in AUTO mode every insert logs a warning and nothing else
  happens.
- **Clean garage.** When an insert job fails to expand, `Plan()` calls `clean_garage_request_fn`, which sends
  `/central/clean_garage`. `Dispatch::CleanGarageSrvCallback` adds a `CleanGarageJob` in AUTO mode and rejects
  the call otherwise. This request has an effect today, so removing it changes behaviour unless dispatch
  queues the clean-up itself.
- Both go through `GarageRequestCallbacks` (`scheduler.hpp`), built in `SchedulerRos` from the
  `bay_to_insert_cli_` and `clear_waypoints_cli_` clients and tested in
  `test/src/stages/garage_request_callbacks_tests.cpp`.

## Scope

- Remove the bay-to-insert request: the callback, its call in `Plan()` and `bay_to_insert_cli_`. Confirm with
  the team that no manual-mode procedure relies on the scheduler readying the bay.
- Decide where the clean-up after a failed insert belongs. Either dispatch adds the `CleanGarageJob` when the
  plan response reports the failed insert, or it is dropped because dispatch's existing clean-up covers it.
  Then remove the clean-garage request and `clear_waypoints_cli_`.
- Delete `GarageRequestCallbacks`, the constructor argument and `garage_request_callbacks_tests.cpp`.

## Definition of Done

- The scheduler has no client on `/central/transition_bay_to_insert` or `/central/clean_garage`.
- A dispatch test covers what happens after an insert fails to plan in AUTO mode.
- Recorded scheduler scenarios are identical (`SCHEDULER_CHECK_RECORDINGS=1`); system fill and drain tests pass.

## Out of scope

- The scheduler's `/central/rebalance_garage` client.
- What dispatch does with the car left in the bay after a failed insert (SW2-1314).
