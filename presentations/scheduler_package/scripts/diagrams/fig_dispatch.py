"""fig_dispatch: the central package and the plan call seen from Dispatch (123, 124, 175-178).

Tab 08-dispatch.html. Facts from sources/repomix-central.xml (main at 067f83ae5):
* dispatch_ros.cpp: publishers/subscriptions/services/clients (Plan client "/scheduler/plan", per-entity
  /command, /commandlist, VRC action), planner timer kPlannerPeriod = 850 ms, plan request/response published
  for bagging.
* garage_tracker: source of truth; publishes ContinuousGarageInfo, DiscreteEvents, DiscreteGarageState.
* consistency_monitor: compares gitsha / layout md5 of every entity, including the scheduler's version info.
* Dispatch::ShouldCallPlanner, GetPlannerServiceRequest, PlanClientCallback, CreateExecutionStatePtr,
  ExecutionState::SendReadyCommands (30 s command horizon), UpdateInternal, CompleteJobs.
* scheduler_ros.cpp / scheduler.cpp: the scheduler calls /central/clean_garage and
  /central/transition_bay_to_insert from Scheduler::Plan (GarageRequestCallbacks) and /central/rebalance_garage
  from set_bay_readiness_ratio (fire and forget).
* garage_tracker: state loaded from and saved to the State Registry through GarageStateStore (not drawn).
* 175 status: Dispatch::MainTimerCallback (stop conditions), StartSrvCallback, ActOnStarting, ActOnStoppedOrStopping.
* 176 jobs: RegisterPendingJob, CreateJobsFromEvents (AWAITING_INSERT_JOB), FailRetrieveOnPatronNoShow,
  GetPlannerServiceRequest, PlanClientCallback, CompleteJobs, CullOldTerminalJobs.
* 177 checks: PlanClientCallback and CreateExecutionStatePtr in check order; Schedule::Append.
* 178 sending: ExecutionState::SendReady{Bay,Vecs,Vrc}Command and SendReadyAgvAdaptor::SendReadyAgvCommand.
"""
from __future__ import annotations

from components import chip, connect, frame, label_pill, note, num_badge, uml_class
from registry import figure
from svgkit import BBox, Doc, text_width
from theme import S, T

DOC = "08-dispatch.html"
DIS, SCH, TRK, ENT, MON, OPS = T.sky, T.green, T.violet, T.amber, T.teal, T.fg2


def _box(d, x, y, w, title, sub, col, rows=(), h=None):
    h = h or (44 + 18 * len(rows) + (8 if rows else 0))
    d.rect(x, y, w, h, rx=10, fill=T.card, stroke=col, sw=1.6)
    d.text(x + 12, y + 18, title, size=13, family="mono", weight=700, fill=col)
    d.text(x + 12, y + 35, sub, size=10.5, fill=T.muted)
    yy = y + 56
    for r in rows:
        d.text(x + 14, yy, r, size=11, family="mono", fill=T.fg2)
        yy += 18
    return BBox(x, y, x + w, y + h)


@figure("123_central_components", "The central package around the scheduler", DOC)
def central_components():
    d = Doc("123_central_components", "The central package around the scheduler",
            "Component diagram: the dispatcher sits between the job sources, the garage tracker, the scheduler "
            "and the machines; the other central nodes monitor or report.")
    ops = _box(d, 360, 0, 380, "job sources", "operators, central_api, patrons; Dispatch's own jobs", OPS,
               ["retrieve, insert*, move_agv, move_tray, repark_tray,", "charge_payload, transition_bay_to_*,",
                "clean_garage, rebalance_garage", "*insert: from a bay event, not a service"])
    dis = _box(d, 360, 190, 380, "dispatcher", "Dispatch + DispatchRos: job queue, plan calls, execution", DIS,
               ["jobs_pending_ / jobs_active_ / jobs_completed_", "ExecutionState: schedule, latest, future",
                "planner timer 850 ms, command horizon 30 s"])
    sch = _box(d, 860, 190, 300, "scheduler", "SchedulerRos + Scheduler (this site's subject)", SCH,
               ["service /scheduler/plan", "Plan(PlanRequest) -> PlanResponse", "stateless between calls"])
    trk = _box(d, -50, 190, 280, "garage_tracker", "source of truth for the garage", TRK,
               ["DiscreteGarageState, DiscreteEvents,", "ContinuousGarageInfo", "set_*_disabledness services"])
    ent = _box(d, 360, 420, 380, "AGVs, bays, VECS, VRCs", "the machines (separate nodes)", ENT,
               ["AGV: /activate, /command, /commandlist, /stop", "bay, VECS: /command;  VRC: action goal",
                "each publishes reports"])
    mon = _box(d, 860, 420, 330, "monitors", "other central nodes", MON,
               ["consistency_monitor: versions + layout md5", "agv_monitor: disables low-battery AGVs",
                "garage_monitor, metrics_recorder,", "mqtt_bridge, safety_hardware_monitor"])
    connect(d, [(ops.cx, ops.y1), (dis.cx, dis.y0)], kind="assoc", color=OPS, sw=1.6, label="job services")
    connect(d, [(dis.x1, dis.cy - 16), (sch.x0, sch.cy - 16)], kind="assoc", color=SCH, sw=1.8,
            label="PlanRequest")
    connect(d, [(sch.x0, sch.cy + 18), (dis.x1, dis.cy + 18)], kind="assoc", color=SCH, sw=1.8, dash="6 4",
            label="PlanResponse")
    connect(d, [(sch.x1 - 40, sch.y0), (sch.x1 - 40, 160), (dis.x1 - 40, 160), (dis.x1 - 40, dis.y0)],
            kind="dep", color=SCH, sw=1.4, label="clean_garage · rebalance_garage · transition_bay_to_insert",
            label_at=(sch.x0 - 10, 160))
    connect(d, [(trk.x1, trk.cy), (dis.x0, dis.cy)], kind="assoc", color=TRK, sw=1.6, label="state + events")
    connect(d, [(dis.cx, dis.y1), (ent.cx, ent.y0)], kind="assoc", color=ENT, sw=1.6, label="commands")
    connect(d, [(ent.x0, ent.cy), (trk.cx, ent.cy), (trk.cx, trk.y1)], kind="assoc", color=ENT, sw=1.4,
            dash="5 4", label="reports")
    connect(d, [(mon.cx, mon.y0), (mon.cx, dis.y1 + 40), (dis.x1 - 30, dis.y1 + 40), (dis.x1 - 30, dis.y1)],
            kind="assoc", color=MON, sw=1.4, dash="5 4", label="ConsistencyReport")
    frame(d, title="The central package around the scheduler",
          subtitle="The scheduler talks to one node only: the dispatcher calls /scheduler/plan and nothing else "
                   "calls it. Everything the scheduler knows about the garage arrives in that request. The "
                   "scheduler calls three of the dispatcher's job services back, without waiting for the answer.",
          badge_key="as-built",
          legend=[("assoc", T.fg2, "request, command or data flow"), ("dep", T.fg2, "reply, report or callback")])
    return d


@figure("124_plan_call_sequence", "One plan call seen from Dispatch (animated)", DOC)
def plan_call_sequence():
    d = Doc("124_plan_call_sequence", "One plan call seen from Dispatch",
            "UML sequence diagram, animated: the planner timer, the request, the scheduler, the checks on the "
            "response, the new execution state, command sending and job completion.")
    parts = [("tmr", "planner_timer_", T.muted), ("dis", ":Dispatch", DIS), ("sch", ":Scheduler", SCH),
             ("ex", "exec_state_ : ExecutionState", T.violet), ("ent", "machines", ENT)]
    sub = {"tmr": "DispatchRos, 850 ms", "dis": "central", "sch": "via /scheduler/plan",
           "ex": "schedule, latest, future", "ent": "AGVs, bays, VECS, VRCs"}
    xs, x = {}, 90
    for k, gap in (("tmr", 0), ("dis", 260), ("sch", 330), ("ex", 300), ("ent", 290)):
        x += gap
        xs[k] = x
    col = {k: c for k, _, c in parts}
    head_h = 50
    for k, label, c in parts:
        w = max(text_width(label, 12.5, "mono", 600), text_width(sub[k], 10.5, "sans")) + 28
        d.rect(xs[k] - w / 2, 0, w, head_h, rx=8, fill=T.card, stroke=c, sw=1.5)
        d.text(xs[k], 18, label, size=12.5, family="mono", weight=600, fill=c, anchor="middle")
        d.text(xs[k], 36, sub[k], size=10.5, fill=T.muted, anchor="middle")
    y = head_h + 44
    steps = []

    def step(caption):
        k = d.step(caption)
        steps.append([k, None, None])
        return k

    def mark(yy):
        s_ = steps[-1]
        s_[1] = yy if s_[1] is None else min(s_[1], yy)
        s_[2] = yy if s_[2] is None else max(s_[2], yy)

    def msg(a, b, text, *, ret=False, dy=42):
        nonlocal y
        c = T.muted if ret else col[b]
        with d.at(steps[-1][0]):
            x1, x2 = xs[a], xs[b]
            xa = x1 + (7 if x2 > x1 else -7)
            xb = x2 - (7 if x2 > x1 else -7)
            d.line(xa, y, xb, y, stroke=c, sw=1.5, dash="6 4" if ret else None, layer="edges")
            d.arrowhead((xb, y), (xa, y), kind="open" if ret else "filled", color=c, size=9)
            label_pill(d, min(xa, xb) + 16, y - 13, text, color=c if not ret else T.fg2, bg=T.bg, size=11.5,
                       anchor="start")
        mark(y - 26)
        mark(y + 6)
        y += dy

    def selfmsg(a, text, sub_text=None, dy=46):
        nonlocal y
        c = col[a]
        with d.at(steps[-1][0]):
            x0 = xs[a] + 7
            d.polyline([(x0, y - 4), (x0 + 30, y - 4), (x0 + 30, y + 18), (x0 + 4, y + 18)], stroke=c, sw=1.5,
                       radius=4)
            d.arrowhead((x0, y + 18), (x0 + 30, y + 18), kind="filled", color=c, size=8)
            d.text(x0 + 40, y + 2, text, size=11.5, family="mono", fill=c)
            if sub_text:
                d.text(x0 + 40, y + 19, sub_text, size=11, fill=T.muted)
        mark(y - 14)
        mark(y + (26 if sub_text else 20))
        y += dy + (8 if sub_text else 0)

    step("Every 850 ms the planner timer asks ShouldCallPlanner: Dispatch is RUNNING, no call is in flight, no "
         "job is active (overlapping planning is off), at least one enabled, active AGV is free, and some pending "
         "job is worth planning.")
    msg("tmr", "dis", "ShouldCallPlanner()")
    step("GetPlannerServiceRequest builds the request: base_state = the latest execution state; base_schedule = "
         "every incomplete node and active_jobs = jobs_active_ (both empty today); pending_jobs = queued jobs, "
         "capped by the request strategy; unassignable and unevictable AGVs from the battery rules. The jobs sent "
         "are remembered as in flight.")
    selfmsg("dis", "GetPlannerServiceRequest(now)", "plan_call_data_ = {id, base_schedule}; jobs_in_flight_")
    step("CallPlanner publishes the request on a topic for bagging and sends it asynchronously. The scheduler "
         "runs Plan() synchronously in its service callback and answers.")
    msg("dis", "sch", "async Plan(request)")
    selfmsg("sch", "Scheduler::Plan(request, now)", "validate, expand, assign, plan motions, action graph")
    msg("sch", "dis", "PlanResponse", ret=True)
    step("PlanClientCallback checks, in order: an execution state exists, the id matches the call in flight, "
         "success is true, the execution state has not diverged, every base_schedule node is in the response "
         "unchanged, every job id is known, and not every job failed (if more than one was sent).")
    selfmsg("dis", "PlanClientCallback: id, success, diverged, base nodes, job ids, all-failed",
            "any failure -> RejectPlanResponse (and a simpler strategy if all jobs failed)")
    step("A new execution state is built from the response nodes alone: completed nodes are skipped, parents "
         "renumbered, each AGV command's source checked against where the future state puts the AGV, and every "
         "node appended to the schedule and applied to the future state. Any failure rejects the plan.")
    msg("dis", "ex", "CreateExecutionStatePtr(latest, old schedule, response nodes)")
    step("Per returned job: EXECUTING moves it from pending to active with its node guids to complete; ERROR "
         "completes it with an error, or keeps a RETRIEVE (retain_job, or requeued up to 10 times) and an "
         "INSERT while an AGV is held for charging.")
    selfmsg("dis", "jobs: pending -> active | completed(ERROR) | requeued")
    step("Ready commands go out: an action is sent when its parents are done, it starts within the 30 s command "
         "horizon and the safety checks accept it (occupancy, VRC gates). AGV moves go out as one motion batch.")
    msg("dis", "ex", "SendReadyCommands()")
    msg("ex", "ent", "/commandlist, /command, VRC goal")
    step("Machines report; the garage tracker turns reports into discrete events. Each event completes the "
         "matching leading action and advances the latest state. A job whose actions are all complete moves "
         "to completed (SUCCESS); when no job is active, the next plan call can happen.")
    msg("ent", "ex", "events (via garage_tracker)", ret=True)
    selfmsg("ex", "UpdateInternal -> CompleteAction", "a failure marks the state diverged; Dispatch stops")
    msg("ex", "dis", "schedule status", ret=True, dy=36)
    selfmsg("dis", "CompleteJobs(now): active -> completed")
    end_y = y + 4
    for k, _, c in parts:
        d.line(xs[k], head_h, xs[k], end_y, stroke=T.border, sw=1.2, dash="4 5", layer="under")
    x_left, x_right = 0, xs["ent"] + 160
    for k, y0, y1 in steps:
        with d.only(k):
            d.rect(x_left, y0 - 8, x_right - x_left, y1 - y0 + 16, rx=8, fill=T.tint(T.sky, 0.07, T.bg),
                   stroke=T.tint(T.sky, 0.35, T.bg), sw=1, layer="under")
        with d.at(k):
            d.text(x_left - 26, y0 + 4, f"{k + 1}", size=13, family="mono", weight=700, fill=T.sky)
    frame(d, title="One plan call seen from Dispatch",
          subtitle="From the timer that decides to plan to the jobs that complete. Messages stay on screen; the "
                   "highlighted band is the current step.",
          badge_key="as-built",
          legend=[("arrow", T.fg2, "call or command"), ("dep", T.muted, "reply or event")])
    return d


# ---------------------------------------------------------------------------------------------------------
# 175-178: status, job life cycle, response checks, sending one command
# ---------------------------------------------------------------------------------------------------------

def _state(d, x, y, w, name, lines, col, h=None, initial=False, dashed=False):
    """A rounded state box: name (mono, bold) over a few short sans lines."""
    h = h or (40 + 17 * len(lines) + (6 if lines else 0))
    d.rect(x, y, w, h, rx=14, fill=T.tint(col, 0.08, T.card), stroke=col, sw=1.8, dash="6 4" if dashed else None)
    d.text(x + w / 2, y + 20, name, size=13.5, family="mono", weight=700, fill=col, anchor="middle")
    yy = y + 42
    for ln in lines:
        d.text(x + w / 2, yy, ln, size=11, fill=T.fg2, anchor="middle")
        yy += 17
    if initial:
        d.circle(x - 34, y + 20, 7, fill=T.fg2)
        connect(d, [(x - 27, y + 20), (x, y + 20)], kind="flow", color=T.fg2, sw=1.4, size=8)
    return BBox(x, y, x + w, y + h)


def _cond(d, x, y, lines, col=T.muted, anchor="middle", size=11):
    """Small multi-line transition label (no pill), centred on x, first line at y."""
    for i, ln in enumerate(lines):
        d.text(x, y + i * size * 1.4, ln, size=size, fill=col, anchor=anchor, layer="labels")


@figure("175_dispatch_status", "Dispatcher status: when Dispatch plans and sends", DOC)
def dispatch_status():
    d = Doc("175_dispatch_status", "Dispatcher status",
            "State machine of Dispatch::status_: STOPPING, STOPPED, STARTING, RUNNING and PAUSED, with the "
            "conditions that move between them and the stop conditions checked on every main tick.")
    W = 220
    xs = {"STOPPING": 0, "STOPPED": 370, "STARTING": 740, "RUNNING": 1110}
    y = 170
    col = {"STOPPING": T.pink, "STOPPED": T.muted, "STARTING": T.amber, "RUNNING": T.green, "PAUSED": T.sky}
    body = {
        "STOPPING": ["errors every pending and active job,", "drops the execution state,",
                     "stops AGVs, bays to READY_TO_RETRIEVE,", "VECS stop charging"],
        "STOPPED": ["same actions as STOPPING;", "set_mode allowed here", "(and in STOPPING)"],
        "STARTING": ["activates AGVs, lowers lifts,", "moves bays and VECS to", "their stopped states"],
        "RUNNING": ["plans (planner timer),", "sends ready commands,", "completes jobs, queues idle jobs"],
        "PAUSED": ["no commands, no plans;", "events still update", "the execution state"],
    }
    H = 40 + 17 * 4 + 6
    bb = {}
    for k, x in xs.items():
        bb[k] = _state(d, x, y, W, k, body[k], col[k], h=H, initial=(k == "STOPPING"))
    bb["PAUSED"] = _state(d, xs["RUNNING"], y + H + 150, W, "PAUSED", body["PAUSED"], col["PAUSED"], h=H)

    def arrow(a, b, lines, color):
        ya = bb[a].cy
        connect(d, [(bb[a].x1, ya), (bb[b].x0, ya)], kind="flow", color=color, sw=1.6, size=9)
        _cond(d, (bb[a].x1 + bb[b].x0) / 2, ya + 18, lines)

    arrow("STOPPING", "STOPPED", ["AGVs inactive,", "bays READY_TO_RETRIEVE,", "VECS READY_TO_CHARGE"], T.muted)
    arrow("STOPPED", "STARTING", ["start service:", "consistency report", "fresh and consistent,", "garage info fresh,",
                                  "not faulted"], T.amber)
    arrow("STARTING", "RUNNING", ["enabled AGVs active,", "lifts down; bays, VECS", "stopped; all reports",
                                  "fresh; every VRC IDLE", "and stopped at a floor"], T.green)
    # RUNNING <-> PAUSED
    rx = bb["RUNNING"].cx
    connect(d, [(rx - 40, bb["RUNNING"].y1), (rx - 40, bb["PAUSED"].y0)], kind="flow", color=T.sky, sw=1.5, size=9)
    connect(d, [(rx + 40, bb["PAUSED"].y0), (rx + 40, bb["RUNNING"].y1)], kind="flow", color=T.green, sw=1.5, size=9)
    _cond(d, rx - 48, (bb["RUNNING"].y1 + bb["PAUSED"].y0) / 2, ["pause"], anchor="end")
    _cond(d, rx + 48, (bb["RUNNING"].y1 + bb["PAUSED"].y0) / 2, ["start"], anchor="start")
    # Stop bus along the top: STARTING, RUNNING, PAUSED -> STOPPING
    bus_y = 70
    stop_col = T.pink
    connect(d, [(bb["STARTING"].cx, bb["STARTING"].y0), (bb["STARTING"].cx, bus_y)], kind="line", color=stop_col,
            sw=1.6, dash="6 4")
    connect(d, [(bb["RUNNING"].cx, bb["RUNNING"].y0), (bb["RUNNING"].cx, bus_y)], kind="line", color=stop_col,
            sw=1.6, dash="6 4")
    px = bb["PAUSED"].x1 + 50
    connect(d, [(bb["PAUSED"].x1, bb["PAUSED"].cy), (px, bb["PAUSED"].cy), (px, bus_y),
                (bb["RUNNING"].cx, bus_y)], kind="line", color=stop_col, sw=1.6, dash="6 4")
    connect(d, [(bb["RUNNING"].cx, bus_y), (bb["STOPPING"].cx, bus_y), (bb["STOPPING"].cx, bb["STOPPING"].y0)],
            kind="flow", color=stop_col, sw=1.6, dash="6 4", size=9)
    _cond(d, (bb["STOPPED"].cx + bb["STARTING"].cx) / 2, bus_y - 30,
          ["stop service, or any stop condition (every 1.8 s main tick, in any status)"], col=stop_col)
    connect(d, [(bb["STARTING"].cx + 60, bb["STARTING"].y0), (bb["STARTING"].cx + 60, bus_y + 40),
                (bb["STOPPING"].cx + 60, bus_y + 40), (bb["STOPPING"].cx + 60, bb["STOPPING"].y0)],
            kind="flow", color=T.amber, sw=1.3, dash="3 3", size=8)
    _cond(d, (bb["STOPPED"].cx + bb["STARTING"].cx) / 2 - 40, bus_y + 54, ["STARTING longer than 1 min"],
          col=T.amber)
    # Stop conditions note
    note(d, 0, bb["PAUSED"].y0 - 10, 1040,
         "Stop conditions (Dispatch::MainTimerCallback): continuous garage info older than 60 s; an enabled, "
         "ACTIVE AGV report older than 90 s; an enabled bay report older than 60 s; any VRC in the discrete state "
         "whose report is older than 10 s (VRCs cannot be disabled); a diverged execution state; a faulted garage; "
         "an inconsistent consistency report. A report's age is taken against the header of the garage info that "
         "carries it. A stale VECS is logged but does not stop Dispatch. Mode (AUTO or MANUAL) can be changed only "
         "in STOPPED or STOPPING.",
         title="What sends Dispatch to STOPPING", accent=T.pink)
    frame(d, title="Dispatcher status: when Dispatch plans and sends",
          subtitle="Dispatch calls the scheduler and sends commands only in RUNNING. Any stop condition, in any "
                   "status, sends it to STOPPING, which errors every job and drops the schedule.",
          badge_key="as-built",
          legend=[("arrow", T.fg2, "transition"), ("dash", T.pink, "stop: service or stop condition")])
    return d


@figure("176_dispatch_job_lifecycle", "A job's life cycle in Dispatch", DOC)
def dispatch_job_lifecycle():
    d = Doc("176_dispatch_job_lifecycle", "A job's life cycle in Dispatch",
            "State diagram of a Job in Dispatch: registered as pending, sent in a plan request, made active or "
            "failed by the response, completed by the schedule, and culled after an hour.")
    W = 230
    pend = _state(d, 0, 200, W, "pending", ["jobs_pending_", "state UNPLANNED"], T.sky, initial=True)
    fly = _state(d, 400, 200, W, "in flight", ["also in jobs_in_flight_", "(one plan call)"], T.violet)
    act = _state(d, 800, 200, W, "active", ["jobs_active_", "state EXECUTING"], T.green)
    suc = _state(d, 1200, 60, W, "completed: SUCCESS", ["jobs_completed_"], T.green)
    err = _state(d, 1200, 380, W, "completed: ERROR", ["jobs_completed_"], T.pink)
    gone = _state(d, 1560, 220, 150, "culled", ["after 1 h"], T.muted, dashed=True)

    # registration sources
    _cond(d, pend.cx, pend.y0 - 76, ["services (retrieve, move_agv, ...),", "bay event AWAITING_INSERT_JOB -> INSERT,",
                                     "Dispatch's own clean, rebalance, charge"], col=T.sky)
    _cond(d, pend.cx, pend.y0 - 18, ["RegisterPendingJob"], col=T.muted)

    # pending -> in flight
    connect(d, [(pend.x1, pend.cy - 14), (fly.x0, pend.cy - 14)], kind="flow", color=T.violet, sw=1.6, size=9)
    _cond(d, (pend.x1 + fly.x0) / 2, pend.cy - 60, ["GetPlannerServiceRequest", "(ShouldBePlanned,", "within the cap)"],
          col=T.violet)
    # in flight -> pending (back)
    connect(d, [(fly.x0, fly.cy + 18), (pend.x1, fly.cy + 18)], kind="flow", color=T.amber, sw=1.4, size=9)
    _cond(d, (pend.x1 + fly.x0) / 2, fly.cy + 34, ["response rejected;", "ERROR + retain_job;", "requeued (RETRIEVE,",
                                                    "INSERT while charging)"], col=T.amber)
    # in flight -> active
    connect(d, [(fly.x1, fly.cy), (act.x0, act.cy)], kind="flow", color=T.green, sw=1.6, size=9)
    _cond(d, (fly.x1 + act.x0) / 2, fly.cy - 46, ["response:", "STATE_EXECUTING", "(OnExecuting)"], col=T.green)
    # in flight -> error
    connect(d, [(fly.cx, fly.y1), (fly.cx, err.cy), (err.x0, err.cy)], kind="flow", color=T.pink, sw=1.6, size=9)
    _cond(d, fly.cx + 14, err.cy - 40, ["response: STATE_ERROR, not retained,", "or more than 10 requeues"],
          col=T.pink, anchor="start")
    # active -> error: patron no-show at the bay (CreateJobsFromEvents -> FailRetrieveOnPatronNoShow)
    nx = err.x0 + 50
    connect(d, [(act.x1, act.y1 - 16), (nx, act.y1 - 16), (nx, err.y0)], kind="flow", color=T.pink, sw=1.6, size=9)
    _cond(d, nx + 12, act.y1 + 22, ["RETRIEVE, patron no-show:", "bay -> AWAITING_INSERT_JOB", "(FailRetrieveOnPatronNoShow)"],
          col=T.pink, anchor="start")
    # active -> success
    connect(d, [(act.cx, act.y0), (act.cx, suc.cy), (suc.x0, suc.cy)], kind="flow", color=T.green, sw=1.6, size=9)
    _cond(d, act.cx + 14, suc.cy - 34, ["CompleteJobs: every node guid", "completed or gone from the schedule"],
          col=T.green, anchor="start")
    # any -> error on stop
    connect(d, [(act.cx, act.y1), (act.cx, err.cy - 22), (err.x0, err.cy - 22)], kind="flow", color=T.pink, sw=1.4,
            size=9, dash="6 4")
    connect(d, [(pend.cx, pend.y1), (pend.cx, err.y1 + 40), (err.cx, err.y1 + 40), (err.cx, err.y1)], kind="flow",
            color=T.pink, sw=1.4, size=9, dash="6 4")
    _cond(d, (pend.cx + err.cx) / 2, err.y1 + 56, ["dispatcher stops (ActOnStoppedOrStopping): every pending "
                                                   "and active job errors"], col=T.pink)
    # completed -> culled
    connect(d, [(suc.x1, suc.cy), (gone.cx, suc.cy), (gone.cx, gone.y0)], kind="flow", color=T.muted, sw=1.3, size=8)
    connect(d, [(err.x1, err.cy), (gone.cx, err.cy), (gone.cx, gone.y1)], kind="flow", color=T.muted, sw=1.3, size=8)
    frame(d, title="A job's life cycle in Dispatch",
          subtitle="The scheduler decides only what happens to a job in flight. Dispatch decides completion, from the "
                   "schedule, and errors every job when it stops.",
          badge_key="as-built",
          legend=[("arrow", T.fg2, "transition"), ("dasharrow", T.pink, "on stop")])
    return d


def _check_list(d, x, y, w, groups, *, fail_x):
    """Numbered checks in groups; each check row has a fail pill at fail_x. Returns the bottom y."""
    for title, col, rows in groups:
        d.text(x, y, title, size=12.5, family="mono", weight=700, fill=col)
        y += 22
        for num, text, fail, fail_col in rows:
            h = 34
            d.rect(x, y, w, h, rx=8, fill=T.card, stroke=T.tint(col, 0.6, T.bg), sw=1.2)
            num_badge(d, x + 18, y + h / 2, num, col, r=10)
            d.text(x + 36, y + h / 2, text, size=11.5, fill=T.fg)
            connect(d, [(x + w, y + h / 2), (fail_x - 4, y + h / 2)], kind="flow", color=fail_col, sw=1.2, size=7)
            chip(d, fail_x, y + h / 2, fail, fail_col, size=10.5)
            d.line(x + w / 2, y + h, x + w / 2, y + h + 8, stroke=T.border, sw=1.4)
            y += h + 8
        y += 14
    return y


@figure("177_dispatch_response_checks", "What a plan response must pass", DOC)
def dispatch_response_checks():
    d = Doc("177_dispatch_response_checks", "What a plan response must pass",
            "Decision list: the checks Dispatch runs on a PlanResponse, in order, and what each failure does.")
    rej, rej2, drop = T.pink, T.amber, T.violet
    R = "reject: jobs stay pending, old schedule kept"
    groups = [
        ("Dispatch::PlanClientCallback", T.sky, [
            (1, "an execution state exists", R, rej),
            (2, "a call is in flight and response.id matches it", R, rej),
            (3, "success is true", R, rej),
            (4, "the execution state has not diverged", R, rej),
            (5, "every base_schedule node that comes back is unchanged", R, rej),
            (6, "every base_schedule node comes back", R, rej),
            (7, "every scheduled job id is a job Dispatch holds", R, rej),
            (8, "more than one job sent: not all of them STATE_ERROR", "reject + retry count + smaller request", rej2),
        ]),
        ("CreateExecutionStatePtr, for each response node in order", T.violet, [
            (9, "parent indices point to earlier nodes", R, rej),
            (10, "AGV command: src pose and lift = AGV in the future state", R, rej),
            (11, "node already RECEIVED: the safety checker accepts it", R, rej),
            (12, "Schedule::Append: guid, type, duration, entity parent", R, rej),
            (13, "the future state can apply the node", R, rej),
        ]),
        ("PlanClientCallback, for each STATE_EXECUTING job", T.green, [
            (14, "every node_indices entry indexes the response's nodes", "execution state dropped, reject", drop),
        ]),
    ]
    y = _check_list(d, 0, 0, 470, groups, fail_x=520)
    d.rect(0, y, 470, 52, rx=10, fill=T.tint(T.green, 0.12, T.card), stroke=T.green, sw=1.6)
    d.text(16, y + 17, "accepted", size=13, family="mono", weight=700, fill=T.green)
    d.text(16, y + 37, "new execution state, jobs moved, ready commands sent", size=11.5, fill=T.fg2)
    frame(d, title="What a plan response must pass",
          subtitle="Dispatch accepts a response whole or not at all. A rejection changes no job and no counter, "
                   "except check 8, so the next call 850 ms later sends the same request.",
          badge_key="as-built",
          footnote="Checks 9 to 13 run while the new schedule and future state are built, so a later node is checked "
                   "against the state that the earlier nodes produce. Check 14 runs after the new execution state has "
                   "replaced the old one.")
    return d


@figure("178_dispatch_command_gates", "From a ready action node to a command", DOC)
def dispatch_command_gates():
    d = Doc("178_dispatch_command_gates", "From a ready action node to a command",
            "Decision list: the conditions an action node passes before Dispatch sends it, per entity type, and what "
            "happens when one is not met.")
    wait = T.amber
    W = "wait: tried again next tick"
    groups = [
        ("every entity (AGV, bay, VECS, VRC)", T.sky, [
            (1, "the entity's leading action exists and is ready", W, wait),
            (2, "it is not already RECEIVED and not outside the split", W, wait),
            (3, "it starts within the 30 s horizon (or chains, AGV)", W, wait),
        ]),
        ("per entity type", T.violet, [
            (4, "bay / VRC of a BLift: the other side has nothing in flight", W, wait),
            (5, "VECS: no tray on that node is on an AGV", W, wait),
            (6, "AGV: it is the start of a motion batch", "batch already sent: nothing", T.muted),
            (7, "AGV lift: the node's VECS is READY_TO_CHARGE", W + " (logged)", wait),
            (8, "AGV: every node of the batch passes the VRC gate check", W + " (logged)", wait),
        ]),
        ("GarageSafetyChecker", T.green, [
            (9, "Apply(node): no other occupant; the BLift rules for VRC and bay", W, wait),
            (10, "the entity's service or action accepts the command", W, wait),
        ]),
    ]
    y = _check_list(d, 0, 0, 500, groups, fail_x=550)
    d.rect(0, y, 500, 52, rx=10, fill=T.tint(T.green, 0.12, T.card), stroke=T.green, sw=1.6)
    d.text(16, y + 17, "sent: MarkActionReceived", size=13, family="mono", weight=700, fill=T.green)
    d.text(16, y + 37, "an AGV gets the whole batch through /commandlist", size=11.5, fill=T.fg2)
    frame(d, title="From a ready action node to a command",
          subtitle="ExecutionState::SendReadyCommands runs every 1.8 s main tick and after each accepted plan. "
                   "Nothing here fails the plan: a node that does not pass waits.",
          badge_key="as-built",
          footnote="For an AGV, check 9 applies only the first node of the batch to the occupancy checker; check 8 "
                   "covers every node of the batch. A ready node starts at t = 0, so the horizon limits only the "
                   "chaining of a successor. BLift rules in check 9: its VRC moves only while the bay is "
                   "READY_TO_RETRIEVE; TRANSITION_TO_INSERT and PROCESS_RETRIEVE wait until the VRC is IDLE and "
                   "stopped (at_floor) at the BLift's floor; check 8 also needs the VRC stopped at the floor.")
    return d
