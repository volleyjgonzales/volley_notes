# Review brief: garage test plan for SW2-1457

You are reviewing a test plan, not code. The plan is `garage_test_plan.md` in this folder. It describes a
test on a real AGV in a garage: rotate it in place from the operator UI, record data, and decide from the
numbers which fix to pursue. Background is in `README.md` (sections 10 to 12 are the current conclusions).

## What I want from you

Find what would make this test fail to answer its questions, give a wrong answer, or go wrong on the day.
In order of importance:

1. **Experimental design.** Does each block measure what the plan says it measures? Look for confounds:
   something other than the rotation that could produce or hide a yaw offset (the arrival move, the reset
   move, the order in which cases run, the tape crossing at the node, sensor resolution, the timing of
   Volley's node accuracy sample). Is three repeats per case enough to separate 0.8° from 0.4° given the
   noise in the existing data (`rosbag/node_accuracy_20261210T1905Z.txt`)? Is anything missing that one
   extra move would have answered?
2. **Claims about the system.** Check the plan's statements against the code and config:
   - layout and headings: `/home/jon-gonzales/volley/src/config/site_config/layouts/5675_pecos_combined.yaml`,
     `/home/jon-gonzales/volley/src/agvhito/include/agvhito/conversions.hpp`,
     `/home/jon-gonzales/volley/src/common_py/common_py/layout.py`
   - whether a Move AGV from node 31 at heading 90 to node 8 at heading 0 is legal, and whether Volley sends
     it to the AGV as one order or two (`/home/jon-gonzales/volley/src/agvhito/src/order_assembler.cpp`,
     the planner under `/home/jon-gonzales/volley/src/planner`)
   - when node accuracy is sampled: `/home/jon-gonzales/volley/src/agvhito/src/sm/executing_order_state.cpp`
   - the yaw formula and sign: `/home/jon-gonzales/volley/src/agvhito/include/agvhito/magnetic_guide_sensor.hpp`
   - when the firmware resets its heading estimate, and which sensor pair it uses after a sideways move:
     `/home/jon-gonzales/repos/hito/hito-galaxybattleship-firmware/iNavMagDSII/inav_mag_ds.cpp`
   - the claim in Block C that accumulated heading error past 5° stops a move from completing:
     `/home/jon-gonzales/volley/src/agvhito/src/active_order.cpp`
3. **The two scripts**, `scripts/rosbag_rotation_table.py` and `scripts/mqtt_tap_table.py`. Logic errors
   that would give a wrong number in the table, especially: how the end of a movement is detected, the
   `turned` sum, `rate@tgt`, which node accuracy sample is attached to a request, and how rests are detected
   in the MQTT capture.
4. **The shell commands.** Quoting, flags, anything that would not do what the text says. You cannot run
   them; reason from the text.
5. **Safety and leaving the garage as found.** Anything the plan asks the operator to do that is riskier
   than it says.

## Rules

- Read only. The one file you may write is `codex_test_plan_review_progress.md` in this folder.
- No network and no ssh. Do not try to reach the garage.
- Append each finding to `codex_test_plan_review_progress.md` as soon as you have it, so nothing is lost if
  you are cut off. One finding per entry: what is wrong, the file and line that shows it, and what to change
  in the plan.
- Stop at 20 findings or when you have covered the five areas, whichever comes first. Prefer a few checked
  findings to many guesses. Mark each finding "checked in code" or "reasoned, not checked".
- Your final message is the review: findings ordered by how much they would change the test, then a short
  list of what you checked and found correct.
