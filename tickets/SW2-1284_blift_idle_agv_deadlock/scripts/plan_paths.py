"""Carried paths of a recorded plan: for each AGV, the nodes it passes while its lift is up, in plan order.

Usage: python3 -I scripts/plan_paths.py <plan_NNNN_request.yaml> <plan_NNNN_response.yaml>
Prints one line per carried move: agv, tray (from the request's state), path, and the VRC rides in the plan.
"""
import sys

import yaml


def topo(nodes):
    order, seen = [], set()

    def visit(i):
        if i in seen:
            return
        seen.add(i)
        for p in nodes[i]["parents"]:
            visit(p)
        order.append(i)

    for i in range(len(nodes)):
        visit(i)
    return order


def carried_moves(request, response):
    trays = {t["pose"]["node_id"]: t["id"] for t in request["base_state"]["trays"]}
    tray_at = dict(trays)
    nodes = response["schedule"]["nodes"]
    carrying, moves = {}, []
    for i in topo(nodes):
        n = nodes[i]
        if n["type"] != 1:
            continue
        agv, c = n["agv_id"], n["agv_command"]
        src, dst = c["src"]["pose"]["node_id"], c["dst"]["pose"]["node_id"]
        if not c["src"]["lift"] and c["dst"]["lift"]:
            carrying[agv] = [tray_at.pop(src), [src]]
        elif c["src"]["lift"] and c["dst"]["lift"] and src != dst:
            carrying[agv][1].append(dst)
        elif c["src"]["lift"] and not c["dst"]["lift"]:
            tray, path = carrying.pop(agv)
            tray_at[path[-1]] = tray
            moves.append((agv, tray, path))
    return moves


if __name__ == "__main__":
    load = lambda p: yaml.load(open(p), Loader=yaml.CSafeLoader)
    for agv, tray, path in carried_moves(load(sys.argv[1]), load(sys.argv[2])):
        print(f"agv-{agv} tray-{tray}: {' > '.join(map(str, path))}")
