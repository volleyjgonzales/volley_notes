#!/usr/bin/env bash
# Local replay of one sim-in-cloud v1 fill (run_batch_job.sh's launch flags; no recording, no vis).
# Usage: run_fill.sh <trays> <agvs> <label>; inputs and results under $SIM_DIR.
set -u

TRAYS=${1:?usage: run_fill.sh <trays> <agvs> <label>}
AGVS=${2:?usage: run_fill.sh <trays> <agvs> <label>}
LABEL=${3:?usage: run_fill.sh <trays> <agvs> <label>}

WS=${WS:-/home/jon-gonzales/volley}
WORK=${WORK:-/tmp/sw2_1205_sys}
D=${SIM_DIR:-$WORK/sim}
LAYOUT=${LAYOUT:-5675_pecos_all}
S3=${S3_URI:-s3://volley-sim-in-cloud/$LAYOUT/v1}
LIMIT=${SIM_WALL_LIMIT_S:-3600}
RTF=${SIM_RTF:-10.0}
DOMAIN=${SIM_ROS_DOMAIN_ID:-75}

SCEN=${LAYOUT}_empty_start_in_auto_${TRAYS}_trays_${AGVS}_agvs
EVENTS=${LAYOUT}_events_fill_${TRAYS}_trays
OUT=$D/out_$LABEL

if [ -e "$OUT" ]; then
  echo "$OUT exists; pick another label or remove it" >&2
  exit 2
fi
mkdir -p "$D" "$OUT"

for f in "scenarios/$SCEN" "events/$EVENTS"; do
  local_file=$D/$(basename "$f").yaml
  if [ ! -s "$local_file" ]; then
    aws s3 cp "$S3/$f.yaml" "$local_file" || { echo "cannot fetch $S3/$f.yaml" >&2; exit 1; }
  fi
done

mkdir -p "$D/prefix/share/ament_index/resource_index/packages" "$D/prefix/share/scenario/scenarios"
touch "$D/prefix/share/ament_index/resource_index/packages/scenario"
ln -sfn "$WS/install/scenario/lib" "$D/prefix/lib"
cp "$D/$EVENTS.yaml" "$D/prefix/share/scenario/scenarios/"

set +u
# shellcheck disable=SC1091
source "$WS/install/setup.bash"
set -u
export ROS_DOMAIN_ID=$DOMAIN ROS_AUTOMATIC_DISCOVERY_RANGE=LOCALHOST
export FASTDDS_DEFAULT_PROFILES_FILE=$WS/.github/resources/fastdds_profiles.xml

start=$(date +%s)
INSTALLATION_ID=1 LAYOUT=$LAYOUT timeout "$LIMIT" ros2 launch launcher sim.launch.py \
  "scenario:=$D/$SCEN.yaml" enable_dispatch_charging_mode:=false record_artifacts:=false \
  vis:=false rviz:=false "real_time_factor:=$RTF" > "$OUT/sim.log" 2>&1 &
sim_pid=$!
AMENT_PREFIX_PATH=$D/prefix:$AMENT_PREFIX_PATH PYTHONUNBUFFERED=1 timeout "$LIMIT" \
  ros2 run scenario exercise_sim_events -l "$LAYOUT" -e "$EVENTS" -o "$OUT/events.csv" > "$OUT/events.log" 2>&1
rc=$?
echo "events exit: $rc" | tee -a "$OUT/events.log"
kill -INT $sim_pid 2>/dev/null; sleep 10; pkill -f "ros2 launch launcher sim.launch.py" 2>/dev/null; wait
pkill -INT -f "[r]os-args"; sleep 5; pkill -KILL -f "[r]os-args"
wall_min=$(( ($(date +%s) - start) / 60 ))

expected=$(grep -c 'type: patron_arrival' "$D/$EVENTS.yaml")
inserts_ok=0
sim_fill_s=NA
if [ -s "$OUT/events.csv" ]; then
  inserts_ok=$(tr -d '\r' < "$OUT/events.csv" | grep -c ',SUCCESS$')
  sim_fill_s=$(awk -F, 'NR > 1 && $3 > 0 && $5 > 0 {
      if (min == "" || $3 < min) min = $3; if ($5 > max) max = $5 }
    END { if (min == "") print "NA"; else printf "%.0f", max - min }' "$OUT/events.csv")
fi
failed_jobs=$(grep -c 'Failed job' "$OUT/sim.log")
nocost=$(grep -c 'no AGV has a cost' "$OUT/sim.log")
blocked=$(grep -c 'command blocked' "$OUT/sim.log")
watchdog=$(grep -c '^watchdog' "$OUT/events.log")

if [ "$rc" -eq 0 ] && [ "$inserts_ok" -eq "$expected" ] && [ "$failed_jobs" -eq 0 ] \
  && [ "$nocost" -eq 0 ] && [ "$blocked" -eq 0 ]; then
  verdict=PASS
else
  verdict=FAIL
fi
echo "$LABEL $verdict rc=$rc wall=${wall_min}min sim_fill=${sim_fill_s}s inserts=$inserts_ok/$expected" \
  "failed_jobs=$failed_jobs nocost=$nocost blocked=$blocked watchdog=$watchdog" | tee -a "$D/summary.txt"
exit "$rc"
