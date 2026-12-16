"""fig_layout: figures for the Layout file tab (03-layout-file.html).

105  who reads the layout file (static)
106  the Pecos YAML side by side with the map it describes (animated)
107  one node becomes poses and neighbour slots (animated)
108  faces_reciprocal and the inbound heading of bays and chargers (animated)

Every number is read from sources/5675_pecos_combined.yaml or recomputed with the rules in
sources/repomix-common-ros.xml (layout.cpp, pose_utils.cpp, pose_graph.cpp, garage_graph.cpp).
Line numbers "file.cpp L123" are lines inside the file as it appears in the repomix snapshot.

Heading convention (GaragePose.msg, fig 78): degrees, 0 along world +y, counter-clockwise positive,
so 90 faces west. "Faces" means the AGV's body +x axis: its long side and its locomote (driving)
axis; body y (to the left) is the strafe axis. GeometricPose.yaw = heading in radians. The planner's
geometry code works in a helper frame rotated by -90 deg (x out of the AGV's right side, y forward);
see the AGV coordinate system section of the Layout file tab.
"""
from __future__ import annotations

import hashlib
import math

from components import chip, code_panel, connect, frame, label_pill, note, num_badge, uml_class
from facility import (C_BAY, C_CHG, C_PARK, C_WP, EDGES, NODES, STALL_L, STALL_W, WINDOWS, YAML, Map)
from registry import figure
from svgkit import BBox, Doc, text_width, wrap
from theme import T, S

DOC = "03-layout-file.html"
LAY, PG, GG, CT = T.sky, T.teal, T.green, T.amber   # same colours as figs 75-81
FULL_X, FULL_Y = (20.0, 46.6), (6.4, 25.6)

YAML_TEXT = YAML.read_text()
YAML_LINES = YAML_TEXT.splitlines()
YAML_MD5 = hashlib.md5(YAML.read_bytes()).hexdigest()
BUF_L = 0.1524
BUF_W = 0.0762


def wrap_deg(a):
    """volley::Wrap as GaragePose.msg defines the range: degrees in [-179, 180]."""
    return (a + 179) % 360 - 179


def allowed(nid):
    """GetAllowedHeadings: every YAML heading h gives Wrap(h) and Wrap(h + 180), sorted."""
    return sorted({wrap_deg(h + dd) for h in NODES[nid].headings for dd in (0, 180)})


ADJ = {i: set() for i in NODES}
for _a, _b in EDGES:
    ADJ[_a].add(_b)
    ADJ[_b].add(_a)
POSES = [(i, h) for i in sorted(NODES) for h in allowed(i)]


def _sad(a, b):
    """SignedAngleDist(a, b) taken as b - a wrapped to [-pi, pi) (inferred, see report section 2)."""
    return (b - a + math.pi) % (2 * math.pi) - math.pi


def slots(pose):
    """PoseGraph neighbour slots of one pose, exactly as pose_graph.cpp L58-165 assigns them."""
    nid, h = pose
    out = {}
    n = NODES[nid]
    for j in sorted(ADJ[nid]):
        if (j, h) not in POSES:
            continue
        m = NODES[j]
        rel = _sad(math.radians(h), math.atan2(m.y - n.y, m.x - n.x))
        for name, ang in (("FORWARD", 0.0), ("LEFT", math.pi / 2), ("BACK", math.pi), ("RIGHT", -math.pi / 2)):
            if abs(_sad(ang, rel)) < 0.1:
                out[name] = (j, h)
                break
        else:
            raise ValueError(f"invalid translation {pose} -> {j}")
    if n.rotation:
        others = [g for g in allowed(nid) if g != h]
        out["ROT_RIGHT"] = (nid, min(others, key=lambda g: (h - g) % 360))   # clockwise
        out["ROT_LEFT"] = (nid, min(others, key=lambda g: (g - h) % 360))    # counter-clockwise
    return out


N_POSES = len(POSES)
N_FILLED = sum(len(slots(p)) for p in POSES)
N_ROT = sum(1 for p in POSES for k in slots(p) if k.startswith("ROT"))
assert N_POSES == 60 and N_FILLED == 164 and N_ROT == 16, (N_POSES, N_FILLED, N_ROT)
assert slots((8, 90)) == {"FORWARD": (13, 90), "BACK": (4, 90), "LEFT": (31, 90), "RIGHT": (9, 90),
                          "ROT_RIGHT": (8, 0), "ROT_LEFT": (8, 180)}
assert slots((7, -90)) == {"LEFT": (31, -90)}


def hvec(h):
    """Unit vector in SVG space of the facing (body +x, the long side) of heading h."""
    a = math.radians(h)
    return -math.sin(a), -math.cos(a)


def head_arrow(d, x, y, h, color, *, L=34, sw=2.6, size=10, layer="top", start=0.0, opacity=None):
    """Arrow from (x, y) in the facing direction of heading h."""
    fx, fy = hvec(h)
    x0, y0 = x + fx * start, y + fy * start
    tip = (x + fx * L, y + fy * L)
    d.line(x0, y0, tip[0] - fx * size * 0.6, tip[1] - fy * size * 0.6, stroke=color, sw=sw, layer=layer,
           opacity=opacity)
    d.arrowhead(tip, (x0, y0), kind="filled", color=color, size=size, layer=layer)
    return tip


def lbl(nid):
    n = NODES[nid]
    return {"Parking": "P", "Waypoint": "W", "Bay": "B", "AgvCharge": "C"}[n.type] + str(nid)


# --------------------------------------------------------------------------------------
# YAML panel: line-number gutter, light syntax colouring, rows addressable by YAML line number
# --------------------------------------------------------------------------------------
class YamlPanel:
    def __init__(self, d: Doc, x, y, w, items, *, size=11.0, lh=1.42, title=None):
        """items: YAML line numbers (int), or ("...", text) elision rows."""
        self.d, self.x, self.y, self.w = d, x, y, w
        self.size, self.lhp = size, size * lh
        pad = 12
        th = 26 if title else 0
        self.top = y + pad + th
        self.rows = {}
        h = pad * 2 + th + len(items) * self.lhp
        self.bb = BBox(x, y, x + w, y + h)
        d.rect(x, y, w, h, rx=10, fill=T.bg_deep, stroke=T.border_soft, sw=1)
        if title:
            d.text(x + pad, y + pad + 6, title, size=11, family="mono", weight=600, fill=T.muted)
        gx = x + 44
        d.line(gx, self.top - 4, gx, y + h - pad + 4, stroke=T.border_soft, sw=1, layer="under")
        for i, it in enumerate(items):
            cy = self.top + i * self.lhp + self.lhp / 2
            if isinstance(it, int):
                self.rows[it] = cy
                d.text(gx - 8, cy, str(it), size=size - 1.5, family="mono", fill=T.faint, anchor="end")
                self._line(gx + 10, cy, YAML_LINES[it - 1])
            else:
                d.text(gx + 10, cy, it[1], size=size - 0.5, family="mono", style="italic", fill=T.faint)

    def _line(self, x, y, s):
        runs = []
        body, cmt = s, ""
        if "#" in s:
            i = s.index("#")
            body, cmt = s[:i], s[i:]
        if ":" in body and not body.strip().startswith("#"):
            i = body.index(":")
            key, val = body[:i + 1], body[i + 1:]
            k0 = len(key) - len(key.lstrip())
            dash = ""
            kk = key.lstrip()
            if kk.startswith("- "):
                dash, kk = "- ", kk[2:]
            runs += [(" " * k0, "mono", 400, T.fg), (dash, "mono", 400, T.muted), (kk, "mono", 400, T.tint(LAY, 0.9, T.bg_deep)),
                     (val, "mono", 400, T.fg)]
        else:
            runs.append((body, "mono", 400, T.fg))
        runs = [r for r in runs if r[0]]
        if runs:
            self.d.rich(x, y, runs, size=self.size)
        if cmt:
            w = text_width(body, self.size, "mono")
            self.d.text(x + w, y, cmt, size=self.size, family="mono", style="italic", fill=T.green)

    def band(self, lines, color, k0, k1=None):
        """Highlight the rows of these YAML line numbers during steps k0..k1."""
        with self.d.at(k0, k0 if k1 is None else k1):
            for ln in lines:
                cy = self.rows[ln]
                self.d.rect(self.x + 48, cy - self.lhp / 2, self.w - 54, self.lhp, rx=3,
                            fill=T.tint(color, 0.24, T.bg_deep), layer="main")
                self.d.rect(self.x + 46, cy - self.lhp / 2, 3, self.lhp, fill=color, layer="main")


def lines_box(d, x, y, lines, color, *, size=10.5, w=None, pad=8, family="mono", title=None, anchor="start",
              fill=None, layer="labels"):
    """Rounded label box holding several lines. (x, y) = top-left (anchor 'start') or top-centre."""
    lh = size * 1.45
    tw = max(text_width(s, size, family) for s in lines)
    if title:
        tw = max(tw, text_width(title, size, "sans", 600))
    w = w or tw + 2 * pad
    if anchor == "middle":
        x -= w / 2
    h = 2 * pad + len(lines) * lh - (lh - size) + (lh + 2 if title else 0)
    d.rect(x, y, w, h, rx=6, fill=fill or T.tint(color, 0.08, T.bg), stroke=T.tint(color, 0.55, T.bg), sw=1, layer=layer)
    yy = y + pad + size / 2 + 1
    if title:
        d.text(x + pad, yy, title, size=size, weight=600, fill=color, layer="top")
        yy += lh + 2
    for s in lines:
        d.text(x + pad, yy, s, size=size, family=family, fill=T.fg2, layer="top")
        yy += lh
    return BBox(x, y, x + w, y + h)


# ======================================================================================
# 105 — who reads the layout file
# ======================================================================================

@figure("105_layout_consumers", "Who reads the layout file", DOC)
def layout_consumers():
    d = Doc("105_layout_consumers", "Who reads the layout file",
            "The Pecos YAML is found by name, parsed once into a Layout, turned into a PoseGraph, a GarageGraph "
            "and a CollisionTable, and then read by the scheduler, the motion planner, the action graph, the safety "
            "checker, the tape tool and the GetGarageLayout message. Arrow labels name the fields that flow.")
    # ---------------- column B: the Layout object (top left) ----------------
    bx = 0
    d.text(bx, 0, "3  Parsed once: volley::Layout (layout.hpp)", size=13.5, weight=600, fill=T.fg)
    members = [("- name_: std::string", "name"),
               ("- md5sum_: std::string", "(md5 of the file)"),
               ("- parking_window_buffer_: ParkingWindow", "parking_window_buffer"),
               ("- resource_windows_: vector<ParkingWindow>", "parking_windows + TRAY"),
               ("- nodes_: vector<GarageNode>", "nodes, sorted by id"),
               ("- node_ids_by_type_: map<type, vector<id>>", "nodes[].type"),
               ("- graph_: boost::adjacency_list", "edges (+ VRC pairs)"),
               ("- disallowed_edge_orientations_: map", "edges[].disallowed_..."),
               ("- bay_prioritization_: vector<uint16_t>", "prioritization_value"),
               ("- floors_: vector<GarageFloor>", "floors"),
               ("- vrcs_: unordered_map<uint32_t, Vrc>", "vrcs"),
               ("- tape_circle_radius_: double", "rotation_circle_tape_r..")]
    pecos = ["5675_pecos_combined", YAML_MD5[:8] + "...", "0.1524 x 0.0762", "TRAY .. XL (5)",
             "28 nodes", "4 types", "37 edges", "none", "[7, 21]", "default {0, z 0}", "none", "default"]
    methods = ["+ GetNodeById(id), GetNodeIdsOfType(type)", "+ GetResourceWindow(i), GetBufferedResourceWindow(i)",
               "+ GetBayInboundHeading(bay_id): Wrap(...)", "+ GetBayPrioritization(), GetVrcForNodeId(id)",
               "+ GetGarageLayout(): GarageLayout", "free: GetInboundHeading(node), not wrapped"]
    attrs = [""] + [m for m, _ in members]
    bw = 690
    L = uml_class(d, bx, 22, "Layout", accent=LAY, attrs=attrs, methods=methods, w=bw, size=11.5)
    lhm = 11.5 * 1.55
    head_h = S.h + 20
    row0 = 22 + head_h + 8
    kx, vx = bx + 345, bx + 545
    d.text(bx + 12, row0 + lhm / 2, "member", size=10, family="mono", fill=T.faint)
    d.text(kx, row0 + lhm / 2, "from YAML key", size=10, family="mono", fill=T.faint)
    d.text(vx, row0 + lhm / 2, "Pecos", size=10, family="mono", fill=T.faint)
    for i, ((_, key), val) in enumerate(zip(members, pecos), 1):
        cy = row0 + i * lhm + lhm / 2
        d.text(kx, cy, key, size=10, family="mono", fill=T.muted)
        d.text(vx, cy, val, size=10, family="mono", fill=T.green if val not in ("none", "default") else T.faint)

    # ---------------- under it: the file and how it is found ----------------
    ay = L.y1 + 70
    ax, aw = 0, 318
    d.text(ax, ay, "1  The file", size=13.5, weight=600, fill=T.fg)
    fb = lines_box(d, ax, ay + 18, ["sources/5675_pecos_combined.yaml",
                                    "name: 5675_pecos_combined",
                                    f"md5 {YAML_MD5[:16]}",
                                    f"    {YAML_MD5[16:]}",
                                    f"{len(YAML_LINES)} lines: buffer, 4 parking_windows,",
                                    "28 nodes, 37 edges; no floors, vrcs",
                                    "or tape radius -> parser defaults"], LAY, size=10.5, w=aw, title="YAML file")
    connect(d, [(ax + aw / 2, fb.y0), (ax + aw / 2, L.y1)], kind="flow", color=LAY, size=9, sw=1.8)
    label_pill(d, ax + aw / 2 + 30, (fb.y0 + L.y1) / 2 - 8, "parse", color=LAY, size=10.5)
    lx = ax + aw + 54
    lw = bw - aw - 54
    d.text(lx, ay, "2  How it is found", size=13.5, weight=600, fill=T.fg)
    steps_ = [("ROS parameter (SchedulerRos::LoadParameters)", ["DeclareRequiredParameter<std::string>(\"layout\")"]),
              ("volley::GetLayoutPathByName(name)", ["-> site_config::GetLayoutPathByName", "   (installed site configuration)"]),
              ("Layout(path)", ["YAML::LoadFile(path); md5sum_ = GetMD5Sum(path)"])]
    yy = ay + 18
    lb = None
    for i, (t, ls) in enumerate(steps_):
        b = lines_box(d, lx, yy, ls, LAY, size=10.5, w=lw, title=t, fill=T.card)
        if lb is not None:
            connect(d, [(lx + lw / 2, lb.y1), (lx + lw / 2, b.y0)], kind="flow", color=T.faint, size=8)
        lb = b
        yy = b.y1 + 18
    connect(d, [(lx + lw - 20, lb.y0), (lx + lw - 20, L.y1)], kind="flow", color=T.faint, size=8)
    note(d, ax, max(yy, fb.y1 + 18), bw, "GetLayoutByName(name) does both steps and returns a shared_ptr<const Layout>. "
                                         "Tests call GetLayoutPathByName with a constant name. "
                                         "The second constructor, Layout(YAML::Node), leaves md5sum_ empty.", size=11)

    # ---------------- column C: derived structures ----------------
    cx = bx + bw + 380
    d.text(cx, 0, "4  Built from it at start-up", size=13.5, weight=600, fill=T.fg)
    pgb = uml_class(d, cx, 22, "PoseGraph", accent=PG, compact=True, size=11.5, w=430,
                    attrs=["- poses_: vector<GaragePose>           // 60",
                           "- pose_indices_: map<GaragePose, int>",
                           "- pose_neighbors_: vector<int>  // 8 slots x 60",
                           "    FORWARD RIGHT BACK LEFT ROT_RIGHT ROT_LEFT",
                           "    VRC_UP VRC_DOWN; 164 of 480 filled"])
    ggb = uml_class(d, cx, pgb.y1 + 84, "GarageGraph", accent=GG, compact=True, size=11.5, w=430,
                    attrs=["- base_graph_: vertex = one pose (60)",
                           "    edge = Transition {type, length} (164)",
                           "    LOCOMOTE / STRAFE: metres",
                           "    ROTATION: radians;  VRC_TRANSITION: |dz|",
                           "- pose_to_vertex_: map<GaragePose, Vertex>",
                           "- node_retrieval_heading_  // set by scheduler"])
    ctb = uml_class(d, cx, ggb.y1 + 84, "CollisionTable", accent=CT, compact=True, size=11.5, w=430,
                    attrs=["- entity table (footprints):",
                           "    AGV, TRAY, BAY_ODP, TRAY_LEGS,",
                           "    PAYLOAD + window index (5 sizes)",
                           "- collision_indices_ + list_offsets_:",
                           "    sorted conflict lists per footprint pair",
                           "- identity = hash of poses, edges, footprints",
                           "- cache_file_path_:",
                           "    ~/.cache/volley/<name>_collision_table_<identity>.bin"])
    # vertical PG -> GG -> CT
    connect(d, [(cx + 215, pgb.y1), (cx + 215, ggb.y0)], kind="flow", color=PG, size=9, sw=1.8)
    lines_box(d, cx + 228, pgb.y1 + 18, ["poses -> vertices", "filled slots -> edges"], PG, size=10.5)
    connect(d, [(cx + 215, ggb.y1), (cx + 215, ctb.y0)], kind="flow", color=GG, size=9, sw=1.8)
    lines_box(d, cx + 228, ggb.y1 + 18, ["every vertex and edge, per", "footprint pair: polygon test"], GG, size=10.5)
    d.text(cx, ctb.y1 + 20, "Built once per layout; loads the cache file when its identity matches,",
           size=11, fill=T.muted)
    d.text(cx, ctb.y1 + 36, "builds and saves it otherwise. A comment does not change the identity;",
           size=11, fill=T.muted)
    d.text(cx, ctb.y1 + 52, "a moved node, a new edge or a changed window does.", size=11, fill=T.muted)

    # Layout -> each derived structure, with the fields that flow
    gx0, gx1 = L.x1, cx
    flows = [(pgb, PG, ["headings -> poses: h and Wrap(h + 180)",
                        "rotation_allowed -> ROT_LEFT / ROT_RIGHT",
                        "graph_ + x, y -> FORWARD BACK LEFT RIGHT",
                        "  (bearing relative to the heading)",
                        "disallowed_edge_orientations_ -> skip",
                        "vrcs_ -> VRC_UP / VRC_DOWN"]),
             (ggb, GG, ["x, y + heading -> LOCOMOTE / STRAFE",
                        "  and length in metres",
                        "floors_ z -> VRC_TRANSITION length",
                        "vrcs_ -> re-mark VRC edges, audit"]),
             (ctb, CT, ["resource_windows_ (unbuffered)",
                        "  -> one PAYLOAD footprint per window",
                        "node type Bay -> BAY_ODP only at bays",
                        "floor, vrcs_ -> cross-floor filter",
                        "name_ + identity -> cache file name"])]
    for box, col, labels in flows:
        y = box.y0 + 30
        ys = min(y, L.y1 - 30)
        if ys == y:
            connect(d, [(gx0, y), (gx1, y)], kind="flow", color=col, size=9, sw=1.8)
        else:
            connect(d, [(gx0, ys), (gx1 - 30, ys), (gx1 - 30, y), (gx1, y)], kind="flow", color=col, size=9,
                    sw=1.8)
        lines_box(d, gx0 + 22, ys + 12, labels, col, size=10.5, fill=T.bg)

    # ---------------- column D: consumers, fed by three buses ----------------
    busL, busG, busC = cx + 430 + 40, cx + 430 + 70, cx + 430 + 100
    dx0 = cx + 430 + 150
    dw = 600
    d.text(dx0, 0, "5  Readers", size=13.5, weight=600, fill=T.fg)
    TAG = {"L": ("Layout", LAY), "G": ("GarageGraph", GG), "C": ("CollisionTable", CT)}
    cards = [
        ("Scheduler: task planning", "scheduler.cpp, job_expansion.cpp, ...", [
            ("L", "bay_prioritization_: FindBayForRetrieve walks it in reverse"),
            ("", "  (B21 first), ComputeBayRebalancingActions, StoreRetrieval..."),
            ("L", "headings[0] + faces_reciprocal: bay and charger inbound pose"),
            ("L", "node type AgvCharge: charger search in ExpandAgvChargeJob"),
            ("L", "max_resource_size: bay fit (window length, width, height)"),
            ("G", "node_retrieval_heading_: written by StoreRetrievalHeadings,"),
            ("", "  read by GetPreferredRetrievalHeading (tray_assignment)"),
            ("C", "tray_path_search (open space, blocking trays), AGV arrangement"),
            ("L", "md5sum_ -> VersionInfo.layout_md5sum")]),
        ("Motion planning: PlanEventTrajectories, safe intervals", "motion_planner, cost_functions", [
            ("C", "pose and edge conflicts -> safe intervals per pose"),
            ("G", "Transition type + length -> edge duration (cost model speed)"),
            ("L", "node type -> restricted edge speed (IsRestrictedNode)"),
            ("L", "max_resource_size_index -> TraversabilityMask, IsTraversable"),
            ("L", "floors_ z -> VRC ride time in motion runs"),
            ("L", "vrcs_ + BLift node -> bay VRC closed while its bay is busy")]),
        ("Action graph: InsertVrcActionsIntoDag", "scheduler action_graph.cpp", [
            ("L", "vrcs_ + node floor -> VRC commands around AGV moves that"),
            ("", "  enter or leave a VRC (none in Pecos); floors_ z -> transit time"),
            ("L", "BLift node -> bay commands and VRC accesses kept in order")]),
        ("central: Dispatch, GarageTracker, GarageSafetyChecker", "central, common_ros", [
            ("L", "md5sum_ -> VersionInfo; ConsistencyMonitor compares it"),
            ("L", "vrcs_ (root_node, stops) -> trays carried with the VRC"),
            ("C", "blockers of a pose or edge before an action is applied"),
            ("L", "bay inbound heading -> ODP pose; vrcs_ -> VRC gate check"),
            ("L", "BLift node floor -> patron bay commands wait for the VRC there"),
            ("L", "GarageStateStore: registry state pruned to the layout (PruneToLayout)")]),
        ("vis: tape layout and LayoutVisualizer", "common_ros tape_layout.cpp, vis", [
            ("L", "x, y and graph_ -> tape lines; headings -> extension length"),
            ("L", "rotation_allowed + tape_circle_radius_ -> tape circles"),
            ("L", "buffered windows -> stall outlines (the buffer's only reader)")]),
        ("GetGarageLayout() -> GarageLayout", "layout.cpp; read by vis", [
            ("L", "name_, nodes_, buffer, resource_windows_"),
            ("L", "graph_ edges as vertex INDICES, not node ids (8-31 -> {7, 26})"),
            ("", "  not sent: floors_, vrcs_, DEOs, bay prioritization")]),
    ]
    yy = 22
    taps = {"L": [], "G": [], "C": []}
    lh = 11 * 1.55
    for title, where, rows in cards:
        h = 16 + 22 + 10 + len(rows) * lh + 10
        d.rect(dx0, yy, dw, h, rx=10, fill=T.card, stroke=T.border, sw=1.3)
        d.text(dx0 + 14, yy + 18, title, size=13, weight=600, fill=T.fg)
        d.text(dx0 + dw - 14, yy + 18, where, size=10.5, family="mono", fill=T.faint, anchor="end")
        ry = yy + 44
        seen = set()
        for tag, s in rows:
            cy = ry + lh / 2
            if tag:
                name, col = TAG[tag]
                chip(d, dx0 + 12, cy, {"L": "L", "G": "GG", "C": "CT"}[tag], col, size=9.5)
                if tag not in seen:
                    taps[tag].append(cy)
                    seen.add(tag)
            d.text(dx0 + 52, cy, s, size=11, family="mono", fill=T.fg2)
            ry += lh
        yy += h + 16
    dy1 = yy - 16
    # buses
    top_y = -18
    connect(d, [(L.x0 + 300, L.y0), (L.x0 + 300, top_y), (busL, top_y), (busL, max(taps["L"]))], kind="line",
            color=LAY, sw=2, radius=10)
    connect(d, [(ggb.x1, ggb.y0 + 30), (busG, ggb.y0 + 30), (busG, max(taps["G"] + [ggb.y0 + 30]))],
            kind="line", color=GG, sw=2, radius=10)
    connect(d, [(ctb.x1, ctb.y0 + 30), (busC, ctb.y0 + 30), (busC, max(taps["C"]))], kind="line", color=CT, sw=2,
            radius=10)
    d.circle(L.x0 + 300, L.y0, 4, fill=LAY, layer="over")
    d.circle(ggb.x1, ggb.y0 + 30, 4, fill=GG, layer="over")
    d.circle(ctb.x1, ctb.y0 + 30, 4, fill=CT, layer="over")
    label_pill(d, (cx + busL) / 2 - 40, top_y, "Layout (shared_ptr), also via GarageGraph::GetLayout()", color=LAY, size=10.5)
    for tag, bus in (("L", busL), ("G", busG), ("C", busC)):
        col = TAG[tag][1]
        for ty in taps[tag]:
            d.circle(bus, ty, 3.5, fill=col, layer="over")
            connect(d, [(bus, ty), (dx0, ty)], kind="flow", color=col, size=7, sw=1.4)
    d.text(cx, max(ctb.y1 + 80, 0), "PoseGraph has no reader of its own: the scheduler builds a temporary one only",
           size=11, fill=T.muted)
    d.text(cx, ctb.y1 + 96, "to build motion_graph_; readers reach the Layout via GetLayout() or layout_.", size=11,
           fill=T.muted)

    frame(d, title="Who reads the layout file",
          subtitle="The layout YAML is looked up by name, parsed once into a Layout, and expanded into three derived "
                   "structures. Arrow labels name the fields that flow; in each reader, L, GG and CT mark what it reads "
                   "from the Layout, the GarageGraph and the CollisionTable.",
          badge_key="as-built",
          legend=[("box", LAY, "Layout and its fields"), ("box", PG, "PoseGraph"), ("box", GG, "GarageGraph"),
                  ("box", CT, "CollisionTable"), ("arrow", T.faint, "built from / read by")],
          footnote="Sources (main at 067f83ae5): layout.hpp, layout.cpp (Layout(YAML::Node), GetGarageLayout), pose_graph.cpp, "
                   "garage_graph.cpp, collision_table.cpp (CollisionTable ctor, BuildEntityTable), collision_table_cache.cpp (GetFilePath), "
                   "scheduler_ros.cpp, scheduler.cpp, job_expansion.cpp, traversability_mask.cpp, safe_interval_path_planning.cpp, "
                   "static_path_planning.cpp, action_graph.cpp, garage_safety_checker.cpp, central garage_tracker.cpp and garage_state_store.cpp, "
                   "tape_layout.cpp, vis layout_visualizer.cpp. md5 is computed here from the snapshot copy of the file. "
                   "Pecos counts: 60 poses, 164 directed GarageGraph edges (148 translations, 16 rotations).")
    return d


# ======================================================================================
# shared map pieces for 106-108
# ======================================================================================

def faint_nodes(m: Map):
    for n in NODES.values():
        if m.visible(n, 0.2):
            x, y = m.P(n.id)
            m.d.circle(x, y, 3, fill=T.border, layer="over")


def bay_box(m: Map, nid, *, label=True, bright=False):
    d = m.d
    x, y = m.P(nid)
    w, h = STALL_L * m.s - 3, (STALL_W + 0.9) * m.s
    d.rect(x - w / 2, y - h / 2, w, h, rx=8, fill=T.tint(C_BAY, 0.12 if not bright else 0.2, T.bg_deep),
           stroke=C_BAY, sw=1.6 if not bright else 2.4, layer="under")
    d.line(x + w / 2, y - h / 2 + 6, x + w / 2, y + h / 2 - 6, stroke=C_BAY, sw=4.5, cap="round", layer="under")
    d.circle(x, y, 3.2, fill=C_BAY, layer="over")
    if label:
        d.text(x - w / 2 + 9, y - h / 2 + 12, lbl(nid), size=12, family="mono", weight=700, fill=C_BAY)
    return BBox(x - w / 2, y - h / 2, x + w / 2, y + h / 2)


def charger(m: Map, nid, *, label=True, bright=False):
    d = m.d
    x, y = m.P(nid)
    r = max(9, 0.36 * m.s)
    d.circle(x, y, r, fill=T.tint(C_CHG, 0.25 if not bright else 0.45, T.bg_deep), stroke=C_CHG,
             sw=1.6 if not bright else 2.6, layer="over")
    bolt = [(x + 0.12 * r, y - 0.62 * r), (x - 0.38 * r, y + 0.1 * r), (x - 0.02 * r, y + 0.1 * r),
            (x - 0.14 * r, y + 0.62 * r), (x + 0.38 * r, y - 0.12 * r), (x + 0.02 * r, y - 0.12 * r)]
    d.polygon(bolt, fill=C_CHG, layer="over", join="round")
    if label:
        d.text(x + r + 5, y + 2, lbl(nid), size=11, family="mono", weight=600, fill=C_CHG, halo=T.bg_deep,
               halo_w=3.5)
    return r


def stall(m: Map, nid, *, color=C_PARK, sw=2.2, buffered=False, dash=None, fill=True):
    d = m.d
    x, y = m.P(nid)
    Lm, Wm = (STALL_L + BUF_L, STALL_W + BUF_W) if buffered else (STALL_L, STALL_W)
    w, h = Lm * m.s, Wm * m.s
    d.rect(x - w / 2, y - h / 2, w, h, rx=3 if not buffered else 2,
           fill=T.tint(color, 0.14, T.bg_deep) if fill else "none", stroke=color, sw=sw, dash=dash, layer="main")
    return BBox(x - w / 2, y - h / 2, x + w / 2, y + h / 2)


def pose_fan(m: Map, nid, headings, color, *, L=30, labels=True, lab_off=12, size=10.5):
    x, y = m.P(nid)
    for h in headings:
        tip = head_arrow(m.d, x, y, h, color, L=L, start=5)
        if labels:
            fx, fy = hvec(h)
            m.d.text(tip[0] + fx * lab_off + (0 if abs(fx) < 0.5 else 0), tip[1] + fy * lab_off, str(h), size=size,
                     family="mono", weight=700, fill=color, anchor="middle", halo=T.bg_deep, halo_w=3)


def dim_line(d, p0, p1, text, color, *, off=(0, 0), text_off=(0, -10), size=10.5, anchor="middle"):
    (x0, y0), (x1, y1) = p0, p1
    x0, y0, x1, y1 = x0 + off[0], y0 + off[1], x1 + off[0], y1 + off[1]
    d.line(x0, y0, x1, y1, stroke=color, sw=1.3, layer="top")
    d.arrowhead((x0, y0), (x1, y1), kind="filled", color=color, size=7, layer="top")
    d.arrowhead((x1, y1), (x0, y0), kind="filled", color=color, size=7, layer="top")
    d.text((x0 + x1) / 2 + text_off[0], (y0 + y1) / 2 + text_off[1], text, size=size, family="mono", fill=color,
           anchor=anchor, halo=T.bg_deep, halo_w=3.5, layer="top")


def step_card(d, x, y, w, k, title, lines, color, *, h=None, size=11):
    """Per-step text card (shown only during step k)."""
    with d.only(k):
        lh = size * 1.5
        hh = h or (40 + len(lines) * lh)
        d.rect(x, y, w, hh, rx=10, fill=T.card, stroke=T.tint(color, 0.7, T.bg), sw=1.3)
        d.text(x + 14, y + 18, title, size=12.5, weight=600, fill=color)
        for i, s in enumerate(lines):
            d.text(x + 14, y + 40 + i * lh, s, size=size, family="mono", fill=T.fg2)


# ======================================================================================
# 106 — the YAML and the map it describes
# ======================================================================================

@figure("106_layout_yaml_to_map", "The Pecos YAML and the map it describes (animated)", DOC)
def layout_yaml_to_map():
    d = Doc("106_layout_yaml_to_map", "The Pecos YAML, line by line, and the map it describes",
            "Animated: the layout file on the left with the lines of each step highlighted, the Pecos floor on the "
            "right with the elements those lines create: windows and buffer, a parking node, a rotation waypoint, a "
            "bay, a charger, the edges and the section comments.")
    E = ("...",)
    # Line numbers of sources/5675_pecos_combined.yaml on main (bay 7 gained prioritization_value at line 79).
    items = [1, 2, 3, 4, 5, 6, 7, 8, ("...", "  # STANDARD 5.182, LARGE 5.486   (lines 9-14)"), 15, 16, 17, 19, 20,
             ("...", "  # nodes 1-7 and 31   (lines 21-93)"), *range(94, 104),
             ("...", "  # nodes 9, 10, 11   (lines 104-130)"), 132, ("...", "  # node 13   (lines 133-141)"),
             *range(142, 151), ("...", "  # nodes 15-18   (lines 151-186)"), *range(187, 196),
             ("...", "  # node 20   (lines 196-204)"), *range(205, 214), ("...", "  # node 41   (lines 214-222)"), 223,
             ("...", "  # rest of 22, nodes 23-27   (lines 224-277)"), 279, *range(280, 284),
             ("...", "  # 12 more   (lines 284-307)"), *range(308, 314), ("...", "  # (lines 314-327)"),
             328, 329, 330, 331, ("...", f"  # 9 more; 37 edges in all   (lines 332-{len(YAML_LINES)})")]
    assert YAML_LINES[93].strip() == "- id: 8" and YAML_LINES[204].strip() == "- id: 21", "Pecos YAML moved"
    yp = YamlPanel(d, 0, 22, 545, items, size=10.5, lh=1.4, title="sources/5675_pecos_combined.yaml (abridged)")
    d.text(0, 0, "The file", size=13.5, weight=600, fill=T.fg)
    mx = yp.bb.x1 + 70
    s = 44
    d.text(mx - 40, 0, "What it describes: facility.Map of the same file (x, y in metres)", size=13.5, weight=600,
           fill=T.fg)
    m = Map(d, mx, 40, s, FULL_X, FULL_Y)

    caps = [
        "Top level. The parser reads name, parking_window_buffer, parking_windows, nodes and edges here; "
        "floors, vrcs and rotation_circle_tape_radius are absent, so Pecos gets one floor {id 0, z 0} and the "
        "default tape radius. Unknown keys would be ignored silently. Grey dots: the 28 nodes, not yet explained.",
        "parking_windows and the buffer set the stall size. XL is 5.791 m along the facing (body +x, the AGV's long axis; world x at "
        "heading 90) by 2.21 m. The parser appends TRAY and sorts by area: TRAY 0, COMPACT 1, STANDARD 2, LARGE 3, "
        "XL 4. The buffer (+0.1524, +0.0762) is used only to draw stalls in the visualizer; with it, P19's "
        "footprint would reach 0.15 m into P20's.",
        "One Parking node: id 19 at (37.1856, 19.4523), XL, headings [90]. GetAllowedHeadings adds the reciprocal, "
        "so P19 has two poses: 90 (facing west) and -90 (facing east), each with the same XL rectangle. The other "
        "nine Parking nodes are the same shape.",
        "A rotation waypoint: node 8, headings [0, 90], rotation_allowed true. Four poses (-90, 0, 90, 180) and, "
        "because it may rotate, ROT_LEFT / ROT_RIGHT neighbours and a circular footprint of radius "
        "hypot(5.9434, 2.2862) / 2 = 3.18 m instead of a rectangle. W22 is the only other node like it.",
        "A Bay: node 21, headings [90], faces_reciprocal true. Inbound heading = Wrap(90 + 180) = -90: an AGV in "
        "the bay faces east, through the door on the garage side towards W41. No prioritization_value, so it "
        "counts as 0; bay 7 has 1, so the bay order is [7, 21] and B21 is tried first for a retrieve.",
        "An AgvCharge node: id 14, 0.6096 m south of P15, max_resource_size TRAY (index 0, so no payload may "
        "stand there), faces_reciprocal true. Its charging pose is (14, -90): facing east. C16 is the same; C10 "
        "has faces_reciprocal false, so it charges at 90.",
        "The edges list: 37 undirected edges (src/dst order is discarded). They draw the graph: three columns of "
        "waypoints and stalls, the bay spurs W31 and W41, and the 0.61 m charger spurs.",
        "The comments. # 5675_pecos_sandbox_eng and # 5675_pecos_sandbox_qa split the nodes into two sandboxes, "
        "joined only by edge 8-13 (4.391 m); # Offset \"origin\" on node 22 marks the measurement datum. The parser "
        "throws comments away; they change the md5, but not the collision table's identity, so the cached table is kept.",
        "Everything: 28 nodes (13 waypoints, 10 parking, 3 chargers, 2 bays), 37 edges, 4 windows plus TRAY, two "
        "sandboxes. This is the map every other Pecos figure draws.",
    ]
    ks = [d.step(c) for c in caps]

    # -------- YAML highlights --------
    yp.band([1, 2, 5, 19, 279], LAY, 0)
    yp.band([2, 3, 4, 5, 6, 7, 8, 15, 16, 17], C_PARK, 1)
    yp.band(list(range(187, 196)), C_PARK, 2)
    yp.band(list(range(94, 104)), T.fg2, 3)
    yp.band(list(range(205, 214)), C_BAY, 4)
    yp.band(list(range(142, 151)), C_CHG, 5)
    yp.band([279, 280, 281, 282, 283, 308, 309, 310, 311, 312, 313, 328, 329, 330, 331], T.fg2, 6)
    yp.band([20, 132, 223], T.green, 7)

    # -------- map --------
    m.floor()
    m.clip()
    with d.at(7):
        m.zones()
    with d.at(6):
        m.corridors()
    with d.at(2, 7):
        m.stalls(labels=False, dim=True)
    with d.at(8):
        m.stalls(labels=True)
    with d.at(6, 7):
        m.bays(labels=False)
    with d.at(8):
        m.bays(labels=True)
    with d.at(6):
        m.edges()
    with d.at(0, 5):
        faint_nodes(m)
    with d.at(6, 7):
        m.nodes(labels=False)
    with d.at(8):
        m.nodes(labels=True)
    m.unclip()

    # step 1: windows -> stall size, on P19
    with d.only(1):
        b = stall(m, 19, color=C_PARK, sw=2)
        bb = stall(m, 19, color=T.amber, sw=1.4, buffered=True, dash="5 3", fill=False)
        for nb in (20, 15, 23):
            stall(m, nb, color=T.border, sw=1, fill=False, dash="3 3")
        dim_line(d, (b.x0, b.y0), (b.x1, b.y0), "XL length_m 5.791", C_PARK, off=(0, -16), text_off=(0, -12))
        dim_line(d, (b.x1, b.y0), (b.x1, b.y1), "width_m 2.21", C_PARK, off=(16, 0), text_off=(8, 0),
                 anchor="start")
        d.text(bb.x0, bb.y1 + 18, "buffered: 5.9434 x 2.2862 (dashed)", size=10.5, family="mono", fill=T.amber,
               halo=T.bg_deep, halo_w=3)
        d.text(bb.x0, bb.y1 + 34, "neighbour stalls 5.7912 m (x) and 2.286 m (y) apart", size=10.5,
               family="mono", fill=T.muted, halo=T.bg_deep, halo_w=3)
        x, y = m.P(19)
        d.circle(x, y, 3.5, fill=C_PARK, layer="over")
    # step 2: P19
    with d.only(2):
        stall(m, 19, color=C_PARK, sw=2.4)
        x, y = m.P(19)
        d.circle(x, y, 4.5, fill=C_PARK, layer="over")
        pose_fan(m, 19, [90, -90], PG, L=52)
        label_pill(d, x, y - STALL_W * s / 2 - 14, "P19 (37.1856, 19.4523)", color=C_PARK, bg=T.bg_deep,
                   border=C_PARK)
    # step 3: W8
    with d.only(3):
        x, y = m.P(8)
        r = math.hypot(STALL_L + BUF_L, STALL_W + BUF_W) / 2 * s
        d.circle(x, y, r, fill=T.tint(T.fg2, 0.05, T.bg_deep), stroke=T.fg2, sw=1.4, dash="6 4", layer="main")
        d.circle(x, y, 6, fill=T.fg, layer="over")
        pose_fan(m, 8, [-90, 0, 90, 180], PG, L=50)
        label_pill(d, x + 6, y + r + 14, "W8: circular footprint r = 3.18 m", color=T.fg2, bg=T.bg_deep,
                   border=T.fg2)
        d.path(f"M{x + 26:.1f} {y - 26:.1f} A 37 37 0 0 0 {x - 26:.1f} {y - 26:.1f}", stroke=T.pink, sw=1.8,
               layer="top")
        d.arrowhead((x - 26, y - 26), (x - 12, y - 35), kind="filled", color=T.pink, size=8)
        d.text(x + 34, y - 36, "ROT", size=10, family="mono", weight=700, fill=T.pink, halo=T.bg_deep, halo_w=3)
    # step 4: B21
    with d.at(4, 5):
        bay_box(m, 21, bright=True)
    with d.only(4):
        x, y = m.P(21)
        head_arrow(d, x, y, -90, PG, L=60, start=5)
        d.text(x + 8, y + 18, "inbound -90", size=11, family="mono", weight=700, fill=PG, halo=T.bg_deep, halo_w=3)
        bx_ = x + STALL_L * s / 2
        label_pill(d, bx_ - 6, y + (STALL_W + 0.9) * s / 2 + 16, "door on the garage side", color=C_BAY,
                   bg=T.bg_deep, anchor="end")
        x41, y41 = m.P(41)
        d.circle(x41, y41, 4.5, fill=C_WP, layer="over")
        d.text(x41, y41 - 12, "W41", size=10.5, family="mono", fill=T.muted, anchor="middle", halo=T.bg_deep,
               halo_w=3)
    # step 5: C14
    with d.only(5):
        x, y = m.P(14)
        r = charger(m, 14, label=False, bright=True)
        head_arrow(d, x, y, -90, PG, L=50, start=r + 2)
        d.text(x + 56, y, "(14, -90)", size=11, family="mono", weight=700, fill=PG, halo=T.bg_deep, halo_w=3)
        stall(m, 15, color=C_PARK, sw=1.2, fill=False)
        px, py = m.P(15)
        d.circle(px, py, 3.5, fill=C_PARK, layer="over")
        dim_line(d, (px - 30, py), (px - 30, y), "0.6096 m", C_CHG, text_off=(-6, 0), anchor="end")
        label_pill(d, x, y + r + 16, "C14: max_resource_size TRAY", color=C_CHG, bg=T.bg_deep, border=C_CHG)
    # step 6: edges
    with d.only(6):
        label_pill(d, m.X(33.9), m.Y(15.0), "37 undirected edges", color=T.fg2, bg=T.bg_deep, border=T.fg2)
    # step 7: sandboxes, datum, the joining edge
    with d.at(7, 8):
        x, y = m.P(22)
        d.circle(x, y, 11, fill="none", stroke=T.green, sw=1.8, layer="top")
        d.line(x - 17, y, x + 17, y, stroke=T.green, sw=1.4, layer="top")
        d.line(x, y - 17, x, y + 17, stroke=T.green, sw=1.4, layer="top")
    with d.only(7):
        x, y = m.P(22)
        label_pill(d, x + 20, y - 26, "# Offset \"origin\" (node 22)", color=T.green, bg=T.bg_deep, border=T.green,
                   anchor="start")
        (x8, y8), (x13, y13) = m.P(8), m.P(13)
        d.line(x8, y8, x13, y13, stroke=T.amber, sw=4, layer="over")
        label_pill(d, x8 + 14, m.Y(14.4), "edge 8-13: 4.391 m joins the sandboxes", color=T.amber,
                   bg=T.bg_deep, border=T.amber, anchor="start")

    # -------- "what the parser builds" card under the map --------
    cy0 = m.box.y1 + 48
    cw = m.box.w
    d.text(mx, cy0 - 14, "What Layout(YAML::Node) builds from the highlighted lines", size=13.5, weight=600,
           fill=T.fg)
    cards = [
        ("Keys read (Layout(YAML::Node))", ["name_ = \"5675_pecos_combined\"",
                                            "floors_ = [{id 0, z 0}]     // no floors key",
                                            "vrcs_ = {}   tape_circle_radius_ = kDefaultTapeCircleRadius",
                                            "nodes_ 28, sorted by id; graph_ from 37 edges"], LAY),
        ("Windows", ["parking_window_buffer_ = {\"buffer\", 0.1524, 0.0762}",
                     "resource_windows_ (by area): 0 TRAY (kTray*), 1 COMPACT 4.2672,",
                     "  2 STANDARD 5.182, 3 LARGE 5.486, 4 XL 5.791   (all 2.21 wide)",
                     "XL buffered 5.9434 x 2.2862: vis outlines only, not CollisionTable"], C_PARK),
        ("nodes_[17]  (node 19)", ["GarageNode {id 19, x 37.1856, y 19.4523, type TYPE_PARKING,",
                                   "  max_resource_size \"XL\", max_resource_size_index 4,",
                                   "  rotation_allowed false, headings [90], faces_reciprocal false}",
                                   "poses (19, -90), (19, 90)"], C_PARK),
        ("nodes_[7]  (node 8)", ["GarageNode {id 8, x 30.8823, y 12.7753, type TYPE_WAYPOINT,",
                                 "  max_resource_size_index 4, rotation_allowed true, headings [0, 90]}",
                                 "poses (8, -90), (8, 0), (8, 90), (8, 180)",
                                 "ROT_LEFT / ROT_RIGHT slots; footprint: circle, not rectangle"], T.fg2),
        ("nodes_[19]  (node 21)", ["GarageNode {id 21, type TYPE_BAY, headings [90],",
                                   "  faces_reciprocal true, insert_floor 0, system_floors [0]}",
                                   "bay_prioritization_ = [7, 21]   (B7 has 1, B21 0)",
                                   "GetBayInboundHeading(21) = Wrap(90 + 180) = -90"], C_BAY),
        ("nodes_[12]  (node 14)", ["GarageNode {id 14, x 37.1856, y 16.5567, type TYPE_AGV_CHARGE,",
                                   "  max_resource_size \"TRAY\", index 0, headings [90],",
                                   "  faces_reciprocal true}",
                                   "GetInboundHeading = 270 (not wrapped); charge pose (14, -90)"], C_CHG),
        ("graph_", ["for each edge: a = min(src, dst), b = max(src, dst)",
                    "  boost::add_edge(node_id_to_index_[a], node_id_to_index_[b])",
                    "no disallowed_edge_orientation in Pecos",
                    "PoseGraph turns them into 148 translation pose edges"], T.fg2),
        ("Comments", ["dropped by YAML::LoadFile: no field holds the sandbox",
                      "names or the datum; facility.py re-reads them from the text",
                      "md5sum_ covers every byte, comments included;",
                      "  the collision-table cache identity does not"], T.green),
        ("Totals", ["28 nodes: 13 Waypoint, 10 Parking, 3 AgvCharge, 2 Bay",
                    "37 edges, 5 resource windows, 60 poses, 164 pose edges",
                    "2 rotation nodes (8, 22), 2 bays (7, 21), 3 chargers (10, 14, 16)",
                    "2 sandboxes joined by edge 8-13"], LAY)]
    for k, (t, ls, col) in enumerate(cards):
        step_card(d, mx, cy0, cw, k, t, ls, col, h=40 + 4 * 16.5 + 4)

    frame(d, title="The Pecos YAML and the map it describes",
          subtitle="Step through the file: each step highlights some lines on the left and draws what they create on "
                   "the right, with the C++ values the parser stores underneath. Positions, sizes and headings are "
                   "the file's own numbers.",
          badge_key="yaml",
          legend=[("box", C_PARK, "parking stall (XL window)"), ("dashbox", T.amber, "buffered window"),
                  ("box", C_BAY, "bay"), ("ring", C_CHG, "AGV charger"), ("dot", C_WP, "waypoint"),
                  ("arrow", PG, "pose heading (facing, body +x)"), ("dashbox", T.fg2, "rotation footprint")],
          footnote="Parser behaviour from layout.cpp (Layout(YAML::Node)), pose_utils.cpp (GetAllowedHeadings) and "
                   "collision_table.cpp (BuildEntityTable uses the unbuffered window), main at 067f83ae5. Line "
                   "numbers in the panel are the file's own.")
    return d


# ======================================================================================
# 107 — one node becomes poses and neighbour slots
# ======================================================================================
C_LOC, C_STR, C_ROT = T.green, T.amber, T.pink
SLOT_ORDER = ["FORWARD", "RIGHT", "BACK", "LEFT", "ROT_RIGHT", "ROT_LEFT", "VRC_UP", "VRC_DOWN"]
SLOT_KIND = {"FORWARD": ("STRAFE", "AGV right"), "BACK": ("STRAFE", "AGV left"), "LEFT": ("LOCOMOTE", "AGV fwd"),
             "RIGHT": ("LOCOMOTE", "AGV back"), "ROT_RIGHT": ("ROTATION", "clockwise"),
             "ROT_LEFT": ("ROTATION", "counter-cw"), "VRC_UP": ("VRC_TRANSITION", "floor up"),
             "VRC_DOWN": ("VRC_TRANSITION", "floor down")}
KIND_COL = {"STRAFE": C_STR, "LOCOMOTE": C_LOC, "ROTATION": C_ROT, "VRC_TRANSITION": T.violet}


def slot_arrow(m: Map, src, dst, name, *, frac=0.62, cut0=16, cut1=10, edge_xy=None, lab_dx=0, lab_dy=0):
    """Arrow from node src to node dst (or to an svg point edge_xy) labelled with the slot name and motion."""
    d = m.d
    kind = SLOT_KIND[name][0]
    col = KIND_COL[kind]
    x0, y0 = m.P(src)
    x1, y1 = edge_xy if edge_xy else m.P(dst)
    L = math.hypot(x1 - x0, y1 - y0)
    ux, uy = (x1 - x0) / L, (y1 - y0) / L
    a = (x0 + ux * cut0, y0 + uy * cut0)
    b = (x1 - ux * cut1, y1 - uy * cut1)
    d.line(a[0], a[1], b[0] - ux * 8, b[1] - uy * 8, stroke=T.bg_deep, sw=6.5, layer="over")
    d.line(a[0], a[1], b[0] - ux * 8, b[1] - uy * 8, stroke=col, sw=3, layer="over")
    d.arrowhead(b, a, kind="filled", color=col, size=12, layer="over")
    px, py = x0 + (x1 - x0) * frac + lab_dx, y0 + (y1 - y0) * frac + lab_dy
    rd = {"FORWARD": "right", "BACK": "left", "LEFT": "forward", "RIGHT": "back"}[name]
    label_pill(d, px, py, f"{name} slot · AGV {rd} · {kind}", color=col, bg=T.bg_deep, border=col, size=10.5, layer="top")


def rot_arc(d, cx, cy, r, h0, h1, col, label, *, lab_r=None, lab_anchor="middle"):
    """Arc around (cx, cy) from facing h0 to facing h1 (shortest way), arrowhead at h1."""
    dh = ((h1 - h0 + 180) % 360) - 180
    n = 24
    pts = []
    for i in range(n + 1):
        hx, hy = hvec(h0 + dh * i / n)
        pts.append((cx + hx * r, cy + hy * r))
    path = "M" + " L".join(f"{x:.1f} {y:.1f}" for x, y in pts[:-2])
    d.path(path, stroke=T.bg_deep, sw=6, layer="over")
    d.path(path, stroke=col, sw=2.6, layer="over")
    d.arrowhead(pts[-1], pts[-4], kind="filled", color=col, size=11, layer="over")
    hx, hy = hvec(h0 + dh / 2)
    lr = lab_r or r + 18
    label_pill(d, cx + hx * lr, cy + hy * lr, label, color=col, bg=T.bg_deep, border=col, size=10.5, layer="top",
               anchor=lab_anchor)


def body_axes(d, x, y, h, *, L=58, label=True, col_y=C_LOC, col_x=C_STR):
    """Body +x (facing, long side, locomote) and body -y (right side, strafe) of an AGV at heading h."""
    fy = hvec(h)                # body +x in svg space
    fx = hvec(h - 90)           # body -y (right side) = facing rotated clockwise by 90 deg
    for (ux, uy), col, txt in ((fy, col_y, "+x"), (fx, col_x, "-y")):
        tip = (x + ux * L, y + uy * L)
        d.line(x, y, tip[0] - ux * 7, tip[1] - uy * 7, stroke=col, sw=2.2, layer="top", dash="5 3")
        d.arrowhead(tip, (x, y), kind="filled", color=col, size=9, layer="top")
        if label:
            d.text(tip[0] + ux * 14, tip[1] + uy * 14, txt, size=11, family="mono", weight=700, fill=col,
                   anchor="middle", halo=T.bg_deep, halo_w=3)


# ======================================================================================
# 108 — faces_reciprocal and the inbound heading
# ======================================================================================
