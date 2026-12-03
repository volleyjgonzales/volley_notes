# SW2-1171: Report why motion planning failed (and the motion planner cleanup before it)

Sub-ticket of the Scheduler Core Refactor (epic SW2-482). The work became twelve commits in five stacked PRs,
each with its own ticket. State on 2026-11-17: #1071 merged; the four remaining branches are rebased on main `a6f77631d` and
pushed; SW2-1250 is open as draft #1076.

| Ticket | Branch | PR |
|---|---|---|
| SW2-1249 | `jmg/SW2-1249/planner-cleanup` | #1071 (merged 2026-11-17) |
| SW2-1250 | `jmg/SW2-1250/motion-planner-renames` | #1076 (merged 2026-11-18) |
| SW2-1251 | `jmg/SW2-1251/traversability-mask-builder` | #1083 (merged 2026-11-18) |
| SW2-1252 | `jmg/SW2-1252/best-first-search` | #1085 (draft, opened 2026-11-18) |
| SW2-1171 | `jmg/SW2-1171/motion-failure-reasons` | not opened |

Open items: open the other three PRs in order, each after the one above it.

| File | What it is |
|---|---|
| `notes.md` | The dated working log. Newest entries at the end. |
| `motion_model_redesign_assessment.md` | Earlier assessment that fed the Motion type. |
