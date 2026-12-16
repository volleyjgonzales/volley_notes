#!/usr/bin/env bash
# Local replay of .github/workflows/.call-site-scenario-tests.yml (nightly), sequential, one test per line.
# Usage: run_nightly.sh [tests.txt]; lines are "<minutes>|<test_name> <launch args...>".
set -u

WS=${WS:-/home/jon-gonzales/volley}
OUT=${OUT:-${WORK:-/tmp/sw2_1205_sys}/nightly}
TESTS=$(realpath "${1:-$OUT/tests.txt}")
mkdir -p "$OUT/results" && cd "$OUT" || exit 1
set +u
# shellcheck disable=SC1091
source "$WS/install/setup.bash"
set -u
export ROS_AUTOMATIC_DISCOVERY_RANGE=LOCALHOST
export FASTDDS_DEFAULT_PROFILES_FILE="$WS/.github/resources/fastdds_profiles.xml"
echo "start $(date +%T) head=$(git -C "$WS" rev-parse --short HEAD) tests=$TESTS" | tee -a "$OUT/summary.txt"
idx=0
while IFS='|' read -r limit line; do
  [[ -z "$line" || "$limit" == \#* ]] && continue
  read -r filename rest <<< "$line"
  name="${idx}_${filename}_$(echo "$rest" | sed 's/layout:=//;s/ n_agvs:=/_/;s/ real_time_factor:=.*//')"
  export ROS_LOG_DIR="$OUT/roslog/$name" ROS_DOMAIN_ID=$(( idx % 102 ))
  mkdir -p "$ROS_LOG_DIR"
  start=$(date +%s)
  # shellcheck disable=SC2086
  timeout --signal=INT --kill-after=60 "${limit}m" launch_test --junit-xml "results/$name.xml" \
    "$WS/src/system_tests/tests/$filename.py" $rest > "$OUT/$name.log" 2>&1
  rc=$?
  echo "$(date +%T) $name rc=$rc $(( ($(date +%s) - start) / 60 ))min (CI limit ${limit}min)" | tee -a "$OUT/summary.txt"
  pkill -INT -f "[r]os-args" ; sleep 5; pkill -KILL -f "[r]os-args"
  sleep 2; rm -f /dev/shm/fastdds_* /dev/shm/sem.fastdds_* /dev/shm/fastrtps_* /dev/shm/sem.fastrtps_*
  idx=$((idx + 1))
done < "$TESTS"
echo DONE | tee -a "$OUT/summary.txt"
