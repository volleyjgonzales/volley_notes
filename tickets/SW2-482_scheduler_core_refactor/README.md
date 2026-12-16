# SW2-482: Scheduler Core Refactor notes

Working notes for the refactor, outside the volley repo and never committed there.

| Path | What it is |
|---|---|
| `PROMPT.md` | The plan: objectives, the stages and commits, the rules of the work. Updated 2026-10-29 for the merged stage A; the entry point of every new session. |
| `SW2-482_notes.md` | The running review log across all stages, numbered items, kept current every session. Its Status section says where the work stands and what is next. |
| `DESIGN-REVIEW.md` | The Phase R design review of 2026-10-22, with the answers to its questions. |
| `review_rules.md` | The review rules distilled from the Greptile configuration, the implicit-guidelines report and what was applied; section 7 is what PR #1007 taught; the pre-PR checklist for every sub-ticket. |
| `SW2-1126_scenario_files/` | Sub-ticket SW2-1126, stage A (merged 2026-10-29, PR #1007): the scenario files and the viewer. Code notes and scenario selection. |
| `SW2-1135_scheduler_renames/` | Stage 2, phase B2 (SW2-1135): the renames, then small code-quality clean-ups. Code notes and the stage-2 review. |
| `SW2-1203_tray_assignment/` | SW2-1203: the tray_assignment module. Plan (draft for approval, 2026-11-23) and survey of main `e63b9195b`. |
| `SW2-484_tray_assignment_plan/` | SW2-484: tray assignment returning its plan, then a thin solver seam. Plan (draft for review, 2026-12-10), surveyed on main `786acabfd`. |
| `scheduler_problem_formulation.md` | Draft for review (2026-11-08): the scheduler as a MAPD-with-precedence problem instance, solver-agnostic, with today's pipeline as solver #1. |
| `ordered_plan_prototype/` | Proposed sub-ticket (2026-11-08): replace the event DAG with an ordered plan plus explicit prerequisites. Proposal. |
| `action_dependency_graph/` | Background study: from CBS to the action dependency graph, with figures. |
| `scheduler_package/` | Reference material on the scheduler package. |

Each further sub-ticket of the epic gets a folder of its own next to `SW2-1126_scenario_files/`, with
its code notes. Stage 2 (phase B2) is next: create the ticket from
`SW2-1135_scheduler_renames/`; the branch `jmg/SW2-1135/scheduler-renames-and-cleanups` exists; start the session as
`PROMPT.md`'s header says.
