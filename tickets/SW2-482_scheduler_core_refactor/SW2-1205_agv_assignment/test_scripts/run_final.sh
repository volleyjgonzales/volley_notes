#!/usr/bin/env bash
# SW2-1205 final run on the PR tip, from a source copy outside the workspace:
# sanitizers, 12-hour 1-AGV fill, 17 nightly tests, seven sim fills.
set -u
export WS=${WS:-/home/jon-gonzales/sw2_1205_ws} WORK=${WORK:-/tmp/sw2_1205_sys}
B=$WORK/bin
S=$WORK/final_summary.txt
A=/home/jon-gonzales/sw2_1205_asan
clean_shm() { rm -f /dev/shm/fastdds_* /dev/shm/sem.fastdds_* /dev/shm/fastrtps_* /dev/shm/sem.fastrtps_*; }

until grep -q '^BUILD_RC=' "$WORK/final_build.log"; do sleep 15; done
echo "start $(date +%T) source=$(cat "$WS/SOURCE_COMMIT") $(grep '^BUILD_RC=' "$WORK/final_build.log")" >> "$S"
grep -q '^BUILD_RC=0' "$WORK/final_build.log" || { echo "ABORT build failed" >> "$S"; exit 1; }

(
  cd "$WS" || exit 1
  rm -rf "$A"
  set +u
  # shellcheck disable=SC1091
  source "$WS/install/setup.bash"
  set -u
  SAN="-fsanitize=address,undefined -fno-omit-frame-pointer"
  colcon --log-base "$A/log" build --packages-select planner_core motion_planner scheduler \
    --build-base "$A/build" --install-base "$A/install" \
    --cmake-args "-DCMAKE_C_FLAGS=$SAN" "-DCMAKE_CXX_FLAGS=$SAN" -DWARNINGS_AS_ERRORS=OFF \
    > "$WORK/final_asan_build.log" 2>&1
  echo "S $(date +%T) sanitizer build rc=$?" >> "$S"
  set +u
  # shellcheck disable=SC1091
  source "$A/install/setup.bash"
  set -u
  export ASAN_OPTIONS=new_delete_type_mismatch=0:detect_leaks=0:halt_on_error=1
  export UBSAN_OPTIONS=print_stacktrace=1:halt_on_error=1 ROS_AUTOMATIC_DISCOVERY_RANGE=LOCALHOST
  colcon --log-base "$A/log" test --packages-select planner_core scheduler \
    --build-base "$A/build" --install-base "$A/install" > "$WORK/final_asan_test.log" 2>&1
  echo "S $(date +%T) sanitizer test rc=$?" >> "$S"
  colcon test-result --test-result-base "$A/build" 2>&1 | tail -3 | sed 's/^/S /' >> "$S"
  echo "S sanitizer report files: $(grep -rlE 'ERROR: AddressSanitizer|runtime error:' "$A/log" "$A/build"/*/Testing "$A/build"/*/test_results 2>/dev/null | wc -l)" >> "$S"
)
clean_shm

SUFFIX=_final "$B/run_tip_system_part2.sh"
grep -E '^(B|A) ' "$WORK/tip_summary.txt" >> "$S"
echo "system tests done $(date +%T)" >> "$S"
clean_shm

"$B/run_all_sims.sh" final > "$WORK/final_sim_runner.log" 2>&1
grep '^final_' "$WORK/sim/summary.txt" | sed 's/^/C /' >> "$S"
echo "ALL_DONE $(date +%T)" >> "$S"
