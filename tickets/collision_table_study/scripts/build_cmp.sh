set -e
W=/home/jon-gonzales/volley/build/common_ros
cd $W
ninja -t commands collision_table_comparison_tests | grep -E "collision_table_comparison_tests" > /tmp/ctstudy/cmp_cmds.txt
C=$(grep -- ' -c ' /tmp/ctstudy/cmp_cmds.txt | head -1 | sed -e 's/^sccache //' -e 's/-fsanitize=address//g' -e 's/-Werror//g' -e 's/-MD -MT [^ ]* -MF [^ ]*//' -e 's# -o [^ ]*# -o /tmp/ctstudy/cmp.o#')
eval "$C" 2>&1 | grep -E "error" -A3 | head -20
L=$(grep -v -- ' -c ' /tmp/ctstudy/cmp_cmds.txt | tail -1 | sed -e 's/^: && //' -e 's/ && :$//' -e 's/-fsanitize=address//g' -e 's/-Wl,--dependency-file=[^ ]*//' -e 's# CMakeFiles/[^ ]*\.o# /tmp/ctstudy/cmp.o#' -e 's# -o collision_table_comparison_tests# -o /tmp/ctstudy/cmp_tests#' -e "s# libcommon_ros_lib.so# $W/libcommon_ros_lib.so#")
eval "$L" 2>&1 | head -10
ls -la /tmp/ctstudy/cmp_tests | cut -c1-80
nm -D /tmp/ctstudy/cmp_tests | grep -c __asan || true
