**Summary**

Example 1 is a scheduler bug, fixed in [\[SW2-1274\] Keep the commanded heading of a manual tray move #1077](https://github.com/VolleyAutomation/volley/pull/1077). In example 2 the tray ended at the requested heading. The 90 in the report is the payload's heading as displayed on the NOC, which is opposite to the tray's heading for a payload recorded as reversed on its tray.

**Example 1: 13@-90 → 15@-90 ends at 15@90**

For a loaded tray sent to a parking node, the scheduler replaced the commanded heading with that node's retrieval heading (90 on this layout), including for manual moves. On the Pecos site (5675_pecos_combined layout, central host `central-comb`), with dispatch in manual mode, every manual move of tray 5 to node 15 between 18:04 and 18:30 UTC on 2026-11-17 was planned at 15@90, and one failed move at 18:27 UTC logs the request and the rewrite together: `Destination: 15@-90 ... TRAY_MOVE Tray ID: 5 Dest: 15@90`. The PR keeps the commanded heading for manual moves; automatic parking still uses the retrieval heading.

**Example 2: 5@90 → 2@-90 ends at 2@90**

On the same site at 18:38 UTC on 2026-11-17, also in manual mode, tray 1 started at 5@-90 and was carried to 2@-90 in a straight line, with no rotation. The AGV faced the opposite way from the tray while carrying it, so the AGV's heading was 90 at both nodes while the tray's heading remained -90:
`AGV a17 pose changed: node 5@90 -> node 2@90 (carrying t1@-90)`

The payload on tray 1 was inserted at bay 7 on 2026-11-16 at 21:17 UTC while the tray faced the opposite way from the direction payloads enter that bay, so the garage state records the payload as reversed relative to its tray (`reciprocal_to_tray`). For a payload recorded this way, the NOC displays the payload's own heading, which is the tray heading + 180: 90 at both nodes in this case. Tray move commands, however, take the tray heading. As a result, for this payload the heading displayed on the NOC is the opposite of the heading a move command expects. Making the NOC indicate which heading a move uses, or showing the tray heading alongside the payload's, could be handled in a separate ticket.

**How to check** (read-only, on the Pecos site central `central-comb`; log files are named by UTC hour, and log timestamps are epoch seconds, `date -u -d @<t>` converts them)
```
ssh central-comb
cd /data/logs/stack
# planned destinations of manual moves, and the failed one
grep -h -A40 "Received request to move tray" 20261117T180000Z-app-comb_central.log | sed 's/\x1b\[[0-9;]*m//g' | grep -E "TRAY_MOVE Tray ID|Failed job: Type: MOVE_TRAY"
# poses of trays 1 and 5 while carried
grep -h -E "carrying t(1|5)@" 20261117T180000Z-app-comb_central.log | sed 's/\x1b\[[0-9;]*m//g'
# tray 1 in bay 7 when its payload was inserted (tray at 90; payloads enter bay 7 at -90)
grep -h "carrying t1" 20261116T210000Z-app-comb_central.log | sed 's/\x1b\[[0-9;]*m//g' | grep "node 7@"
```
