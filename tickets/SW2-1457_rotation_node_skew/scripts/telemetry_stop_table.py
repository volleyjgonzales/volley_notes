#!/usr/bin/env python3
"""Print the last part of every rotation in a decoded telemetry log, tick by tick.

Usage: python3 telemetry_stop_table.py <stem>_ticks.csv

Input is the `_ticks.csv` that `tools/rotation_telemetry.py` writes. For each rotation it prints
a row every 25 ticks while rotating, every second tick around the stop, and where the turn angle
went after the stop command. Standard library only.
"""
import csv
import sys

STANDSTILL_SPEED = 1.0  # mm/s
ROWS_AFTER_STOP = 40  # ticks


def number(row, key):
    try:
        return float(row[key])
    except (KeyError, ValueError):
        return float("nan")


def find_rotations(ticks):
    rotations, start = [], None
    for idx, row in enumerate(ticks):
        is_rotating = row["rotation_source"] != "ROTATION_SOURCE_NONE"
        if is_rotating and start is None:
            start = idx
        if not is_rotating and start is not None:
            rotations.append((start, idx - 1))
            start = None
    if start is not None:
        rotations.append((start, len(ticks) - 1))
    return rotations


def print_row(row):
    print(
        f"{int(row['tick_count']):7d} {number(row, 'time'):9.3f} {row['phase'].replace('PHASE_', ''):19s}"
        f"{number(row, 'progress_accumulated_turn_angle'):8.3f} {number(row, 'remaining_turn_angle'):6.2f}"
        f"{number(row, 'turn_speed_yaw_speed'):6.1f}"
        f"{number(row, 'front_wheel_commanded_drive_speed'):8.1f}{number(row, 'back_wheel_commanded_drive_speed'):8.1f}"
        f"{number(row, 'front_wheel_drive_wheel_speed'):8.1f}{number(row, 'back_wheel_drive_wheel_speed'):8.1f}"
        f"{number(row, 'front_tape_sensor_tape_position'):7.1f}{number(row, 'back_tape_sensor_tape_position'):7.1f}"
        f"{number(row, 'left_tape_sensor_tape_position'):7.1f}{number(row, 'right_tape_sensor_tape_position'):7.1f}"
    )


def main():
    ticks = list(csv.DictReader(open(sys.argv[1])))
    for count, (start, end) in enumerate(find_rotations(ticks), 1):
        # First tick of the rotation where both drive commands are zero again.
        stop = next(
            (
                idx
                for idx in range(start + 1, end + 1)
                if number(ticks[idx], "front_wheel_commanded_drive_speed") == 0.0
                and number(ticks[idx], "back_wheel_commanded_drive_speed") == 0.0
                and number(ticks[idx - 1], "front_wheel_commanded_drive_speed") != 0.0
            ),
            end,
        )
        last = min(len(ticks) - 1, stop + ROWS_AFTER_STOP)
        print(f"\nRotation {count}: {ticks[start]['rotation_source']}, ticks {ticks[start]['tick_count']} to {ticks[end]['tick_count']}")
        print("   tick      time phase              turned remain   yaw  f_cmd   b_cmd   f_spd   b_spd  front   back   left  right")
        print("            (s)                      (deg)  (deg) (deg/s)       (mm/s)                    tape position (mm)")
        for idx in range(start, last + 1):
            if idx >= stop - 24 and (idx - stop) % 2 == 0 or idx < stop - 24 and (idx - start) % 25 == 0:
                print_row(ticks[idx])

        turned_at_stop = number(ticks[stop], "progress_accumulated_turn_angle")
        still = next(
            (
                idx
                for idx in range(stop, last + 1)
                if abs(number(ticks[idx], "front_wheel_drive_wheel_speed")) < STANDSTILL_SPEED
                and abs(number(ticks[idx], "back_wheel_drive_wheel_speed")) < STANDSTILL_SPEED
            ),
            last,
        )
        turned_at_rest = number(ticks[last], "progress_accumulated_turn_angle")
        print(
            f"  stop command at tick {ticks[stop]['tick_count']}: turned {turned_at_stop:.3f} deg; "
            f"wheels under {STANDSTILL_SPEED} mm/s {number(ticks[still], 'time') - number(ticks[stop], 'time'):.3f} s later; "
            f"turned after the stop command {turned_at_rest - turned_at_stop:+.3f} deg (by encoder)"
        )


if __name__ == "__main__":
    main()
