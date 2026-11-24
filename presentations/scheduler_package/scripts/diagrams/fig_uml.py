"""UML figures: 08 solver classes, 09 tray-solver sequence, 11 core classes, 12 event hierarchy,
13 ROS message composition."""
from __future__ import annotations

from components import (Box, chip, class_size, connect, frame, label_pill, note, uml_class)
from registry import figure
from svgkit import BBox, Doc, text_width, wrap
from theme import T, S

M = 12  # member font size for dense UML figures


def gen_tree(doc: Doc, parent: BBox, children: list[BBox], color: str, bus_y: float | None = None, *,
             px: float | None = None):
    """UML generalisation drawn as one shared hollow triangle on the superclass ('tree style')."""
    px = parent.cx if px is None else px
    tri_h = 13
    if bus_y is None:
        bus_y = (parent.y1 + min(c.y0 for c in children)) / 2
    doc.arrowhead((px, parent.y1), (px, parent.y1 + 30), kind="triangle", color=color, size=11, sw=1.5)
    doc.line(px, parent.y1 + tri_h, px, bus_y, stroke=color, sw=1.5, layer="edges")
    xs = [c.cx for c in children] + [px]
    doc.line(min(xs), bus_y, max(xs), bus_y, stroke=color, sw=1.5, layer="edges")
    for c in children:
        doc.line(c.cx, bus_y, c.cx, c.y0, stroke=color, sw=1.5, layer="edges")


# --------------------------------------------------------------------------------------
# 11 — existing core classes
# --------------------------------------------------------------------------------------

# --------------------------------------------------------------------------------------
# 12 — event hierarchy
# --------------------------------------------------------------------------------------

@figure("12_uml_event_hierarchy", "ScheduleEvent hierarchy", "01-software-background.html")
def uml_events():
    d = Doc("12_uml_event_hierarchy", "Existing ScheduleEvent inheritance hierarchy",
            "ScheduleEvent abstract base class with TrayMove and AgvMove (assignment-oriented) and BayTransition, "
            "VecsTransition, VrcTransition (resource-state transitions).")
    BASE, MOVE, RES = T.sky, T.green, T.violet
    base_spec = dict(stereo="abstract base class", accent=BASE, abstract=True,
                     attrs=["- type_: ScheduleEventType", "- job_index_: unsigned int  // set once"],
                     methods=["+ ApplyTo(state) const = 0  -> stdx::Result", "+ GetGarageEntityId() const = 0", "+ GetType() const",
                              "+ GetJobIndex() const", "+ ToString() const  virtual", "+ ~ScheduleEvent()  virtual",
                              "  copy-constructible, not copy-assignable"])
    left = [
        ("TrayMove", ["- tray_id_: optional<uint16_t>", "- agv_id_: optional<uint16_t>",
                      "- dest_: optional<GaragePose>"],
         ["+ Get/SetTrayId(id)", "+ Get/SetDestination(dest)", "+ Get/SetAgvId(id)", "+ ApplyTo(state) const"]),
        ("AgvMove", ["- state_change_: variant<", "    AgvLiftChanged,", "    AgvPoseChanged>"],
         ["+ GetAgvId() const", "+ GetStateChange() const", "+ GetSource() / GetDestination() const  // nullopt for lifts",
          "+ SetSourcePose(pose)",
          "+ ApplyTo(state) const  // std::visit"]),
    ]
    right = [
        ("BayTransition", ["- src_state_: DiscreteBayState", "- command_: BayCommand"],
         ["+ GetBayId() / GetSourceState()", "+ GetCommand()", "+ ApplyTo(state) const"]),
        ("VecsTransition", ["- state_change_: VecsStateChanged"],
         ["+ GetVecsId() / GetStateChange()", "+ ApplyTo(state) const"]),
        ("VrcTransition", ["- state_change_: VrcStateChanged", "- from_vrc_node_id_: uint32_t",
                           "- to_vrc_node_id_: uint32_t"],
         ["+ GetVrcId() / GetStateChange()", "+ ApplyTo(state) const",
          "  // not created by the scheduler package"]),
    ]
    lw = max(class_size(n, attrs=a, methods=m, size=M)[0] for n, a, m in left)
    rw = max(class_size(n, attrs=a, methods=m, size=M)[0] for n, a, m in right)
    gutter = 120
    gp = 18  # group padding
    W = gp + lw + gp + gutter + gp + rw + gp
    spine_x = gp + lw + gp + gutter / 2
    bw, bh = class_size("ScheduleEvent", size=M, **{k: v for k, v in base_spec.items() if k != "accent"})
    base = uml_class(d, spine_x - bw / 2, 0, "ScheduleEvent", size=M, **base_spec)
    note(d, base.x1 + 30, 6, W - base.x1 - 30,
         "The DAG stores shared_ptr<ScheduleEvent>. During replay the concrete subclass's ApplyTo(...) runs "
         "through virtual dispatch and mutates a DiscreteGarageState.", title="Runtime polymorphism")
    gy = base.y1 + 64
    # groups
    lx0, rx0 = 0, spine_x + gutter / 2 - gp
    lkids, rkids = [], []
    y = gy + 40
    for n, a, m in left:
        b = uml_class(d, lx0 + gp, y, n, accent=MOVE, attrs=a, methods=m, size=M, w=lw)
        lkids.append(b)
        y = b.y1 + 22
    lh = y - 22 + gp - gy
    y = gy + 40
    for n, a, m in right:
        b = uml_class(d, rx0 + gp, y, n, accent=RES, attrs=a, methods=m, size=M, w=rw)
        rkids.append(b)
        y = b.y1 + 22
    rh = y - 22 + gp - gy
    for x0_, w_, h_, col, lab in ((lx0, lw + 2 * gp, lh, MOVE, "assignment-oriented events"),
                                  (rx0, rw + 2 * gp, rh, RES, "resource-state transitions")):
        d.rect(x0_, gy, w_, h_, rx=12, fill=T.tint(col, 0.04, T.bg), stroke=T.tint(col, 0.45, T.bg), sw=1,
               dash="6 5", layer="under")
        d.text(x0_ + 16, gy + 20, lab, size=12, family="mono", weight=600, fill=col)
    # spine with shared triangle
    d.arrowhead((spine_x, base.y1), (spine_x, base.y1 + 30), kind="triangle", color=BASE, size=11, sw=1.5)
    last = max(b.y0 + 34 for b in lkids + rkids)
    d.line(spine_x, base.y1 + 13, spine_x, last, stroke=BASE, sw=1.5, layer="edges")
    for b in lkids:
        d.polyline([(spine_x, b.y0 + 34), (b.x1, b.y0 + 34)], stroke=BASE, sw=1.5, radius=0)
        d.circle(spine_x, b.y0 + 34, 3, fill=BASE)
    for b in rkids:
        d.polyline([(spine_x, b.y0 + 34), (b.x0, b.y0 + 34)], stroke=BASE, sw=1.5, radius=0)
        d.circle(spine_x, b.y0 + 34, 3, fill=BASE)
    frame(d, title="Existing ScheduleEvent inheritance hierarchy",
          subtitle="A hollow triangle marks public inheritance and points to the base class: \"TrayMove is a "
                   "ScheduleEvent\". It does not express execution order, and the subclasses are siblings, not phases.",
          badge_key="as-built",
          legend=[("inh", BASE, "public inheritance (is-a)"), ("box", BASE, "abstract base class"),
                  ("box", MOVE, "movement / assignment event"), ("box", RES, "resource-state transition")])
    return d


# --------------------------------------------------------------------------------------
# 08 — proposed solver UML
# --------------------------------------------------------------------------------------

# --------------------------------------------------------------------------------------
# 09 — sequence
# --------------------------------------------------------------------------------------

# --------------------------------------------------------------------------------------
# 13 — ROS service / message composition
# --------------------------------------------------------------------------------------

@figure("13_uml_ros_messages", "ROS service and message composition", "01-software-background.html")
def uml_ros():
    d = Doc("13_uml_ros_messages", "As-built ROS service and message composition",
            "Composition of srv/Plan.srv: PlanRequest (state, base schedule, jobs) and PlanResponse "
            "(Schedule of ActionNodes with command payloads, ScheduledJobData).")
    REQ, STATE, RESP, CMD, UTIL = T.sky, T.violet, T.green, T.amber, T.teal
    sz = 11.5
    HL = {"GaragePose": UTIL}
    msgs = {
        "PlanRequest": (REQ, ["+ id: Guid", "+ base_state: DiscreteGarageState", "+ base_schedule: Schedule",
                              "+ planned_jobs: SchedulerJob[]", "+ active_jobs: SchedulerJob[]",
                              "+ pending_jobs: SchedulerJob[]"]),
        "SchedulerJob": (REQ, ["+ type: uint8, type_name: string", "+ state: uint8, state_name: string",
                               "+ guid: Guid", "+ time_registered, time_planned, time_completed: Time",
                               "+ note: string", "+ agv_id, bay_id, tray_id: uint16", "+ payload_id: Guid",
                               "+ destination: GaragePose", "+ allow_reciprocal: bool",
                               "+ seconds_to_bay_arrival: float32", "+ retain_job: bool",
                               "+ needs_bay_in_retrieve: bool"]),
        "DiscreteGarageState": (STATE, ["+ header: std_msgs/Header", "+ is_faulted: bool",
                                        "+ agvs: DiscreteAgvState[]", "+ bays: DiscreteBayState[]",
                                        "+ vexen: DiscreteVecsState[]", "+ trays: DiscreteTrayState[]",
                                        "+ payloads: DiscretePayloadState[]", "+ vrcs: DiscreteVrcState[]",
                                        "+ disabled_nodes: uint32[]", "+ hash: uint64"]),
        "DiscreteAgvState": (STATE, ["+ id: uint16", "+ state: uint8", "+ pose: GaragePose", "+ lift: bool",
                                     "+ tray_id: uint16", "+ disabled: bool"]),
        "DiscreteTrayState": (STATE, ["+ id: uint16", "+ pose: GaragePose", "+ agv_id: uint16",
                                      "+ payload_id: Guid", "+ disabled: bool"]),
        "GaragePose": (UTIL, ["+ node_id: uint32", "+ heading: int16"]),
        "PlanResponse": (RESP, ["+ success: bool", "+ message: string", "+ id: Guid", "+ schedule: Schedule",
                                "+ scheduled_jobs: ScheduledJobData[]"]),
        "ScheduledJobData": (RESP, ["+ job: SchedulerJob", "+ node_indices: uint32[]", "+ bay_id: uint16",
                                    "+ bay_arrival_node_guid: Guid"]),
        "Schedule": (RESP, ["+ header: std_msgs/Header", "+ nodes: ActionNode[]"]),
        "ActionNode": (RESP, ["+ guid: Guid", "+ job_id: Guid", "+ type: uint8", "+ parents: uint32[]",
                              "+ duration: float32", "+ status: uint8", "+ outside_split: bool",
                              "+ agv_id: uint32", "+ agv_command: AgvCommand", "+ bay_id: uint32",
                              "+ bay_command: BayCommand", "+ vecs_id: uint32", "+ vecs_command: VecsCommand",
                              "+ vrc_id: uint32", "+ vrc_command: VrcCommand"]),
        "AgvCommand": (CMD, ["+ id: string", "+ src: AgvGoal", "+ dst: AgvGoal"]),
        "AgvGoal": (CMD, ["+ pose: GaragePose", "+ lift: bool"]),
        "BayCommand": (CMD, ["+ command_type: uint8", "+ command_id: string", "+ floor: uint8"]),
        "VecsCommand": (CMD, ["+ header", "+ command_id: string", "+ command_type: uint8"]),
        "VrcCommand": (CMD, ["+ header", "+ command_id: string", "+ command_type: uint8",
                             "+ requested_floor: uint16"]),
    }

    def size_of(n):
        return class_size(n, attrs=msgs[n][1], size=sz, name_size=13, compact=True)

    colL = max(size_of(n)[0] for n in ("PlanRequest", "DiscreteGarageState", "DiscreteAgvState",
                                       "DiscreteTrayState", "GaragePose"))
    colM = max(size_of(n)[0] for n in ("SchedulerJob", "Schedule", "ActionNode"))
    colR = max(size_of(n)[0] for n in ("PlanResponse", "ScheduledJobData", "AgvCommand", "AgvGoal", "BayCommand",
                                       "VecsCommand", "VrcCommand"))
    g1, g2 = 100, 132
    xL, xM = 0, colL + g1
    xR = xM + colM + g2
    B = {}

    def put(n, x, y, w):
        col, attrs = msgs[n]
        B[n] = uml_class(d, x, y, n, accent=col, attrs=attrs, size=sz, name_size=13, compact=True, w=w,
                         highlight=HL)
        return B[n]

    # service box
    sv = uml_class(d, xM + colM / 2, 0, "Plan", accent=T.fg2, stereo="service · srv/Plan.srv", size=sz,
                   name_size=13, compact=True, center_x=True,
                   attrs=["request: PlanRequest", "response: PlanResponse"])
    y1 = sv.y1 + 56
    put("PlanRequest", xL, y1, colL)
    put("SchedulerJob", xM, y1, colM)
    put("PlanResponse", xR, y1, colR)
    put("ScheduledJobData", xR, B["PlanResponse"].y1 + 62, colR)
    put("DiscreteGarageState", xL, B["PlanRequest"].y1 + 62, colL)
    put("Schedule", xM, B["SchedulerJob"].y1 + 78, colM)
    put("ActionNode", xM, B["Schedule"].y1 + 56, colM)
    ya = B["ActionNode"].y0
    yy = max(B["ScheduledJobData"].y1 + 70, ya)
    for n in ("AgvCommand", "AgvGoal", "BayCommand", "VecsCommand", "VrcCommand"):
        put(n, xR + 26 if n == "AgvGoal" else xR, yy, colR - 26 if n == "AgvGoal" else colR)
        yy = B[n].y1 + (24 if n == "AgvCommand" else 30)
    put("DiscreteAgvState", xL + 30, B["DiscreteGarageState"].y1 + 56, colL - 30)
    put("DiscreteTrayState", xL + 30, B["DiscreteAgvState"].y1 + 30, colL - 30)
    put("GaragePose", xL + 30, B["DiscreteTrayState"].y1 + 56, colL - 30)

    def row_y(n, field):
        """y of a member row inside class n."""
        b = B[n]
        attrs = msgs[n][1]
        i = [a.split(":")[0].strip("+ ").strip() for a in attrs].index(field)
        head_h = 13 + 20
        return b.y0 + head_h + 8 + (i + 0.5) * sz * 1.55

    Pq, Pr, SJ = B["PlanRequest"], B["PlanResponse"], B["SchedulerJob"]
    # service -> request/response
    connect(d, [(sv.x0, sv.cy), (Pq.cx, sv.cy), (Pq.cx, Pq.y0)], kind="comp", color=REQ, label="request",
            label_at=((sv.x0 + Pq.cx) / 2 + 20, sv.cy))
    connect(d, [(sv.x1, sv.cy), (Pr.cx, sv.cy), (Pr.cx, Pr.y0)], kind="comp", color=RESP, label="response",
            label_at=((sv.x1 + Pr.cx) / 2 - 20, sv.cy))
    # request side
    # three job arrays -> one SchedulerJob type (merged composition lines)
    jx = Pq.x1 + 22
    ys_ = [row_y("PlanRequest", f) for f in ("planned_jobs", "active_jobs", "pending_jobs")]
    for yv in ys_:
        connect(d, [(Pq.x1, yv), (jx, yv)], kind="comp", color=REQ, size=7)
    d.line(jx, ys_[0], jx, ys_[-1], stroke=REQ, sw=1.4, layer="edges")
    yj = ys_[1]
    d.line(jx, yj, SJ.x0, yj, stroke=REQ, sw=1.4, layer="edges")
    d.text(SJ.x0 - 6, yj - 9, "0..*", size=S.tiny, family="mono", fill=T.muted, anchor="end")
    connect(d, [(Pq.x0 + 40, Pq.y1), (Pq.x0 + 40, B["DiscreteGarageState"].y0)], kind="comp", color=REQ,
            label="base_state", label_at=(Pq.x0 + 40 + 44, (Pq.y1 + B["DiscreteGarageState"].y0) / 2))
    gx1 = Pq.x1 + g1 / 2
    ys = B["Schedule"].y0 + 30
    yb = row_y("PlanRequest", "base_schedule")
    connect(d, [(Pq.x1, yb), (gx1, yb), (gx1, ys), (B["Schedule"].x0, ys)], kind="comp", color=REQ)
    # state side
    G = B["DiscreteGarageState"]
    bus_x = xL + 12
    d.arrowhead((bus_x, G.y1), (bus_x, G.y1 + 30), kind="diamond", color=STATE, size=10)
    yA = B["DiscreteAgvState"].y0 + 18
    yT = B["DiscreteTrayState"].y0 + 18
    d.line(bus_x, G.y1 + 15, bus_x, yT, stroke=STATE, sw=1.4, layer="edges")
    for yv, nm in ((yA, "DiscreteAgvState"), (yT, "DiscreteTrayState")):
        d.line(bus_x, yv, B[nm].x0, yv, stroke=STATE, sw=1.4, layer="edges")
    d.text(bus_x + 8, G.y1 + 26, "agvs[], trays[]", size=10.5, family="mono", fill=STATE)
    gp = B["GaragePose"]
    pb = gp.x1 + 22
    for nm in ("DiscreteAgvState", "DiscreteTrayState"):
        yv = row_y(nm, "pose")
        connect(d, [(B[nm].x1, yv), (pb, yv), (pb, gp.cy), (gp.x1, gp.cy)], kind="comp", color=UTIL, radius=6)
    # response side
    SD = B["ScheduledJobData"]
    connect(d, [(Pr.cx, Pr.y1), (Pr.cx, SD.y0)], kind="comp", color=RESP, mult_end="0..*",
            label="scheduled_jobs", label_at=(Pr.cx, (Pr.y1 + SD.y0) / 2))
    yjob = row_y("ScheduledJobData", "job")
    if not (SJ.y0 + 30 < yjob < SJ.y1 - 10):
        yjob = SJ.y1 - 24
    connect(d, [(SD.x0, yjob), (SJ.x1, yjob)], kind="comp", color=RESP)
    gx2 = SJ.x1 + g2 / 2
    ysch = B["Schedule"].y0 + 30
    ysc = row_y("PlanResponse", "schedule")
    connect(d, [(Pr.x0, ysc), (gx2 + 14, ysc), (gx2 + 14, ysch), (B["Schedule"].x1, ysch)], kind="comp",
            color=RESP)
    S_, A_ = B["Schedule"], B["ActionNode"]
    connect(d, [(S_.cx, S_.y1), (S_.cx, A_.y0)], kind="comp", color=RESP, mult_end="0..*", label="nodes",
            label_at=(S_.cx + 40, (S_.y1 + A_.y0) / 2))
    # ActionNode -> commands: one connector per command field, each in its own lane
    lanes = {"agv_command": 92, "bay_command": 68, "vecs_command": 44, "vrc_command": 20}
    for n, field in (("AgvCommand", "agv_command"), ("BayCommand", "bay_command"), ("VecsCommand", "vecs_command"),
                     ("VrcCommand", "vrc_command")):
        yr = row_y("ActionNode", field)
        lx = A_.x1 + lanes[field]
        yt = B[n].y0 + 17
        connect(d, [(A_.x1, yr), (lx, yr), (lx, yt), (B[n].x0, yt)], kind="comp", color=CMD, radius=6)
    ac, ag = B["AgvCommand"], B["AgvGoal"]
    connect(d, [(ac.x0 + 13, ac.y1), (ac.x0 + 13, ag.cy), (ag.x0, ag.cy)], kind="comp", color=CMD, radius=4)
    d.text(ac.x0 + 22, ac.y1 + 12, "src, dst", size=10.5, family="mono", fill=CMD)
    # other uses of GaragePose
    note(d, gp.x0 - 30, gp.y1 + 26, colL,
         "GaragePose is also the type of SchedulerJob.destination and AgvGoal.pose (teal type names). "
         "Other DiscreteGarageState arrays (bays, vexen, payloads, vrcs) are not expanded here.",
         title="Not drawn")
    frame(d, title="As-built ROS service and message composition",
          subtitle="Generated from the .msg / .srv definitions. A filled diamond means \"contains as a field or "
                   "array element\" — composition of wire structs, not C++ inheritance. Connectors leave the owner at "
                   "the field that holds the value. ActionNode.parents are integer indices into Schedule.nodes.",
          badge_key="as-built",
          legend=[("comp", T.fg2, "contains field / array"), ("box", REQ, "request / intent"),
                  ("box", STATE, "garage-state snapshot"), ("box", RESP, "response / schedule"),
                  ("box", CMD, "command payload"), ("box", UTIL, "utility type")])
    return d
