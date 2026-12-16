# volley_notes

Working notes for the Volley workspace, outside the code repositories. Nothing here ships; the code lives in
`volley`, `swarm-deploy` and `ros2-docker`.

| Folder | What's in it |
|---|---|
| `guides/` | How-tos: `claude_workflow/` (the Claude Code workflow, recon scripts, prompt library), `mqtt_broker/` (the broker setup guide and its diagrams), `host_setup/` (laptop kernel fixes, the lid logo light script) |
| `subsystems/` | One note per volley package (`01-common` … `24-central`), the Boost Graph primer, the swarm-deploy reference under `deploy/`, figures under `figures/` |
| `research/` | Background reading: the MG-TAPF paper walkthrough, the action dependency graph tutorial, the bottleneck assignment explainer, and `sipp_tutorial/`: safe interval path planning from first principles (2026-12-10): `index.html` is an interactive page (theory with 13 figures that run a tested search engine, then how our motion planner's SIPP differs from the paper), `README.md` has the build and the authoring rules |
| `specs/` | `agv_requirements/`: the illustrated AGV requirements and the site generator |
| `presentations/` | `scheduler_package/`: the scheduler deck and its generated site (large); `eng_meeting_<date>/`: one-slide status updates for the 4-weekly engineering meeting |
| `garage/` | Operating the test garages: `deploy_and_test.md` (deploying a build, the NOC, the dispatcher), `troubleshooting_reference.md` (every command used on a garage and how to read it), `scripts/` (attempt, loop, probe and registry scripts, one current copy each) |
| `investigations/` | Issues worked across tickets. `dds_rest_api_discovery/`: the REST API stuck after a full start (2026-11-03 to 05): `README.md` is the entry point with the reading order, then `summary.md`, `findings.md`, `plan.md`, `handoff.md`. `hito_mag_sensors/`: the Hito AGV's four magnetic sensors and all its other feedback sensors, with a to-scale layout figure (2026-11-17). `hito_firmware/`: a code study of the Hito AGV firmware v2.2.5 source (2026-12-01): `README.md` is the entry point with the reading order, then architecture, order flow, state reporting, ranked issues, the Exhibit A mapping, what runs on the vehicle, how to build, and the navigation control law (an HTML page with interactive figures). `agv_servo_motors/`: the AGV's two Tongyi 48 V DC servo motors (TY60SV 0.4 kW, TY130SV 3 kW) from Brandon's nameplate photos (2026-12-08): `index.html` is an interactive page (decoder, curves, to-scale mounting drawing, drop-in STEP/STL viewer), `README.md` decodes the model numbers, `specs.md` has ratings, mounting, connectors and open questions, `sources/` holds the manual's motor section |
| `tickets/` | Per-ticket and per-PR notes: `SW2-482_scheduler_core_refactor/` (the epic: `SW2-482_notes.md` running log, `PROMPT.md`, `review_rules.md`, stage folders `SW2-1126_scenario_files/` and `SW2-1135_scheduler_renames/`), `SW2-876_agvhito_state_machine/`, `SW2-905_insert_blocked_by_agv/`, and one folder per later ticket |
| `reviews/` | Code reviews: one folder per reviewed PR (`PR-<n>_SW2-<n>_<slug>/`), and `rclcppx-component-review.md` (the `rclcppx::Component` header) |
| `tools/` | Standalone scripts: the AGV state machine, layout and scenario plotters |
| `src/volley_notes/` | The `volley-notes` package behind `pyproject.toml` (`uv run volley-notes`) |

Conventions: a ticket folder is `SW2-<n>_<slug>` (`tickets/search_bound/` has no ticket yet); a ticket folder keeps its write-up, figures and figure scripts, while PR bodies, reply drafts, Jira and Slack drafts, review-bot output and raw run dumps are deleted once they have been posted or used (git history has them); large generated output (captures, sites) stays out of git.
