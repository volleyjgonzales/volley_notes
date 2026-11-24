# SW2-1274 garage test plan (PR #1077)

Build under test: `45bf988ec` (https://github.com/VolleyAutomation/volley/pull/1077), on the Pecos site
(5675_pecos_combined layout, central host `central-comb`). Deployment: `garage_deploy_plan.md` next to this file.

**Change under test.** A manual tray move (NOC, `allow_reciprocal = false`) now parks a loaded tray at exactly the
commanded heading. Before, a loaded tray sent to a parking node got the node's retrieval heading: 90 on this layout,
or -90 for a payload reversed on its tray. Automatic parking still uses the retrieval heading.

**Goals.** (1) Confirm the fix on site. (2) Confirm a payload parked off its retrieval heading by a manual move can
still be retrieved. (3) Confirm automatic parking is unchanged.

## Setup (5 min)
Pick three trays from the current garage state and note their poses:
- **N**: loaded, payload *not* reversed (payload heading = tray heading on the NOC)
- **R**: loaded, payload reversed (payload heading = tray heading + 180 on the NOC)
- **E**: empty

```
curl -s http://localhost/api/garage-state/discrete | python3 -m json.tool   # on central-comb; compare tray vs payload headings
```
The parking nodes are 2, 3, 5, 6, 15, 17, 19, 20, 23 and 24. Their retrieval heading is 90 wherever a tray at 90 can
reach the retrieve bay; on site, 15 and 2 behaved that way. Waypoints and chargers have none. Only
W8 and W22 can rotate a tray. Node 14 is disabled on site; 24 and 4 may be too, so check before choosing destinations.

## Phase 1: manual mode (about 25 min)
Dispatcher in Manual. Send each move from the NOC, wait for it to finish, then record. "Discriminating" means the
old build would have given a different result.

| # | Tray | Move | Expected | Discriminating |
|---|---|---|---|---|
| 1 | N | to an empty parking node at **-90** (ticket: 13@-90 -> 15@-90) | ends at node@-90; no rotation if it starts at -90 | yes (old: @90 with a turn) |
| 2 | N | same node, change to **@90** | plans, turns at W8/W22, ends @90 | no (control) |
| 3 | N | same node, back to **@-90** | plans, turns, ends @-90 | yes (old: failed "moving in-place") |
| 4 | R | to an empty parking node at **@90** | ends @90 | yes (old: @-90) |
| 5 | R | another parking node at **@-90** | ends @-90 | no (control) |
| 6 | E | to a parking node at each heading | ends at the commanded heading | no (unchanged path) |
| 7 | N | to a waypoint (e.g. 13) and back | unchanged | no |

Finish phase 1 with **N parked at -90 and R parked at 90**, both off their retrieval heading; phase 2 starts from there.

## Phase 2: auto mode (about 25 min, needs a car for step 10)
Dispatcher: Status off, Mode Auto, Status on.

| # | Action | Expected |
|---|---|---|
| 8 | retrieve N's payload | plans and completes; tray turned on the way to the bay; payload arrives in the bay the right way round |
| 9 | retrieve R's payload | same |
| 10 | insert a car | stored at its parking node at the retrieval heading (90, or -90 if the payload is reversed) |
| 11 | let the garage idle until any rebalance/clean finishes | no failed jobs |

Steps 8 and 9 carry the risk. If either fails to plan, or the payload arrives the wrong way round in the bay, stop:
record the job ID and time, roll back (see the deploy plan), and tell Jon. The fix must not merge until that is
understood.

## Record per step
time (UTC), tray, requested pose, planned pose, final tray pose, rotations, pass/fail, notes. The final tray pose is
the tray heading in the tracker log (`carrying tN@<heading>`), not the AGV heading or the NOC's payload heading.

## Checking (read-only, on central-comb)
```
cd /data/logs/stack
# planned destination per manual move, and failures
grep -h -A40 "Received request to move tray" <YYYYMMDDTHH0000Z>-app-comb_central.log | sed 's/\x1b\[[0-9;]*m//g' | grep -E "TRAY_MOVE Tray ID|Failed job"
# tray poses while carried
grep -h "carrying t<N>@" <YYYYMMDDTHH0000Z>-app-comb_central.log | sed 's/\x1b\[[0-9;]*m//g'
# auto mode: planned tray moves and failures
grep -h -E "TRAY_MOVE Tray ID|Failed job" <YYYYMMDDTHH0000Z>-app-comb_central.log | sed 's/\x1b\[[0-9;]*m//g'
```
Log timestamps are epoch seconds (`date -u -d @<t>`).

## Must-run vs optional
If time is short, run 1, 3, 4, 8, 9. Those cover the fix and the retrieval risk. The rest are controls.
