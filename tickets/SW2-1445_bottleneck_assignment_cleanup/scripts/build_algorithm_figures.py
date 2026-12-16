"""SW2-1445 figures 02 to 05: how the scheduler's bottleneck assignment picks an AGV for each ready tray move.
Drawn with the scheduler_package SVG kit (light theme), like tickets/SW2-1324_rebalance_fewer_agvs_than_bays.

Usage: python3 scripts/build_algorithm_figures.py
  -> figures/02_cost_matrix, 03_cost_limit_search, 04_matching_search, 05_uneven_sides, .svg and .png
     (headless Chrome, 1.5x)

The example is the one of figure 01 (build_scene_figure.py): AGVs 5, 7, 9, tray moves 0, 1, 2, costs in COSTS.
Every fact the figures state (the bottleneck assignment, the probes of the cost limit search, the greedy first pass and the augmenting path at
25 s, the uneven cases) is recomputed by check_facts() with a Python copy of the C++ in
src/planner/scheduler/src/task_planning/agv_assignment/bottleneck_assignment.cpp (PR #1145, d09de45a0). The C++
walks std::unordered_map and std::unordered_set, so the order of the greedy first pass is not fixed; figure 04 draws
one order and check_facts() runs every order.
"""
import bisect
import itertools
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
TICKET = HERE.parent
sys.path.insert(0, str(TICKET.parents[1] / "presentations" / "scheduler_package" / "scripts" / "diagrams"))
import theme  # noqa: E402

LIGHT = dict(
    bg="#FFFFFF", bg_deep="#F1F5F9", card="#F8FAFC", card_hi="#E2E8F0", muted_bg="#E2E8F0", grid="#E2E8F0",
    fg="#0F172A", fg2="#334155", muted="#64748B", faint="#94A3B8", border="#94A3B8", border_soft="#CBD5E1",
    green="#15803D", sky="#0369A1", violet="#6D28D9", amber="#B45309", red="#B91C1C", teal="#0F766E",
    pink="#BE185D", yellow="#A16207", blue="#1D4ED8",
)
for name, value in LIGHT.items():
    setattr(theme.T, name, value)


def tint(hex_color: str, alpha: float, over: str = LIGHT["card"]) -> str:
    a = [int(hex_color[i:i + 2], 16) for i in (1, 3, 5)]
    b = [int(over[i:i + 2], 16) for i in (1, 3, 5)]
    return "#" + "".join(f"{round(b[i] + (a[i] - b[i]) * alpha):02X}" for i in range(3))


theme.T.tint = staticmethod(tint)

from components import frame, label_pill, num_badge  # noqa: E402
from svgkit import Doc, wrap  # noqa: E402
from theme import S, T  # noqa: E402

AGVS = (5, 7, 9)
MOVES = (0, 1, 2)
COSTS = {(5, 0): 10, (5, 1): 30, (5, 2): 25,
         (7, 0): 12, (7, 1): 40, (7, 2): 35,
         (9, 0): 28, (9, 1): 20, (9, 2): 45}
BOTTLENECK = {5: 2, 7: 0, 9: 1}
NEAREST_FIRST = [(5, 0), (9, 1), (7, 2)]          # in the order nearest-first picks them
LIMIT = 25
PROBES = [28, 20, 25]
FIRST_PASS = {5: 0, 7: None, 9: 1}               # figure 04: one possible result of the first pass at 25 s
PATH = [7, 0, 5, 2]                               # AGV 7, move 0, AGV 5, move 2

C_AGV, C_MOVE, C_PAIR, C_PATH, C_OK, C_BAD = T.green, T.amber, T.violet, T.sky, T.green, T.red
C_BOTTLENECK = T.red                                  # as in figure 01


# ---- a Python copy of bottleneck_assignment.cpp, used only to check the figures ----

def find_matching(agvs, moves, edges, edge_order=None, pick=min):
    """FindMaximumCardinalityMatching. Returns (matching or None, first pass result, path used or None)."""
    match = {a: None for a in agvs}
    previous = {m: None for m in moves}
    pending_agvs, pending_moves = set(agvs), set()
    matched_agv = lambda m: next((a for a, mm in match.items() if mm == m), None)
    for a, m in (edge_order or sorted(edges)):                      # MakeInitialSearchState
        if match[a] is None and matched_agv(m) is None:
            match[a] = m
            pending_agvs.discard(a)
    first_pass, path = dict(match), None
    while pending_agvs or pending_moves:
        if pending_agvs:                                            # ExtendSearchFromAgv
            a = pick(pending_agvs)
            for m in moves:
                if (a, m) in edges and previous[m] is None:
                    previous[m] = a
                    pending_moves.add(m)
            pending_agvs.discard(a)
            continue
        m = pick(pending_moves)                                     # ExtendSearchFromTrayMove
        a = matched_agv(m)
        if a is not None:
            pending_agvs.add(a)
            pending_moves.discard(m)
            continue
        path = [m]                                                  # MatchOneMoreAgv
        while True:
            a = previous[m]
            path.append(a)
            old, match[a] = match[a], m
            if old is None:
                break
            m = old
            path.append(m)
        pending_agvs = {a for a in agvs if match[a] is None}        # RestartSearch
        pending_moves = set()
        previous = {m: None for m in moves}
    smaller_side_matched = (all(match[a] is not None for a in agvs) if len(agvs) <= len(moves)
                            else all(matched_agv(m) is not None for m in moves))
    return (match if smaller_side_matched else None), first_pass, (path[::-1] if path else None)


def solve(agvs, moves, costs):
    """SolveBottleneckAssignment. Returns (matching, cost limit, probed limits)."""
    agvs_with_costs = [a for a in agvs if any(e[0] == a for e in costs)]
    candidates = sorted(set(costs.values()))
    probes = []

    def match_at(limit):
        return find_matching(agvs_with_costs, moves, {e for e, c in costs.items() if c <= limit})[0]

    class Feasible:                                                 # std::ranges::lower_bound on feasibility
        def __getitem__(self, i):
            probes.append(candidates[i])
            return match_at(candidates[i]) is not None

        def __len__(self):
            return len(candidates)

    i = bisect.bisect_left(Feasible(), True)
    return (match_at(candidates[i]), candidates[i], probes) if i < len(candidates) else (None, None, probes)


def uneven_cases():
    """The three cases of figure 05, cut from the shared example."""
    return [
        dict(key="A", title="More AGVs than tray moves", agvs=AGVS, moves=(1, 2),
             costs={e: c for e, c in COSTS.items() if e[1] != 0},
             text="Every tray move is matched. AGV 7 has costs and stays unmatched: the result maps it to "
                  "nullopt, and the caller records it without a tray move."),
        dict(key="B", title="More tray moves than AGVs", agvs=(5, 7), moves=MOVES,
             costs={e: c for e, c in COSTS.items() if e[0] != 9},
             text="Every AGV is matched. Move 1 stays unmatched and does not appear in the result."),
        dict(key="C", title="AGV without a cost", agvs=AGVS, moves=MOVES,
             costs={e: c for e, c in COSTS.items() if e[0] != 7},
             text="AGV 7 has no cost for any tray move, for example because it is held in a bay. It is excluded "
                  "from the search and from the result. The two remaining AGVs are both matched."),
    ]


def check_facts() -> None:
    def largest_cost(pairs):
        return max(COSTS[p] for p in pairs)

    # the bottleneck assignment, against every one-to-one assignment
    best = min(itertools.permutations(MOVES), key=lambda p: largest_cost(zip(AGVS, p)))
    assert dict(zip(AGVS, best)) == BOTTLENECK and largest_cost(BOTTLENECK.items()) == LIMIT
    matching, limit, probes = solve(AGVS, MOVES, COSTS)
    assert (matching, limit, probes) == (BOTTLENECK, LIMIT, PROBES), (matching, limit, probes)
    # nearest first: take the cheapest pair whose AGV and tray move are both still free
    taken = []
    for pair in sorted(COSTS, key=COSTS.get):
        if all(pair[0] != a and pair[1] != m for a, m in taken):
            taken.append(pair)
    assert taken == NEAREST_FIRST and largest_cost(taken) == 35
    # which limits allow a complete matching, whatever order the containers are walked in
    for cost in sorted(set(COSTS.values())):
        edges = {e for e, c in COSTS.items() if c <= cost}
        orders = itertools.permutations(sorted(edges)) if len(edges) <= 6 else [None]
        for order in orders:
            for pick in (min, max):
                found = find_matching(AGVS, MOVES, edges, order, pick)[0]
                assert (found is not None) == (cost >= LIMIT), (cost, order)
                assert found is None or cost > LIMIT or found == BOTTLENECK
    # figure 04: the first pass drawn there and the path that follows it
    edges = {e for e, c in COSTS.items() if c <= LIMIT}
    assert edges == {(5, 0), (5, 2), (7, 0), (9, 1)}
    found, first_pass, path = find_matching(AGVS, MOVES, edges, [(5, 0), (5, 2), (7, 0), (9, 1)])
    assert (found, first_pass, path) == (BOTTLENECK, FIRST_PASS, PATH), (found, first_pass, path)
    passes = {tuple(sorted(find_matching(AGVS, MOVES, edges, order)[1].items()))
              for order in itertools.permutations(sorted(edges))}
    assert passes == {tuple(sorted(FIRST_PASS.items())), tuple(sorted(BOTTLENECK.items()))}, passes
    # figure 05
    expected = {"A": ({5: 2, 7: None, 9: 1}, 25), "B": ({5: 2, 7: 0}, 25), "C": ({5: 0, 9: 1}, 20)}
    for case in uneven_cases():
        got = solve(case["agvs"], case["moves"], case["costs"])[:2]
        assert got == expected[case["key"]], (case["key"], got)


# ---- drawing ----

NODE_W, NODE_H, ROW = 78, 30, 58


def agv_node(d: Doc, x, cy, agv, *, unmatched=False, faded=False):
    color = T.faint if faded else C_AGV
    d.rect(x, cy - NODE_H / 2, NODE_W, NODE_H, rx=7, fill=T.tint(color, 0.14, T.bg), stroke=color,
           sw=1.6, dash="5 3" if unmatched or faded else None)
    d.text(x + NODE_W / 2, cy, f"AGV {agv}", size=12.5, family="mono", weight=600, fill=color, anchor="middle")


def move_node(d: Doc, x, cy, move, *, unmatched=False):
    d.rect(x, cy - NODE_H / 2, NODE_W, NODE_H, rx=3, fill=T.tint(C_MOVE, 0.14, T.bg), stroke=C_MOVE,
           sw=1.6, dash="5 3" if unmatched else None)
    d.text(x + NODE_W / 2, cy, f"move {move}", size=12.5, family="mono", weight=600, fill=C_MOVE, anchor="middle")


class Graph:
    """AGVs in a column on the left, tray moves on the right, a line for each allowed pair."""

    def __init__(self, d: Doc, ox, oy, width, agvs, moves):
        self.d, self.agvs, self.moves = d, agvs, moves
        self.xa, self.xm = ox, ox + width - NODE_W
        self.ya = {a: oy + NODE_H / 2 + i * ROW for i, a in enumerate(agvs)}
        self.ym = {m: oy + NODE_H / 2 + i * ROW for i, m in enumerate(moves)}
        self.bottom = oy + NODE_H + (max(len(agvs), len(moves)) - 1) * ROW

    def ends(self, agv, move):
        return (self.xa + NODE_W, self.ya[agv]), (self.xm, self.ym[move])

    def at(self, agv, move, f, off=0.0):
        (x0, y0), (x1, y1) = self.ends(agv, move)
        length = ((x1 - x0) ** 2 + (y1 - y0) ** 2) ** 0.5
        return x0 + (x1 - x0) * f - (y1 - y0) / length * off, y0 + (y1 - y0) * f + (x1 - x0) / length * off

    def pair(self, agv, move, *, matched=False, above_limit=False, cost=None, cost_at=0.2):
        (x0, y0), (x1, y1) = self.ends(agv, move)
        if above_limit:
            self.d.line(x0, y0, x1, y1, stroke=T.border_soft, sw=1.1, dash="2 4", layer="under")
            return
        self.d.line(x0, y0, x1, y1, stroke=C_PAIR if matched else T.border, sw=4 if matched else 1.4,
                    layer="edges" if matched else "main")
        if cost is not None:
            x, y = self.at(agv, move, cost_at)
            label_pill(self.d, x, y, str(cost), color=C_PAIR if matched else T.fg2, size=10.5,
                       weight=700 if matched else 400, bg=T.bg, padx=3, pady=1)

    def arrow(self, agv, move, *, to_move=True, off=0.0, num=None, num_at=0.5):
        a, b = self.at(agv, move, 0.04, off), self.at(agv, move, 0.96, off)
        tail, tip = (a, b) if to_move else (b, a)
        back = (tip[0] + (tail[0] - tip[0]) * 0.06, tip[1] + (tail[1] - tip[1]) * 0.06)
        self.d.line(*tail, *back, stroke=C_PATH, sw=2.2, dash="6 4", layer="over")
        self.d.arrowhead(tip, tail, kind="filled", color=C_PATH, size=10)
        if num is not None:
            num_badge(self.d, *self.at(agv, move, num_at, off), num, C_PATH, r=9)

    def nodes(self, *, unmatched_agvs=(), unmatched_moves=(), faded_agvs=()):
        for a in self.agvs:
            agv_node(self.d, self.xa, self.ya[a], a, unmatched=a in unmatched_agvs, faded=a in faded_agvs)
        for m in self.moves:
            move_node(self.d, self.xm, self.ym[m], m, unmatched=m in unmatched_moves)


def paragraph(d: Doc, x, y, width, text, *, size=S.body, fill=None, weight=400) -> float:
    lines = wrap(text, width, size, "sans", weight)
    d.text_lines(x, y, lines, size=size, fill=fill or T.fg2, lh=1.45, weight=weight)
    return y + len(lines) * size * 1.45


def steps_list(d: Doc, x, y, steps, color) -> float:
    """Numbered lines; each step is (number, [(text, is_code), ...])."""
    for num, runs in steps:
        num_badge(d, x + 10, y, num, color, r=9)
        d.rich(x + 28, y, [(s, "mono" if code else "sans", 600 if code else 400, T.fg if code else T.fg2)
                           for s, code in runs], size=12.5)
        y += 26
    return y


# ---- 02: the cost matrix ----

def fig_cost_matrix() -> Doc:
    d = Doc("02_cost_matrix", "Cost table and the bottleneck objective",
            "The 3 by 3 table of costs in seconds, with the pairs assigned nearest first (largest cost 35 s) "
            "and the pairs of the bottleneck assignment (largest cost 25 s).")
    panel_w, gap, head_w, cell_w, cell_h, head_h = 500, 40, 92, 100, 44, 30
    panels = [
        ("Nearest-first assignment",
         "Assigns the lowest-cost pair whose AGV and tray move are both unassigned, three times.",
         NEAREST_FIRST, True,
         "AGV 5 is assigned move 0, the lowest cost in the table. AGV 7 is assigned last and receives move 2 "
         "at 35 s."),
        ("Bottleneck assignment", "Minimises the largest cost among the assigned pairs.",
         sorted(BOTTLENECK.items()), False,
         "AGV 5 is assigned move 2 at 25 s instead of move 0 at 10 s. No assigned pair costs more than 25 s."),
    ]
    for p, (title, sub, pairs, numbered, verdict) in enumerate(panels):
        ox, color = p * (panel_w + gap), C_BOTTLENECK
        worst = max(pairs, key=COSTS.get)
        d.text(ox, 0, title, size=S.h + 1, weight=600, fill=T.fg, baseline="top")
        d.text(ox, 24, sub, size=S.body, fill=T.muted, baseline="top")
        y0 = 62
        for j, m in enumerate(MOVES):
            d.text(ox + head_w + j * cell_w + cell_w / 2, y0 + head_h / 2, f"move {m}", size=12.5, family="mono",
                   weight=600, fill=C_MOVE, anchor="middle")
        for i, a in enumerate(AGVS):
            y = y0 + head_h + i * cell_h
            d.text(ox + head_w - 16, y + cell_h / 2, f"AGV {a}", size=12.5, family="mono", weight=600, fill=C_AGV,
                   anchor="end")
            for j, m in enumerate(MOVES):
                x = ox + head_w + j * cell_w
                chosen, is_worst = (a, m) in pairs, (a, m) == worst
                edge = color if is_worst else (C_PAIR if chosen else T.border_soft)
                d.rect(x + 3, y + 3, cell_w - 6, cell_h - 6, rx=5,
                       fill=T.tint(edge, 0.16, T.bg) if chosen else T.card, stroke=edge,
                       sw=2.6 if is_worst else (1.8 if chosen else 1), layer="main")
                d.text(x + cell_w / 2, y + cell_h / 2, str(COSTS[(a, m)]), size=14, family="mono",
                       weight=700 if chosen else 400, fill=edge if chosen else T.muted, anchor="middle")
                if chosen and numbered:
                    num_badge(d, x + 17, y + cell_h / 2, pairs.index((a, m)) + 1, C_PAIR, r=8)
            if (a, worst[1]) == worst:
                d.text(ox + head_w + 3 * cell_w + 12, y + cell_h / 2, "largest cost", size=12, weight=600,
                       fill=color)
        # how long each AGV drives
        yb, bar_x, per_s = y0 + head_h + 3 * cell_h + 34, ox + 142, 8.5
        d.text(ox, yb - 6, "Cost of each assigned pair", size=S.small, fill=T.muted)
        for i, (a, m) in enumerate(sorted(pairs)):
            y = yb + 22 + i * 28
            is_worst = (a, m) == worst
            c = color if is_worst else C_PAIR
            d.text(ox, y, f"AGV {a} -> move {m}", size=11.5, family="mono", fill=T.fg2)
            d.rect(bar_x, y - 8, COSTS[(a, m)] * per_s, 16, rx=3, fill=T.tint(c, 0.3 if is_worst else 0.18, T.bg),
                   stroke=c, sw=1.4)
            d.text(bar_x + COSTS[(a, m)] * per_s - 8, y, f"{COSTS[(a, m)]} s", size=12, family="mono",
                   weight=700 if is_worst else 400, fill=c, anchor="end")
        x_end = bar_x + COSTS[worst] * per_s
        d.line(x_end, yb + 8, x_end, yb + 22 + 3 * 28 - 6, stroke=color, sw=1.4, dash="4 3", layer="over")
        yv = yb + 22 + 3 * 28 + 8
        d.text(ox, yv, f"Largest cost: {COSTS[worst]} s", size=14, weight=600, fill=T.fg, baseline="top")
        paragraph(d, ox, yv + 26, panel_w - 20, verdict)
    frame(d, title="SW2-1445: cost table and the bottleneck objective",
          subtitle="Each cell is the cost of one pair: the time in seconds for the AGV to reach the tray of the "
                   "tray move. An assignment selects one cell per row and per column. The bottleneck is the "
                   "largest cost among the assigned pairs, which is the longest drive. The solver minimises the "
                   "bottleneck.",
          legend=[("box", C_PAIR, "assigned pair"),
                  ("box", C_BOTTLENECK, "assigned pair with the largest cost (bottleneck)"),
                  ("dot", C_PAIR, "order of assignment, nearest first")],
          footnote="A tray move carries one tray to a destination and needs exactly one AGV. The costs are the "
                   "example of figure 01.")
    return d


# ---- 03: the cost limit search ----

def limit_graph(d: Doc, ox, oy, width, limit, matching) -> Graph:
    g = Graph(d, ox, oy, width, AGVS, MOVES)
    for (a, m), cost in COSTS.items():
        g.pair(a, m, above_limit=cost > limit, matched=matching.get(a) == m, cost=cost,
               cost_at=0.34 if (a, m) == (9, 0) else 0.2)
    g.nodes(unmatched_agvs=[a for a in AGVS if matching.get(a) is None],
            unmatched_moves=[m for m in MOVES if m not in matching.values()])
    return g


def fig_cost_limit_search() -> Doc:
    d = Doc("03_cost_limit_search", "Binary search for the lowest feasible cost limit",
            "The nine sorted costs from low to high and, below the three cost limits the search tests (20, 25 "
            "and 28 s), the allowed pairs at each of them. The tests run in the order 28, 20, 25.")
    costs = sorted(set(COSTS.values()))
    ordinal = {1: "1st", 2: "2nd", 3: "3rd"}
    box_w, box_gap, box_h, y0 = 100, 12, 44, 60
    x_of = lambda i: i * (box_w + box_gap)
    split = costs.index(LIMIT)
    for lo, hi, color, text in ((0, split - 1, C_BAD, "infeasible: no complete matching"),
                                (split, len(costs) - 1, C_OK, "feasible: a complete matching exists at this cost limit")):
        d.text((x_of(lo) + x_of(hi) + box_w) / 2, y0 - 50, text, size=S.small, fill=color, anchor="middle")
        d.line(x_of(lo), y0 - 36, x_of(hi) + box_w, y0 - 36, stroke=color, sw=2)
    for i, cost in enumerate(costs):
        ok, probed = cost >= LIMIT, cost in PROBES
        color = C_OK if ok else C_BAD
        d.rect(x_of(i), y0, box_w, box_h, rx=6, fill=T.tint(color, 0.22 if probed else 0.07, T.bg), stroke=color,
               sw=2.4 if probed else 1, dash=None if probed else "4 3")
        d.text(x_of(i) + box_w / 2, y0 + box_h / 2, f"{cost} s", size=14, family="mono",
               weight=700 if probed else 400, fill=color if probed else T.muted, anchor="middle")
        if probed:
            d.text(x_of(i) + box_w / 2, y0 - 16, f"tested {ordinal[PROBES.index(cost) + 1]}", size=S.small,
                   weight=600, fill=T.fg2, anchor="middle")
    d.text(-14, y0 + box_h / 2, "low", size=S.small, fill=T.muted, anchor="end")
    width = x_of(len(costs) - 1) + box_w
    d.text(width + 14, y0 + box_h / 2, "high", size=S.small, fill=T.muted)

    panel_w, gap = 320, (width - 3 * 320) / 2
    yp = y0 + box_h + 74
    panels = [
        (20, {5: 0, 9: 1}, "",
         "Three pairs are allowed. AGV 5 and AGV 7 each have one allowed pair, both with move 0. Move 2 has no "
         "allowed pair. A matching holds at most two pairs."),
        (25, BOTTLENECK, ": lowest feasible cost limit, the bottleneck",
         "The pair (AGV 5, move 2) becomes allowed. AGV 5 is matched with move 2 and AGV 7 with move 0. The "
         "matching is complete. The solver returns this matching."),
        (28, BOTTLENECK, "",
         "The pair (AGV 9, move 0) becomes allowed. A complete matching exists. 25 s is feasible and lower, so "
         "28 s is not the result."),
    ]
    for p, (limit, matching, note, text) in enumerate(panels):
        ox = p * (panel_w + gap)
        ok = limit >= LIMIT
        color = C_OK if ok else C_BAD
        # tie the panel to its box in the strip
        xb, top = x_of(costs.index(limit)) + box_w / 2, yp - 22
        pts = [(xb, y0 + box_h), (xb, top)] if ox <= xb <= ox + panel_w else \
            [(xb, y0 + box_h), (xb, y0 + box_h + 22), (ox + panel_w / 2, y0 + box_h + 22), (ox + panel_w / 2, top)]
        d.polyline(pts, stroke=color, sw=1.6, radius=6)
        d.line(ox, top, ox + panel_w, top, stroke=color, sw=2.4 if limit == LIMIT else 1.6)
        d.text(ox, yp, f"cost limit {limit} s", size=S.h + 1, weight=600, fill=T.fg)
        label_pill(d, ox + panel_w, yp, "feasible" if ok else "infeasible", color=color,
                   size=11, family="sans", weight=600, bg=T.tint(color, 0.1, T.bg), border=color, anchor="end")
        d.text(ox, yp + 22, f"tested {ordinal[PROBES.index(limit) + 1]}{note}", size=S.small, fill=T.muted)
        g = limit_graph(d, ox, yp + 48, panel_w, limit, matching)
        paragraph(d, ox, g.bottom + 20, panel_w, text)
    frame(d, title="SW2-1445: binary search for the lowest feasible cost limit",
          subtitle="A matching is a set of pairs in which no AGV and no tray move appears twice. It is complete "
                   "when every tray move has an AGV. A cost limit is feasible when a complete matching exists "
                   "among the allowed pairs, the pairs with a cost at or below the cost limit. Raising the cost "
                   "limit only adds allowed pairs, so every cost limit above a feasible one is feasible. The "
                   "solver runs a binary search over the sorted costs. It tests 28 s (the middle cost, "
                   "feasible), then 20 s (the middle of the lower costs, infeasible), then 25 s (the remaining "
                   "cost, feasible).",
          legend=[("box", C_AGV, "AGV"), ("box", C_MOVE, "tray move"),
                  ("line", T.border, "allowed pair (cost at or below the cost limit)"),
                  ("line", C_PAIR, "matched pair"), ("dashbox", T.faint, "unmatched at this cost limit")],
          footnote="SolveBottleneckAssignment: CollectSortedDistinctCosts, then std::ranges::lower_bound with "
                   "SelectEdgesAtOrBelowCost and FindMaximumCardinalityMatching as the test. Dotted lines are pairs "
                   "above the cost limit. Solid cost boxes are tested. Dashed cost boxes are not tested; the "
                   "colour shows the result a test would give.")
    return d


# ---- 04: the matching search at 25 s ----

def fig_matching_search() -> Doc:
    d = Doc("04_matching_search", "Maximum matching at the 25 s cost limit",
            "Three panels: the greedy first pass matches AGV 5 with move 0 and AGV 9 with move 1, the search finds the "
            "augmenting path AGV 7, move 0, AGV 5, move 2, and re-pairing along it matches all three AGVs.")
    panel_w, gap = 300, 68
    edges = sorted(e for e, c in COSTS.items() if c <= LIMIT)
    panels = [
        ("A", "Greedy first pass", "MakeInitialSearchState", FIRST_PASS,
         "Each allowed pair is visited once. A pair is matched when its AGV and its tray move are both "
         "unmatched. AGV 5 is matched with move 0 and AGV 9 with move 1. AGV 7 stays unmatched: its one "
         "allowed pair is with move 0."),
        ("B", "Search for an augmenting path", "ExtendSearchFromAgv, ExtendSearchFromTrayMove", FIRST_PASS,
         "The search starts at the unmatched AGV 7. It follows allowed pairs to tray moves and matched pairs "
         "back to AGVs. It ends at an unmatched tray move."),
        ("C", "Re-pairing along the path", "MatchOneMoreAgv, RestartSearch", BOTTLENECK,
         "The path is walked back from move 2. AGV 5 is re-matched with move 2 and AGV 7 is matched with "
         "move 0. The matching grows from two pairs to three."),
    ]
    bottom = 0
    for p, (key, title, functions, matching, text) in enumerate(panels):
        ox = p * (panel_w + gap)
        d.text(ox, 0, f"{key}  {title}", size=S.h + 1, weight=600, fill=T.fg, baseline="top")
        d.text(ox, 24, functions, size=11, family="mono", fill=T.muted, baseline="top")
        g = Graph(d, ox, 62, panel_w, AGVS, MOVES)
        for a, m in edges:
            g.pair(a, m, matched=matching[a] == m)
        g.nodes(unmatched_agvs=[a for a in AGVS if matching[a] is None],
                unmatched_moves=[m for m in MOVES if m not in matching.values()])
        if key == "B":
            g.arrow(7, 0, off=9, num=1, num_at=0.22)
            g.arrow(5, 0, to_move=False, off=-12, num=2)
            g.arrow(5, 2, off=-9, num=3, num_at=0.8)
            num_badge(d, g.xm + NODE_W + 16, g.ym[2], 4, C_PATH, r=9)
        if p < 2:
            x = ox + panel_w + gap / 2
            d.line(x - 14, g.ya[7], x + 6, g.ya[7], stroke=T.faint, sw=2)
            d.arrowhead((x + 14, g.ya[7]), (x - 14, g.ya[7]), kind="filled", color=T.faint, size=10)
        bottom = max(bottom, paragraph(d, ox, g.bottom + 20, panel_w, text))
    y = bottom + 30
    d.text(0, y, "Search steps in panel B", size=S.h, weight=600, fill=T.fg)
    y = steps_list(d, 0, y + 30, [
        (1, [("ExtendSearchFromAgv(7)", True), (": (AGV 7, move 0) is an allowed pair. Move 0 is recorded as "
                                                 "reached from AGV 7.", False)]),
        (2, [("ExtendSearchFromTrayMove(0)", True), (": move 0 is matched with AGV 5. The search continues from "
                                                      "AGV 5.", False)]),
        (3, [("ExtendSearchFromAgv(5)", True), (": (AGV 5, move 2) is an allowed pair. Move 2 is recorded as "
                                                 "reached from AGV 5.", False)]),
        (4, [("ExtendSearchFromTrayMove(2)", True), (": move 2 is unmatched. The augmenting path is complete "
                                                      "and ", False),
             ("MatchOneMoreAgv", True), (" re-pairs along it.", False)]),
    ], C_PATH)
    d.rich(0, y + 6, [("RestartSearch", "mono", 600, T.fg),
                      (" clears the recorded predecessors and collects the unmatched AGVs. None remain, so the "
                       "search ends with a complete matching.", "sans", 400, T.fg2)], size=12.5)
    frame(d, title="SW2-1445: maximum matching at the 25 s cost limit",
          subtitle="One feasibility test finds a matching with as many pairs as possible. Costs are not used at "
                   "this stage: a pair is allowed or it is not. The greedy first pass can leave an AGV "
                   "unmatched. The search then looks for an augmenting path: a path that starts at an unmatched "
                   "AGV, alternates between allowed pairs outside the matching and matched pairs, and ends at "
                   "an unmatched tray move. Re-pairing along the path matches one more AGV.",
          legend=[("line", T.border, "allowed pair"), ("line", C_PAIR, "matched pair"),
                  ("dashbox", T.faint, "unmatched"), ("dasharrow", C_PATH, "augmenting path, in search order")],
          footnote="FindMaximumCardinalityMatching, after Burkard, Dell'Amico, Martello, Assignment Problems "
                   "(SIAM 2009), Algorithm 3.1. The greedy first pass iterates an unordered map, so its order is "
                   "implementation-defined. Panel A shows one possible order, with (AGV 5, move 0) visited "
                   "before (AGV 7, move 0). In the other order the greedy first pass matches all three AGVs and "
                   "no augmenting path is needed. The matching at 25 s is the same in both orders.")
    return d


# ---- 05: uneven sides ----

def fig_uneven_sides() -> Doc:
    d = Doc("05_uneven_sides", "Unequal numbers of AGVs and tray moves",
            "Three cases: more AGVs than tray moves, more tray moves than AGVs, and an AGV without a cost.")
    panel_w, gap = 300, 68
    bottom = 0
    for p, case in enumerate(uneven_cases()):
        ox = p * (panel_w + gap)
        matching, limit, _ = solve(case["agvs"], case["moves"], case["costs"])
        d.text(ox, 0, f"{case['key']}  {case['title']}", size=S.h + 1, weight=600, fill=T.fg, baseline="top")
        d.text(ox, 24, f"lowest feasible cost limit: {limit} s", size=S.body, fill=T.muted, baseline="top")
        g = Graph(d, ox, 62, panel_w, case["agvs"], case["moves"])
        for (a, m), cost in case["costs"].items():
            g.pair(a, m, above_limit=cost > limit, matched=matching.get(a) == m, cost=cost)
        g.nodes(unmatched_agvs=[a for a in case["agvs"] if matching.get(a) is None],
                unmatched_moves=[m for m in case["moves"] if m not in matching.values()],
                faded_agvs=[a for a in case["agvs"] if a not in matching])
        y = 62 + NODE_H + 2 * ROW + 26
        d.text(ox, y, "result", size=S.small, fill=T.muted)
        entries = ", ".join(f"{a}: {'nullopt' if m is None else m}" for a, m in sorted(matching.items()))
        d.text(ox + 44, y, "{" + entries + "}", size=12.5, family="mono", weight=600, fill=T.fg)
        bottom = max(bottom, paragraph(d, ox, y + 20, panel_w, case["text"]))
    frame(d, title="SW2-1445: unequal numbers of AGVs and tray moves",
          subtitle="A cost limit is feasible when every tray move is matched, or every AGV that has a cost when "
                   "those are fewer. The solver still minimises the largest cost in the matching. The remaining "
                   "AGVs or tray moves stay unmatched.",
          legend=[("line", T.border, "allowed pair"), ("line", C_PAIR, "matched pair"),
                  ("dashbox", C_AGV, "unmatched AGV with costs (nullopt)"),
                  ("dashbox", C_MOVE, "unmatched tray move"), ("dashbox", T.faint, "AGV excluded from the result")],
          footnote="IsSmallerSideMatched and CollectAgvIdsWithTrayMoveCosts. Each case is the example with one "
                   "column or one row of the cost table removed. Dotted lines are pairs above the cost limit. "
                   "The result maps an AGV id to a tray move index.")
    return d


def export_png(svg: Path, width: float, height: float) -> None:
    subprocess.run(["google-chrome", "--headless=new", "--disable-gpu", "--hide-scrollbars",
                    "--force-device-scale-factor=1.5", f"--window-size={round(width)},{round(height)}",
                    f"--screenshot={svg.with_suffix('.png')}", svg.as_uri()], check=True, capture_output=True)


if __name__ == "__main__":
    check_facts()
    out_dir = TICKET / "figures"
    out_dir.mkdir(exist_ok=True)
    failed = False
    for doc in (fig_cost_matrix(), fig_cost_limit_search(), fig_matching_search(), fig_uneven_sides()):
        out = out_dir / f"{doc.name}.svg"
        out.write_text(doc.render(interactive=False), encoding="utf-8")
        export_png(out, doc.canvas.w, doc.canvas.h)
        overlaps = doc.text_overlaps()
        failed |= bool(overlaps)
        print(f"{out.name} and .png  {doc.canvas.w:.0f} x {doc.canvas.h:.0f}"
              + (f"  !! overlaps: {overlaps[:8]}" if overlaps else ""))
    sys.exit(1 if failed else 0)
