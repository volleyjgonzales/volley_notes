# Safe interval path planning (SIPP)

This page explains Safe Interval Path Planning, the method of Phillips and Likhachev, "SIPP: Safe Interval Path
Planning for Dynamic Environments" (ICRA 2011), and follows that paper's definitions, pseudo-code and proofs. It
starts from the planning problem and builds the method one idea per section. The last theory sections say where its
guarantees stop holding, and the final section maps the method to our motion planner.

## Summary

A robot must cross a space that obstacles move through on predicted trajectories. Planning with time as a dimension
handles this exactly, but it needs one state for every place and every timestep, which is far too many. SIPP rests on
one observation: at any configuration, time splits into a few **safe intervals**, stretches in which nothing is
there, separated by the times when an obstacle is. SIPP makes one search state per configuration and safe interval,
and stores with each state the earliest time the robot can be in it. To expand a state, it waits just long enough to
reach each safe interval of each neighbour as early as possible. A* over these states returns a plan as fast as the
one planning with time finds, provided the cost is time, the robot can wait anywhere and stop at once, and the
heuristic is consistent.

The facts worth remembering:

- A state is a configuration and a safe interval, $s = (v, I)$; its time $t(s)$ is stored with it, not part of what
  identifies it. See [The SIPP state](#the-sipp-state).
- A successor's time is the earliest arrival inside the target interval, $t' = \max(t_{lo}, a')$, followed by a
  collision check of the move. See [Expansion: wait and move](#expansion-wait-and-move).
- Arriving earlier in a safe interval never loses a successor (the paper's Theorem 1), which is why one state per
  interval is enough. See [Why it is correct](#why-it-is-correct).
- A configuration that obstacles pass through $n_{pass}$ times has at most $n_{pass} + 1$ safe intervals (Theorem 3), so the search is
  much smaller than with time as a dimension. See [How much smaller the search is](#how-much-smaller-the-search-is).
- The guarantees rest on those four assumptions, and without any one of them there is an example where SIPP fails. See
  [Where the assumptions matter](#where-the-assumptions-matter) and, for our code, [SIPP in our code](#sipp-in-our-code).

## How to read this page

**Beforehand.** You need to know what a graph and a shortest path are. A* is recalled from scratch in
[The problem: moving obstacles](#the-problem-moving-obstacles), with the facts later sections rely on. Nothing else
is assumed.

**The figures compute what they show.** Every number, interval and plan in a figure comes from the search code that
ships inside the page (`engine.js`), run on one of a few named example worlds. Nothing is drawn by hand. Most figures
can be changed: a slider moves a time or an obstacle, a menu switches between two planners, and step controls replay
a search one expansion at a time (the ← and → keys step it too while the pointer is over the figure). Each figure has
a **Full screen** button, which gives the drawing the whole window with zoom and the controls in a side panel. The
caption under each figure says in full sentences what the picture shows.

**The symbols have cards.** Every symbol in the text is listed in [Notation and variables](#notation-and-variables).
Hover over a symbol, or tap it, to see its card: what it means, its type, and its name in the paper. <kbd>g</kbd>
opens the whole list.

**A first read.** Read the sections in order up to [The search](#the-search): the problem, planning with time, safe
intervals, the state, the expansion and the search. Skim [Notation and variables](#notation-and-variables) and come
back to it when a symbol is unclear. On a first read the proofs in [Why it is correct](#why-it-is-correct) can be
taken on trust, and the counterexamples in [Where the assumptions matter](#where-the-assumptions-matter) read for
their conclusions. If you maintain the planner, read [SIPP in our code](#sipp-in-our-code) last, and in full. Each
section ends with a few questions; their answers open with a click.
