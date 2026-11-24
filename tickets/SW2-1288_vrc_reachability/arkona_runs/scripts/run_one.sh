#!/bin/bash
# usage: run_one.sh <scenario.yaml> <out_dir> [events]  (inside the devcontainer)
cd ~/volley && source install/setup.bash >/dev/null 2>&1
export ROS_DOMAIN_ID=85 ROS_AUTOMATIC_DISCOVERY_RANGE=LOCALHOST
SCEN=$1; OUT=$2; mkdir -p $OUT
stale=$(ps -eo pid,cmd | grep -E "[c]omponent_containe[r]|[i]nstall/(sim|vrc|vis|bay|central|scheduler)/|[r]viz2|[s]im.launch")
if [ -n "$stale" ]; then echo "$(date +%T) ABORT: processes from an earlier run are alive:" > $OUT/run.log; echo "$stale" >> $OUT/run.log; echo "done (aborted)" >> $OUT/run.log; exit 1; fi
ulimit -v 48000000
setsid ros2 launch launcher sim.launch.py scenario:=$SCEN real_time_factor:=15 > $OUT/sim.log 2>&1 &
LAUNCH=$!
for i in $(seq 300); do ros2 service list 2>/dev/null | grep -q '^/scheduler/plan$' && break; sleep 2; done
echo "$(date +%T) scheduler up" > $OUT/run.log
bash ~/volley/artifacts/sw2_arkona_matrix/record_plans.sh $OUT &
timeout 9000 ros2 run scenario exercise_sim_events -l 203_arkona_court \
  -e ${3:-203_arkona_court_events_fill_from_empty} -o $OUT/fill.csv > $OUT/events.log 2>&1 &
EV=$!
last=-1; last_change=$(date +%s)
while kill -0 $EV 2>/dev/null; do
  avail=$(awk '/MemAvailable/{print int($2/1048576)}' /proc/meminfo)
  p=$(pgrep -f "[_]_node:=central_sim_nodes" | head -1)
  rss=$([ -n "$p" ] && awk '/VmRSS/{print int($2/1048576)}' /proc/$p/status)
  n=$(grep -a "bay.b[12].bay_state_machine" $OUT/sim.log | grep -c insert_verified)
  [ "$n" != "$last" ] && { last=$n; last_change=$(date +%s); }
  echo "$(date +%T) inserts=$n avail_gb=$avail central_rss_gb=$rss" >> $OUT/watch.log
  if [ "$avail" -lt 8 ]; then echo "$(date +%T) STOP memory: available ${avail} GB" >> $OUT/run.log; break; fi
  if [ $(( $(date +%s) - last_change )) -gt 1200 ]; then echo "$(date +%T) STOP stall: no insert for 20 min at $n" >> $OUT/run.log; break; fi
  sleep 10
done
kill $EV 2>/dev/null; kill -INT -- -$LAUNCH; sleep 20; kill -KILL -- -$LAUNCH 2>/dev/null
wait $LAUNCH 2>/dev/null
echo "$(date +%T) done inserts=$(grep -a 'bay.b[12].bay_state_machine' $OUT/sim.log | grep -c insert_verified)" >> $OUT/run.log
