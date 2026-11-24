import sys, time
from collections import Counter
from pathlib import Path
import yaml
import rclpy
from rosidl_runtime_py import message_to_yaml, set_message_fields
from interfaces.srv import Plan


def load(path):
    return yaml.load(open(path), Loader=yaml.CSafeLoader)


def summary(resp):
    jobs = {bytes(j["job"]["guid"]["bytes"]).hex(): j["job"]["note"] for j in resp["scheduled_jobs"]}
    cmds = Counter()
    for n in resp["schedule"]["nodes"]:
        if n["agv_id"]:
            c = n["agv_command"]
            cmds[("agv", n["agv_id"], c["src"]["pose"]["node_id"], c["src"]["pose"]["heading"], c["src"]["lift"],
                  c["dst"]["pose"]["node_id"], c["dst"]["pose"]["heading"], c["dst"]["lift"])] += 1
        if n["bay_id"]:
            cmds[("bay", n["bay_id"], n["bay_command"]["command_type"], n["bay_command"]["floor"])] += 1
        if n["vrc_id"]:
            cmds[("vrc", n["vrc_id"], n["vrc_command"]["requested_floor"])] += 1
    return resp["success"], resp["message"], sorted(set(jobs.values())), cmds


def main():
    rclpy.init()
    node = rclpy.create_node("sw2_1284_replay")
    client = node.create_client(Plan, "/scheduler/plan")
    deadline = time.time() + 300
    while not client.wait_for_service(timeout_sec=2.0):
        if time.time() > deadline:
            sys.exit("scheduler plan service not up")
    out_dir = Path(sys.argv[1])
    for req_path in sys.argv[2:]:
        req_path = Path(req_path)
        request = Plan.Request()
        set_message_fields(request.request_data, load(req_path))
        future = client.call_async(request)
        rclpy.spin_until_future_complete(node, future, timeout_sec=300)
        if not future.done():
            print(f"{req_path.name}: TIMEOUT")
            continue
        got_path = out_dir / req_path.name.replace("_request", "_replayed")
        got_path.write_text(message_to_yaml(future.result().response_data))
        rec = summary(load(str(req_path).replace("_request", "_response")))
        got = summary(load(got_path))
        same = rec[0] == got[0] and rec[1] == got[1] and rec[2] == got[2] and rec[3] == got[3]
        print(f"{req_path.name}: {'SAME' if same else 'DIFFERENT'} | recorded ok={rec[0]} notes={rec[2]} "
              f"cmds={sum(rec[3].values())} | replayed ok={got[0]} notes={got[2]} cmds={sum(got[3].values())}")
        if not same:
            print("   only recorded:", sorted((rec[3] - got[3]).elements())[:8])
            print("   only replayed:", sorted((got[3] - rec[3]).elements())[:8])
    rclpy.shutdown()


main()
