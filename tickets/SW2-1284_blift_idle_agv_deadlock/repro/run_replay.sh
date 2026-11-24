#!/bin/bash
# usage: run_replay.sh <fill|drain> <out_dir> <request.yaml>...
cd ~/volley && source install/setup.bash >/dev/null 2>&1
export ROS_DOMAIN_ID=84 ROS_AUTOMATIC_DISCOVERY_RANGE=LOCALHOST
A=artifacts/sw2_1284
LAYOUT=install/site_config/share/site_config/layouts/203_arkona_court.yaml
cp "$A/layout_$1.yaml" "$LAYOUT"
OUT=$2; shift 2
mkdir -p "$OUT"
(ulimit -v 32000000; timeout 900 ros2 run scheduler scheduler_node --ros-args -r __ns:=/scheduler -r __node:=scheduler --params-file $A/${PARAMS:-scheduler_params.yaml} > "$OUT/scheduler_node.log" 2>&1) &
timeout 900 python3 -P -W ignore $A/replay.py "$OUT" "$@"
for p in $(pgrep -f "lib/scheduler/scheduler_node"); do echo "scheduler pid $p $(grep -E "VmHWM|VmPeak" /proc/$p/status | tr -s " " | tr "\n" " ")"; done
pkill -f "scheduler_node --ros-args -r __ns:=/scheduler"
wait
cp "$A/layout_fill.yaml" "$LAYOUT"
echo done
