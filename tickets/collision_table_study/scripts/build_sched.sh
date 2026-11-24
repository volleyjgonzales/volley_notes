set -e
W=/home/jon-gonzales/volley/build/scheduler
O=/tmp/ctstudy/sobj; mkdir -p $O
cd $W
strip() { sed -e 's/^sccache //' -e 's/-fsanitize=address//g' -e 's/-Werror//g' -e 's/-MD -MT [^ ]* -MF [^ ]*//'; }
i=0; pids=""
grep -- ' -c ' /tmp/ctstudy/sched_cmds.txt | grep scheduler_test_support.dir | while read -r line; do
  i=$((i+1)); echo "$line" | strip | sed -e "s# -o [^ ]*# -o $O/sup$i.o#" > $O/c$i.sh
done
ls $O/c*.sh | xargs -P 12 -I{} bash {} 2> $O/compile.err || true
T1=$(grep -- ' -c ' /tmp/ctstudy/sched_cmds.txt | grep retrieve_job_tests.dir | strip)
for t in retrieve_job_tests insert_job_tests; do
  echo "$T1" | sed -e "s# -o [^ ]*# -o $O/$t.o#" -e "s#jobs/retrieve_job_tests.cpp#jobs/$t.cpp#g" > $O/t_$t.sh
done
ls $O/t_*.sh | xargs -P 4 -I{} bash {} 2>> $O/compile.err || true
LNK=$(tail -1 /tmp/ctstudy/sched_cmds.txt | sed -e 's/^: && //' -e 's/ && :$//' -e 's/-fsanitize=address//g' -e 's/-Wl,--dependency-file=[^ ]*//')
for t in retrieve_job_tests insert_job_tests; do
  echo "$LNK" | sed -e "s# CMakeFiles/retrieve_job_tests.dir/[^ ]*\.o# $O/$t.o $O/sup*.o#" -e "s# -o retrieve_job_tests# -o /tmp/ctstudy/$t#" -e 's# libscheduler_test_support.a##' > $O/l_$t.sh
  bash $O/l_$t.sh 2>> $O/link.err || true
done
ls -la /tmp/ctstudy/*_job_tests; grep -c error $O/compile.err $O/link.err || true; nm -D /tmp/ctstudy/retrieve_job_tests | grep -c __asan || true
