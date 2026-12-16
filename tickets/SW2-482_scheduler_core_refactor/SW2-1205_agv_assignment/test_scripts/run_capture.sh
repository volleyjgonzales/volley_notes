#!/usr/bin/env bash
# One system test with the scheduler's plan service calls recorded to a bag.
# Usage: DOMAIN=<n> OUT=<dir> run_capture.sh <minutes> <test_name> <launch args...>
set -u
WS=${WS:-/home/jon-gonzales/volley}
OUT=${OUT:?set OUT}
DOMAIN=${DOMAIN:?set DOMAIN}
limit=$1; filename=$2; shift 2
mkdir -p "$OUT" && cd "$OUT" || exit 1
set +u
# shellcheck disable=SC1091
source "$WS/install/setup.bash"
set -u
export ROS_AUTOMATIC_DISCOVERY_RANGE=LOCALHOST ROS_DOMAIN_ID=$DOMAIN ROS_LOG_DIR=$OUT/roslog
export FASTDDS_DEFAULT_PROFILES_FILE="$WS/.github/resources/fastdds_profiles.xml"
ros2 bag record -o "$OUT/plan_bag" --services /scheduler/plan > "$OUT/bag.log" 2>&1 &
bag_pid=$!
start=$(date +%s)
timeout --signal=INT --kill-after=60 "${limit}m" launch_test --junit-xml "$OUT/result.xml" \
  "$WS/src/system_tests/tests/$filename.py" "$@" > "$OUT/test.log" 2>&1
rc=$?
kill -TERM $bag_pid 2>/dev/null; sleep 5
echo "$(date +%T) $filename $* rc=$rc $(( ($(date +%s) - start) / 60 ))min head=$(git -C "$WS" rev-parse --short HEAD) failed_jobs=$(grep -c 'Failed job' "$OUT/test.log")" | tee "$OUT/summary.txt"
