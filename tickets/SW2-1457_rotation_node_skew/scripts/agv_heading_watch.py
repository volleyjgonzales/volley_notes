#!/usr/bin/env python3
"""Show whether an AGV's reported heading matches what its tape sensors say. Read-only.

Reads MQTT lines "<topic> <json>" on stdin (from `mosquitto_sub -F "%t %p"`) and prints one line
each time the tape sensors are published (about once a second):

    reported heading, the heading the tape sensors imply, and the difference (the "lag").

Headings are Volley's (firmware heading minus 90, counter-clockwise positive), in degrees.
The tape-implied heading is the nearest of 0, 90, 180, -90 plus the body yaw from the sensors,
using Volley's formula (magnetic_guide_sensor.hpp): yaw = (front + back) / 2454 mm and
(left + right) / 1494 mm.

Limits, from the hito17 runs of 2026-12-16:
  |lag| <= 1    OK
  |lag| <= 3    OK ONLY to turn back the way the last rotation came
  |lag| >  3    STOP: the next rotation can miss the tape

The firmware publishes each sensor's last good reading, so a sensor that is off the tape still
shows a number. Check by eye that the AGV is on the tape.
"""
import json
import math
import sys

FRONT_BACK_SPACING = 2454.0  # mm
LEFT_RIGHT_SPACING = 1494.0  # mm


def wrap(angle):
    return (angle + 180.0) % 360.0 - 180.0


def main():
    reported, is_driving, node = None, None, "?"
    for line in sys.stdin:
        topic, _, payload = line.partition(" ")
        try:
            message = json.loads(payload)
        except ValueError:
            continue
        kind = topic.rsplit("/", 1)[-1]
        if kind in ("state", "visualization") and message.get("agvPosition"):
            reported = wrap(math.degrees(message["agvPosition"]["theta"]) - 90.0)
        if kind == "state":
            is_driving, node = message.get("driving"), message.get("lastNodeId", "?")
        if kind != "commonMessage" or reported is None:
            continue
        data = message.get("metadata", {})
        try:
            front, back = float(data.get("frontMagDias", data.get("FrontMagDias"))), float(data["BackMagDias"])
            left, right = float(data["LeftMagDias"]), float(data["RightMagDias"])
        except (KeyError, TypeError, ValueError):
            continue
        yaw_front_back = math.degrees(math.atan2(front + back, FRONT_BACK_SPACING))
        yaw_left_right = math.degrees(math.atan2(left + right, LEFT_RIGHT_SPACING))
        cardinal = wrap(round(reported / 90.0) * 90.0)
        lag = wrap(reported - (cardinal + yaw_front_back))
        if is_driving:
            verdict = "moving"
        elif abs(lag) <= 1.0:
            verdict = "OK"
        elif abs(lag) <= 3.0:
            verdict = "OK ONLY TO TURN BACK"
        else:
            verdict = "STOP"
        print(
            f"{message.get('timestamp', '')[11:19]}  node {node}  reported {reported:+8.2f}  on {cardinal:+4.0f}"
            f"  tape yaw {yaw_front_back:+5.2f} (side pair {yaw_left_right:+5.2f})"
            f"  sideways {0.5 * (front - back):+4.0f} mm  lag {lag:+5.2f}  {verdict}",
            flush=True,
        )


if __name__ == "__main__":
    main()
