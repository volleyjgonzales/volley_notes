"""Replay the central garage_tracker pose log of a 175 E 82nd drain run.

Usage:
  python3 -I scripts/replay_poses.py <log> [--stop "<marker>"] [--from-scenario N] [--events]

<log> is a local launch_test log or a CI job log (both carry the garage_tracker lines). A CI job runs the fill
scenario first, so pass --from-scenario 2 to start at the drain's "scenario clock started" line.
Starts from the drain scenario's initial trays (one per storage node, all with cars, a1 under t11 on E11,
a2 under t12 on E12). A tray is dropped when its AGV next moves without carrying it, and becomes empty once a
payload is removed while it is in bay B1. --events prints each retrieval (time, tray, node it came from) and
each tray put away after it. Prints the final state: each AGV's pose and every tray's node.
"""
import argparse
import re

ANSI = re.compile(r"\x1b\[[0-9;]*m")
POSE = re.compile(r"\[(\d+\.\d+)\].*AGV a(\d) pose changed: node (\d+)@(-?\d+) -> node (\d+)@(-?\d+)"
                  r"(?: \(carrying t(\d+)@(-?\d+)\))?")
INITIAL_TRAYS = {4: 4, 6: 6, 8: 8, 9: 9, 13: 13, 10: 10, 11: 11, 12: 12}
BAY = 1


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("log")
    ap.add_argument("--stop", default=None)
    ap.add_argument("--from-scenario", type=int, default=1)
    ap.add_argument("--events", action="store_true")
    args = ap.parse_args()

    trays = dict(INITIAL_TRAYS)
    tray_heading = {t: 90 for t in trays}
    loaded = {t: True for t in trays}
    origin = dict(INITIAL_TRAYS)
    agv, carry = {}, {}
    scenario, t0, n_retrieved = 0, None, 0
    for ln, raw in enumerate(open(args.log, errors="replace"), 1):
        line = ANSI.sub("", raw)
        if "scenario clock started" in line:
            scenario += 1
            continue
        if scenario < args.from_scenario:
            continue
        if args.stop and args.stop in line:
            print(f"stopped at log line {ln}: {line.strip()[:150]}")
            break
        m = POSE.search(line)
        if m:
            t, a, _, _, node, hd, tray, tray_hd = m.groups()
            t, a, node = float(t), int(a), int(node)
            t0 = t0 or t
            tray = int(tray) if tray else None
            prev = carry.get(a)
            if prev and tray is None:
                trays[prev] = agv[a][0]
                if args.events and not loaded[prev] and trays[prev] != BAY:
                    print(f"  {t - t0:6.1f}s  empty t{prev} put down on node {trays[prev]}")
            agv[a] = (node, int(hd))
            carry[a] = tray
            if tray:
                trays[tray] = node
                tray_heading[tray] = int(tray_hd)
        if "remove payload from bay" in line:
            for tr, n in trays.items():
                if n == BAY and loaded[tr]:
                    loaded[tr] = False
                    n_retrieved += 1
                    if args.events:
                        ts = float(re.search(r"\[(\d+\.\d+)\]", line).group(1))
                        print(f"  {ts - t0:6.1f}s  retrieve {n_retrieved}: car removed from t{tr} "
                              f"(stored on node {origin[tr]} at start)")
    print("final state:")
    for a, (n, h) in sorted(agv.items()):
        print(f"  a{a} on node {n}@{h}" + (f" carrying t{carry[a]}" if carry[a] else ""))
    for tr, n in sorted(trays.items(), key=lambda kv: kv[1]):
        print(f"  t{tr} on node {n}@{tray_heading[tr]} {'car' if loaded[tr] else 'empty'}")


if __name__ == "__main__":
    main()
