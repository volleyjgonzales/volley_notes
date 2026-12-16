#!/usr/bin/env bash
# The seven sim-in-cloud v1 fills in sequence; a run stops after 10 min with no new patron event.
# Usage: run_all_sims.sh <label_prefix>; labels are <label_prefix>_<trays>t_<agvs>a.
set -u

PREFIX=${1:?usage: run_all_sims.sh <label_prefix>}
HERE=$(cd "$(dirname "$0")" && pwd)
WORK=${WORK:-/tmp/sw2_1205_sys}
D=${SIM_DIR:-$WORK/sim}
IDLE_LIMIT_MIN=${SIM_IDLE_LIMIT_MIN:-10}
CASES=${SIM_CASES:-"34:3 34:1 34:2 35:1 35:2 36:1 36:2"}
export WORK SIM_DIR=$D
mkdir -p "$D"

echo "start $(date +%T) prefix=$PREFIX head=$(git -C "${WS:-/home/jon-gonzales/volley}" rev-parse --short HEAD)" \
  >> "$D/summary.txt"
for case in $CASES; do
  t=${case%%:*}; a=${case##*:}
  name=${PREFIX}_${t}t_${a}a
  [ -d "$D/out_$name" ] && continue
  "$HERE/run_fill.sh" "$t" "$a" "$name" &
  runner=$!
  last=-1; idle=0
  while kill -0 $runner 2>/dev/null; do
    sleep 60
    n=$(grep -c "^Starting event" "$D/out_$name/events.log" 2>/dev/null)
    if [ "$n" = "$last" ]; then idle=$((idle + 1)); else idle=0; last=$n; fi
    if [ $idle -ge "$IDLE_LIMIT_MIN" ]; then
      echo "watchdog: no new event for $IDLE_LIMIT_MIN min at event $n" >> "$D/out_$name/events.log"
      pkill -INT -f "[e]xercise_sim_events"; pkill -INT -f "[r]os2 launch launcher sim.launch.py"; sleep 15
      pkill -f "[r]os-args"; pkill -f "[s]im.launch.py"; break
    fi
  done
  wait $runner 2>/dev/null; sleep 10
done
echo "ALL_DONE $(date +%T) prefix=$PREFIX" >> "$D/summary.txt"
