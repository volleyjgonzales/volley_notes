# Talking points: engineering meeting, Fri 2026-12-04

Matt's prep invite asks each owner for 1–2 slides with the deadlines and milestones of each epic from Jira, the
risks to them, and little enough text to present in 1–2 minutes. Two slides: the projects I own with their status
(1), and progress against the Nov 6 roadmap (2). The scripts are also the slides' speaker notes (press `S`).

## Script (about 75 seconds)

| Time | Slide | Say |
|---|---|---|
| 0:00–0:45 | 1 Scheduling & Motion Planning | One epic is mine, the scheduler refactor, due Dec 31. Tray assignment became its own module on Dec 1, so five of the nine refactor stages are merged; next is the tray solver interface, then the AGV assignment module. The motion planner refactor's cleanup is done, with thirteen follow-ups filed for the interface redesign in January. Most of the last four weeks went to site fixes, on Pecos, Arkona Court and 175 E 82nd: eight merged, two in review, and PRs for the Arkona Court site issues are next. For multi-agent path finding, research focus is targeted for early 2027. On the Hito firmware I support Dan; it is now in our Gitee repo, v2.2.6. |
| 0:45–1:15 | 2 Progress | Grey dashed strips are what I showed on Nov 6. Tray assignment merged on Dec 1 instead of mid November, and every later stage moved by about two weeks. The site fixes lane is why: eight fixes on Pecos, 175 E 82nd and Arkona Court that were not on the plan. Job expansion, the AGV assignment module and the tray solver interface are planned for December; cleanup and benchmarks follow in January. Research focus targets for early 2027 start in February. |

## Numbers on the slides and where they come from

| Claim | Source |
|---|---|
| SW2-482 due Dec 31, In Progress, marked Delayed | Jira SW2-482; delayed because the Nov 6 plan slipped about two weeks and PTO is Dec 21–25 and Dec 30–31 (Jon / Matt 1:1 doc, Dec 3) |
| 5 of 9 refactor stages merged | Done: SW2-1126 scenario tests, SW2-1135 restructure, SW2-1170 event results, SW2-1172 rclcppx, SW2-1203 tray assignment module (PR #1099, Dec 1). Left: SW2-484 solver interface, SW2-1205 AGV assignment, SW2-1353 job expansion, SW2-1204 one library per stage. By Jira count it is 11 of 33 children Done, but 14 of the open ones are motion planner follow-ups |
| About two weeks behind the Nov 6 plan (slide 2) | Nov 6 roadmap (`../eng_meeting_2026-11-06/src/slide.html`): tray assignment Nov 9–17, solver interface Nov 18–25, AGV assignment Nov 30–Dec 8, cleanup Dec 9–16. Actual: tray assignment merged Dec 1; the rest not started |
| Motion planner cleanup done, 5 PRs, 13 follow-ups | SW2-1249, 1250, 1251, 1252, 1171 Done (last, PR #1097, merged Nov 24); open follow-ups SW2-1317, 1318, 1322, 1323, 1332, 1333, 1334, 1343 to 1348 |
| Site fixes: 8 merged, 2 in review, 13 open | Merged PRs: #1036 SW2-905, #1061 SW2-1215 and #1066 SW2-1220 (175 E 82nd), #1065 SW2-1199, #1075 SW2-1121 (Pecos), #1077 SW2-1274, #1084 SW2-1284 and #1095 SW2-1337 (Arkona Court). In review: SW2-1324 (Pecos fill, PR #1108), SW2-1350 (collision table, PR #1098). Open under SW2-1067: SW2-1309 to 1313 (Arkona Court), 1316, 1319, 1321, 1192, 1222, 1233, 1272, 1273 |
| Site issue PRs (Arkona Court), SW2-1309 to SW2-1313 | Branches and PR bodies in `tickets/SW2-1288_vrc_reachability/arkona_test_plan.md`; SW2-1309 and SW2-1313 are High |
| #1108, #1098 | GitHub, CI green since Dec 3, review required |
| Hito v2.2.6 Dec 2; 2 PRs authored, 3 reviewed; decisions Jan 31 | Gitee hito-galaxybattleship-firmware: PRs !1 and !4 by Jon; !2, !3, !5 approved by Jon; issues for SW2-1403 and SW2-409 give 2027-01-31 |
| Completed since Nov 6 (PR counts per area) | `gh pr list --author @me --state merged --search merged:>=2026-11-06` in volley (list below); Gitee PRs !1 and !4 |
| Future bars on slide 2 | Targets, not commitments: job expansion Dec 7–12, AGV assignment Dec 14–19, tray solver interface Dec 21–31, site issue PRs (Arkona Court) Dec 7–19, cleanup and benchmarks Jan 18–Feb 6, motion planner redesign and research focus targets from Feb 8 |

## PRs merged since Nov 6 (volley)

| Area | PRs |
|---|---|
| Site fixes (8) | #1036 SW2-905 tray destinations clear of parked AGVs (Nov 10); #1061 SW2-1215, #1065 SW2-1199, #1066 SW2-1220 (Nov 13); #1075 SW2-1121, #1077 SW2-1274 (Nov 17); #1095 SW2-1337 (Nov 20); #1084 SW2-1284 (Nov 24) |
| Motion planner (5) | #1071 SW2-1249 (Nov 17); #1076 SW2-1250, #1083 SW2-1251 (Nov 18); #1085 SW2-1252 (Nov 20); #1097 SW2-1171 (Nov 24) |
| Scheduler refactor (4) | #1043 SW2-1191 test viewer (Nov 9); #1056 SW2-1170 event results (Nov 11); #1074 SW2-1172 rclcppx (Nov 17); #1099 SW2-1203 tray assignment module (Dec 1) |
| Garage state (1) | #1079 SW2-1211 check before mutating (Nov 20) |

## Likely questions

- **Will the refactor finish by Dec 31?** The plan is job expansion, the AGV assignment module and the tray solver
  interface in December; cleanup and benchmarks follow in January.
- **Any blockers?** Nothing blocking; two PRs (#1108, #1098) are waiting on review, and the last site issue PR
  for Arkona Court (SW2-1313) waits on a hardware answer.
- **What happens to research?** Focus targets for early 2027 are set once the January benchmarks give a baseline
  to compare against.
