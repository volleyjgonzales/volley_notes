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

Open items: open the other three PRs in order, each after the one above it; apply the SW2-1171 summary and description rewrite (end of
`jira_ticket_drafts.md`).

| File | What it is |
|---|---|
| `notes.md` | The dated working log. Newest entries at the end. |
| `pr_descriptions_stacked.md` | The five PR titles and bodies, one per stacked PR, with the branch and commit table. |
| `jira/SW2-1249.md` to `jira/SW2-1252.md` | The four ticket texts as created in Jira. |
| `jira_ticket_drafts.md` | What was checked in Jira, the link plan, the longer first drafts, and the SW2-1171 rewrite that is not applied yet. |
| `rename_files_and_types.sh` | The script that generated the rename commit; reviewers rerun it (commands in the SW2-1250 PR text). |
| `review_prompt.md` | The prompt used for the external (Codex) review of the commits. |
| `original_commits.md` | The messages of the original 78 commits, before they were regrouped. |
| `naming_review.md`, `motion_model_redesign_assessment.md` | Earlier reviews that fed the renames and the Motion type. |
| `archive/` | Superseded plans: the single-PR description, the eleven-PR split proposal and the history rewrite plan. |
