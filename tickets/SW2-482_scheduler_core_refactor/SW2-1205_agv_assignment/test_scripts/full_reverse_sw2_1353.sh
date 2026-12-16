#!/usr/bin/env bash
# The PR #1108 system suite in reverse: sim-in-cloud fills, the extra pecos_all fills, then the nightly tests.
F=/tmp/sw2_1353_rev
WS=/home/jon-gonzales/volley
mkdir -p $F/nightly $F/one_agv
S=$F/summary.txt
echo "start $(date +%T) head=$(git -C $WS rev-parse --short HEAD)" >> $S
rm -rf /tmp/sw2_1324_sim/out
/tmp/sw2_1324_sim/run_all_rev.sh > $F/sim_runner.log 2>&1
grep "^rev1353_" /tmp/sw2_1324_sim/summary.txt | sed 's/^/C /' >> $S
sed 's/max_duration_s=21600.0/max_duration_s=43200.0/' $WS/src/system_tests/tests/system_fill_garage.py > $F/one_agv/system_fill_garage_12h.py
grep -c "43200" $F/one_agv/system_fill_garage_12h.py >> $S
(
  cd $F/one_agv && source $WS/install/setup.bash
  export ROS_AUTOMATIC_DISCOVERY_RANGE=LOCALHOST FASTDDS_DEFAULT_PROFILES_FILE=$WS/.github/resources/fastdds_profiles.xml
  export ROS_LOG_DIR=$F/one_agv/roslog ROS_DOMAIN_ID=40
  start=$(date +%s)
  timeout --signal=INT --kill-after=60 90m launch_test --junit-xml $F/one_agv/result.xml \
    $F/one_agv/system_fill_garage_12h.py layout:=5675_pecos_all n_agvs:=1 real_time_factor:=20 > $F/one_agv/test.log 2>&1
  rc=$?
  echo "B $(date +%T) system_fill_garage_12h 5675_pecos_all_1 rc=$rc $(( ($(date +%s) - start) / 60 ))min" >> $S
  pkill -INT -f "[r]os-args"; sleep 5; pkill -KILL -f "[r]os-args"
)
cat > $F/nightly/tests.txt <<'TESTS'
60|system_fill_garage layout:=5675_pecos_all n_agvs:=2 real_time_factor:=20
40|system_fill_garage layout:=5675_pecos_all n_agvs:=3 real_time_factor:=20
40|system_drain_garage layout:=5675_pecos_all n_agvs:=3 real_time_factor:=20
20|system_fill_garage layout:=5675_pecos_showcase n_agvs:=3 real_time_factor:=20
20|system_drain_garage layout:=5675_pecos_showcase n_agvs:=3 real_time_factor:=20
20|system_fill_garage layout:=5675_pecos_combined n_agvs:=2 real_time_factor:=10
20|system_drain_garage layout:=5675_pecos_combined n_agvs:=2 real_time_factor:=10
20|system_fill_garage layout:=5675_pecos_sandbox_qa n_agvs:=1 real_time_factor:=10
20|system_drain_garage layout:=5675_pecos_sandbox_qa n_agvs:=1 real_time_factor:=10
20|system_fill_garage layout:=5675_pecos_sandbox_eng n_agvs:=1 real_time_factor:=10
20|system_drain_garage layout:=5675_pecos_sandbox_eng n_agvs:=1 real_time_factor:=10
20|system_fill_garage layout:=38_gramercy n_agvs:=3 real_time_factor:=20
20|system_drain_garage layout:=38_gramercy n_agvs:=3 real_time_factor:=20
30|system_fill_garage layout:=550_w21st n_agvs:=1 real_time_factor:=20
30|system_drain_garage layout:=550_w21st n_agvs:=1 real_time_factor:=20
20|system_fill_garage layout:=175_e82nd n_agvs:=2 real_time_factor:=10
20|system_drain_garage layout:=175_e82nd n_agvs:=2 real_time_factor:=10
TESTS
OUT=$F/nightly /tmp/sw2_1324_nightly/run.sh $F/nightly/tests.txt > $F/nightly/runner.log 2>&1
sed 's/^/A /' $F/nightly/summary.txt >> $S
echo "ALL_DONE $(date +%T)" >> $S
