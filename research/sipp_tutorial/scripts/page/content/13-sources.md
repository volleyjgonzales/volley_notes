## Sources and further reading

The list is in the order to read it. Each entry says what it is good for.

### The method

1. **Phillips and Likhachev, "SIPP: Safe Interval Path Planning for Dynamic Environments", ICRA 2011.**
   [PDF](https://www.cs.cmu.edu/~maxim/files/sipp_icra11.pdf). The source of everything up to
   [How much smaller the search is](#how-much-smaller-the-search-is): the definitions and assumptions
   (Section III), the search and `getSuccessors` (Fig. 4 and 5), the expansion example (Fig. 6 and 7), three short
   proofs (Section III-B) and the comparison with HCA* on a PR2 (Section V). Read it after this page's theory
   sections; the notation here keeps the paper's terms.
2. **ROS wiki, `sbpl_dynamic_planner`.**
   [Package page](https://mirror.umd.edu/roswiki/sbpl_dynamic_planner.html). The authors' implementation as a ROS
   package. Useful for what a real planner needs as input (start, goal, a static costmap, predicted obstacle
   trajectories, motion primitives with a time resolution, a robot that can wait in place) and for the note that its
   search is a modified ARA*, an anytime variant, over (x, y, heading, interval).
3. **Silver, "Cooperative Pathfinding", AIIDE 2005** (reference [10] of the SIPP paper, which lists it as
   "Collaborative pathfinding"). The space-time A* (HCA*) that
   [Planning with time as a dimension](#planning-with-time-as-a-dimension) describes and that the SIPP paper measures
   itself against. The SIPP paper notes that it was designed for many robots and also applies to moving obstacles,
   with the same guarantees and assumptions (Section II); for many robots, see
   [From one robot to many: prioritized planning](#from-one-robot-to-many-prioritized-planning). This page did not
   read it; what is said here about it comes from the SIPP paper.

### Code to run

4. **atb033/multi_agent_path_planning, folder `centralized/sipp`** (Python, MIT licence).
   [Repository](https://github.com/atb033/multi_agent_path_planning). Short enough to read in an evening, and
   `multi_sipp.py` runs prioritized planning over YAML inputs with an animation. Read it as a sketch, not as the
   paper: its $g$ counts steps rather than time, its open list is a plain list taken from the front, it keeps $g$ and
   the parent per cell rather than per (cell, safe interval), and it does not check swaps along a motion. So the
   paper's guarantees do not carry over to it.
5. **eartser/sipp-mapf.** [Repository](https://github.com/eartser/sipp-mapf). A SIPP implementation whose name points
   at multi-agent path finding. Not read for this page.
6. **pathplanning/sipp-ip.** [Repository](https://github.com/pathplanning/sipp-ip). By its name, the code of SIPP-IP,
   the method of entry 7. Not read for this page.

### Later papers

7. **Ali and Yakovlev, "Safe Interval Path Planning With Kinodynamic Constraints", AAAI 2023**, arXiv 2302.00776.
   [Readable HTML](https://ar5iv.labs.arxiv.org/html/2302.00776). The first paper to read after the original. It
   states SIPP's assumptions precisely, shows with a four-cell example that SIPP becomes incomplete when the robot
   cannot stop at once, and fixes it with SIPP-IP, whose states are intervals of possible arrival times.
   [Where the assumptions matter](#where-the-assumptions-matter) uses its example.
8. **Yakovlev, Andreychuk and Stern, "Revisiting Bounded-Suboptimal Safe Interval Path Planning", ICAPS 2020**,
   arXiv 2006.01195. [HTML](https://ar5iv.labs.arxiv.org/html/2006.01195). Why inflating the heuristic, the usual way
   to speed up A*, can make SIPP find no plan at all, and three remedies: duplicate states, re-expansions and focal
   search.
9. **Yakovlev and Andreychuk, "Towards Time-Optimal Any-Angle Path Planning With Dynamic Obstacles", ICAPS 2021**,
   arXiv 2104.06681. [HTML](https://ar5iv.labs.arxiv.org/html/2104.06681). SIPP with time as a real number: its
   Fig. 1 shows a cell blocked from 0.2 to 1.8 rather than for whole timesteps, because of the radii of the robot and
   the obstacle. Read it with [Safe intervals](#safe-intervals).
10. **Thomas, Shimony, Ruml, Karpas, Shperberg and Coles, "Optimal Planning in a Dynamic World"**, arXiv 2610.03312
    (October 2026). [HTML](https://arxiv.org/html/2610.03312). Recent work on finding the optimal plan as a function
    of the start time. Relevant to our code because it puts safe intervals on motions as well as on configurations
    and writes them right-open, $[a, b)$. Only its first sections were read for this page.

### Related notes in this repository

- [MG-TAPF paper walkthrough](../mg_tapf_paper_walkthrough/README.md): paths in time, vertex and edge (swap)
  collisions, and a space-time A* extended to a sequence of goals, in another paper's notation (its steps 2 and 3).
- [Action dependency graphs](../action_dependency_graph/README.md): what happens after planning, when the timed plans
  of several AGVs are executed and must keep their order even when an AGV runs late (its chapter 2 shows why
  following the clock fails).
- [Scheduler study site, motion planning](../../presentations/scheduler_package/site/dist/index.html#mp-safe-interval-planning):
  how our planner searches one AGV move and where the safe interval table sits, written from the code rather than
  from the paper.
