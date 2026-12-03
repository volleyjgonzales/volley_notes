Review a draft pull request in the Volley repository and tell me how to improve it. This is a read-only review: do not edit files, commit, push, or post anything to GitHub or Jira. Report to me only.

## What to review

- Repository: ~/volley (ROS 2, C++20). Branch `jmg/SW2-1350/collision-table-flat`, four commits on top of `main`.
- PR: https://github.com/VolleyAutomation/volley/pull/1098 (draft). Read the description with `gh pr view 1098`, the diff with `git diff main...jmg/SW2-1350/collision-table-flat`, and each commit with `git show`.
- Jira ticket: SW2-1350 (`acli jira workitem view SW2-1350`). Related: SW2-1351 (cache key), SW2-1222 (scheduler test time in CI).
- Background, if you want it: ~/repos/volley_notes/tickets/SW2-1350_collision_table_performance/findings.md (study, measurements, implementation log). Read it after forming your own view of the code, not before.
- My review rules: ~/repos/volley_notes/tickets/SW2-482_scheduler_core_refactor/review_rules.md. Project instructions: ~/volley/.claude/CLAUDE.md and ~/volley/.clang-tidy.

## What the PR does

`CollisionTable` (src/common_ros/include/common_ros/collision_geometry.hpp, src/common_ros/src/collision_geometry.cpp) answers which poses and edges of the garage graph collide for each pair of footprints. The PR keeps its answers and changes three things: storage (flat sorted index arrays in place of nested hash maps), the on-disk cache (a binary file named after a hash of everything the table is generated from, in place of JSON), and the generator (each footprint computed once). It adds a brute-force reference table and two test files under src/common_ros/test/, and touches two callers in src/planner/motion_planner/src/, the CI cache action and one doc.

## Already verified, no need to repeat

- Every layout in site_config matches the reference table; scheduler recordings are unchanged; clang-tidy reports nothing; each commit builds and passes on its own.
- Measured gains are in the PR description.

So spend your time on the code and the texts, not on re-proving equivalence. If you believe one of these claims is wrong, say why and how to check it.

## What I want from you

1. Code quality of the new and changed code, with concrete rewrites where you have one. In particular:
   - Comments: I want as few as possible, one short line at most, saying why and never what or history. Flag every comment that can go or shrink.
   - Error handling: where should `stdx::Expected` / `stdx::Result` replace exceptions, bool returns or logged-and-ignored failures (constructor, `LoadTable`, `SaveTable`, `BuildTable`, `ComputeIdentity`)? Say where throwing is still the right choice.
   - Namespaces and placement: the class sits in bare `volley`; the new tests are in `volley::common_ros::test`. Should the new helper types (`Hasher`, `ByteReader`, `Footprint`, `Place`) move to their own files or namespace? Is collision_geometry.cpp doing too many jobs (geometry, generation, cache format, queries)? Propose a split only if it is clearly better.
   - Names: variables, functions, types and tests. Booleans should read as statements with an `is_` prefix. Flag anything vague (`cell`, `other`, `fixed`, `queried`, `list_begins_`, `listed_indices_`, `LocationRange`, `Place`) and suggest a better name.
   - My C++ habits: no `*optional`, `.value()` after a check; one whole `std::format`-style call per log message, no streams; borrowed members as const pointers, not references; `[[nodiscard]]` on value-returning functions.
   - Simplicity: anything that can be deleted, merged or expressed with a standard algorithm or range. Anything more general than its one caller needs.
2. Design choices worth challenging: `uint16_t` location indices with a 65,536 limit; the public `LocationRange` type returned by the list queries; hashing raw floating-point coordinates into the cache identity; keeping the layout md5 in the file name next to the identity; computing every footprint at each start for the identity; the hand-bumped `kGeneratorVersion`; the hand-written binary file format (no serialisation library); the nearby-locations prefilter in `BuildTable`; pruning and temporary-file handling in `SaveTable`.
3. Tests: are the three test files well named and scoped, is anything untested that should be (cache format, identity, limits, concurrency), and is the reference table worth keeping as a permanent oracle?
4. Commits: is the split into four commits right, and are the messages accurate and free of history or judgement?
5. PR description and Jira ticket: accuracy against the code, anything missing, anything too long, wording a reviewer who does not know this code would stumble on.
6. Anything else you would want changed before this leaves draft.

## How to report

- Lead with a verdict in two or three sentences.
- Then findings, most important first. For each: file and line, what is wrong or could be better, and the change you propose (code where it is short). Mark each as "must fix", "should fix" or "optional".
- Keep style suggestions grouped by theme (comments, names, error handling, structure) so I can apply them in passes.
- Say what you read and what you ran. Mark anything you inferred without checking.
- If you disagree with a choice above but it is a matter of taste, say so in one line and move on.
