#!/usr/bin/env bash
# A/B of the 35-tray 2-AGV sim fill: main 00a8cdcbe against the PR tip f4352d3d7 (rerun).
set -u
export WORK=/tmp/sw2_1205_sys
B=$WORK/bin
M=/home/jon-gonzales/sw2_1205_main
S=$WORK/ab_summary.txt
clean_shm() { rm -f /dev/shm/fastdds_* /dev/shm/sem.fastdds_* /dev/shm/fastrtps_* /dev/shm/sem.fastrtps_*; }
rm -rf "$M" && mkdir -p "$M" && git -C /home/jon-gonzales/volley archive 00a8cdcbe | tar -x -C "$M"
(cd "$M" && poe build > "$WORK/ab_main_build.log" 2>&1)
echo "main build rc=$? $(date +%T)" >> "$S"
clean_shm
WS=$M SIM_CASES="35:2" "$B/run_all_sims.sh" main00a8 > "$WORK/ab_main_runner.log" 2>&1
clean_shm
WS=/home/jon-gonzales/sw2_1205_ws SIM_CASES="35:2" "$B/run_all_sims.sh" final2 > "$WORK/ab_tip_runner.log" 2>&1
clean_shm
grep -E '^(main00a8|final2)_' "$WORK/sim/summary.txt" >> "$S"
echo "AB_DONE $(date +%T)" >> "$S"
