"""One row per order the AGV executed (a rotation, a drive, or both), from the garage rosbag.

Usage (inside a Volley container, see garage_test_plan.md section 9.5):
    python3 rosbag_rotation_table.py <agv number> <file.mcap> [<file.mcap> ...]

Reads three topics:
    /central/move_agv/_service_event   the request (node and heading) and when central received it
    /agv/a<N>/report                   the heading the AGV reports and the goal it is executing, 10 Hz
    /agv/a<N>/node_accuracy            the yaw against the tape, one sample each time an order completes

A Move AGV request can become more than one order: a drive into a node followed by a rotation is sent to the
AGV as two orders, while a rotation followed by a drive is one. Volley publishes one node accuracy sample each
time an order completes, so the rows are cut there and at each request. The report's goal changes are not
used as cuts: the proxy moves on to the next goal once the heading is within 5 degrees of the target, while
the AGV is still turning.

Columns:
    request     the latest Move AGV request before the order (orders from other kinds of job show it too)
    goals       the goal types the report showed during the order (ROTATE, LOCOMOTE, STRAFE, LIFT)
    before      reported heading just before the order started
    at_end      reported heading in the last report before the next order or request (the AGV at rest)
    turned      sum of the reported heading changes during the order, counter-clockwise positive, not wrapped
    hdg_err     at_end minus the requested heading (meaningful when the order ends at the requested pose)
    rate@tgt    orders with a ROTATE goal: how fast the reported heading was changing when it first passed
                the requested heading, in degrees per second, from the two fresh samples either side
    dur_s       from the order's first report to the last report that showed movement
    rest_s      from that last movement to the next order or request. Under REST_MIN_S is flagged
Under each row: the node accuracy sample that closed it.
"""
import math
import sys
import warnings

import rosbag2_py
from rclpy.serialization import deserialize_message
from rosidl_runtime_py.utilities import get_message

warnings.filterwarnings("ignore", category=DeprecationWarning)  # rosbag2_py's read_next() notice

REST_MIN_S = 5.0       # a rest shorter than this is flagged
MOVING_EPS_DEG = 0.02  # heading change between two reports that counts as turning
GAP_S = 1.0            # a hole in the 10 Hz reports longer than this is flagged


def wrap(deg):
    return (deg + 180.0) % 360.0 - 180.0


def read(files, agv):
    report_topic = f"/agv/a{agv}/report"
    accuracy_topic = f"/agv/a{agv}/node_accuracy"
    move_topic = "/central/move_agv/_service_event"
    wanted = {report_topic, accuracy_topic, move_topic}
    reports, accuracy, requests = [], [], []
    for path in files:
        reader = rosbag2_py.SequentialReader()
        try:
            reader.open(rosbag2_py.StorageOptions(uri=path, storage_id="mcap"), rosbag2_py.ConverterOptions("", ""))
        except Exception as error:  # a file the recorder had not closed yet when it was copied
            print(f"skipped {path}: {error}")
            continue
        types = {t.name: get_message(t.type) for t in reader.get_all_topics_and_types() if t.name in wanted}
        while reader.has_next():
            name, data, stamp = reader.read_next()
            if name not in types:
                continue
            t = stamp / 1e9
            msg = deserialize_message(data, types[name])
            if name == report_topic:
                goal = (msg.current_goal_type, msg.current_goal_id) if msg.current_goal_type else None
                reports.append((t, math.degrees(msg.pose.yaw), bool(msg.is_moving), goal))
            elif name == accuracy_topic:
                a = msg.accuracy
                accuracy.append((t, a.node_id, math.degrees(a.yaw_offset_rad), a.x_offset_m * 1e3,
                                 a.y_offset_m * 1e3, a.yaw_offset_valid))
            elif msg.info.event_type == 1 and msg.request and msg.request[0].agv_id == agv:
                # event_type 1 is REQUEST_RECEIVED, written by central when the request arrives
                pose = msg.request[0].pose
                requests.append((t, pose.node_id, pose.heading))
    return sorted(reports, key=lambda r: r[0]), sorted(accuracy), sorted(requests)


def orders(reports, accuracy, requests):
    """Group the report's goal runs into orders: (first index, last index, goal types in sequence).

    A new order starts at the first goal after a node accuracy sample or after a request.
    """
    cuts = sorted([a[0] for a in accuracy] + [r[0] for r in requests])
    groups, start, types = [], None, []
    previous_goal, last_goal_idx = None, None
    for i, report in enumerate(reports):
        goal = report[3]
        if goal is None:
            previous_goal = None
            continue
        if goal != previous_goal:
            cut_between = start is not None and any(reports[last_goal_idx][0] < c <= report[0] for c in cuts)
            if start is None or cut_between:
                if start is not None:
                    groups.append((start, last_goal_idx, types))
                start, types = i, []
            if not types or types[-1] != goal[0]:
                types.append(goal[0])
        previous_goal, last_goal_idx = goal, i
    if start is not None:
        groups.append((start, last_goal_idx, types))
    return groups


def rate_at_target(reports, first, last, target):
    """Slope of the reported heading between the two fresh samples either side of its first pass of target."""
    fresh = [reports[first]]
    for report in reports[first + 1:last + 1]:
        if abs(wrap(report[1] - fresh[-1][1])) > 1e-6:  # the 10 Hz reports repeat each 5 Hz heading
            fresh.append(report)
    for a, b in zip(fresh, fresh[1:]):
        d0, d1 = wrap(a[1] - target), wrap(b[1] - target)
        if d0 * d1 < 0 and abs(d0) < 20 and abs(d1) < 20 and abs(d1 - d0) > MOVING_EPS_DEG:
            return wrap(b[1] - a[1]) / (b[0] - a[0])
    return None


def main():
    agv = int(sys.argv[1])
    reports, accuracy, requests = read(sys.argv[2:], agv)
    phases = orders(reports, accuracy, requests)
    print(f"a{agv}: {len(requests)} move requests, {len(phases)} orders, {len(reports)} reports, "
          f"{len(accuracy)} node accuracy samples")
    if not reports:
        return
    print("order_start_utc_s request    goals             before   at_end   turned  hdg_err rate@tgt  dur_s  rest_s  "
          "flags")
    used = set()
    for k, (first, last, goal_types) in enumerate(phases):
        t0 = reports[first][0]
        request = next((r for r in reversed(requests) if r[0] <= t0 + 0.5), None)
        # This order owns the reports up to the next order or the next request, whichever comes first
        t_end = reports[-1][0] + 0.1
        if k + 1 < len(phases):
            t_end = reports[phases[k + 1][0]][0]
        later = [r[0] for r in requests if r[0] > t0 + 0.5]
        if later:
            t_end = min(t_end, later[0])
        end_idx = max(i for i in range(first, len(reports)) if reports[i][0] < t_end)
        before = reports[first - 1][1] if first > 0 else reports[first][1]
        turned, t_stop, gap = 0.0, t0, False
        for i in range(max(first, 1), end_idx + 1):
            step = wrap(reports[i][1] - reports[i - 1][1])
            turned += step
            if reports[i][2] or abs(step) > MOVING_EPS_DEG:
                t_stop = reports[i][0]
            if reports[i][0] - reports[i - 1][0] > GAP_S:
                gap = True
        at_end = reports[end_idx][1]
        rest_s = reports[end_idx][0] - t_stop
        flags = []
        if rest_s < REST_MIN_S:
            flags.append("short rest")
        if gap:
            flags.append("gap in reports")
        if k + 1 == len(phases) and not later:
            flags.append("last order in the data")
        if not any(t0 < a[0] <= t_end for a in accuracy):
            flags.append("no node accuracy sample")
        if request is None:
            req_txt, err_txt, rate_txt = "(none)", "    n/a", "    n/a"
        else:
            req_txt = f"{request[1]}@{request[2]}"
            err_txt = f"{wrap(at_end - request[2]):+7.2f}"
            rotated = "ROTATE" in goal_types
            rate = rate_at_target(reports, max(first - 1, 0), end_idx, request[2]) if rotated else None
            rate_txt = "    n/a" if rate is None else f"{rate:+7.1f}"
        print(f"{t0:.2f}    {req_txt:<9}  {'+'.join(goal_types):<16} {before:+8.2f} {at_end:+8.2f} {turned:+8.2f} {err_txt}  "
              f"{rate_txt} {t_stop - t0:6.1f} {rest_s:7.1f}  {', '.join(flags)}")
        for j, a in enumerate(accuracy):
            if j not in used and t0 < a[0] <= t_end:
                used.add(j)
                print(f"    node accuracy {a[0]:.2f} ({a[0] - t_stop:+.1f} s from the last movement): node {a[1]}  "
                      f"yaw {a[2]:+.3f} deg  x {a[3]:+.1f} mm  y {a[4]:+.1f} mm"
                      f"{'' if a[5] else '  (yaw not valid)'}")
    loose = [a for j, a in enumerate(accuracy) if j not in used]
    if loose:
        print(f"\n{len(loose)} node accuracy samples outside any order (before the first order in these files).")


if __name__ == "__main__":
    main()
