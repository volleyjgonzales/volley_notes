"""Read a capture of one AGV's raw VDA5050 messages: one row per order, with body yaw against the tape.

The capture is the output of mosquitto_sub with the format "%U %t %p" (garage_test_plan.md section 7.3):
    <receive time, unix seconds> <topic> <JSON payload>

Usage (plain Python 3, no ROS needed):
    python3 mqtt_tap_table.py <capture.txt>             one row per order
    python3 mqtt_tap_table.py <capture.txt> --samples   the same, plus every sensor sample after each stop
    python3 mqtt_tap_table.py <capture.txt> --changes   every change, one line each

What it uses from each topic:
    .../order           when an order arrived, its id, its last node and the heading asked for there
    .../visualization   the heading and position the firmware reports, five times a second
    .../commonMessage   the four tape sensor offsets in mm, once a second
    .../state           order id, driving flag, errors, about every two seconds
    .../instantActions  cancels and other instant actions

Body yaw against the tape is computed the way Volley does it (magnetic_guide_sensor.hpp), from the front and
back pair and the left and right pair together. The two pairs are also shown separately: at a node they sit
on two different tapes, so they can disagree if the tapes do not cross at a right angle, or if a sensor is
off its tape. The firmware keeps publishing a sensor's last good value when that sensor has no reading, so a
value that never changes through a rotation is suspect.

Order table columns:
    start_utc_s   when the order arrived (or when the state first showed its id, if no order message was captured)
    node@target   the order's last node and the heading asked for there, Volley frame
    before        reported heading when the order arrived
    at_rest       reported heading in the last message before the next order
    turned        sum of the reported heading changes during the order, counter-clockwise positive, not wrapped
    hdg_err       at_rest minus the target
    yaw_first     body yaw from the first sensor sample after the last movement, and how long after
    yaw_3s        body yaw from the first sample at least 3 s after the last movement
    yaw_last      body yaw from the last sample before the next order
    fb, lr        yaw_last from each sensor pair alone
    rest_s        from the last movement to the next order
"""
import json
import math
import sys
from datetime import datetime

BASELINE_FB_MM = 2454.0
BASELINE_LR_MM = 1494.0
SENSOR_LIMIT_MM = 75.0     # a sensor at or beyond this is off the tape
HEADING_EPS_DEG = 0.02     # heading change between two samples that counts as turning
POSITION_EPS_M = 0.002     # position change between two samples that counts as driving
REST_MIN_S = 5.0           # a rest shorter than this is flagged
GAP_S = 3.0                # a hole in the capture longer than this is flagged
PAIRS_DISAGREE_DEG = 0.3   # the two sensor pairs differing by more than this is flagged


def wrap(deg):
    return (deg + 180.0) % 360.0 - 180.0


def payload_time(payload):
    """The message's own timestamp as unix seconds, or None."""
    try:
        return datetime.fromisoformat(payload["timestamp"].replace("Z", "+00:00")).timestamp()
    except (KeyError, ValueError, AttributeError):
        return None


def sensor_yaws(meta):
    """(yaw from both pairs, yaw from front/back, yaw from left/right, the four readings); None where unknown."""
    def get(*keys):
        for key in keys:
            if key in meta:
                value = float(meta[key])
                return value if abs(value) < SENSOR_LIMIT_MM else None
        return None
    front, back = get("frontMagDias", "FrontMagDias"), get("BackMagDias")
    left, right = get("LeftMagDias"), get("RightMagDias")
    has_fb = front is not None and back is not None
    has_lr = left is not None and right is not None
    yaw_fb = math.degrees(math.atan((front + back) / BASELINE_FB_MM)) if has_fb else None
    yaw_lr = math.degrees(math.atan((left + right) / BASELINE_LR_MM)) if has_lr else None
    if not has_fb and not has_lr:
        return None, None, None, (front, back, left, right)
    # Same weighting as Volley's ComputeMgsOffset
    num = (BASELINE_FB_MM * (front + back) if has_fb else 0.0) + (BASELINE_LR_MM * (left + right) if has_lr else 0.0)
    den = (BASELINE_FB_MM ** 2 if has_fb else 0.0) + (BASELINE_LR_MM ** 2 if has_lr else 0.0)
    return math.degrees(math.atan(num / den)), yaw_fb, yaw_lr, (front, back, left, right)


def parse(path):
    """Yield (receive time, kind, payload dict) for each line that parses."""
    with open(path, encoding="utf-8", errors="replace") as f:
        for line in f:
            parts = line.rstrip("\r\n").split(" ", 2)
            if len(parts) != 3:
                continue
            try:
                yield float(parts[0]), parts[1].rsplit("/", 1)[-1], json.loads(parts[2])
            except ValueError:
                continue


def fmt(value, spec="+7.2f", width=7):
    return " " * (width - 3) + "n/a" if value is None else format(value, spec)


def fmt_sensors(readings):
    return " ".join("  off" if v is None else f"{v:+5.0f}" for v in readings)


def print_changes(events):
    heading = yaw = driving = order = None
    readings = (None,) * 4
    previous = None
    for t, kind, p in events:
        if kind == "visualization":
            theta = p.get("agvPosition", {}).get("theta")
            if theta is not None:
                heading = wrap(math.degrees(theta) - 90.0)
        elif kind == "commonMessage":
            yaw, _, _, readings = sensor_yaws(p.get("metadata", {}))
        elif kind == "state":
            driving, order = p.get("driving"), p.get("orderId")
        elif kind == "order":
            print(f"{t:.2f} ORDER {p.get('orderId', '')[:8]} nodes={[n.get('nodeId') for n in p.get('nodes', [])]}")
            continue
        elif kind in ("instantActions", "instantAction"):
            names = [a.get("actionType") for a in p.get("actions", p.get("instantActions", []))]
            print(f"{t:.2f} INSTANT ACTION {names}")
            continue
        else:
            continue
        if heading is None:
            continue
        key = (round(heading, 1), None if yaw is None else round(yaw, 2), driving, order)
        if key != previous:
            print(f"{t:.2f} heading={heading:+8.2f} sensor_yaw={fmt(yaw, '+6.2f', 6)} F/B/L/R mm={fmt_sensors(readings)} "
                  f"driving={driving} order={str(order)[:8]}")
            previous = key


def main():
    path = sys.argv[1]
    events = list(parse(path))
    if "--changes" in sys.argv:
        print_changes(events)
        return
    show_samples = "--samples" in sys.argv
    if not events:
        print("no messages parsed")
        return

    # Order boundaries: order messages if the capture has them, otherwise changes of the state's order id
    boundaries = []  # (time, order id, node, target heading or None)
    for t, kind, p in events:
        if kind == "order":
            nodes = p.get("nodes", [])
            last = nodes[-1] if nodes else {}
            theta = last.get("nodePosition", {}).get("theta")
            target = None if theta is None else wrap(math.degrees(theta) - 90.0)
            if boundaries and boundaries[-1][1] == p.get("orderId"):
                continue  # an update of the same order
            boundaries.append((t, p.get("orderId", ""), last.get("nodeId"), target))
    if not boundaries:
        previous = None
        for t, kind, p in events:
            if kind == "state" and p.get("orderId") != previous:
                if previous is not None:
                    boundaries.append((t, p.get("orderId", ""), None, None))
                previous = p.get("orderId")
        note = "No order messages in the capture: orders are split where the state's order id changes, about 2 s late."
    else:
        note = None
    segments = [(events[0][0], "(start)", None, None)] + boundaries
    if note:
        print(note)

    print("start_utc_s       order     node@target  before  at_rest   turned  hdg_err  yaw_first       yaw_3s yaw_last "
          "     fb      lr  rest_s  flags")
    for i, (t0, order_id, node, target) in enumerate(segments):
        t1 = segments[i + 1][0] if i + 1 < len(segments) else float("inf")
        heading = before = last_pos = None
        turned, t_stop, t_prev, gap = 0.0, t0, None, False
        samples, cancels, last_node, drove = [], [], node, False
        for t, kind, p in events:
            if kind == "visualization" and t < t1:
                pos = p.get("agvPosition", {})
                if pos.get("theta") is None:
                    continue
                new = wrap(math.degrees(pos["theta"]) - 90.0)
                if t < t0:
                    heading, last_pos = new, (pos.get("x"), pos.get("y"))
                    continue
                if before is None:
                    before = heading if heading is not None else new
                if heading is not None:
                    step = wrap(new - heading)
                    turned += step
                    moved = False
                    if None not in (last_pos or (None,)) and None not in (pos.get("x"), pos.get("y")):
                        moved = math.hypot(pos["x"] - last_pos[0], pos["y"] - last_pos[1]) > POSITION_EPS_M
                    if abs(step) > HEADING_EPS_DEG or moved:
                        t_stop, drove = t, True
                heading, last_pos = new, (pos.get("x"), pos.get("y"))
            if not t0 <= t < t1:
                continue
            if t_prev is not None and t - t_prev > GAP_S:
                gap = True
            t_prev = t
            if kind == "state":
                if p.get("driving"):
                    t_stop, drove = t, True
                last_node = last_node or p.get("lastNodeId")
            elif kind == "commonMessage":
                samples.append((t, payload_time(p)) + sensor_yaws(p.get("metadata", {})))
            elif kind in ("instantActions", "instantAction"):
                cancels += [a.get("actionType") for a in p.get("actions", p.get("instantActions", []))]
        if before is None:
            continue
        end = (t_prev if t1 == float("inf") else t1)
        rest = [s for s in samples if s[0] > t_stop and s[2] is not None]
        first = rest[0] if rest else None
        at_3s = next((s for s in rest if s[0] - t_stop >= 3.0), None)
        last = rest[-1] if rest else None
        flags = []
        if not drove:
            flags.append("no movement")
        if end - t_stop < REST_MIN_S:
            flags.append("short rest")
        if gap:
            flags.append("gap in capture")
        if last and None not in (last[3], last[4]) and abs(last[3] - last[4]) > PAIRS_DISAGREE_DEG:
            flags.append("pairs disagree")
        if cancels:
            flags.append("instant actions: " + ",".join(str(c) for c in cancels))
        target_txt = f"{node or last_node or '?'}@{'?' if target is None else format(target, '.0f')}"
        err = None if target is None else wrap(heading - target)
        first_txt = "            n/a" if first is None else f"{first[2]:+7.2f} (+{first[0] - t_stop:4.1f}s)"
        print(f"{t0:.2f}  {order_id[:8]:<8}  {target_txt:<10} {before:+8.2f} {heading:+8.2f} {turned:+8.2f} {fmt(err)}  "
              f"{first_txt} {fmt(at_3s[2] if at_3s else None)}  {fmt(last[2] if last else None)} "
              f"{fmt(last[3] if last else None)} {fmt(last[4] if last else None)} {end - t_stop:7.1f}  {', '.join(flags)}")
        if show_samples:
            for s in rest:
                sent = "" if s[1] is None else f"  sent {s[1]:.3f}"
                print(f"      +{s[0] - t_stop:5.1f} s  yaw {s[2]:+6.2f}  fb {fmt(s[3], '+6.2f', 6)}  lr {fmt(s[4], '+6.2f', 6)}  "
                      f"F/B/L/R mm {fmt_sensors(s[5])}{sent}")
    print("\nHeadings are the firmware's, in the Volley frame, degrees. Yaw is the body against the tape from the "
          "sensors, degrees,\ncounter-clockwise positive. yaw_first differing from yaw_last means the body was still "
          "settling after it stopped.")


if __name__ == "__main__":
    main()
