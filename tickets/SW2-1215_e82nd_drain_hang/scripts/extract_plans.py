"""List the dispatcher's planning requests of a launch_test log, with each request's outcome and tray moves.

Usage: python3 -I scripts/extract_plans.py <log> [--requests N] [--from-scenario N]

For each planning attempt: the request strategy (PLAN_JOBS_UNLIMITED, ..._MAX_RESOURCES_EXIST, ...), every
"Failed job" line with its message, and, when the scheduler got as far as motion planning, the planned events in
the order CHUGG planned them: tray moves (Task ID = the job's index in the request), bay transitions, and AGV
moves without a tray.
"""
import argparse
import re

ANSI = re.compile(r"\x1b\[[0-9;]*m")
TS = re.compile(r"\[(\d+\.\d+)\]")
PAYLOAD_TRAY = {"03": 9, "01": 11, "07": 6, "06": 10, "02": 12, "04": 4, "08": 13, "05": 8}


def short(msg: str) -> str:
    msg = re.sub(r"00000000-0000-0000-0000-0000000000(\d\d)", lambda m: f"t{PAYLOAD_TRAY.get(m[1], '?')}", msg)
    return re.sub(r"ID: 00000000-0000-00(\w\w)-[0-9A-F-]+", r"job \1", msg)


def print_paths(tray_moves, trajectories) -> None:
    """Each tray move's loaded path: the trajectory edges whose action_id is the move's planning index."""
    edges_by_action = {}
    for agv, motions in trajectories.items():
        for action, src, dst in motions:
            edges_by_action.setdefault(action, []).append((agv, src, dst))
    print("    paths (planning index, job, tray move: AGV path while carrying):")
    for index, job, desc in tray_moves:
        edges = edges_by_action.get(index, [])
        path = [edges[0][1]] + [dst for _, _, dst in edges] if edges else ["?"]
        agv = f"a{edges[0][0]}" if edges else "a?"
        print(f"      {index:3} job{job} {desc:40} {agv}: {' -> '.join(path)}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("log")
    ap.add_argument("--requests", type=int, default=4)
    ap.add_argument("--from-scenario", type=int, default=1)
    ap.add_argument("--paths", action="store_true", help="print each planned tray move's path from the trajectories")
    args = ap.parse_args()
    scenario, n, t0 = 0, 0, None
    strategy = "PLAN_JOBS_UNLIMITED"
    header_done = False
    tray_moves, trajectories, segment_agv = [], {}, None
    for raw in open(args.log, errors="replace"):
        line = ANSI.sub("", raw)
        if "scenario clock started" in line:
            scenario += 1
        if scenario < args.from_scenario or not re.search(r"\[(scheduler\.scheduler|central\.dispatcher)\]", line):
            continue
        ts = TS.search(line)
        body = line.split("]: ", 1)[-1].strip()
        if t0 is None and "Received request to retrieve payload" in body:
            t0 = float(ts[1])
        if t0 is None:
            continue
        t = f"{float(ts[1]) - t0:6.2f}s"
        reportable = ("PlanClientCallback" in body or body.startswith("Failed job") or "~~~~" in body
                      or "remains stashed" in body or "Failed to find open space for any" in body)
        if reportable and not header_done:
            print(f"\n{t} request {n} ({strategy})")
            header_done = True
        if "NextSimplerPlanRequestStrategy" in body:
            strategy = body.split("-->")[-1].strip()
        elif "PlanClientCallback" in body:
            if args.paths and tray_moves:
                print_paths(tray_moves, trajectories)
            tray_moves, trajectories, segment_agv = [], {}, None
            print(f"{t}   -> request {n} done: {body.split('PlanClientCallback')[-1].strip()}")
            n += 1
            header_done = False
            if n >= args.requests:
                break
        elif body.startswith("Failed job"):
            m = re.match(r"Failed job: Type: (\w+) \w+ (ID: \S+)(?: Payload: (\S+))?.*with message: (.*)", body)
            if m:
                job = short(f"{m[1]} {m[2]}" + (f" {m[3]}" if m[3] else ""))
                print(f"{t}   FAILED {job}: {short(m[4])[:170]}")
        elif "Trajectory Segment" in body:
            m = re.search(r"Updated a(\d+) Trajectory Segment", body)
            if m:
                segment_agv = int(m[1])
                trajectories[segment_agv] = []
        elif body.startswith("Motion(entity_id: a") and segment_agv is not None:
            m = re.search(r"location (?:\((\S+?),(\S+?)\)|(\S+?)), during.*action_id: (\d+)", body)
            if m and m[1]:
                trajectories[segment_agv].append((int(m[4]), m[1], m[2]))
        elif "Planning" in body and "~~~~" in body:
            segment_agv = None
            m = re.search(r"Planning (\d+):: Task ID: (\d+) (\w+) (.*?) ~~~", body)
            if m and (m[3] != "AGV_MOVE" or "|Src" in m[4]):
                print(f"{t}   plan job{m[2]} {m[3]:15} {m[4]}")
                if m[3] == "TRAY_MOVE":
                    tray_moves.append((int(m[1]), m[2], m[4]))
        elif "remains stashed" in body or "Failed to find open space for any" in body:
            print(f"{t}   note: {body[:170]}")
        elif "Successfully planned job" in body or "Dispatching" in body:
            print(f"{t}   {body[:170]}")
    if n == 0:
        print("no planning request found")


if __name__ == "__main__":
    main()
