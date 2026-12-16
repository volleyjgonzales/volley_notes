# Design review round 2: is a stage-level strategy layer worth having as well?

Read-only. Your previous answer proposed two decision-level seams (residual AGV matching; tray parking
choice). The owner now asks, in his words:

"Review if the work done on PR 2 can still be helpful. It was said to mainly do orchestration, but are there
other solutions to the orchestration strategy? Does it make sense to abstract that? We could also blend in
these lower-level swappable functions as a second layer of configuration. I'm not sure if this makes sense;
do a rigorous design review of what makes sense."

Original PR 2 = remote branch `origin/jmg/SW2-1461/assignment-solver-interface` (stage-level abstract solver
classes, factories, ROS parameters); diff it against `jmg/SW2-484/tray-assignment-returned-plan`.

Do this:
1. Measure, with line counts and file:line references in this worktree, how much of each stage
   (`tray_assignment.cpp`, `agv_assignment.cpp` + `matching.cpp` + `move_ordering.cpp`) is orchestration
   strategy versus mechanics any strategy needs (working state, DAG writing, validation). Test the earlier
   "80% would be repeated" claim instead of repeating it.
2. List genuinely different orchestration strategies per stage (batch / rolling horizon, global assignment
   over the DAG, backtracking over tray choices, joint tray+AGV planning, external optimiser). For each: is
   the PR 1 stage signature `Input -> Expected<AssignedPlan>` already a sufficient seam, and what would the
   PR 2 classes/factories/ROS params add beyond it?
3. Compare: A decision functions only; B stage-level interface only; C two layers (stage strategy whose
   default takes the decision functions); D stage-level seam as a function type matching the existing free
   function plus decision functions; E anything better. Concrete costs: lines, tests, API surface, risk of
   freezing the wrong abstraction, how selection is validated.
4. Which parts of the PR 2 branch are worth keeping (name files) and which not.
5. Recommendation with declarations, where selection happens, tests proving each seam, commit order on top of
   this stack. Default plans stay identical.
6. Strongest argument against your recommendation. Also say if you would now change anything in your round-1
   design (for example, you left empty-tray choice and prescribed routing fixed: still right?).

Under 900 words plus declarations. Lead with the recommendation.
