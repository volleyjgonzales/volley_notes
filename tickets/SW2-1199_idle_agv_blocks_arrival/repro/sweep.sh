# usage: sweep.sh <A|B|C> "<payload list>" ; run inside the container from the workspace root
n=$1; shift; payloads=($1)
f=src/planner/scheduler/test/scenarios/plan/retrieve_job/Nov10$n.yaml
cp $f /tmp/Nov10$n.yaml.orig
for k in 1 2 3 4 6 8 12; do
  [ $k -gt ${#payloads[@]} ] && break
  { echo "test: RetrieveJob.Nov10$n"; echo "description: sweep"; echo "initial_state: 5675_pecos_showcase/nov10_$n"; echo "request:"; echo "  jobs:"; for p in "${payloads[@]:0:$k}"; do echo "  - type: RETRIEVE"; echo "    payload: 00000000-0000-0000-0000-0000000000$p"; done; echo "  - type: REBALANCE_GARAGE"; } > $f
  echo "-- $n first $k retrieves:"
  for i in $(seq 1 12); do build/scheduler/retrieve_job_tests --gtest_filter=RetrieveJob.Nov10$n 2>&1 | grep -E "^(AGV Assign|Failed to assign|Pre-motion)" | sort -u | sed -E "s/Task ID: [0-9]+ //; s/.*(same node as a[0-9]).*/\1/; s/.*(Cannot find path.*)/\1/; s/.*(idle there).*/\1/" | head -1; done | sort | uniq -c
done
cp /tmp/Nov10$n.yaml.orig $f
