#!/usr/bin/env bash
# SW2-1205 tip system run, second part (rerun): the 1-AGV 12-hour pecos_all fill, then the 17 nightly tests.
# Stale FastDDS shared-memory files from killed sim processes are removed before each test.
set -u
WS=${WS:-/home/jon-gonzales/volley}
WORK=${WORK:-/tmp/sw2_1205_sys}
HERE=$(cd "$(dirname "$0")" && pwd)
S=$WORK/tip_summary.txt
SUFFIX=${SUFFIX:-_rerun}
export WS WORK
echo "restart $(date +%T) head=$(git -C "$WS" rev-parse --short HEAD) suffix=$SUFFIX" >> "$S"
rm -f /dev/shm/fastdds_* /dev/shm/sem.fastdds_* /dev/shm/fastrtps_* /dev/shm/sem.fastrtps_*

F=$WORK/one_agv$SUFFIX
mkdir -p "$F"
sed 's/max_duration_s=21600.0/max_duration_s=43200.0/' "$WS/src/system_tests/tests/system_fill_garage.py" \
  > "$F/system_fill_garage_12h.py"
echo "B sed matches: $(grep -c 43200 "$F/system_fill_garage_12h.py")" >> "$S"
(
  cd "$F" || exit 1
  set +u
  # shellcheck disable=SC1091
  source "$WS/install/setup.bash"
  set -u
  export ROS_AUTOMATIC_DISCOVERY_RANGE=LOCALHOST FASTDDS_DEFAULT_PROFILES_FILE=$WS/.github/resources/fastdds_profiles.xml
  export ROS_LOG_DIR=$F/roslog ROS_DOMAIN_ID=40
  start=$(date +%s)
  timeout --signal=INT --kill-after=60 90m launch_test --junit-xml "$F/result.xml" \
    "$F/system_fill_garage_12h.py" layout:=5675_pecos_all n_agvs:=1 real_time_factor:=20 > "$F/test.log" 2>&1
  rc=$?
  echo "B $(date +%T) system_fill_garage_12h 5675_pecos_all_1 rc=$rc $(( ($(date +%s) - start) / 60 ))min" >> "$S"
  pkill -INT -f "[r]os-args"; sleep 5; pkill -KILL -f "[r]os-args"
)

sleep 2; rm -f /dev/shm/fastdds_* /dev/shm/sem.fastdds_* /dev/shm/fastrtps_* /dev/shm/sem.fastrtps_*
N=$WORK/nightly$SUFFIX
mkdir -p "$N"
{ echo "60|system_fill_garage layout:=5675_pecos_all n_agvs:=2 real_time_factor:=20"; cat "$HERE/nightly_tests.txt"; } \
  > "$N/tests.txt"
OUT=$N "$HERE/run_nightly.sh" "$N/tests.txt" > "$N/runner.log" 2>&1
sed 's/^/A /' "$N/summary.txt" >> "$S"
echo "ALL_DONE $(date +%T)" >> "$S"
