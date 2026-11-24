#!/bin/bash
# usage: record_plans.sh <out_dir>  records /scheduler/plan/_service_event until <out_dir>/run.log says done
cd ~/volley && source install/setup.bash >/dev/null 2>&1
export ROS_DOMAIN_ID=85 ROS_AUTOMATIC_DISCOVERY_RANGE=LOCALHOST
OUT=$1
ros2 bag record -o $OUT/plans_bag_$(date +%H%M%S) --services /scheduler/plan > $OUT/record.log 2>&1 &
REC=$!
while ! grep -q "done" $OUT/run.log 2>/dev/null; do sleep 10; done
kill -INT $REC; wait $REC 2>/dev/null
