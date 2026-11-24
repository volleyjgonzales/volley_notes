# SW2-1203 conventions audit (2026-11-24, PR #1099 at `7aee35a37`)

Conventions checked (memory notes and `review_rules.md` section 7): optionals named `x_opt`, Expecteds `x_or`;
no `*opt`; `->` only inside a short `if` that checks the optional, otherwise bind with `.value()`; booleans
`is_<subject>...`; minimal comments (one short line); one `std::format` per message; `[[nodiscard]]` on value
returns; `kCamel` file-scope and `k_lower` local constants; test names of five words or fewer.

`stdx::Result` locals (`applied`, `ordered`, `registered`, `committed`) follow the pattern the scheduler already
uses for results without a value; left as they are.

## Findings

| # | Rule | Where | Fix |
|---|---|---|---|
| 1 | Expected → `_or` | `tray_assignment.cpp`: `usable_dest`, `root_tray_path`, `last_move` (x2), `choice` (x2); `job_expansion.cpp`: `choice`; `root_path.cpp` and `agv_eviction.cpp`: `eviction`; tests: `choice`, `eviction`, `usable`, `root_path` | add `_or` |
| 2 | optional → `_opt` | `blocking_trays.cpp`: `search_result`, `path` (x2, moved code); tests: `vertex` (masks), `edge` (root path) | add `_opt` |
| 3 | no `*opt` | `root_path.cpp` `ResolveDestinationHeading` (`*vertex_opt`, `*opposite_vertex_opt`, moved); `headings.cpp` (`*retrieval_heading_opt`); `tray_assignment.cpp` (`*move->GetDestination()`) | `.value()` |
| 4 | `->` only in a short checking `if` | `headings.cpp` (`payload_opt->`, `node_opt->` after `&&`); `blocking_trays.cpp` (`tray_opt->agv_id` unchecked, `search_result->` over several lines) | `.value()` or bind once |
| 5 | minimal comments | doc comments of two or three lines in `headings.hpp`, `root_path.hpp` (four), `agv_eviction.hpp` (two), `blocking_trays.hpp`, `tray_assignment.cpp` (`EmitMoveChain`, `CommitRootMove`) | cut to one short line or drop |
| 6 | `[[nodiscard]]` | file-local `FindDestinationForRootTray`, `FindBlockingTrayResolution` (`blocking_trays.cpp`, moved) | add |
| 7 | one `std::format` per message | `tray_root_path_tests.cpp`: `<< "t" << blocking_tray_id` | `<< std::format("t{}", blocking_tray_id)` |

Booleans: every new one has the `is_` prefix with its subject (`is_in_the_way`, `is_blocking`,
`is_ordered_after_destination_occupants`, `is_source_registered_as_any_tray`, `is_eviction_orderable`). Test
names, constants and message formatting otherwise conform.

Moved bodies (`blocking_trays.cpp`, `agv_eviction.cpp`, `ResolveDestinationHeading`) kept the names they had on
main; findings 2, 3, 4 and 6 there are pre-existing style in moved code, now in new files.

## Line counts (`e63b9195b..7aee35a37`, +1943 / -835)

| Part | + | - | Net |
|---|---|---|---|
| Tests (module tests, helper, new initial state) | 742 | 54 | +688 |
| Module (13 new files) | 872 | 0 | +872 |
| Scheduler sources and headers | 259 | 777 | -518 |
| CMake | 70 | 4 | +66 |

Production code: +1131 / -777, net +354. The 13 new module files hold 895 lines: 593 code, 125 blank,
113 include/pragma, 34 comment, 30 namespace. The moved bodies are about the size they were; the growth is the
per-file boilerplate of splitting one 972-line file into six topics with headers (about 270 lines), the public
declarations that replace private member declarations, and the `services` parameter on every call.

## Applied (2026-11-24, on Jon's word: fold into commits)

Each commit was rebuilt from its original tree: `git checkout <old> -- src/planner/scheduler`, the scripted
fixes (scratchpad `conventions.py`: renames on code tokens only, skipping includes, comments and strings;
`.value()` for `*`/`->`; one-line docs; `[[nodiscard]]`; one `std::format`), clang-format, commit with the
old message. New shas: `682ececd7`, `869063d17`, `3efb00cdc`, `5b0316e49`, `79134cc8d`, `e8d5e794a`,
`30721f1ec`. Every commit builds with 0 warnings and its module tests pass; at the tip scheduler 185 plain and
with the recording check (no recording change), advanced 7, planner_core 24, tidy 0. The tip differs from
`7aee35a37` by the fixes only (149+/157-, 14 files). `TraysBlockingPath`'s doc says "poses" in commits 5-6 and
"moving along" from commit 7. Origin still at `7aee35a37` (the old tip, the backup) until Jon force-pushes.
