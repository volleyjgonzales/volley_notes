set -e
cd /tmp/ctstudy
W=/home/jon-gonzales/volley/build/common_ros
C=$(sed -n 1p cmds.txt | sed -e 's/^sccache //' -e 's/-fsanitize=address//g' -e 's/-Werror//g' -e 's/-W[a-z=0-9-]*//g' -e 's/ -o [^ ]*/ -o \/tmp\/ctstudy\/bench.o/' -e 's/ -c [^ ]*/ -c \/tmp\/ctstudy\/bench.cpp/' -e 's/-MD -MT [^ ]* -MF [^ ]*//')
L=$(sed -n 2p cmds.txt | sed -e 's/^: && //' -e 's/ && :$//' -e 's/-fsanitize=address//g' -e 's/-Wl,--dependency-file=[^ ]*//' -e 's# CMakeFiles/[^ ]*\.o# /tmp/ctstudy/bench.o#' -e 's/ -o collision_geometry_tests/ -o \/tmp\/ctstudy\/bench/' -e 's#[^ ]*libgtest_main.a##' -e 's#[^ ]*libgtest.a##' -e "s# libcommon_ros_lib.so# $W/libcommon_ros_lib.so#")
(cd $W && eval "$C") 2>&1 | grep -E "error|Error" -A5 | head -60
eval "$L" 2>&1 | head -30
ls -la /tmp/ctstudy/bench
